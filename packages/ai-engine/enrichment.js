'use strict';

// ============================================================
// NexusCRM — AI Engine: Waterfall Enrichment
// ============================================================
// Enriches leads via Apollo → Hunter fallback cascade.
// Supports MOCK_MODE for local development without API keys.
// ============================================================

require('dotenv').config();

const axios = require('axios');
const { Pool } = require('pg');
const chalk = require('chalk');

// ── PostgreSQL Connection Pool ────────────────────────────────────────────────

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error(chalk.red('[ENRICHMENT] Unexpected DB pool error:'), err.message);
});

// ── Configuration Constants ───────────────────────────────────────────────────

const APOLLO_API_URL  = 'https://api.apollo.io/v1/people/match';
const HUNTER_API_URL  = 'https://api.hunter.io/v2';
const MAX_RETRIES     = 3;
const RETRY_BASE_DELAY = 1_000; // ms

// ── Utility: sleep ────────────────────────────────────────────────────────────

/**
 * Pauses execution for a given number of milliseconds.
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Utility: Exponential Backoff ──────────────────────────────────────────────

/**
 * Retries an async function with exponential backoff on failure.
 * @param {Function} fn         - Async function to retry.
 * @param {number}   retries    - Max number of attempts.
 * @param {number}   delay      - Base delay in ms (doubles each attempt).
 * @returns {Promise<any>}
 */
async function retryWithBackoff(fn, retries = MAX_RETRIES, delay = RETRY_BASE_DELAY) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        const waitMs = delay * 2 ** (attempt - 1);
        console.log(
          chalk.yellow(`[ENRICHMENT] Attempt ${attempt}/${retries} failed. Retrying in ${waitMs}ms… (${err.message})`)
        );
        await sleep(waitMs);
      }
    }
  }
  throw lastError;
}

// ── Mock Enrichment ───────────────────────────────────────────────────────────

const MOCK_FIRST_NAMES = ['Alejandro', 'María', 'Carlos', 'Valentina', 'Rodrigo', 'Camila', 'Diego', 'Lucía'];
const MOCK_LAST_NAMES  = ['García', 'Martínez', 'López', 'Hernández', 'Rodríguez', 'Pérez', 'Sánchez', 'Torres'];
const MOCK_TITLES      = [
  'VP of Sales', 'Director of Marketing', 'Chief Revenue Officer',
  'Head of Business Development', 'Senior Account Executive', 'CEO', 'CMO',
];

/**
 * Generates realistic-looking fake enrichment data for dev/test environments.
 * @param {string} email
 * @param {string} domain
 * @returns {Object}
 */
function getMockEnrichmentData(email, domain) {
  const firstName     = MOCK_FIRST_NAMES[Math.floor(Math.random() * MOCK_FIRST_NAMES.length)];
  const lastName      = MOCK_LAST_NAMES[Math.floor(Math.random() * MOCK_LAST_NAMES.length)];
  const title         = MOCK_TITLES[Math.floor(Math.random() * MOCK_TITLES.length)];
  const company       = domain ? domain.split('.')[0].toUpperCase() + ' Corp' : 'Acme Inc.';
  const phone         = `+1-${Math.floor(200 + Math.random() * 800)}-${Math.floor(100 + Math.random() * 900)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const slug          = `${firstName.toLowerCase()}-${lastName.toLowerCase()}`;
  const linkedinUrl   = `https://www.linkedin.com/in/${slug}-${Math.floor(Math.random() * 999)}`;
  const confidence_score = parseFloat((0.70 + Math.random() * 0.25).toFixed(2));

  return {
    firstName,
    lastName,
    title,
    company,
    phone,
    linkedinUrl,
    confidence_score,
    source: 'mock',
  };
}

// ── Apollo.io Enrichment ──────────────────────────────────────────────────────

/**
 * Attempts to enrich a lead using the Apollo.io People Match API.
 * @param {string} email
 * @param {string} domain
 * @returns {Promise<Object|null>}
 */
