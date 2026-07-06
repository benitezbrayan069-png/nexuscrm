/**
 * NexusCRM - Campaigns Router
 * CRUD para campañas de marketing y seguimiento de performance.
 */

'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

function getPool(req) {
  return req.app.get('db');
}

// ─── GET /api/campaigns ───────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  const pool = getPool(req);
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const { status, channel } = req.query;

    const conditions = [];
    const params = [];

    if (status) { params.push(status); conditions.push(`status = $${params.length}`); }
    if (channel) { params.push(channel); conditions.push(`channel = $${params.length}`); }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const countRes = await pool.query(`SELECT COUNT(*) FROM campaigns ${where}`, params);
    const total = parseInt(countRes.rows[0].count, 10);

    params.push(limit, offset);
    const { rows } = await pool.query(
      `SELECT * FROM campaigns ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ campaigns: rows, total, page, totalPages: Math.ceil(total / limit) });
  } catch (err) { next(err); }
});

// ─── GET /api/campaigns/:id ───────────────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  const pool = getPool(req);
  try {
    const { rows } = await pool.query('SELECT * FROM campaigns WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Campaign not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── POST /api/campaigns ──────────────────────────────────────────────────────
router.post('/', async (req, res, next) => {
  const pool = getPool(req);
  try {
    const { name, channel, status = 'draft', start_date, end_date, budget, metadata = {} } = req.body;
    if (!name || !channel) return res.status(400).json({ error: 'name and channel are required' });

    const id = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO campaigns (id, name, channel, status, start_date, end_date, budget, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [id, name, channel, status, start_date, end_date, budget, JSON.stringify(metadata)]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// ─── PATCH /api/campaigns/:id ─────────────────────────────────────────────────
router.patch('/:id', async (req, res, next) => {
  const pool = getPool(req);
  try {
    const allowed = ['name', 'status', 'start_date', 'end_date', 'budget', 'metadata'];
    const updates = {};
    for (const k of allowed) { if (req.body[k] !== undefined) updates[k] = req.body[k]; }
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'No valid fields' });

    const setClauses = Object.keys(updates).map((k, i) => `${k} = $${i + 2}`);
    setClauses.push('updated_at = NOW()');
    const { rows } = await pool.query(
      `UPDATE campaigns SET ${setClauses.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [req.params.id, ...Object.values(updates).map((v) => typeof v === 'object' ? JSON.stringify(v) : v)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Campaign not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── DELETE /api/campaigns/:id ────────────────────────────────────────────────
router.delete('/:id', async (req, res, next) => {
  const pool = getPool(req);
  try {
    const { rows } = await pool.query(
      `UPDATE campaigns SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING id, name`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Campaign not found' });
    res.json({ success: true, deleted: rows[0] });
  } catch (err) { next(err); }
});

module.exports = router;
