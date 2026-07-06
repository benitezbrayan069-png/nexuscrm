#!/usr/bin/env node
/**
 * NexusCRM - Script de Seed de Datos de Demo
 * ──────────────────────────────────────────────
 * Inserta 50 leads realistas usando @faker-js/faker con datos completos:
 * - Lead principal con datos de contacto y empresa
 * - Datos de enrichment de Apollo/Hunter
 * - Score de IA (10-95) con grado y señales de intención
 * - 2-5 interacciones de diferentes canales
 * - Sesión de WhatsApp para ~40% de los leads
 *
 * Usa transacciones pg para consistencia.
 * Todo el output es colorido con chalk.
 *
 * Uso:
 *   node seed.js           → Inserta 50 leads de demo
 *   node seed.js --clean   → Limpia datos de demo existentes primero
 */

import 'dotenv/config'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'
import chalk from 'chalk'
import { faker } from '@faker-js/faker/locale/es'

const { Pool } = pg
const __dirname = dirname(fileURLToPath(import.meta.url))

// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURACIÓN
// ─────────────────────────────────────────────────────────────────────────────
const SEED_LEADS_COUNT = 50
const SEED_TAG = '__seed_demo__'  // Tag para identificar datos de demo (facilita limpieza)

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS DE OUTPUT
// ─────────────────────────────────────────────────────────────────────────────
const log = {
  header:  (text) => { console.log(''); console.log(chalk.cyan('═'.repeat(60))); console.log(chalk.cyan(`  ${text}`)); console.log(chalk.cyan('═'.repeat(60))) },
  step:    (text) => console.log(chalk.blue(`  ▶ ${text}`)),
  success: (text) => console.log(chalk.green(`  ✔ ${text}`)),
  warn:    (text) => console.log(chalk.yellow(`  ⚠ ${text}`)),
  error:   (text) => console.log(chalk.red(`  ✖ ${text}`)),
  info:    (text) => console.log(chalk.gray(`  ℹ ${text}`)),
  lead:    (n, name, score, grade) => console.log(
    chalk.white(`  [${String(n).padStart(2,'0')}]`) +
    chalk.cyan(` ${name.padEnd(30)}`) +
    chalk.yellow(` score: ${String(score).padStart(3)}`) +
    chalk.magenta(` grade: ${grade}`)
  ),
}

// ─────────────────────────────────────────────────────────────────────────────
// DATOS ESTÁTICOS DE REFERENCIA
// ─────────────────────────────────────────────────────────────────────────────
const SOURCES = ['meta_form', 'meta_dm', 'whatsapp', 'email', 'linkedin', 'landing_page', 'referral', 'manual']
const STATUSES = ['new', 'contacted', 'qualified', 'nurturing', 'hot', 'booked', 'closed_won', 'closed_lost']
const SENIORITY_LEVELS = ['C-Level', 'VP', 'Director', 'Manager', 'Senior', 'Mid-Level', 'Junior']
const DEPARTMENTS = ['Sales', 'Marketing', 'Engineering', 'Product', 'Operations', 'Finance', 'HR', 'Customer Success']
const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+']
const INDUSTRIES = [
  'SaaS B2B', 'E-commerce', 'Fintech', 'Edtech', 'Healthtech', 'Real Estate',
  'Retail', 'Logística', 'Construcción', 'Consultoría', 'Marketing Digital',
  'Manufactura', 'Agro', 'Turismo', 'Servicios Profesionales'
]
const COUNTRIES = ['Argentina', 'México', 'Colombia', 'Chile', 'España', 'Perú', 'Uruguay', 'Brasil']
const CITIES = {
  'Argentina': ['Buenos Aires', 'Córdoba', 'Rosario', 'Mendoza', 'La Plata'],
  'México': ['Ciudad de México', 'Guadalajara', 'Monterrey', 'Puebla'],
  'Colombia': ['Bogotá', 'Medellín', 'Cali'],
  'Chile': ['Santiago', 'Valparaíso'],
  'España': ['Madrid', 'Barcelona', 'Valencia'],
  'Perú': ['Lima', 'Arequipa'],
  'Uruguay': ['Montevideo'],
  'Brasil': ['São Paulo', 'Rio de Janeiro', 'Belo Horizonte'],
}
const TECH_STACKS = [
  ['Salesforce', 'HubSpot', 'AWS', 'React'],
  ['Google Workspace', 'Slack', 'Notion', 'Stripe'],
  ['WordPress', 'WooCommerce', 'Mailchimp'],
  ['Shopify', 'Meta Ads', 'Google Ads', 'Klaviyo'],
  ['SAP', 'Oracle', 'Azure', 'Power BI'],
  ['Monday.com', 'Asana', 'Zapier', 'Airtable'],
  ['Zoho CRM', 'Google Analytics', 'Hotjar'],
  ['GitHub', 'Jira', 'Confluence', 'AWS'],
]
const INTENT_SIGNALS = [
  'pricing_page_visit', 'demo_request', 'comparison_search', 'trial_signup',
  'multiple_visits', 'decision_maker_contact', 'budget_mentioned', 'timeline_defined',
  'competitor_comparison', 'use_case_defined', 'team_size_mentioned', 'pain_point_expressed',
  'roi_question', 'contract_review', 'reference_requested'
]
const AI_MODELS = ['gpt-4o-2024-11-20', 'gpt-4o-mini-2024-07-18', 'claude-3-5-sonnet-20241022']
const WA_STATES = ['initial', 'greeting', 'qualifying', 'presenting', 'booking_flow', 'booked', 'nurturing']
const CHANNELS = ['whatsapp', 'email', 'meta_form', 'meta_dm', 'phone', 'linkedin', 'manual', 'calendar']

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS ALEATORIOS
// ─────────────────────────────────────────────────────────────────────────────
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const pickN = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n)
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
const chance = (pct) => Math.random() < pct  // pct: 0.0 - 1.0