async function enrichWithApollo(email, domain) {
  try {
    const response = await retryWithBackoff(async () =>
      axios.post(
        APOLLO_API_URL,
        { api_key: process.env.APOLLO_API_KEY, email, domain },
        { timeout: 10_000, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const person = response.data?.person;
    if (!person) {
      console.log(chalk.yellow('[ENRICHMENT] Apollo returned no person record.'));
      return null;
    }

    return {
      firstName:        person.first_name        ?? null,
      lastName:         person.last_name         ?? null,
      title:            person.title             ?? null,
      company:          person.organization_name ?? null,
      phone:            person.phone_numbers?.[0]?.sanitized_number ?? null,
      linkedinUrl:      person.linkedin_url      ?? null,
      confidence_score: person.email_status === 'verified' ? 0.92 : 0.72,
      source:           'apollo',
    };
  } catch (err) {
    console.error(chalk.red('[ENRICHMENT] Apollo enrichment failed:'), err.message);
    return null;
  }
}

// ── Hunter.io Enrichment ──────────────────────────────────────────────────────

/**
 * Attempts to enrich a lead using the Hunter.io Email Finder / Verifier APIs.
 * @param {string} email
 * @param {string} domain
 * @returns {Promise<Object|null>}
 */
async function enrichWithHunter(email, domain) {
  try {
    let confidence_score = 0.65;
    let firstName = null, lastName = null, title = null, company = null;

    // Email Finder — discover contact from domain
    if (domain) {
      const finderRes = await retryWithBackoff(async () =>
        axios.get(`${HUNTER_API_URL}/email-finder`, {
          params: { api_key: process.env.HUNTER_API_KEY, domain, company: domain.split('.')[0] },
          timeout: 10_000,
        })
      );
      const data = finderRes.data?.data;
      if (data) {
        firstName = data.first_name ?? null;
        lastName  = data.last_name  ?? null;
        company   = data.organization ?? null;
        confidence_score = data.score ? data.score / 100 : confidence_score;
      }
    }

    // Email Verifier — boost confidence when we already have an email
    if (email) {
      try {
        const verifierRes = await retryWithBackoff(async () =>
          axios.get(`${HUNTER_API_URL}/email-verifier`, {
            params: { api_key: process.env.HUNTER_API_KEY, email },
            timeout: 10_000,
          })
        );
        const result = verifierRes.data?.data?.result;
        if (result === 'deliverable') confidence_score = Math.min(confidence_score + 0.15, 1.0);
        if (result === 'undeliverable') confidence_score = Math.max(confidence_score - 0.25, 0.0);
      } catch {
        // Verification is optional — silent skip
      }
    }

    return {
      firstName,
      lastName,
      title,
      company,
      confidence_score: parseFloat(confidence_score.toFixed(2)),
      source: 'hunter',
    };
  } catch (err) {
    console.error(chalk.red('[ENRICHMENT] Hunter enrichment failed:'), err.message);
    return null;
  }
}

// ── Result Combiner ───────────────────────────────────────────────────────────

/**
 * Merges Apollo and Hunter results, preferring the higher-quality field
 * from each source and computing an averaged confidence score.
 * @param {Object|null} apolloData
 * @param {Object|null} hunterData
 * @returns {Object}
 */
function combineResults(apolloData, hunterData) {
  const pick = (a, b) => a ?? b ?? null;

  const sources = [apolloData, hunterData].filter(Boolean);
  const avgConfidence = sources.length
    ? parseFloat(
        (sources.reduce((sum, s) => sum + (s.confidence_score ?? 0), 0) / sources.length).toFixed(2)
      )
    : 0;

  return {
    firstName:        pick(apolloData?.firstName,  hunterData?.firstName),
    lastName:         pick(apolloData?.lastName,   hunterData?.lastName),
    title:            pick(apolloData?.title,      hunterData?.title),
    company:          pick(apolloData?.company,    hunterData?.company),
    phone:            pick(apolloData?.phone,      null),
    linkedinUrl:      pick(apolloData?.linkedinUrl, null),
    confidence_score: avgConfidence,
    source:           sources.map((s) => s.source).join('+') || 'unknown',
  };
}

// ── Database Helpers ──────────────────────────────────────────────────────────

/**
 * Persists enrichment results into the `enrichment` table.
 * @param {string|number} leadId
 * @param {Object}        enrichmentData
 */
async function saveEnrichmentToDB(leadId, enrichmentData) {
  const query = `
    INSERT INTO enrichment
      (lead_id, source, raw_data, confidence_score,
       first_name, last_name, title, company, phone, linkedin_url, enriched_at)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
    ON CONFLICT (lead_id)
    DO UPDATE SET
      source           = EXCLUDED.source,
      raw_data         = EXCLUDED.raw_data,
      confidence_score = EXCLUDED.confidence_score,
      first_name       = EXCLUDED.first_name,
      last_name        = EXCLUDED.last_name,
      title            = EXCLUDED.title,
      company          = EXCLUDED.company,
      phone            = EXCLUDED.phone,
      linkedin_url     = EXCLUDED.linkedin_url,
      enriched_at      = NOW()
  `;

  await pool.query(query, [
    leadId,
    enrichmentData.source,
    JSON.stringify(enrichmentData),
    enrichmentData.confidence_score,
    enrichmentData.firstName,
    enrichmentData.lastName,
    enrichmentData.title,
    enrichmentData.company,
    enrichmentData.phone   ?? null,
    enrichmentData.linkedinUrl ?? null,
  ]);
}

/**
 * Inserts a scoring job into the `ai_queue` table.
 * @param {string|number} leadId
 */
async function enqueueScoring(leadId) {
  const query = `
    INSERT INTO ai_queue (lead_id, job_type, status, created_at)
    VALUES ($1, 'score', 'pending', NOW())
    ON CONFLICT DO NOTHING
  `;
  await pool.query(query, [leadId]);
}

// ── Core Public API ───────────────────────────────────────────────────────────

/**
 * Enriches a single lead by ID using the waterfall strategy:
 *   Apollo → Hunter (fallback) → Mock (dev only)
 *
 * @param {string|number} leadId
 * @returns {Promise<{success: boolean, data: Object, leadId: string|number}>}
 */
async function enrichLead(leadId) {
  console.log(chalk.cyan(`[ENRICHMENT] Starting enrichment for lead #${leadId}`));

  // Load lead from DB
  const leadRes = await pool.query(
    'SELECT email, domain FROM leads WHERE id = $1 LIMIT 1',
    [leadId]
  );

  if (leadRes.rowCount === 0) {
    console.error(chalk.red(`[ENRICHMENT] Lead #${leadId} not found in database.`));
    return { success: false, data: null, leadId };
  }

  const { email, domain } = leadRes.rows[0];
  let enrichmentData;

  if (process.env.MOCK_MODE === 'true') {
    console.log(chalk.yellow('[ENRICHMENT] MOCK_MODE enabled — using synthetic data.'));
    enrichmentData = getMockEnrichmentData(email, domain);
  } else {
    // ── Waterfall: Apollo first ──
    let apolloData = await enrichWithApollo(email, domain);
    let hunterData = null;

    if (!apolloData || apolloData.confidence_score < 0.6) {
      console.log(chalk.yellow('[ENRICHMENT] Apollo insufficient — falling back to Hunter.io'));
      hunterData = await enrichWithHunter(email, domain);
    }

    enrichmentData = combineResults(apolloData, hunterData);
  }

  // Persist
  await saveEnrichmentToDB(leadId, enrichmentData);
  console.log(
    chalk.green(`[ENRICHMENT] Lead #${leadId} enriched. Source: ${enrichmentData.source}, Confidence: ${enrichmentData.confidence_score}`)
  );

  // Queue scoring
  await enqueueScoring(leadId);
  console.log(chalk.cyan(`[ENRICHMENT] Scoring job queued for lead #${leadId}`));

  return { success: true, data: enrichmentData, leadId };
}

/**
 * Polls the `ai_queue` table for pending enrichment jobs and processes them.
 * @returns {Promise<void>}
 */
async function processEnrichmentQueue() {
  console.log(chalk.cyan('[ENRICHMENT] Polling enrichment queue…'));

  const { rows: jobs } = await pool.query(`
    SELECT id, lead_id FROM ai_queue
    WHERE job_type = 'enrich' AND status = 'pending'
    ORDER BY created_at ASC
    LIMIT 10
  `);

  if (jobs.length === 0) {
    console.log(chalk.cyan('[ENRICHMENT] Queue is empty — nothing to process.'));
    return;
  }

  console.log(chalk.cyan(`[ENRICHMENT] Processing ${jobs.length} job(s) from queue…`));

  for (const job of jobs) {
    try {
      await pool.query(
        "UPDATE ai_queue SET status = 'processing', started_at = NOW() WHERE id = $1",
        [job.id]
      );

      await enrichLead(job.lead_id);

      await pool.query(
        "UPDATE ai_queue SET status = 'completed', finished_at = NOW() WHERE id = $1",
        [job.id]
      );

      console.log(chalk.green(`[ENRICHMENT] Job #${job.id} for lead #${job.lead_id} → completed`));
    } catch (err) {
      await pool.query(
        "UPDATE ai_queue SET status = 'failed', error_message = $2, finished_at = NOW() WHERE id = $1",
        [job.id, err.message]
      );
      console.error(chalk.red(`[ENRICHMENT] Job #${job.id} for lead #${job.lead_id} → FAILED: ${err.message}`));
    }
  }

  console.log(chalk.green('[ENRICHMENT] Queue batch complete.'));
}

// ── Exports ───────────────────────────────────────────────────────────────────

module.exports = { enrichLead, processEnrichmentQueue };
