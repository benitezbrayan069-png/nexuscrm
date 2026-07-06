'use strict';

// ============================================================
// NexusCRM — AI Engine: Predictive Lead Scoring
// ============================================================
// Scores leads 0–100 using GPT-4o-mini (primary) with
// Claude Haiku as automatic fallback. Supports MOCK_MODE.
// ============================================================

require('dotenv').config();

const { OpenAI }     = require('openai');
const Anthropic      = require('@anthropic-ai/sdk');
const { Pool }       = require('pg');
const chalk          = require('chalk');

// ── PostgreSQL Connection Pool ────────────────────────────────────────────────

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error(chalk.red('[SCORING] Unexpected DB pool error:'), err.message);
});

// ── AI Client Initialization ──────────────────────────────────────────────────

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// ── Grade Thresholds ──────────────────────────────────────────────────────────

const GRADE_MAP = [
  { min: 90, grade: 'A+' },
  { min: 75, grade: 'A'  },
  { min: 60, grade: 'B'  },
  { min: 45, grade: 'C'  },
  { min: 0,  grade: 'F'  },
];

const KNOWN_ENTERPRISES = [
  'Microsoft', 'Google', 'Amazon', 'Meta', 'Apple',
  'Salesforce', 'HubSpot', 'Oracle', 'SAP', 'Workday',
];

const FREE_EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'yahoo.com', 'outlook.com', 'live.com'];

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Converts a numeric score into a letter grade.
 * @param {number} score
 * @returns {string}
 */
function gradeFromScore(score) {
  for (const { min, grade } of GRADE_MAP) {
    if (score >= min) return grade;
  }
  return 'F';
}

/**
 * Checks whether an email address is corporate (non-free provider).
 * @param {string} email
 * @returns {boolean}
 */
function isCorporateEmail(email) {
  if (!email || !email.includes('@')) return false;
  const domain = email.split('@')[1].toLowerCase();
  return !FREE_EMAIL_DOMAINS.includes(domain);
}

// ── DB Query: Lead + Enrichment ───────────────────────────────────────────────

/**
 * Retrieves a lead and its latest enrichment data via JOIN.
 * @param {string|number} leadId
 * @returns {Promise<Object|null>}
 */
async function getLeadWithEnrichment(leadId) {
  const query = `
    SELECT
      l.id,
      l.email,
      l.domain,
      l.company          AS lead_company,
      l.status,
      l.created_at       AS lead_created_at,
      e.first_name,
      e.last_name,
      e.title,
      e.company          AS enriched_company,
      e.phone,
      e.linkedin_url,
      e.confidence_score AS enrichment_confidence,
      e.source           AS enrichment_source
    FROM leads l
    LEFT JOIN enrichment e ON e.lead_id = l.id
    WHERE l.id = $1
    LIMIT 1
  `;
  const { rows } = await pool.query(query, [leadId]);
  return rows[0] ?? null;
}

// ── Prompt Builder ────────────────────────────────────────────────────────────

/**
 * Constructs the system + user prompt pair for the LLM scoring request.
 * @param {Object} leadData
 * @returns {{ systemMessage: string, userMessage: string }}
 */
function buildScoringPrompt(leadData) {
  const systemMessage = `Eres un experto en ventas B2B con 15 años de experiencia. Tu tarea es evaluar leads y asignarles un score de 0-100 basado en su potencial de conversión. Responde SIEMPRE con un JSON válido y estructurado.

El JSON debe tener exactamente los siguientes campos:
{
  "score": <número 0-100>,
  "grade": <"A+" | "A" | "B" | "C" | "F">,
  "buying_intent_signals": [<string>, ...],
  "rationale": <string con justificación breve>,
  "recommended_action": <string con siguiente acción recomendada>,
  "urgency_level": <"high" | "medium" | "low">
}`;

  const userMessage = `Evalúa el siguiente lead para NexusCRM y retorna el JSON de scoring:

${JSON.stringify(leadData, null, 2)}

Criterios de evaluación:
- Cargo/Title: puntúa más alto si es decisor (C-level, VP, Director).
- Email corporativo: mayor confianza que email gratuito.
- Empresa reconocida o con dominio premium: mayor potencial.
- Completitud de datos: más datos = más fiable.
- Responde ÚNICAMENTE con el JSON válido, sin markdown ni explicaciones adicionales.`;

  return { systemMessage, userMessage };
}

// ── Mock Scorer ───────────────────────────────────────────────────────────────

/**
 * Calculates a heuristic score without calling any LLM API.
 * Ideal for dev/CI environments without AI credentials.
 * @param {Object} leadData
 * @returns {Object}
 */
