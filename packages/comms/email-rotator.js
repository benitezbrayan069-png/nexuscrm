'use strict';

/**
 * @nexuscrm/comms - Email Rotator
 * Multi-provider email delivery with intelligent domain rotation,
 * reputation scoring, daily-send-count management, and campaign batching.
 */

const axios = require('axios');
const { Pool } = require('pg');
const cron = require('node-cron');
const FormData = require('form-data');
require('dotenv/config');
const chalk = require('chalk');

// ─── Database ────────────────────────────────────────────────────────────────
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ─── Config ───────────────────────────────────────────────────────────────────
const MOCK_MODE = process.env.MOCK_MODE === 'true';
const MIN_DELAY_SECONDS = 45;
const MAX_DELAY_SECONDS = 180;
const REPUTATION_THRESHOLD = 70;
const MAX_DAILY = 500;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Async sleep utility.
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Random integer between min and max (inclusive).
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ─── Domain Management ────────────────────────────────────────────────────────

/**
 * Load all active sending domains from the DB, ordered by reputation.
 * @returns {Promise<Array>} Array of domain infrastructure rows
 */
async function loadSendingDomains() {
  const result = await pool.query(
    `SELECT *
     FROM infrastructure
     WHERE key_type = 'smtp'
       AND is_active = true
     ORDER BY reputation_score DESC`
  );

  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    `Loaded ${result.rows.length} active sending domain(s).`
  );
  return result.rows;
}

/**
 * Select the best available sending domain using weighted scoring.
 * Score = (reputation_score × 0.7) + ((remaining_capacity / MAX_DAILY) × 100 × 0.3)
 * @param {Array} domains - Array of domain rows
 * @returns {Object|null} Best domain row or null if none available
 */
function selectBestDomain(domains) {
  const eligible = domains
    .filter((d) => d.daily_send_count < MAX_DAILY)
    .map((d) => ({
      ...d,
      weighted_score:
        d.reputation_score * 0.7 +
        ((MAX_DAILY - d.daily_send_count) / MAX_DAILY) * 100 * 0.3,
    }))
    .sort((a, b) => b.weighted_score - a.weighted_score);

  if (eligible.length === 0) {
    console.warn(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.yellow('[WARN]'),
      'No eligible sending domains available (all at daily limit).'
    );
    return null;
  }

  const best = eligible[0];
  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    `Selected domain: ${best.domain_value || best.key_value} (score=${best.weighted_score.toFixed(2)}, rep=${best.reputation_score}, sent=${best.daily_send_count})`
  );
  return best;
}

// ─── Provider Senders ─────────────────────────────────────────────────────────

/**
 * Send an email via Resend.
 * @param {string} to
 * @param {string} subject
 * @param {string} html
 * @param {string} text
 * @param {string} fromDomain
 * @returns {Promise<{provider: string, messageId: string}>}
 */
async function sendViaResend(to, subject, html, text, fromDomain) {
  const response = await axios.post(
    'https://api.resend.com/emails',
    {
      from: `NexusCRM <no-reply@${fromDomain}>`,
      to: [to],
      subject,
      html,
      text,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const messageId = response.data?.id || `resend_${Date.now()}`;
  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.green('[RESEND]'),
    `Sent to ${to} — messageId=${messageId}`
  );
  return { provider: 'resend', messageId };
}

/**
 * Send an email via Mailgun.
 * @param {string} to
 * @param {string} subject
 * @param {string} html
 * @param {string} text
 * @param {string} fromDomain
 * @returns {Promise<{provider: string, messageId: string}>}
 */
async function sendViaMailgun(to, subject, html, text, fromDomain) {
  const mailgunDomain = process.env.MAILGUN_DOMAIN || fromDomain;
  const form = new FormData();
  form.append('from', `NexusCRM <no-reply@${fromDomain}>`);
  form.append('to', to);
  form.append('subject', subject);
  form.append('html', html);
  form.append('text', text);

  const response = await axios.post(
    `https://api.mailgun.net/v3/${mailgunDomain}/messages`,
    form,
    {
      auth: {
        username: 'api',
        password: process.env.MAILGUN_API_KEY,
      },
      headers: form.getHeaders(),
    }
  );

  const messageId = response.data?.id || `mailgun_${Date.now()}`;
  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.green('[MAILGUN]'),
    `Sent to ${to} — messageId=${messageId}`
  );
  return { provider: 'mailgun', messageId };
}