/**
 * Convierte un score numérico (0-100) en un grado de letra.
 */
function scoreToGrade(score) {
  if (score >= 90) return 'A+'
  if (score >= 75) return 'A'
  if (score >= 55) return 'B'
  if (score >= 35) return 'C'
  return 'F'
}

/**
 * Genera un timestamp aleatorio en los últimos N días.
 */
function randDateInPastDays(days) {
  const ms = randInt(0, days * 24 * 60 * 60 * 1000)
  return new Date(Date.now() - ms)
}

/**
 * Genera datos de un lead realista usando faker con locale español.
 */
function generateLeadData(index) {
  const firstName = faker.person.firstName()
  const lastName  = faker.person.lastName()
  const company   = faker.company.name()
  const country   = pick(COUNTRIES)
  const status    = pick(STATUSES)
  const source    = pick(SOURCES)
  const score     = randInt(10, 95)
  const grade     = scoreToGrade(score)
  const createdAt = randDateInPastDays(120)

  const lastContactedAt = status !== 'new'
    ? new Date(createdAt.getTime() + randInt(1, 10) * 24 * 60 * 60 * 1000)
    : null

  const bookedAt = ['booked', 'closed_won'].includes(status)
    ? new Date(createdAt.getTime() + randInt(5, 30) * 24 * 60 * 60 * 1000)
    : null

  const closedAt = ['closed_won', 'closed_lost'].includes(status)
    ? new Date(createdAt.getTime() + randInt(15, 60) * 24 * 60 * 60 * 1000)
    : null

  const tags = [SEED_TAG]
  if (score >= 75) tags.push('high-score')
  if (['hot', 'booked', 'closed_won'].includes(status)) tags.push('hot')
  if (source === 'meta_form') tags.push('meta-lead')
  if (['SaaS B2B', 'Fintech', 'Edtech'].includes(faker.helpers.arrayElement(INDUSTRIES))) tags.push('tech')
  if (chance(0.3)) tags.push('enterprise')
  if (chance(0.2)) tags.push('inbound-demo')

  return {
    index,
    firstName,
    lastName,
    email: faker.internet.email({ firstName, lastName, provider: faker.internet.domainName() }).toLowerCase(),
    phone: faker.phone.number({ style: 'international' }),
    company,
    website: `https://www.${faker.internet.domainName()}`,
    source,
    status,
    priorityScore: score,
    scoreGrade: grade,
    tags: JSON.stringify(tags),
    metaFormId: source === 'meta_form' ? `form_${faker.string.alphanumeric(12)}` : null,
    metaAdId:   source === 'meta_form' ? `ad_${faker.string.alphanumeric(12)}` : null,
    assignedTo: chance(0.7) ? faker.internet.email() : null,
    notes: chance(0.5) ? faker.lorem.sentences(randInt(1, 3)) : null,
    customFields: JSON.stringify({
      utm_source:  pick(['google', 'facebook', 'linkedin', 'organic', 'referral', null]),
      utm_medium:  pick(['cpc', 'social', 'email', 'organic', null]),
      utm_campaign: chance(0.6) ? `campaign_${faker.string.alphanumeric(8)}` : null,
      language: pick(['es', 'en', 'pt']),
      gdpr_consent: true,
    }),
    createdAt: createdAt.toISOString(),
    lastContactedAt: lastContactedAt ? lastContactedAt.toISOString() : null,
    bookedAt: bookedAt ? bookedAt.toISOString() : null,
    closedAt: closedAt ? closedAt.toISOString() : null,
    // Para enrichment y scores (se usa después)
    _country: country,
    _score: score,
    _grade: grade,
  }
}