function getMockScore(leadData) {
  let score = 50;
  const signals = [];

  // Email quality
  if (isCorporateEmail(leadData.email)) {
    score += 10;
    signals.push('Corporate email domain detected');
  }

  // Enterprise company
  const company = leadData.enriched_company || leadData.lead_company || '';
  if (KNOWN_ENTERPRISES.some((e) => company.toLowerCase().includes(e.toLowerCase()))) {
    score += 15;
    signals.push('Recognised enterprise organisation');
  }

  // Seniority
  const title = (leadData.title ?? '').toLowerCase();
  if (/senior|director|vp |vice president|chief|ceo|cto|cmo|cro|president/i.test(title)) {
    score += 10;
    signals.push('Senior decision-maker title');
  }

  // LinkedIn present
  if (leadData.linkedin_url) {
    score += 5;
    signals.push('LinkedIn profile available');
  }

  // No company
  if (!company) {
    score -= 10;
    signals.push('Missing company information');
  }

  score = Math.min(100, Math.max(0, score));
  const grade = gradeFromScore(score);

  return {
    score,
    grade,
    buying_intent_signals: signals,
    rationale: `[MOCK] Heuristic scoring based on ${Object.keys(leadData).length} available data points. Company: ${company || 'unknown'}, Title: ${leadData.title || 'unknown'}.`,
    recommended_action:
      score >= 75
        ? 'Initiate direct outreach within 24 hours — high conversion probability.'
        : score >= 60
        ? 'Schedule a discovery call this week.'
        : score >= 45
        ? 'Enroll in nurture sequence and monitor engagement.'
        : 'Low-priority — add to educational drip campaign.',
    urgency_level: score >= 75 ? 'high' : score >= 55 ? 'medium' : 'low',
  };
}

// ── OpenAI Scorer ─────────────────────────────────────────────────────────────

/**
 * Sends the lead data to GPT-4o-mini and parses the JSON score response.
 * @param {{ systemMessage: string, userMessage: string }} prompt
 * @returns {Promise<Object>}
 */