// ─── Domain Stats Update ──────────────────────────────────────────────────────

/**
 * Increment the daily send count for a domain after a successful send.
 * @param {number|string} domainId
 * @param {boolean}       success
 */
async function updateDomainStats(domainId, success) {
  if (!success) return;
  await pool.query(
    `UPDATE infrastructure
     SET daily_send_count = daily_send_count + 1,
         last_used_at = NOW()
     WHERE id = $1`,
    [domainId]
  );
}

// ─── Core Send ────────────────────────────────────────────────────────────────

/**
 * Send a single email with automatic provider failover and domain rotation.
 * @param {string} to
 * @param {string} subject
 * @param {string} html
 * @param {string} [text]
 * @param {Object} [options]
 * @param {boolean} [options.cool_down] - Force a random delay before sending
 * @returns {Promise<{success: boolean, provider: string, messageId: string, domainUsed: string}>}
 */
async function sendEmail(to, subject, html, text = '', options = {}) {
  const domains = await loadSendingDomains();

  if (MOCK_MODE) {
    const messageId = `mock_${Date.now()}`;
    console.log(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.magenta('[MOCK]'),
      `→ ${to} | subject="${subject}"`
    );
    return { success: true, provider: 'mock', messageId, domainUsed: 'mock.example.com' };
  }

  const domain = selectBestDomain(domains);
  if (!domain) {
    throw new Error('EMAIL-ROTATOR: No available sending domains. All are at daily limit or inactive.');
  }

  const domainValue = domain.domain_value || domain.key_value;

  // Apply cool-down delay if requested or if domain has a cool_down flag
  if (options.cool_down || domain.cool_down) {
    const delayMs = randInt(MIN_DELAY_SECONDS * 1000, MAX_DELAY_SECONDS * 1000);
    console.log(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.yellow('[COOLDOWN]'),
      `Waiting ${(delayMs / 1000).toFixed(1)}s before sending...`
    );
    await sleep(delayMs);
  }

  let result;
  let success = false;

  // Primary: Resend
  try {
    result = await sendViaResend(to, subject, html, text, domainValue);
    success = true;
  } catch (resendErr) {
    console.warn(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.yellow('[RESEND FAIL]'),
      resendErr.response?.data?.message || resendErr.message,
      '— falling back to Mailgun...'
    );

    // Fallback: Mailgun
    try {
      result = await sendViaMailgun(to, subject, html, text, domainValue);
      success = true;
    } catch (mailgunErr) {
      console.error(
        chalk.cyan('[EMAIL-ROTATOR]'),
        chalk.red('[MAILGUN FAIL]'),
        mailgunErr.response?.data?.message || mailgunErr.message
      );
      throw new Error(
        `EMAIL-ROTATOR: Both providers failed. Resend: ${resendErr.message} | Mailgun: ${mailgunErr.message}`
      );
    }
  }

  // Update domain stats
  await updateDomainStats(domain.id, success);

  // Log to email_logs table
  try {
    await pool.query(
      `INSERT INTO email_logs
         (recipient, subject, domain_used, provider, message_id, status, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [to, subject, domainValue, result.provider, result.messageId, 'sent']
    );
  } catch (logErr) {
    console.warn(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.yellow('[WARN]'),
      'Could not write to email_logs:',
      logErr.message
    );
  }

  return {
    success: true,
    provider: result.provider,
    messageId: result.messageId,
    domainUsed: domainValue,
  };
}

// ─── Bounce Tracking ──────────────────────────────────────────────────────────

/**
 * Record a bounce event and penalise the sending domain's reputation.
 * @param {string} emailId    - message_id from email_logs
 * @param {'hard'|'soft'} bounceType
 */
async function trackBounce(emailId, bounceType) {
  const logResult = await pool.query(
    'SELECT * FROM email_logs WHERE message_id = $1 LIMIT 1',
    [emailId]
  );

  if (logResult.rows.length === 0) {
    console.warn(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.yellow('[BOUNCE]'),
      `No email_log found for messageId=${emailId}`
    );
    return;
  }

  const emailLog = logResult.rows[0];
  const penalty = bounceType === 'hard' ? 10 : 3;
  const severity = bounceType === 'hard' ? chalk.red : chalk.yellow;

  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    severity(`[BOUNCE ${bounceType.toUpperCase()}]`),
    `messageId=${emailId} domain=${emailLog.domain_used} penalty=-${penalty}`
  );

  // Find the domain record
  const domainResult = await pool.query(
    `SELECT * FROM infrastructure WHERE key_type='smtp' AND (domain_value = $1 OR key_value = $1) LIMIT 1`,
    [emailLog.domain_used]
  );

  if (domainResult.rows.length === 0) return;

  const domainRecord = domainResult.rows[0];
  const newScore = Math.max(0, (domainRecord.reputation_score || 100) - penalty);

  await pool.query(
    'UPDATE infrastructure SET reputation_score = $1, updated_at = NOW() WHERE id = $2',
    [newScore, domainRecord.id]
  );

  // Deactivate domain if below threshold
  if (newScore < REPUTATION_THRESHOLD) {
    await pool.query(
      'UPDATE infrastructure SET is_active = false, updated_at = NOW() WHERE id = $1',
      [domainRecord.id]
    );
    console.error(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.red('[DOMAIN DEACTIVATED]'),
      `${emailLog.domain_used} reputation=${newScore} is below threshold=${REPUTATION_THRESHOLD}`
    );
  }

  // Update the log entry
  await pool.query(
    `UPDATE email_logs SET status = $1 WHERE message_id = $2`,
    [`bounce_${bounceType}`, emailId]
  );
}

// ─── Daily Reset ──────────────────────────────────────────────────────────────

/**
 * Reset daily send counts for all SMTP infrastructure records.
 */
async function resetDailyCounts() {
  await pool.query(
    `UPDATE infrastructure
     SET daily_send_count = 0,
         updated_at = NOW()
     WHERE key_type = 'smtp'`
  );
  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.green('[RESET]'),
    'Daily send counts reset to 0 for all SMTP domains.'
  );
}

// Schedule daily reset at midnight
cron.schedule('0 0 * * *', resetDailyCounts, {
  scheduled: true,
  timezone: process.env.CRON_TIMEZONE || 'America/Mexico_City',
});

console.log(
  chalk.cyan('[EMAIL-ROTATOR]'),
  chalk.green('[CRON]'),
  'Daily send-count reset scheduled at midnight.'
);

// ─── Campaign Batching ────────────────────────────────────────────────────────

/**
 * Personalise an email template with lead-specific data.
 * Replaces {{firstName}}, {{lastName}}, {{company}}, {{email}}, {{phone}}.
 * @param {string} template - HTML or plain-text template string
 * @param {Object} lead     - Lead data object
 * @returns {string} Personalised content
 */
function personalizeTemplate(template, lead) {
  return template
    .replace(/\{\{firstName\}\}/g, lead.first_name || lead.firstName || 'there')
    .replace(/\{\{lastName\}\}/g, lead.last_name || lead.lastName || '')
    .replace(/\{\{company\}\}/g, lead.company || lead.company_name || 'your company')
    .replace(/\{\{email\}\}/g, lead.email || '')
    .replace(/\{\{phone\}\}/g, lead.phone || '')
    .replace(/\{\{fullName\}\}/g, `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'there');
}

/**
 * Send a campaign email batch to a list of leads with smart throttling.
 * @param {Array}  leads    - Array of lead objects with email addresses
 * @param {Object} template - {subject: string, html: string, text: string}
 * @param {Object} [options]
 * @param {number} [options.batchSize=10]         - Leads per batch
 * @param {boolean} [options.cool_down=false]      - Force delay between emails
 * @returns {Promise<{sent: number, failed: number, results: Array}>}
 */
async function sendCampaignBatch(leads, template, options = {}) {
  const batchSize = options.batchSize || 10;
  const results = [];
  let sent = 0;
  let failed = 0;

  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.green('[CAMPAIGN START]'),
    `Sending to ${leads.length} leads in batches of ${batchSize}`
  );

  for (let i = 0; i < leads.length; i += batchSize) {
    const batch = leads.slice(i, i + batchSize);
    const batchIndex = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(leads.length / batchSize);

    console.log(
      chalk.cyan('[EMAIL-ROTATOR]'),
      `Processing batch ${batchIndex}/${totalBatches} (${batch.length} leads)`
    );

    for (let j = 0; j < batch.length; j++) {
      const lead = batch[j];
      const recipientEmail = lead.email;

      if (!recipientEmail) {
        console.warn(
          chalk.cyan('[EMAIL-ROTATOR]'),
          chalk.yellow('[SKIP]'),
          `Lead ${lead.id || j} has no email address.`
        );
        results.push({ leadId: lead.id, status: 'skipped', reason: 'no_email' });
        failed++;
        continue;
      }

      const personalizedHtml = personalizeTemplate(template.html || '', lead);
      const personalizedText = personalizeTemplate(template.text || '', lead);
      const personalizedSubject = personalizeTemplate(template.subject || '', lead);

      try {
        const result = await sendEmail(
          recipientEmail,
          personalizedSubject,
          personalizedHtml,
          personalizedText,
          { cool_down: options.cool_down || false }
        );

        results.push({
          leadId: lead.id,
          email: recipientEmail,
          status: 'sent',
          ...result,
        });
        sent++;

        // Intra-batch delay: 1–3 seconds between emails
        if (j < batch.length - 1) {
          const intraDelay = randInt(1000, 3000);
          await sleep(intraDelay);
        }
      } catch (err) {
        console.error(
          chalk.cyan('[EMAIL-ROTATOR]'),
          chalk.red('[FAILED]'),
          `Could not send to ${recipientEmail}:`,
          err.message
        );
        results.push({
          leadId: lead.id,
          email: recipientEmail,
          status: 'failed',
          error: err.message,
        });
        failed++;
      }
    }

    // Inter-batch delay: 5–10 seconds between batches
    if (i + batchSize < leads.length) {
      const interDelay = randInt(5000, 10000);
      console.log(
        chalk.cyan('[EMAIL-ROTATOR]'),
        chalk.yellow(`[THROTTLE]`),
        `Waiting ${(interDelay / 1000).toFixed(1)}s before next batch...`
      );
      await sleep(interDelay);
    }

    console.log(
      chalk.cyan('[EMAIL-ROTATOR]'),
      chalk.green(`[BATCH ${batchIndex}/${totalBatches} DONE]`),
      `Cumulative: sent=${sent} failed=${failed}`
    );
  }

  const summary = { sent, failed, total: leads.length, results };

  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.green('[CAMPAIGN COMPLETE]'),
    `sent=${sent} failed=${failed} total=${leads.length}`
  );

  return summary;
}

// ─── Domain Stats ─────────────────────────────────────────────────────────────

/**
 * Retrieve current stats for all SMTP sending domains.
 * @returns {Promise<Array>}
 */
async function getDomainStats() {
  const result = await pool.query(
    `SELECT
       id,
       domain_value AS domain,
       daily_send_count,
       reputation_score,
       is_active,
       last_used_at
     FROM infrastructure
     WHERE key_type = 'smtp'
     ORDER BY reputation_score DESC`
  );

  console.log(
    chalk.cyan('[EMAIL-ROTATOR]'),
    chalk.cyan('[STATS]'),
    `Retrieved stats for ${result.rows.length} SMTP domain(s).`
  );

  return result.rows;
}

// ─── Exports ──────────────────────────────────────────────────────────────────
module.exports = {
  sendEmail,
  sendCampaignBatch,
  trackBounce,
  getDomainStats,
};