/**
 * Inserta un lead y retorna su UUID.
 */
async function insertLead(client, lead) {
  const result = await client.query(
    `INSERT INTO leads (
      email, phone, first_name, last_name, company, website,
      source, status, priority_score, score_grade, tags,
      meta_form_id, meta_ad_id, assigned_to, notes, custom_fields,
      last_contacted_at, booked_at, closed_at, created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8::lead_status, $9, $10::lead_score_grade, $11::jsonb,
      $12, $13, $14, $15, $16::jsonb,
      $17, $18, $19, $20, $20
    ) RETURNING id`,
    [
      lead.email, lead.phone, lead.firstName, lead.lastName, lead.company, lead.website,
      lead.source, lead.status, lead.priorityScore, lead.scoreGrade, lead.tags,
      lead.metaFormId, lead.metaAdId, lead.assignedTo, lead.notes, lead.customFields,
      lead.lastContactedAt, lead.bookedAt, lead.closedAt, lead.createdAt,
    ]
  )
  return result.rows[0].id
}

/**
 * Inserta datos de enrichment para un lead.
 */
async function insertEnrichment(client, leadId, lead) {
  const country = lead._country
  const cities  = CITIES[country] || ['Capital']
  const techStack = pick(TECH_STACKS)

  const apolloData = {
    id: `apollo_${faker.string.alphanumeric(24)}`,
    name: `${lead.firstName} ${lead.lastName}`,
    title: pick(['CEO', 'CTO', 'CMO', 'VP Sales', 'Director de Marketing', 'Head of Growth', 'SDR Lead']),
    organization: {
      name: lead.company,
      website_url: lead.website,
      founded_year: randInt(2005, 2022),
      estimated_num_employees: randInt(10, 5000),
      annual_revenue_printed: pick(['$500K-$1M', '$1M-$5M', '$5M-$10M', '$10M-$50M', '$50M-$100M']),
    },
    phone_numbers: [{ raw_number: lead.phone, type: 'work' }],
    intent_strength: pick(['very_high', 'high', 'medium', 'low']),
  }

  const hunterData = {
    id: randInt(100000, 999999),
    first_name: lead.firstName,
    last_name: lead.lastName,
    email: lead.email,
    score: randInt(60, 100),
    sources: [
      { domain: faker.internet.domainName(), uri: faker.internet.url(), extracted_on: faker.date.recent().toISOString() }
    ],
    verifications: {
      status: pick(['valid', 'valid', 'valid', 'risky', 'unknown']),
      date: faker.date.recent().toISOString(),
    },
  }

  await client.query(
    `INSERT INTO enrichment (
      lead_id, linkedin_url, job_title, seniority_level, department,
      company_size, industry, company_country, company_city,
      annual_revenue, employee_count, tech_stack,
      apollo_data, hunter_data, enrichment_source, confidence_score, enriched_at
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9,
      $10, $11, $12::jsonb,
      $13::jsonb, $14::jsonb, $15, $16,
      NOW() - interval '${randInt(0, 30)} days'
    )`,
    [
      leadId,
      `https://linkedin.com/in/${lead.firstName.toLowerCase()}-${lead.lastName.toLowerCase()}-${faker.string.alphanumeric(8)}`,
      pick(['CEO', 'CTO', 'CMO', 'VP Sales', 'Director de Operaciones', 'Head of Marketing', 'Fundador', 'Co-fundador', 'Gerente Comercial']),
      pick(SENIORITY_LEVELS),
      pick(DEPARTMENTS),
      pick(COMPANY_SIZES),
      pick(INDUSTRIES),
      country,
      pick(cities),
      pick(['$500K-$1M', '$1M-$5M', '$5M-$10M', '$10M-$50M', '$50M+', null]),
      randInt(5, 2000),
      JSON.stringify(techStack),
      JSON.stringify(apolloData),
      JSON.stringify(hunterData),
      chance(0.7) ? 'apollo' : (chance(0.5) ? 'hunter' : 'combined'),
      randInt(60, 98),
    ]
  )
}

