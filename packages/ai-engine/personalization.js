'use strict';

// ============================================================
// NexusCRM — AI Engine: Hyper-Personalization
// ============================================================
// Generates ultra-personalized sales messages (email + WhatsApp)
// per lead using GPT-4o-mini, with tone driven by score grade.
// ============================================================

require('dotenv').config();

const { OpenAI } = require('openai');
const { Pool }   = require('pg');
const chalk      = require('chalk');

// ── PostgreSQL Connection Pool ────────────────────────────────────────────────

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error(chalk.red('[PERSONALIZATION] Unexpected DB pool error:'), err.message);
});

// ── OpenAI Client ─────────────────────────────────────────────────────────────

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// ── Tone Map by Score Grade ───────────────────────────────────────────────────

const TONE_BY_GRADE = {
  'A+': 'urgente y exclusivo',
  'A' : 'entusiasta y directo',
  'B' : 'consultivo y profesional',
  'C' : 'educativo y paciente',
  'F' : 'informativo',
};

// ── DB Query: Full Lead Data ──────────────────────────────────────────────────

/**
 * Loads a lead's full profile: base data + enrichment + most recent AI score.
 * @param {string|number} leadId
 * @returns {Promise<Object|null>}
 */
async function getLeadFullData(leadId) {
  const query = `
    SELECT
      l.id,
      l.email,
      l.domain,
      l.status,
      l.created_at         AS lead_created_at,
      e.first_name,
      e.last_name,
      e.title,
      e.company,
      e.phone,
      e.linkedin_url,
      e.confidence_score   AS enrichment_confidence,
      s.score              AS ai_score,
      s.grade              AS score_grade,
      s.buying_intent_signals,
      s.rationale,
      s.recommended_action,
      s.urgency_level
    FROM leads l
    LEFT JOIN enrichment e ON e.lead_id = l.id
    LEFT JOIN LATERAL (
      SELECT score, grade, buying_intent_signals, rationale, recommended_action, urgency_level
      FROM ai_scores
      WHERE lead_id = l.id
      ORDER BY scored_at DESC
      LIMIT 1
    ) s ON TRUE
    WHERE l.id = $1
    LIMIT 1
  `;

  const { rows } = await pool.query(query, [leadId]);
  return rows[0] ?? null;
}

// ── Prompt Builder ────────────────────────────────────────────────────────────

/**
 * Constructs the GPT-4o-mini prompt for hyper-personalized copy generation.
 * @param {Object} leadData
 * @param {string} tone     - Tone descriptor from TONE_BY_GRADE.
 * @returns {{ systemMessage: string, userMessage: string }}
 */
function buildPersonalizationPrompt(leadData, tone) {
  const systemMessage = `Eres un experto en copywriting de ventas B2B. Genera mensajes de venta HIPERPERSONALIZADOS que conviertan. Usa el tono indicado. Responde SIEMPRE con JSON válido sin markdown.

El JSON debe tener exactamente:
{
  "channel": "email",
  "subject": "<asunto del email>",
  "greeting": "<saludo personalizado>",
  "opening_hook": "<primera oración que capture la atención>",
  "value_proposition": "<propuesta de valor específica para su industria/rol>",
  "social_proof": "<prueba social o caso de uso relevante>",
  "pain_point_addressed": "<problema específico que resuelve NexusCRM para ellos>",
  "cta": "<llamada a la acción clara y específica>",
  "ps_line": "<línea P.D. que refuerce urgencia o beneficio>",
  "whatsapp_version": "<versión corta para WhatsApp máximo 160 caracteres>",
  "tone": "<tono utilizado>"
}`;

  const name    = leadData.first_name ?? leadData.email?.split('@')[0] ?? 'there';
  const company = leadData.company ?? leadData.domain ?? 'tu empresa';
  const role    = leadData.title ?? 'profesional';

  const userMessage = `Genera copy de ventas hiperpersonalizado para este lead de NexusCRM.

DATOS DEL LEAD:
${JSON.stringify(leadData, null, 2)}

INSTRUCCIONES:
- Tono requerido: ${tone}
- Dirígete por nombre: ${name}
- Referencia su empresa: ${company}
- Menciona su rol: ${role}
- Score del lead: ${leadData.ai_score ?? 'N/A'} (${leadData.score_grade ?? 'N/A'})
- Urgency: ${leadData.urgency_level ?? 'medium'}

NexusCRM es un CRM inteligente con IA integrada para enriquecimiento de leads, scoring predictivo y personalización automática.
El whatsapp_version debe tener MÁXIMO 160 caracteres.
Responde ÚNICAMENTE con el JSON válido.`;

  return { systemMessage, userMessage };
}

// ── Mock Personalization ──────────────────────────────────────────────────────