async function scoreWithOpenAI(prompt) {
  console.log(chalk.cyan('[SCORING] Calling GPT-4o-mini for lead scoring…'));

  const completion = await openai.chat.completions.create({
    model:           'gpt-4o-mini',
    response_format: { type: 'json_object' },
    temperature:     0.3,
    max_tokens:      512,
    messages: [
      { role: 'system', content: prompt.systemMessage },
      { role: 'user',   content: prompt.userMessage   },
    ],
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) throw new Error('OpenAI returned an empty response.');

  const parsed = JSON.parse(raw);

  // Validate required fields
  const required = ['score', 'grade', 'buying_intent_signals', 'rationale', 'recommended_action', 'urgency_level'];
  for (const field of required) {
    if (!(field in parsed)) throw new Error(`Missing field in OpenAI response: ${field}`);
  }

  console.log(chalk.green(`[SCORING] GPT-4o-mini scored lead: ${parsed.score}/100 (${parsed.grade})`));
  return { ...parsed, model_used: 'gpt-4o-mini' };
}

// ── Anthropic Fallback Scorer ─────────────────────────────────────────────────

/**
 * Fallback scoring via Claude Haiku when OpenAI is unavailable.
 * @param {{ systemMessage: string, userMessage: string }} prompt
 * @returns {Promise<Object>}
 */
async function scoreWithAnthropic(prompt) {
  console.log(chalk.yellow('[SCORING] Falling back to Claude Haiku for lead scoring…'));

  const message = await anthropic.messages.create({
    model:      'claude-haiku-20240307',
    max_tokens: 512,
    system:     prompt.systemMessage,
    messages:   [{ role: 'user', content: prompt.userMessage }],
  });

  const raw = message.content?.[0]?.text ?? '';
  if (!raw) throw new Error('Anthropic returned an empty response.');

  // Extract JSON even if wrapped in markdown code fences
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Could not extract JSON from Anthropic response.');

  const parsed = JSON.parse(jsonMatch[0]);
  console.log(chalk.green(`[SCORING] Claude Haiku scored lead: ${parsed.score}/100 (${parsed.grade})`));
  return { ...parsed, model_used: 'claude-haiku-20240307' };
}

// ── DB Persistence ────────────────────────────────────────────────────────────

/**
 * Saves the score to `ai_scores` and updates `leads` with priority_score/grade.
 * @param {string|number} leadId
 * @param {Object}        scoreData
 * @param {string}        source    - Which model was used.
 */
async function saveScoreToDB(leadId, scoreData, source) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO ai_scores
         (lead_id, score, grade, buying_intent_signals, rationale,
          recommended_action, urgency_level, model_used, scored_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (lead_id)
       DO UPDATE SET
         score                 = EXCLUDED.score,
         grade                 = EXCLUDED.grade,
         buying_intent_signals = EXCLUDED.buying_intent_signals,
         rationale             = EXCLUDED.rationale,
         recommended_action    = EXCLUDED.recommended_action,
         urgency_level         = EXCLUDED.urgency_level,
         model_used            = EXCLUDED.model_used,
         scored_at             = NOW()`,
      [
        leadId,
        scoreData.score,
        scoreData.grade,
        JSON.stringify(scoreData.buying_intent_signals ?? []),
        scoreData.rationale,
        scoreData.recommended_action,
        scoreData.urgency_level,
        source || scoreData.model_used || 'unknown',
      ]
    );

    await client.query(
      `UPDATE leads
       SET priority_score = $1,
           score_grade    = $2,
           updated_at     = NOW()
       WHERE id = $3`,
      [scoreData.score, scoreData.grade, leadId]
    );

    await client.query('COMMIT');
    console.log(chalk.green(`[SCORING] Score persisted for lead #${leadId}.`));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ── Real-time Event Emission ──────────────────────────────────────────────────

/**
 * Attempts to emit a `score:updated` event via a shared socket.io instance.
 * Silently ignores errors to keep scoring non-blocking.
 * @param {string|number} leadId
 * @param {Object}        scoreData
 */
function emitScoreEvent(leadId, scoreData) {
  try {
    const io = global.__nexus_io__;
    if (io && typeof io.emit === 'function') {
      io.emit('score:updated', { leadId, scoreData, timestamp: new Date().toISOString() });
      console.log(chalk.cyan(`[SCORING] Real-time event emitted for lead #${leadId}`));
    }
  } catch {
    // Socket.io may not be available in standalone mode — that's OK.
  }
}

// ── Core Public API ───────────────────────────────────────────────────────────

/**
 * Scores a single lead. Uses MOCK_MODE → OpenAI → Anthropic cascade.
 *
 * @param {string|number} leadId
 * @returns {Promise<{success: boolean, leadId: string|number, score: Object}>}
 */
async function scoreLead(leadId) {
  console.log(chalk.cyan(`[SCORING] Starting scoring for lead #${leadId}`));

  const leadData = await getLeadWithEnrichment(leadId);
  if (!leadData) {
    console.error(chalk.red(`[SCORING] Lead #${leadId} not found.`));
    return { success: false, leadId, score: null };
  }

  let scoreData;
  let source;

  if (process.env.MOCK_MODE === 'true') {
    console.log(chalk.yellow('[SCORING] MOCK_MODE enabled — using heuristic scorer.'));
    scoreData = getMockScore(leadData);
    source    = 'mock';
  } else {
    const prompt = buildScoringPrompt(leadData);
    try {
      scoreData = await scoreWithOpenAI(prompt);
      source    = 'openai';
    } catch (openaiErr) {
      console.error(chalk.red(`[SCORING] OpenAI failed: ${openaiErr.message}. Trying Anthropic…`));
      try {
        scoreData = await scoreWithAnthropic(prompt);
        source    = 'anthropic';
      } catch (anthropicErr) {
        console.error(chalk.red(`[SCORING] Anthropic also failed: ${anthropicErr.message}. Using mock fallback.`));
        scoreData = getMockScore(leadData);
        source    = 'mock-fallback';
      }
    }
  }

  await saveScoreToDB(leadId, scoreData, source);
  emitScoreEvent(leadId, scoreData);

  console.log(
    chalk.green(`[SCORING] Lead #${leadId} scored: ${scoreData.score}/100 (${scoreData.grade}) via ${source}`)
  );

  return { success: true, leadId, score: scoreData };
}

/**
 * Polls the `ai_queue` table for pending scoring jobs and processes them.
 * @returns {Promise<void>}
 */
async function processScoreQueue() {
  console.log(chalk.cyan('[SCORING] Polling scoring queue…'));

  const { rows: jobs } = await pool.query(`
    SELECT id, lead_id FROM ai_queue
    WHERE job_type = 'score' AND status = 'pending'
    ORDER BY created_at ASC
    LIMIT 10
  `);

  if (jobs.length === 0) {
    console.log(chalk.cyan('[SCORING] Scoring queue is empty.'));
    return;
  }

  console.log(chalk.cyan(`[SCORING] Processing ${jobs.length} scoring job(s)…`));

  for (const job of jobs) {
    try {
      await pool.query(
        "UPDATE ai_queue SET status = 'processing', started_at = NOW() WHERE id = $1",
        [job.id]
      );

      await scoreLead(job.lead_id);

      await pool.query(
        "UPDATE ai_queue SET status = 'completed', finished_at = NOW() WHERE id = $1",
        [job.id]
      );

      console.log(chalk.green(`[SCORING] Job #${job.id} for lead #${job.lead_id} → completed`));
    } catch (err) {
      await pool.query(
        "UPDATE ai_queue SET status = 'failed', error_message = $2, finished_at = NOW() WHERE id = $1",
        [job.id, err.message]
      );
      console.error(chalk.red(`[SCORING] Job #${job.id} for lead #${job.lead_id} → FAILED: ${err.message}`));
    }
  }

  console.log(chalk.green('[SCORING] Scoring batch complete.'));
}

// ── Exports ───────────────────────────────────────────────────────────────────

module.exports = { scoreLead, processScoreQueue };