/**
 * Inserta un ai_score para un lead.
 */
async function insertAiScore(client, leadId, lead) {
  const score = lead._score
  const grade = lead._grade

  // Seleccionar señales de intención proporcionales al score
  const signalCount = score >= 75 ? randInt(3, 6) : (score >= 50 ? randInt(1, 3) : randInt(0, 2))
  const signals = pickN(INTENT_SIGNALS, signalCount)

  const rationale = generateScoreRationale(score, grade, signals)

  const inputSnapshot = {
    lead_status:     lead.status,
    source:          lead.source,
    has_enrichment:  true,
    enrichment_confidence: randInt(60, 98),
    interactions_count: randInt(1, 10),
    days_since_created: randInt(1, 90),
    has_phone: Boolean(lead.phone),
    has_company: Boolean(lead.company),
    seniority: pick(SENIORITY_LEVELS),
    company_size: pick(COMPANY_SIZES),
  }

  const scoredAt = new Date(
    new Date(lead.createdAt).getTime() + randInt(1, 5) * 60 * 60 * 1000
  )

  await client.query(
    `INSERT INTO ai_scores (
      lead_id, score_value, score_grade, buying_intent_signals,
      rationale, model_used, input_snapshot, scored_at
    ) VALUES ($1, $2, $3::lead_score_grade, $4::jsonb, $5, $6, $7::jsonb, $8)`,
    [
      leadId, score, grade, JSON.stringify(signals),
      rationale, pick(AI_MODELS), JSON.stringify(inputSnapshot), scoredAt.toISOString(),
    ]
  )
}

/**
 * Genera un rationale textual para el score de IA.
 */
function generateScoreRationale(score, grade, signals) {
  if (grade === 'A+') {
    return `Lead de máxima prioridad. Señales fuertes de intención de compra: ${signals.join(', ')}. El perfil de la empresa y seniority del contacto sugieren capacidad de decisión y presupuesto. Acción recomendada: contacto inmediato por WhatsApp seguido de demo personalizada en 48 horas.`
  }
  if (grade === 'A') {
    return `Lead de alta prioridad con ${signals.length} señales positivas: ${signals.join(', ')}. El contacto ocupa un rol de influencia en la toma de decisiones. Recomendar secuencia de nurturing acelerada con demo en 5-7 días.`
  }
  if (grade === 'B') {
    return `Lead con potencial moderado. Detectadas ${signals.length} señal(es) de interés: ${signals.join(', ')}. Requiere calificación adicional para confirmar presupuesto y timeline. Incluir en secuencia de nurturing estándar de 14 días.`
  }
  if (grade === 'C') {
    return `Lead en etapa temprana. Señales de awareness pero sin intención de compra definida. Incluir en lista de nurturing de largo plazo. Re-evaluar en 30 días o cuando interaccione nuevamente.`
  }
  return `Lead de baja prioridad por ahora. Perfil no coincide con ICP o datos insuficientes para calificar. Mantener en lista pasiva. Score puede mejorar con enriquecimiento adicional.`
}

