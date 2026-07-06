/**
 * NexusCRM - Leads Router
 * CRUD completo para leads con SQL directo, paginación, filtros y eventos real-time.
 */

'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

// Helpers
function getPool(req) {
  return req.app.get('db');
}

function getIO() {
  try {
    const { getIO } = require('../middleware/realtime');
    return getIO();
  } catch {
    return null;
  }
}

function getQueue() {
  try {
    const { ingestionQueue, enrichmentQueue } = require('../middleware/queueSetup');
    return { ingestionQueue, enrichmentQueue };
  } catch {
    return {};
  }
}

// ─── GET /api/leads ────────────────────────────────────────────────────────────
// Listado paginado con filtros y búsqueda full-text
router.get('/', async (req, res, next) => {
  const pool = getPool(req);

  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const { status, source, grade, search, sortBy = 'created_at', sortOrder = 'DESC' } = req.query;

    // Whitelist sort columns
    const allowedSort = ['created_at', 'updated_at', 'first_name', 'email', 'priority_score', 'status'];
    const safeSort = allowedSort.includes(sortBy) ? sortBy : 'created_at';
    const safeOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const conditions = [];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }

    if (source) {
      params.push(source);
      conditions.push(`l.source = $${params.length}`);
    }

    if (grade) {
      params.push(grade);
      conditions.push(`l.score_grade = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(l.first_name ILIKE $${idx} OR l.last_name ILIKE $${idx} OR l.email ILIKE $${idx} OR l.phone ILIKE $${idx} OR l.company ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count total
    const countQuery = `SELECT COUNT(*) FROM leads l ${whereClause}`;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].count, 10);

    // Fetch leads
    params.push(limit);
    params.push(offset);
    const dataQuery = `
      SELECT
        l.id,
        TRIM(COALESCE(l.first_name, '') || ' ' || COALESCE(l.last_name, '')) AS name,
        l.first_name, l.last_name,
        l.email, l.phone, l.company, l.source,
        l.status, l.score_grade AS grade, l.priority_score AS score,
        l.tags, l.assigned_to, l.notes, l.created_at, l.updated_at,
        l.last_contacted_at, l.booked_at,
        COALESCE(ai.score_value, l.priority_score, 0) AS ai_score,
        COALESCE(ai.score_grade, l.score_grade, 'C') AS ai_grade
      FROM leads l
      LEFT JOIN LATERAL (
        SELECT score_value, score_grade
        FROM ai_scores
        WHERE lead_id = l.id
        ORDER BY scored_at DESC
        LIMIT 1
      ) ai ON true
      ${whereClause}
      ORDER BY l.${safeSort} ${safeOrder}
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `;

    const { rows: leads } = await pool.query(dataQuery, params);

    res.json({
      leads,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      limit,
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/leads/:id ────────────────────────────────────────────────────────
// Lead individual + enrichment + últimas interacciones + ai_score
router.get('/:id', async (req, res, next) => {
  const pool = getPool(req);
  const { id } = req.params;

  try {
    // Lead + enrichment JOIN
    const leadQuery = `
      SELECT
        l.*,
        e.linkedin_url, e.twitter_url, e.company_size, e.industry,
        e.annual_revenue, e.technologies, e.enriched_at, e.enrichment_source,
        ai.score AS ai_score, ai.grade AS ai_grade, ai.reasoning AS ai_reasoning,
        ai.created_at AS ai_scored_at
      FROM leads l
      LEFT JOIN enrichment e ON e.lead_id = l.id
      LEFT JOIN LATERAL (
        SELECT score, grade, reasoning, created_at
        FROM ai_scores
        WHERE lead_id = l.id
        ORDER BY created_at DESC
        LIMIT 1
      ) ai ON true
      WHERE l.id = $1 AND l.deleted_at IS NULL
    `;

    const { rows } = await pool.query(leadQuery, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lead not found', id });
    }

    // Últimas 20 interacciones
    const interactionsQuery = `
      SELECT id, type, direction, subject, content, status, metadata, created_at
      FROM interactions
      WHERE lead_id = $1
      ORDER BY created_at DESC
      LIMIT 20
    `;
    const { rows: interactions } = await pool.query(interactionsQuery, [id]);

    res.json({
      ...rows[0],
      interactions,
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/leads ───────────────────────────────────────────────────────────
// Crear lead, verificar duplicados, encolar enrichment
router.post('/', async (req, res, next) => {
  const pool = getPool(req);
  const io = getIO();
  const { enrichmentQueue } = getQueue();

  try {
    const {
      name,
      email,
      phone,
      company,
      position,
      source = 'manual',
      status = 'new',
      grade = 'C',
      score = 0,
      tags = [],
      notes,
      assigned_to,
      metadata = {},
    } = req.body;

    if (!name || (!email && !phone)) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Name and at least one of email or phone are required',
      });
    }

    // Verificar duplicado por email
    if (email) {
      const dupCheck = await pool.query(
        'SELECT id, name, email FROM leads WHERE email = $1 AND deleted_at IS NULL LIMIT 1',
        [email.toLowerCase().trim()]
      );
      if (dupCheck.rows.length > 0) {
        return res.status(409).json({
          error: 'DuplicateLead',
          message: `Lead with email '${email}' already exists`,
          existing: dupCheck.rows[0],
        });
      }
    }

    // Verificar duplicado por phone
    if (phone) {
      const dupPhoneCheck = await pool.query(
        'SELECT id, name, phone FROM leads WHERE phone = $1 AND deleted_at IS NULL LIMIT 1',
        [phone.trim()]
      );
      if (dupPhoneCheck.rows.length > 0) {
        return res.status(409).json({
          error: 'DuplicateLead',
          message: `Lead with phone '${phone}' already exists`,
          existing: dupPhoneCheck.rows[0],
        });
      }
    }

    const id = uuidv4();
    const normalizedEmail = email ? email.toLowerCase().trim() : null;

    const insertQuery = `
      INSERT INTO leads (
        id, name, email, phone, company, position,
        source, status, grade, score, tags, notes, assigned_to, metadata
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12, $13, $14
      )
      RETURNING *
    `;

    const { rows } = await pool.query(insertQuery, [
      id, name, normalizedEmail, phone, company, position,
      source, status, grade, score,
      JSON.stringify(tags), notes, assigned_to,
      JSON.stringify(metadata),
    ]);

    const newLead = rows[0];

    // Emitir evento real-time
    if (io) {
      io.to('leads').emit('lead:created', {
        lead: newLead,
        timestamp: new Date().toISOString(),
      });
    }

    // Encolar enrichment si no estamos en MOCK_MODE
    if (process.env.MOCK_MODE !== 'true' && enrichmentQueue) {
      await enrichmentQueue.add(
        'enrich-lead',
        { leadId: id, email: normalizedEmail, name, company },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 100 }
      );
      console.log(`[Leads] Enqueued enrichment for lead ${id}`);
    }

    res.status(201).json(newLead);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/leads/:id ──────────────────────────────────────────────────────
// Actualizar campos del lead
router.patch('/:id', async (req, res, next) => {
  const pool = getPool(req);
  const { id } = req.params;

  try {
    // Campos permitidos para actualizar
    const allowed = ['name', 'email', 'phone', 'company', 'position', 'grade', 'score', 'tags', 'notes', 'assigned_to', 'metadata'];
    const updates = {};

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    // Verificar que el lead existe
    const exists = await pool.query('SELECT id FROM leads WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (exists.rows.length === 0) {
      return res.status(404).json({ error: 'Lead not found', id });
    }

    const setClauses = Object.keys(updates).map((key, i) => `${key} = $${i + 2}`);
    setClauses.push(`updated_at = NOW()`);

    const values = Object.values(updates).map((v) =>
      typeof v === 'object' ? JSON.stringify(v) : v
    );

    const updateQuery = `
      UPDATE leads
      SET ${setClauses.join(', ')}
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING *
    `;

    const { rows } = await pool.query(updateQuery, [id, ...values]);

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/leads/:id/status ──────────────────────────────────────────────
// Cambiar status y emitir socket event
router.patch('/:id/status', async (req, res, next) => {
  const pool = getPool(req);
  const io = getIO();
  const { id } = req.params;
  const { status, reason } = req.body;

  const validStatuses = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost', 'cold'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      error: 'InvalidStatus',
      message: `Status must be one of: ${validStatuses.join(', ')}`,
    });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE leads
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND deleted_at IS NULL
       RETURNING id, name, email, status, updated_at`,
      [status, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lead not found', id });
    }

    // Registrar la interacción de cambio de estado
    await pool.query(
      `INSERT INTO interactions (id, lead_id, type, direction, subject, content, status)
       VALUES ($1, $2, 'status_change', 'internal', $3, $4, 'completed')`,
      [uuidv4(), id, `Status changed to ${status}`, reason || `Lead moved to ${status}`]
    ).catch(() => {}); // No es crítico

    // Emitir evento real-time
    if (io) {
      io.to('leads').emit('lead:status_changed', {
        leadId: id,
        previousStatus: req.body.previousStatus,
        newStatus: status,
        lead: rows[0],
        reason,
        timestamp: new Date().toISOString(),
      });
    }

    res.json({ success: true, lead: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/leads/:id ────────────────────────────────────────────────────
// Soft delete - marca deleted_at
router.delete('/:id', async (req, res, next) => {
  const pool = getPool(req);
  const { id } = req.params;

  try {
    const { rows } = await pool.query(
      `UPDATE leads
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, name, email`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lead not found or already deleted', id });
    }

    res.json({ success: true, deleted: rows[0], timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/leads/bulk ─────────────────────────────────────────────────────
// Creación masiva de leads desde CSV/JSON
router.post('/bulk', async (req, res, next) => {
  const pool = getPool(req);
  const { enrichmentQueue } = getQueue();
  const io = getIO();

  try {
    const { leads: rawLeads = [], skipDuplicates = true } = req.body;

    if (!Array.isArray(rawLeads) || rawLeads.length === 0) {
      return res.status(400).json({ error: 'Body must contain a non-empty "leads" array' });
    }

    if (rawLeads.length > 500) {
      return res.status(400).json({ error: 'Bulk import limited to 500 leads per request' });
    }

    const results = { created: 0, skipped: 0, errors: [] };
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      for (const lead of rawLeads) {
        const { name, email, phone, company, position, source = 'bulk_import', status = 'new' } = lead;

        if (!name || (!email && !phone)) {
          results.errors.push({ lead, reason: 'Missing required fields: name and email/phone' });
          continue;
        }

        // Check duplicate
        if (email && skipDuplicates) {
          const dup = await client.query(
            'SELECT id FROM leads WHERE email = $1 AND deleted_at IS NULL LIMIT 1',
            [email.toLowerCase().trim()]
          );
          if (dup.rows.length > 0) {
            results.skipped++;
            continue;
          }
        }

        const id = uuidv4();
        await client.query(
          `INSERT INTO leads (id, name, email, phone, company, position, source, status, grade, score)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'C', 0)`,
          [id, name, email?.toLowerCase().trim(), phone, company, position, source, status]
        );

        results.created++;

        // Encolar enrichment
        if (process.env.MOCK_MODE !== 'true' && enrichmentQueue && email) {
          await enrichmentQueue.add(
            'enrich-lead',
            { leadId: id, email, name, company },
            { attempts: 2, removeOnComplete: 100 }
          );
        }
      }

      await client.query('COMMIT');

      // Notificar bulk import
      if (io && results.created > 0) {
        io.to('leads').emit('lead:bulk_imported', {
          count: results.created,
          timestamp: new Date().toISOString(),
        });
      }

      res.status(207).json({
        success: true,
        summary: results,
        message: `${results.created} leads created, ${results.skipped} skipped, ${results.errors.length} errors`,
      });
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

module.exports = router;