const CTA_BY_URGENCY = {
  high:   '¿Tienes 15 minutos esta semana para una demo rápida?',
  medium: '¿Podemos agendar una llamada de descubrimiento esta semana?',
  low:    '¿Te gustaría recibir un caso de éxito de tu industria?',
};

/**
 * Generates template-based personalization without LLM calls.
 * Used in MOCK_MODE or as ultimate fallback.
 * @param {Object} leadData
 * @param {string} tone
 * @returns {Object}
 */
function getMockPersonalization(leadData, tone) {
  const name       = leadData.first_name ?? leadData.email?.split('@')[0] ?? 'there';
  const company    = leadData.company ?? leadData.domain ?? 'tu empresa';
  const role       = leadData.title ?? 'su equipo';
  const urgency    = leadData.urgency_level ?? 'medium';
  const grade      = leadData.score_grade ?? 'B';
  const score      = leadData.ai_score ?? 60;
  const cta        = CTA_BY_URGENCY[urgency] ?? CTA_BY_URGENCY.medium;

  const subject =
    grade === 'A+' ? `${name}, tu empresa está perdiendo revenue — te lo mostramos en 15 min` :
    grade === 'A'  ? `${name}, vimos que ${company} está escalando — NexusCRM puede ayudar` :
    grade === 'B'  ? `Cómo ${company} podría cerrar 30% más deals con IA` :
                     `Recursos gratuitos de CRM para equipos como el de ${company}`;

  const openingHook =
    grade === 'A+' ? `Los equipos de ventas de tu tamaño en ${company} pierden en promedio $42K al mes por leads mal priorizados.` :
    grade === 'A'  ? `Vi que ${company} está en una etapa de crecimiento — es exactamente cuando la gestión de pipeline se vuelve crítica.` :
    grade === 'B'  ? `${role} como tú en empresas similares a ${company} están usando IA para triplicar su hit rate.` :
                     `Hola ${name}, sé que el tiempo de ${role} es valioso — por eso voy directo al grano.`;

  const whatsappVersion =
    `Hola ${name}! 👋 Te contacto de NexusCRM — IA para ventas B2B. ${cta}`.slice(0, 160);

  return {
    channel:              'email',
    subject,
    greeting:             `Hola ${name},`,
    opening_hook:         openingHook,
    value_proposition:    `NexusCRM enriquece, puntúa y personaliza cada lead automáticamente para que ${company} cierre más negocios con menos esfuerzo manual.`,
    social_proof:         'Empresas como TechCorp y ScaleUp aumentaron su tasa de cierre un 40% en los primeros 90 días.',
    pain_point_addressed: `${role} pasan demasiado tiempo en tareas manuales de CRM que la IA puede automatizar en segundos.`,
    cta,
    ps_line:              `P.D. — Si no es el momento correcto, dímelo y te envío el caso de éxito de ${company.split(' ')[0] ?? 'tu industria'}.`,
    whatsapp_version:     whatsappVersion,
    tone,
  };
}

// ── DB Persistence ────────────────────────────────────────────────────────────

/**
 * Upserts a personalization record into `ai_personalizations`.
 * @param {string|number} leadId
 * @param {Object}        personalizationData
 */
async function savePersonalizationToDB(leadId, personalizationData) {
  const query = `
    INSERT INTO ai_personalizations
      (lead_id, channel, subject, greeting, opening_hook, value_proposition,
       social_proof, pain_point_addressed, cta, ps_line, whatsapp_version,
       tone, generated_at)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
    ON CONFLICT (lead_id)
    DO UPDATE SET
      channel              = EXCLUDED.channel,
      subject              = EXCLUDED.subject,
      greeting             = EXCLUDED.greeting,
      opening_hook         = EXCLUDED.opening_hook,
      value_proposition    = EXCLUDED.value_proposition,
      social_proof         = EXCLUDED.social_proof,
      pain_point_addressed = EXCLUDED.pain_point_addressed,
      cta                  = EXCLUDED.cta,
      ps_line              = EXCLUDED.ps_line,
      whatsapp_version     = EXCLUDED.whatsapp_version,
      tone                 = EXCLUDED.tone,
      generated_at         = NOW()
  `;

  await pool.query(query, [
    leadId,
    personalizationData.channel,
    personalizationData.subject,
    personalizationData.greeting,
    personalizationData.opening_hook,
    personalizationData.value_proposition,
    personalizationData.social_proof,
    personalizationData.pain_point_addressed,
    personalizationData.cta,
    personalizationData.ps_line,
    personalizationData.whatsapp_version,
    personalizationData.tone,
  ]);
}

// ── Utility: sleep ────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Core Public API ───────────────────────────────────────────────────────────