/**
 * Genera el contenido de una interacción según el canal y dirección.
 */
function generateInteractionContent(channel, direction) {
  const outboundIntros = [
    'Hola! Vi que descargaste nuestro ebook sobre automatización. ¿Tendrías 15 minutos esta semana para una demo rápida?',
    'Buenos días! Quería hacerte llegar información sobre cómo empresas como la tuya están reduciendo su ciclo de ventas con IA.',
    'Hola! Noté que visitaste nuestra página de precios. ¿Puedo ayudarte a encontrar el plan ideal para tu equipo?',
    '¡Buenas tardes! Te contacto desde NexusCRM. ¿Están evaluando herramientas de automatización de ventas actualmente?',
  ]
  const inboundMessages = [
    '¿Cómo funciona exactamente la integración con WhatsApp? ¿Tiene un límite de mensajes?',
    'Hola, me interesa saber si tienen descuento para startups en etapa temprana.',
    'Necesito saber el precio del plan enterprise y qué incluye el soporte.',
    'Quisiera ver una demo. ¿Cuándo tienen disponibilidad esta semana?',
    'Trabajamos con Salesforce actualmente. ¿Se integra bien con NexusCRM?',
  ]
  const emailSubjects = [
    'Caso de éxito: +40% en tasa de cierre con automatización IA',
    'Tu demo personalizada de NexusCRM está lista',
    'Últimos 3 cupos para el webinar de Automatización B2B',
    'Cómo [empresa similar] triplicó sus leads cualificados en 60 días',
    'Pregunta rápida sobre tus procesos de ventas actuales',
  ]

  switch (channel) {
    case 'whatsapp':
      return {
        content: direction === 'outbound' ? pick(outboundIntros) : pick(inboundMessages),
        subject: null,
        metadata: JSON.stringify({
          message_id: `wamid.${faker.string.alphanumeric(40)}`,
          status: pick(['sent', 'delivered', 'read']),
          delivered_at: faker.date.recent().toISOString(),
          template_name: direction === 'outbound' ? pick(['hello_world', 'nexuscrm_intro', 'demo_invite']) : null,
        }),
      }
    case 'email':
      return {
        content: faker.lorem.paragraphs(randInt(2, 4)),
        subject: pick(emailSubjects),
        metadata: JSON.stringify({
          message_id: `<${faker.string.alphanumeric(24)}@nexuscrm.io>`,
          opens: direction === 'outbound' ? randInt(0, 5) : 0,
          clicks: direction === 'outbound' ? randInt(0, 2) : 0,
          bounce_type: null,
          spam_score: (Math.random() * 2).toFixed(1),
        }),
      }
    case 'meta_form':
      return {
        content: JSON.stringify({
          form_name: 'Lead Form - Demo NexusCRM',
          ad_name: `Anuncio_CRM_${faker.string.alphanumeric(6)}`,
          answers: [
            { field_id: 'email', value: faker.internet.email() },
            { field_id: 'full_name', value: faker.person.fullName() },
            { field_id: 'company_size', value: pick(COMPANY_SIZES) },
            { field_id: 'challenge', value: pick(['gestión de leads', 'automatización', 'seguimiento', 'reportes']) },
          ],
        }),
        subject: 'Formulario de Lead Ads',
        metadata: JSON.stringify({
          form_id: `form_${faker.string.alphanumeric(12)}`,
          page_id: `page_${faker.string.alphanumeric(10)}`,
          ad_id: `ad_${faker.string.alphanumeric(12)}`,
          campaign_name: `Campaign_Q${randInt(1,4)}_2026`,
        }),
      }
    case 'phone':
      return {
        content: `Llamada de ${randInt(3, 35)} minutos. ${faker.lorem.sentences(2)} Se acordó ${pick(['enviar propuesta', 'agendar demo', 'follow-up en 1 semana', 'enviar caso de éxito', 'hablar con el equipo técnico'])}.`,
        subject: `Llamada ${direction === 'inbound' ? 'entrante' : 'saliente'}`,
        metadata: JSON.stringify({
          duration_seconds: randInt(180, 2100),
          recording_url: chance(0.3) ? `https://recordings.nexuscrm.io/call_${faker.string.alphanumeric(16)}` : null,
          outcome: pick(['interested', 'callback', 'not_interested', 'voicemail', 'booked_demo']),
        }),
      }
    case 'calendar':
      return {
        content: `Demo de NexusCRM - ${randInt(30, 60)} minutos. ${faker.lorem.sentence()}`,
        subject: 'Demo NexusCRM - Sesión de descubrimiento',
        metadata: JSON.stringify({
          event_id: `evt_${faker.string.alphanumeric(20)}`,
          calendar_link: `https://cal.com/nexuscrm/${faker.string.alphanumeric(12)}`,
          attendees: [faker.internet.email(), faker.internet.email()],
          duration_minutes: pick([30, 45, 60]),
          meeting_platform: pick(['Google Meet', 'Zoom', 'Teams']),
        }),
      }
    default:
      return {
        content: faker.lorem.sentences(randInt(1, 4)),
        subject: direction === 'internal' ? 'Nota interna' : null,
        metadata: JSON.stringify({}),
      }
  }
}

