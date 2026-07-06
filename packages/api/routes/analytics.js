/**
 * NexusCRM - Analytics Router
 * Endpoints de analytics con queries SQL reales: dashboard, funnel, timeline y canales.
 */

'use strict';

const express = require('express');
const router = express.Router();

function getPool(req) {
  return req.app.get('db');
}

// ─── GET /api/analytics/dashboard ─────────────────────────────────────────────
// Vista general: métricas clave, leads por status y source, top leads, actividad reciente
router.get('/dashboard', async (req, res, next) => {
  const pool = getPool(req);

  try {
    const [
      totalsResult,
      leadsByStatusResult,
      leadsBySourceResult,
      topLeadsResult,
      recentActivityResult,
    ] = await Promise.all([
      // Métricas globales
      pool.query(`
        SELECT
          COUNT(*)                                                  AS total_leads,
          COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE)       AS leads_today,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS leads_week,
          ROUND(
            100.0 * COUNT(*) FILTER (WHERE status = 'closed_won')
            / NULLIF(COUNT(*), 0), 2
          )                                                         AS conversion_rate,
          ROUND(AVG(COALESCE(priority_score, 0))::numeric, 1)      AS avg_score
        FROM leads
      `),,

      // Leads por status
      pool.query(`
        SELECT status, COUNT(*) AS count
        FROM leads
        GROUP BY status
        ORDER BY count DESC
      `),

      // Leads por source
      pool.query(`
        SELECT source, COUNT(*) AS count
        FROM leads
        GROUP BY source
        ORDER BY count DESC
        LIMIT 10
      `),

      // Top 5 leads por AI score
      pool.query(`
        SELECT
          l.id,
          TRIM(COALESCE(l.first_name,'') || ' ' || COALESCE(l.last_name,'')) AS name,
          l.email, l.company, l.status, l.source,
          COALESCE(ai.score_value, l.priority_score, 0) AS score,
          COALESCE(ai.score_grade, l.score_grade, 'C') AS grade
        FROM leads l
        LEFT JOIN LATERAL (
          SELECT score_value, score_grade
          FROM ai_scores
          WHERE lead_id = l.id
          ORDER BY scored_at DESC
          LIMIT 1
        ) ai ON true
        ORDER BY COALESCE(ai.score_value, l.priority_score, 0) DESC
        LIMIT 5
      `),

      // Últimas 10 interacciones con info del lead
      pool.query(`
        SELECT
          i.id, i.channel AS type, i.ai_intent AS direction, i.subject, 'sent' AS status, i.created_at,
          l.id AS lead_id,
          TRIM(COALESCE(l.first_name,'') || ' ' || COALESCE(l.last_name,'')) AS lead_name,
          l.email AS lead_email
        FROM interactions i
        JOIN leads l ON l.id = i.lead_id
        ORDER BY i.created_at DESC
        LIMIT 10
      `),
    ]);

    // Convertir leads_by_status a objeto {status: count}
    const leadsByStatus = {};
    for (const row of leadsByStatusResult.rows) {
      leadsByStatus[row.status] = parseInt(row.count, 10);
    }

    const totals = totalsResult.rows[0];

    res.json({
      total_leads: parseInt(totals.total_leads, 10),
      leads_today: parseInt(totals.leads_today, 10),
      leads_week: parseInt(totals.leads_week, 10),
      conversion_rate: parseFloat(totals.conversion_rate) || 0,
      avg_score: parseFloat(totals.avg_score) || 0,
      leads_by_status: leadsByStatus,
      leads_by_source: leadsBySourceResult.rows.map((r) => ({
        source: r.source,
        count: parseInt(r.count, 10),
      })),
      top_leads: topLeadsResult.rows,
      recent_activity: recentActivityResult.rows,
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/analytics/funnel ─────────────────────────────────────────────────
// Conversión por etapa con porcentajes y tiempo promedio entre etapas
router.get('/funnel', async (req, res, next) => {
  const pool = getPool(req);

  try {
    // Stages en orden del funnel
    const stages = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'closed_won'];

    const funnelQuery = `
      WITH stage_counts AS (
        SELECT
          status,
          COUNT(*) AS count,
          AVG(EXTRACT(EPOCH FROM (updated_at - created_at)) / 3600) AS avg_hours_in_stage
        FROM leads
        WHERE status = ANY($1)
        GROUP BY status
      ),
      total AS (
        SELECT COUNT(*) AS total FROM leads WHERE status != 'closed_lost'
      )
      SELECT
        sc.status,
        sc.count,
        ROUND(100.0 * sc.count / NULLIF(t.total, 0), 2) AS conversion_pct,
        ROUND(sc.avg_hours_in_stage::numeric, 1) AS avg_hours_in_stage
      FROM stage_counts sc
      CROSS JOIN total t
      ORDER BY ARRAY_POSITION($1::text[], sc.status)
    `;

    const { rows } = await pool.query(funnelQuery, [stages]);

    // Calcular drop-off entre etapas
    const funnelData = stages.map((stage, index) => {
      const stageData = rows.find((r) => r.status === stage) || {
        status: stage,
        count: '0',
        conversion_pct: '0',
        avg_hours_in_stage: '0',
      };

      const count = parseInt(stageData.count, 10);
      const prevCount = index > 0
        ? parseInt((rows.find((r) => r.status === stages[index - 1])?.count || '0'), 10)
        : count;

      const dropOffRate = prevCount > 0
        ? Math.max(0, Math.round(100 - (count / prevCount) * 100))
        : 0;

      return {
        stage,
        count,
        conversion_pct: parseFloat(stageData.conversion_pct) || 0,
        avg_hours_in_stage: parseFloat(stageData.avg_hours_in_stage) || 0,
        avg_days_in_stage: Math.round((parseFloat(stageData.avg_hours_in_stage) || 0) / 24 * 10) / 10,
        drop_off_rate: index > 0 ? dropOffRate : 0,
      };
    });

    res.json({ funnel: funnelData, generated_at: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/analytics/timeline ──────────────────────────────────────────────
// Leads por día en los últimos 30 días, agrupados por source
router.get('/timeline', async (req, res, next) => {
  const pool = getPool(req);
  const days = Math.min(90, Math.max(7, parseInt(req.query.days) || 30));

  try {
    const query = `
      WITH date_series AS (
        SELECT generate_series(
          CURRENT_DATE - INTERVAL '${days} days',
          CURRENT_DATE,
          INTERVAL '1 day'
        )::date AS day
      ),
      daily_counts AS (
        SELECT
          DATE(created_at) AS day,
          source,
          COUNT(*) AS count
        FROM leads
        WHERE created_at >= CURRENT_DATE - INTERVAL '${days} days'
        GROUP BY DATE(created_at), source
      )
      SELECT
        ds.day::text AS date,
        COALESCE(
          json_object_agg(dc.source, dc.count) FILTER (WHERE dc.source IS NOT NULL),
          '{}'::json
        ) AS by_source,
        COALESCE(SUM(dc.count), 0) AS total
      FROM date_series ds
      LEFT JOIN daily_counts dc ON dc.day = ds.day
      GROUP BY ds.day
      ORDER BY ds.day ASC
    `;

    const { rows } = await pool.query(query);

    // Obtener todas las sources únicas para el período
    const sourcesResult = await pool.query(
      `SELECT DISTINCT source FROM leads
       WHERE created_at >= CURRENT_DATE - INTERVAL '${days} days'
       ORDER BY source`
    );

    const sources = sourcesResult.rows.map((r) => r.source);

    res.json({
      timeline: rows.map((r) => ({
        date: r.date,
        total: parseInt(r.total, 10),
        by_source: r.by_source || {},
      })),
      sources,
      days,
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/analytics/channels ──────────────────────────────────────────────
// Métricas por canal de comunicación: sent, opened, replied, conversion_rate
router.get('/channels', async (req, res, next) => {
  const pool = getPool(req);

  try {
    const query = `
      SELECT
        i.channel,
        COUNT(*)                                                           AS sent,
        COUNT(*) FILTER (WHERE i.direction = 'inbound')                   AS opened,
        COUNT(*) FILTER (WHERE i.direction = 'inbound')                   AS replied,
        ROUND(
          100.0 * COUNT(*) FILTER (WHERE l.status = 'closed_won')
          / NULLIF(COUNT(DISTINCT i.lead_id), 0), 2
        )                                                                  AS conversion_rate,
        ROUND(
          100.0 * COUNT(*) FILTER (WHERE i.ai_sentiment = 'positive')
          / NULLIF(COUNT(*), 0), 2
        )                                                                  AS open_rate,
        COUNT(DISTINCT i.lead_id)                                          AS unique_leads
      FROM interactions i
      JOIN leads l ON l.id = i.lead_id
      WHERE i.channel IN ('email', 'whatsapp', 'sms', 'call', 'linkedin')
      GROUP BY i.channel
      ORDER BY sent DESC
    `;

    const { rows } = await pool.query(query);

    res.json({
      channels: rows.map((r) => ({
        channel: r.channel,
        sent: parseInt(r.sent, 10),
        opened: parseInt(r.opened, 10),
        replied: parseInt(r.replied, 10),
        unique_leads: parseInt(r.unique_leads, 10),
        conversion_rate: parseFloat(r.conversion_rate) || 0,
        open_rate: parseFloat(r.open_rate) || 0,
      })),
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/analytics/scores ────────────────────────────────────────────────
// Distribución de scores AI por grade
router.get('/scores', async (req, res, next) => {
  const pool = getPool(req);

  try {
    const query = `
      WITH latest_scores AS (
        SELECT DISTINCT ON (lead_id)
          lead_id, score_value, score_grade, scored_at
        FROM ai_scores
        ORDER BY lead_id, scored_at DESC
      )
      SELECT
        ls.score_grade AS grade,
        COUNT(*)                   AS count,
        ROUND(AVG(ls.score_value), 1)   AS avg_score,
        MIN(ls.score_value)              AS min_score,
        MAX(ls.score_value)              AS max_score
      FROM latest_scores ls
      JOIN leads l ON l.id = ls.lead_id
      GROUP BY ls.score_grade
      ORDER BY ls.score_grade ASC
    `;

    const { rows } = await pool.query(query);

    res.json({
      distribution: rows.map((r) => ({
        grade: r.grade,
        count: parseInt(r.count, 10),
        avg_score: parseFloat(r.avg_score) || 0,
        min_score: parseInt(r.min_score, 10),
        max_score: parseInt(r.max_score, 10),
      })),
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