/**
 * Generates a hyper-personalized sales message for a single lead.
 * Cascade: MOCK_MODE → GPT-4o-mini → mock fallback.
 *
 * @param {string|number} leadId
 * @returns {Promise<{success: boolean, leadId: string|number, personalization: Object}>}
 */
async function generatePersonalization(leadId) {
  console.log(chalk.cyan(`[PERSONALIZATION] Generating copy for lead #${leadId}`));

  const leadData = await getLeadFullData(leadId);
  if (!leadData) {
    console.error(chalk.red(`[PERSONALIZATION] Lead #${leadId} not found.`));
    return { success: false, leadId, personalization: null };
  }

  const grade = leadData.score_grade ?? 'B';
  const tone  = TONE_BY_GRADE[grade] ?? TONE_BY_GRADE['B'];
  console.log(chalk.cyan(`[PERSONALIZATION] Lead grade: ${grade} → tone: "${tone}"`));

  let personalization;

  if (process.env.MOCK_MODE === 'true') {
    console.log(chalk.yellow('[PERSONALIZATION] MOCK_MODE enabled — using template engine.'));
    personalization = getMockPersonalization(leadData, tone);
  } else {
    try {
      const prompt = buildPersonalizationPrompt(leadData, tone);

      const completion = await openai.chat.completions.create({
        model:           'gpt-4o-mini',
        response_format: { type: 'json_object' },
        temperature:     0.7,
        max_tokens:      800,
        messages: [
          { role: 'system', content: prompt.systemMessage },
          { role: 'user',   content: prompt.userMessage   },
        ],
      });

      const raw = completion.choices?.[0]?.message?.content;
      if (!raw) throw new Error('GPT-4o-mini returned empty response.');

      personalization = JSON.parse(raw);
      console.log(chalk.green(`[PERSONALIZATION] GPT-4o-mini generated copy for lead #${leadId}`));
    } catch (err) {
      console.error(chalk.red(`[PERSONALIZATION] GPT-4o-mini failed: ${err.message}. Using template fallback.`));
      personalization = getMockPersonalization(leadData, tone);
    }
  }

  await savePersonalizationToDB(leadId, personalization);
  console.log(chalk.green(`[PERSONALIZATION] Copy saved for lead #${leadId}. Subject: "${personalization.subject}"`));

  return { success: true, leadId, personalization };
}

/**
 * Generates personalizations for multiple leads in parallel batches.
 * Applies a 1-second rate-limit delay between batches to respect API limits.
 *
 * @param {Array<string|number>} leadIds        - Array of lead IDs to process.
 * @param {Object}               campaignConfig  - Optional campaign configuration (reserved).
 * @returns {Promise<Array<{success: boolean, leadId: string|number, personalization: Object}>>}
 */
async function getPersonalizationForCampaign(leadIds, campaignConfig = {}) {
  const BATCH_SIZE   = 5;
  const BATCH_DELAY  = 1_000; // ms between batches
  const results      = [];

  console.log(
    chalk.cyan(`[PERSONALIZATION] Campaign batch started — ${leadIds.length} lead(s) in batches of ${BATCH_SIZE}`)
  );

  for (let i = 0; i < leadIds.length; i += BATCH_SIZE) {
    const batch       = leadIds.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(leadIds.length / BATCH_SIZE);

    console.log(chalk.cyan(`[PERSONALIZATION] Processing batch ${batchNumber}/${totalBatches} (${batch.length} leads)…`));

    const batchResults = await Promise.all(
      batch.map((leadId) =>
        generatePersonalization(leadId).catch((err) => {
          console.error(chalk.red(`[PERSONALIZATION] Failed for lead #${leadId}: ${err.message}`));
          return { success: false, leadId, personalization: null };
        })
      )
    );

    results.push(...batchResults);

    const succeeded = batchResults.filter((r) => r.success).length;
    console.log(
      chalk.green(`[PERSONALIZATION] Batch ${batchNumber}/${totalBatches} done — ${succeeded}/${batch.length} succeeded.`)
    );

    // Rate-limit: pause between batches (skip after last batch)
    if (i + BATCH_SIZE < leadIds.length) {
      console.log(chalk.yellow(`[PERSONALIZATION] Rate-limit pause ${BATCH_DELAY}ms…`));
      await sleep(BATCH_DELAY);
    }
  }

  const totalSuccess = results.filter((r) => r.success).length;
  console.log(
    chalk.green(`[PERSONALIZATION] Campaign complete — ${totalSuccess}/${leadIds.length} personalizations generated.`)
  );

  return results;
}

// ── Exports ───────────────────────────────────────────────────────────────────

module.exports = { generatePersonalization, getPersonalizationForCampaign };