/**
 * Inserta las interacciones de un lead (2-5).
 */
async function insertInteractions(client, leadId, lead) {
  const count = randInt(2, 5)
  const channels = pickN(CHANNELS, Math.min(count, CHANNELS.length))
  const leadCreated = new Date(lead.createdAt)

  for (let i = 0; i < count; i++) {
    const channel    = channels[i] || pick(CHANNELS)
    const direction  = channel === 'meta_form' ? 'inbound' : pick(['inbound', 'outbound', 'outbound'])
    const { content, subject, metadata } = generateInteractionContent(channel, direction)

    // Las interacciones van en orden cronológico
    const interactionDate = new Date(
      leadCreated.getTime() + (i + 1) * randInt(12, 72) * 60 * 60 * 1000
    )

    const sentiment = pick(['positive', 'positive', 'neutral', 'neutral', 'negative'])
    const intent    = pick(['purchase_intent', 'question', 'question', 'objection', 'complaint', 'other'])
    const isBotMessage = channel === 'whatsapp' && direction === 'outbound' && chance(0.6)

    await client.query(
      `INSERT INTO interactions (
        id, lead_id, channel, direction, subject, content,
        content_summary, metadata, ai_sentiment, ai_intent,
        ai_frustration_score, is_bot_message, external_id, created_at
      ) VALUES (
        uuid_generate_v4(), $1, $2::channel_type, $3::interaction_direction,
        $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13
      )`,
      [
        leadId,
        channel,
        direction,
        subject,
        content,
        content ? content.substring(0, 200).replace(/\n/g, ' ') : null,
        metadata,
        sentiment,
        intent,
        sentiment === 'negative' ? randInt(5, 10) : randInt(0, 3),
        isBotMessage,
        `ext_${faker.string.alphanumeric(20)}`,
        interactionDate.toISOString(),
      ]
    )
  }
}

/**
 * Inserta una sesión de WhatsApp para leads seleccionados (~40%).
 */
async function insertWhatsappSession(client, leadId, lead) {
  if (!lead.phone) return

  const state = pick(WA_STATES)
  const botActive = !['human_requested', 'booked'].includes(state)
  const humanTakeover = !botActive

  const contextMessages = []
  const msgCount = randInt(3, 8)
  for (let m = 0; m < msgCount; m++) {
    contextMessages.push({
      role: m % 2 === 0 ? 'user' : 'assistant',
      content: m % 2 === 0
        ? pick([
            'Hola, me interesa saber más',
            '¿Cuánto cuesta el plan para 5 usuarios?',
            '¿Tienen integración con WhatsApp Business?',
            '¿Puedo ver una demo antes de comprar?',
            'Necesito compararlo con HubSpot',
          ])
        : pick([
            '¡Hola! Claro, con gusto te cuento. NexusCRM automatiza tu proceso de ventas con IA. ¿Cuántos leads manejas por mes actualmente?',
            'El plan para equipos pequeños arranca en $99/mes e incluye automatización completa con WhatsApp. ¿Te interesa verlo en acción?',
            'Sí, tenemos integración nativa con la API de WhatsApp Business. ¿Quieres que te muestre cómo funciona en una demo de 20 min?',
            'Por supuesto! Tengo disponibilidad mañana a las 10am o el jueves a las 3pm. ¿Cuál te viene mejor?',
          ]),
    })
  }

  const lastMessageAt = new Date(
    new Date(lead.createdAt).getTime() + randInt(1, 30) * 24 * 60 * 60 * 1000
  )

  await client.query(
    `INSERT INTO whatsapp_sessions (
      lead_id, phone_number, state, context_window,
      bot_active, human_takeover, takeover_reason,
      last_message_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $9)`,
    [
      leadId,
      lead.phone.replace(/\s+/g, '').replace(/[^+\d]/g, ''),
      state,
      JSON.stringify(contextMessages),
      botActive,
      humanTakeover,
      humanTakeover ? pick(['lead_requested', 'frustration_detected', 'complex_query', 'scheduled_followup']) : null,
      lastMessageAt.toISOString(),
      new Date(lead.createdAt).toISOString(),
    ]
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// LIMPIAR DATOS DE DEMO EXISTENTES
// ─────────────────────────────────────────────────────────────────────────────
async function cleanDemoData(client) {
  log.step('Limpiando datos de demo existentes...')

  // Obtener IDs de leads de demo
  const result = await client.query(
    `SELECT id FROM leads WHERE tags @> $1::jsonb`,
    [JSON.stringify([SEED_TAG])]
  )

  if (result.rows.length === 0) {
    log.info('No se encontraron datos de demo para limpiar.')
    return
  }

  const ids = result.rows.map(r => r.id)
  log.info(`Eliminando ${ids.length} leads de demo y sus datos relacionados...`)

  // Los DELETE en CASCADE se encargan de interactions, enrichment, ai_scores, whatsapp_sessions
  await client.query(
    `DELETE FROM leads WHERE id = ANY($1::uuid[])`,
    [ids]
  )

  log.success(`${ids.length} leads de demo eliminados correctamente.`)
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const isClean = process.argv.includes('--clean')

  log.header('NexusCRM Seed - Datos de Demo')
  log.info(`Modo:  ${isClean ? chalk.yellow('CLEAN + INSERT') : chalk.green('INSERT')}`)
  log.info(`Leads: ${chalk.cyan(SEED_LEADS_COUNT)} registros de demo`)
  log.info(`Fecha: ${new Date().toLocaleString('es-AR')}`)

  // Cargar variables de entorno
  const { default: dotenv } = await import('dotenv')
  dotenv.config({ path: join(__dirname, '../../.env') })

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    log.error('DATABASE_URL no está definida en .env')
    process.exit(1)
  }

  const safeUrl = databaseUrl.replace(/:([^:@]+)@/, ':****@')
  log.info(`DB: ${chalk.cyan(safeUrl)}`)

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 3,
    ssl: databaseUrl.includes('sslmode=require') ? { rejectUnauthorized: false } : false,
  })

  const client = await pool.connect()

  try {
    // Verificar conexión
    log.step('Conectando a la base de datos...')
    await client.query('SELECT 1')
    log.success('Conexión establecida.')

    await client.query('BEGIN')

    // Limpiar datos previos si se pidió
    if (isClean) {
      await cleanDemoData(client)
    }

    // ── INSERTAR 50 LEADS ────────────────────────────────────────────────────
    log.header(`Insertando ${SEED_LEADS_COUNT} leads de demo`)

    const stats = { leads: 0, enrichments: 0, scores: 0, interactions: 0, waSessions: 0 }

    for (let i = 1; i <= SEED_LEADS_COUNT; i++) {
      const lead = generateLeadData(i)

      // Insertar lead
      const leadId = await insertLead(client, lead)
      stats.leads++

      // Log de progreso
      const fullName = `${lead.firstName} ${lead.lastName}`
      log.lead(i, fullName, lead._score, lead._grade)

      // Insertar enrichment (95% de los leads)
      if (chance(0.95)) {
        await insertEnrichment(client, leadId, lead)
        stats.enrichments++
      }

      // Insertar AI score
      await insertAiScore(client, leadId, lead)
      stats.scores++

      // Insertar 2-5 interacciones
      await insertInteractions(client, leadId, lead)
      stats.interactions += randInt(2, 5) // aproximado

      // Insertar sesión de WhatsApp (40% de leads)
      if (chance(0.4) && lead.phone) {
        try {
          await insertWhatsappSession(client, leadId, lead)
          stats.waSessions++
        } catch (waErr) {
          // Si el teléfono ya está en uso (UNIQUE constraint), ignorar silenciosamente
          if (waErr.code !== '23505') throw waErr
        }
      }
    }

    await client.query('COMMIT')

    // ── ESTADÍSTICAS FINALES ────────────────────────────────────────────────
    log.header('Seed Completado - Estadísticas')

    // Contar registros reales en DB
    const counts = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM leads WHERE tags @> $1::jsonb)             AS leads,
        (SELECT COUNT(*) FROM enrichment e JOIN leads l ON e.lead_id = l.id WHERE l.tags @> $1::jsonb) AS enrichments,
        (SELECT COUNT(*) FROM ai_scores s JOIN leads l ON s.lead_id = l.id WHERE l.tags @> $1::jsonb)  AS scores,
        (SELECT COUNT(*) FROM interactions i JOIN leads l ON i.lead_id = l.id WHERE l.tags @> $1::jsonb) AS interactions,
        (SELECT COUNT(*) FROM whatsapp_sessions w JOIN leads l ON w.lead_id = l.id WHERE l.tags @> $1::jsonb) AS wa_sessions
    `, [JSON.stringify([SEED_TAG])])

    const c = counts.rows[0]
    console.log('')
    console.log(chalk.white('  ┌─────────────────────────────────────┐'))
    console.log(chalk.white('  │') + chalk.cyan('  Resumen de datos insertados         ') + chalk.white('│'))
    console.log(chalk.white('  ├─────────────────────────────────────┤'))
    console.log(chalk.white('  │') + chalk.green(`  Leads:               ${String(c.leads).padStart(5)}            `) + chalk.white('│'))
    console.log(chalk.white('  │') + chalk.green(`  Enrichments:         ${String(c.enrichments).padStart(5)}            `) + chalk.white('│'))
    console.log(chalk.white('  │') + chalk.green(`  AI Scores:           ${String(c.scores).padStart(5)}            `) + chalk.white('│'))
    console.log(chalk.white('  │') + chalk.green(`  Interactions:        ${String(c.interactions).padStart(5)}            `) + chalk.white('│'))
    console.log(chalk.white('  │') + chalk.green(`  WhatsApp Sessions:   ${String(c.wa_sessions).padStart(5)}            `) + chalk.white('│'))
    console.log(chalk.white('  └─────────────────────────────────────┘'))
    console.log('')

    // Distribución de grades
    const gradesDist = await pool.query(`
      SELECT score_grade, COUNT(*) AS count
      FROM leads
      WHERE tags @> $1::jsonb
      GROUP BY score_grade
      ORDER BY score_grade
    `, [JSON.stringify([SEED_TAG])])

    log.success('Distribución de scores de IA:')
    for (const row of gradesDist.rows) {
      const bars = '█'.repeat(parseInt(row.count))
      const color = row.score_grade === 'A+' || row.score_grade === 'A' ? chalk.green :
                    row.score_grade === 'B' ? chalk.yellow :
                    row.score_grade === 'C' ? chalk.magenta : chalk.gray
      console.log(`     ${color(row.score_grade.padEnd(3))} │ ${bars.padEnd(20)} ${row.count}`)
    }

    console.log('')
    log.success('Seed completado exitosamente.')
    log.info('Ejecuta "npm run dev" para iniciar el servidor.')
    log.info(`Vista disponible: SELECT * FROM lead_analytics LIMIT 10;`)

  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    log.error(`Error durante el seed: ${err.message}`)
    if (err.detail) log.error(`Detalle: ${err.detail}`)
    if (err.hint)   log.info(`Sugerencia: ${err.hint}`)
    console.error(err.stack)
    process.exit(1)
  } finally {
    client.release()
    await pool.end()
  }
}

main()
