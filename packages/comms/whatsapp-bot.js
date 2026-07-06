'use strict';

/**
 * @nexuscrm/comms - WhatsApp Business Cloud API Bot
 * Handles inbound messages, AI response generation, intent detection,
 * session management, and human-takeover escalation.
 */

const axios = require('axios');
const { OpenAI } = require('openai');
const { Pool } = require('pg');
require('dotenv/config');
const chalk = require('chalk');

// ─── Database ────────────────────────────────────────────────────────────────
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ─── OpenAI ──────────────────────────────────────────────────────────────────
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ─── Constants ───────────────────────────────────────────────────────────────
const WHATSAPP_API_URL = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
const MOCK_MODE = process.env.MOCK_MODE === 'true';
const CONTEXT_WINDOW_SIZE = 15;

const FRUSTRATION_KEYWORDS = [
  'cancelar',
  'no me interesa',
  'basta',
  'ya deja',
  'no sirve',
  'deja de molestar',
  'quiero salir',
  'dar de baja',
  'eliminar',
];

const BOOKING_KEYWORDS = [
  'agendar',
  'reunión',
  'llamada',
  'cuándo',
  'horario',
  'disponibilidad',
  'cita',
  'fecha',
  'zoom',
  'meet',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Send a plain-text WhatsApp message.
 * @param {string} to   - Recipient phone number (E.164 format without '+')
 * @param {string} text - Message body
 * @returns {Promise<{messageId: string, status: string}>}
 */
async function sendMessage(to, text) {
  if (MOCK_MODE) {
    const messageId = `mock_${Date.now()}`;
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.cyan('[MOCK]'),
      `→ ${to}:`,
      chalk.white(text)
    );
    return { messageId, status: 'sent' };
  }

  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { body: text },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const messageId = response.data?.messages?.[0]?.id || `wa_${Date.now()}`;
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.green('[SENT]'),
      `messageId=${messageId} → ${to}`
    );
    return { messageId, status: 'sent' };
  } catch (err) {
    console.error(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[ERROR] sendMessage failed:'),
      err.response?.data || err.message
    );
    throw err;
  }
}

/**
 * Send a WhatsApp template message.
 * @param {string} to           - Recipient phone number
 * @param {string} templateName - Approved template name
 * @param {Array}  components   - Template components (header/body/button params)
 * @returns {Promise<{messageId: string, status: string}>}
 */
async function sendTemplate(to, templateName, components = []) {
  if (MOCK_MODE) {
    const messageId = `mock_tmpl_${Date.now()}`;
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.cyan('[MOCK TEMPLATE]'),
      `template="${templateName}" → ${to}`
    );
    return { messageId, status: 'sent' };
  }

  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'es' },
          components,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const messageId = response.data?.messages?.[0]?.id || `wa_tmpl_${Date.now()}`;
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.green('[TEMPLATE SENT]'),
      `template="${templateName}" messageId=${messageId}`
    );
    return { messageId, status: 'sent' };
  } catch (err) {
    console.error(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[ERROR] sendTemplate failed:'),
      err.response?.data || err.message
    );
    throw err;
  }
}

/**
 * Transcribe a WhatsApp voice-note audio file via OpenAI Whisper.
 * @param {string} audioUrl - URL of the audio media file
 * @returns {Promise<string>} Transcribed text
 */
async function transcribeAudio(audioUrl) {
  if (MOCK_MODE) {
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.cyan('[MOCK TRANSCRIBE]'),
      `url=${audioUrl}`
    );
    return 'Audio transcrito en modo mock: mensaje de voz';
  }

  try {
    // Download audio binary
    const audioResponse = await axios.get(audioUrl, {
      responseType: 'arraybuffer',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      },
    });

    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', Buffer.from(audioResponse.data), {
      filename: 'audio.ogg',
      contentType: 'audio/ogg',
    });
    form.append('model', 'whisper-1');
    form.append('language', 'es');

    const transcriptionResponse = await axios.post(
      'https://api.openai.com/v1/audio/transcriptions',
      form,
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          ...form.getHeaders(),
        },
      }
    );

    const text = transcriptionResponse.data?.text || '';
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.green('[TRANSCRIBED]'),
      `"${text.substring(0, 60)}..."`
    );
    return text;
  } catch (err) {
    console.error(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[ERROR] transcribeAudio failed:'),
      err.response?.data || err.message
    );
    return '';
  }
}

/**
 * Detect user intent from message text.
 * @param {string} text - Raw message text
 * @returns {{intent: string, confidence: number}}
 */
function detectIntent(text) {
  const lower = text.toLowerCase();

  if (FRUSTRATION_KEYWORDS.some((kw) => lower.includes(kw))) {
    return { intent: 'frustration', confidence: 0.9 };
  }

  if (BOOKING_KEYWORDS.some((kw) => lower.includes(kw))) {
    return { intent: 'booking', confidence: 0.85 };
  }

  return { intent: 'general', confidence: 0.5 };
}

/**
 * Post a notification to the configured Slack webhook.
 * @param {string} message - Text to post
 */
async function notifySlack(message) {
  if (!process.env.SLACK_WEBHOOK_URL) return;
  try {
    await axios.post(process.env.SLACK_WEBHOOK_URL, { text: message });
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.cyan('[SLACK]'),
      'Notification sent.'
    );
  } catch (_err) {
    // Silently ignore Slack errors — non-critical
  }
}

// ─── Session Management ───────────────────────────────────────────────────────

/**
 * Retrieve an existing WhatsApp session or create a new one.
 * @param {number|string} leadId - Lead ID
 * @param {string}        phone  - Phone number
 * @returns {Promise<Object>} Session row
 */
async function getOrCreateSession(leadId, phone) {
  const selectResult = await pool.query(
    'SELECT * FROM whatsapp_sessions WHERE lead_id = $1 LIMIT 1',
    [leadId]
  );

  if (selectResult.rows.length > 0) {
    return selectResult.rows[0];
  }

  const insertResult = await pool.query(
    `INSERT INTO whatsapp_sessions
       (lead_id, phone, bot_active, human_takeover, context_window, created_at)
     VALUES ($1, $2, true, false, $3, NOW())
     RETURNING *`,
    [leadId, phone, JSON.stringify([])]
  );

  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.cyan('[SESSION]'),
    `New session created for lead ${leadId}`
  );
  return insertResult.rows[0];
}

/**
 * Append user/assistant messages to the session context window (sliding window).
 * @param {number|string} sessionId  - Session primary key
 * @param {string}        newMessage - User's raw message
 * @param {string}        response   - Bot's response
 */
async function updateSessionContext(sessionId, newMessage, response) {
  const sessionResult = await pool.query(
    'SELECT context_window FROM whatsapp_sessions WHERE id = $1',
    [sessionId]
  );

  let contextWindow = sessionResult.rows[0]?.context_window || [];
  if (typeof contextWindow === 'string') {
    contextWindow = JSON.parse(contextWindow);
  }

  contextWindow.push({ role: 'user', content: newMessage });
  contextWindow.push({ role: 'assistant', content: response });

  // Keep only the last CONTEXT_WINDOW_SIZE messages
  if (contextWindow.length > CONTEXT_WINDOW_SIZE) {
    contextWindow = contextWindow.slice(contextWindow.length - CONTEXT_WINDOW_SIZE);
  }

  await pool.query(
    'UPDATE whatsapp_sessions SET context_window = $1, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(contextWindow), sessionId]
  );
}

/**
 * Generate a GPT-4o-mini response using conversation context.
 * @param {Array}  contextWindow  - Previous messages [{role, content}]
 * @param {string} currentMessage - Current user message
 * @param {Object} leadData       - Lead record from DB
 * @returns {Promise<string>} Generated response text
 */
async function generateBotResponse(contextWindow, currentMessage, leadData) {
  if (MOCK_MODE) {
    const mockResponses = [
      `Hola ${leadData?.first_name || 'allí'}! Gracias por escribirnos. ¿En qué puedo ayudarte hoy?`,
      '¡Entendido! Déjame contarte más sobre nuestras soluciones. ¿Qué área te interesa más?',
      'Claro, con gusto te ayudo. ¿Podrías contarme un poco más sobre tus necesidades actuales?',
      '¡Excelente pregunta! Nuestro equipo está aquí para apoyarte. ¿Prefieres que agendemos una llamada?',
    ];
    const pick = mockResponses[Math.floor(Math.random() * mockResponses.length)];
    return pick;
  }

  const companyName = process.env.COMPANY_NAME || 'NexusCRM';
  const systemPrompt = `Eres un asistente de ventas amable y profesional de ${companyName}. Tu objetivo es calificar leads y agendar reuniones. Sé conciso, amigable y útil. Responde en español.`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...contextWindow,
    { role: 'user', content: currentMessage },
  ];

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages,
    max_tokens: 300,
    temperature: 0.7,
  });

  return completion.choices[0]?.message?.content?.trim() || 'Disculpa, no pude generar una respuesta. ¿Puedes repetirlo?';
}

// ─── Core Handler ─────────────────────────────────────────────────────────────

/**
 * Handle an inbound WhatsApp message for a given lead.
 * @param {number|string} leadId     - Lead identifier
 * @param {string}        phone      - Sender phone number
 * @param {Object}        messageObj - Raw WhatsApp message object
 * @returns {Promise<Object>} Handling result
 */
async function handleMessage(leadId, phone, messageObj) {
  // ── Load or create session ──
  const session = await getOrCreateSession(leadId, phone);

  if (session.human_takeover) {
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[HUMAN TAKEOVER]'),
      `Lead ${leadId} is being handled by a human agent.`
    );
    return { handled: false, reason: 'human_takeover' };
  }

  if (session.bot_active === false) {
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[BOT INACTIVE]'),
      `Bot is inactive for lead ${leadId}.`
    );
    return { handled: false, reason: 'bot_inactive' };
  }

  // ── Extract message text ──
  let messageText = '';
  if (messageObj.type === 'text') {
    messageText = messageObj.text?.body || '';
  } else if (messageObj.type === 'audio') {
    const audioId = messageObj.audio?.id;
    let audioUrl = audioId;
    // Resolve media URL from WhatsApp API if not in mock mode
    if (!MOCK_MODE && audioId) {
      try {
        const mediaRes = await axios.get(
          `https://graph.facebook.com/v18.0/${audioId}`,
          { headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` } }
        );
        audioUrl = mediaRes.data?.url || audioId;
      } catch (_e) {
        console.warn(
          chalk.magenta('[WHATSAPP]'),
          chalk.yellow('[WARN]'),
          'Could not resolve audio media URL.'
        );
      }
    }
    messageText = await transcribeAudio(audioUrl);
  } else {
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[SKIP]'),
      `Unsupported message type: ${messageObj.type}`
    );
    return { handled: false, reason: 'unsupported_type' };
  }

  if (!messageText.trim()) {
    return { handled: false, reason: 'empty_message' };
  }

  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.cyan('[INCOMING]'),
    `Lead ${leadId}: "${messageText.substring(0, 80)}"`
  );

  // ── Detect intent ──
  const { intent, confidence } = detectIntent(messageText);
  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.cyan('[INTENT]'),
    `intent=${intent} confidence=${confidence}`
  );

  // ── Frustration → human takeover ──
  if (intent === 'frustration') {
    await pool.query(
      'UPDATE whatsapp_sessions SET bot_active = false, human_takeover = true, updated_at = NOW() WHERE id = $1',
      [session.id]
    );

    const leadResult = await pool.query('SELECT * FROM leads WHERE id = $1', [leadId]);
    const lead = leadResult.rows[0] || {};
    await notifySlack(
      `🚨 *Human Takeover Needed*\nLead: ${lead.first_name || ''} ${lead.last_name || ''} (ID: ${leadId})\nPhone: ${phone}\nTrigger message: "${messageText}"`
    );

    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[TAKEOVER]'),
      `Lead ${leadId} escalated to human agent.`
    );
    return { handled: true, action: 'human_takeover' };
  }

  // ── Booking intent ──
  if (intent === 'booking') {
    const bookingLink = process.env.CALCOM_LINK || 'https://cal.com/tu-equipo';
    const bookingMsg = `¡Perfecto! Puedes agendar una reunión con nuestro equipo directamente aquí: ${bookingLink} 📅\n\n¿Hay alguna preferencia de horario que deba saber?`;
    await sendMessage(phone, bookingMsg);

    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.green('[BOOKING]'),
      `Booking link sent to ${phone}`
    );
    return { handled: true, action: 'booking_link_sent' };
  }

  // ── General intent → AI response ──
  const leadResult = await pool.query('SELECT * FROM leads WHERE id = $1', [leadId]);
  const leadData = leadResult.rows[0] || {};

  let contextWindow = session.context_window || [];
  if (typeof contextWindow === 'string') {
    contextWindow = JSON.parse(contextWindow);
  }

  let response;
  try {
    response = await generateBotResponse(contextWindow, messageText, leadData);
  } catch (aiErr) {
    console.error(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[ERROR] generateBotResponse failed:'),
      aiErr.message
    );
    response = 'Disculpa, en este momento estoy teniendo dificultades técnicas. Un agente se pondrá en contacto contigo pronto.';
  }

  await sendMessage(phone, response);
  await updateSessionContext(session.id, messageText, response);

  // ── Log interaction ──
  try {
    await pool.query(
      `INSERT INTO interactions
         (lead_id, channel, direction, content, created_at)
       VALUES ($1, 'whatsapp', 'inbound', $2, NOW())`,
      [leadId, messageText]
    );
    await pool.query(
      `INSERT INTO interactions
         (lead_id, channel, direction, content, created_at)
       VALUES ($1, 'whatsapp', 'outbound', $2, NOW())`,
      [leadId, response]
    );
  } catch (dbErr) {
    console.warn(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[WARN] Could not save interactions:'),
      dbErr.message
    );
  }

  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.green('[RESPONDED]'),
    `Lead ${leadId}: "${response.substring(0, 60)}..."`
  );

  return { handled: true, action: 'bot_response', response };
}

// ─── Webhook Entry Point ──────────────────────────────────────────────────────

/**
 * Process an inbound WhatsApp Business webhook payload.
 * @param {Object} webhookBody - Raw webhook body from Meta
 * @returns {Promise<Object>} Processing result
 */
async function processIncomingMessage(webhookBody) {
  // Validate basic webhook structure
  if (!webhookBody?.entry?.[0]?.changes?.[0]?.value) {
    console.warn(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[WEBHOOK]'),
      'Received malformed webhook payload — skipping.'
    );
    return { handled: false, reason: 'invalid_webhook_structure' };
  }

  const value = webhookBody.entry[0].changes[0].value;

  // Ignore status-update notifications
  if (!value.messages || value.messages.length === 0) {
    console.log(
      chalk.magenta('[WHATSAPP]'),
      chalk.cyan('[WEBHOOK]'),
      'No messages in payload (likely a status update).'
    );
    return { handled: false, reason: 'no_messages' };
  }

  const messages = value.messages;
  const phone = messages[0].from;
  const messageObj = messages[0];

  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.cyan('[WEBHOOK]'),
    `Inbound from phone=${phone} type=${messageObj.type}`
  );

  // Lookup lead by phone number
  let lead;
  try {
    const leadResult = await pool.query(
      'SELECT * FROM leads WHERE phone = $1 LIMIT 1',
      [phone]
    );
    lead = leadResult.rows[0];
  } catch (dbErr) {
    console.error(
      chalk.magenta('[WHATSAPP]'),
      chalk.red('[ERROR] DB lookup failed:'),
      dbErr.message
    );
    return { handled: false, reason: 'db_error', error: dbErr.message };
  }

  if (!lead) {
    console.warn(
      chalk.magenta('[WHATSAPP]'),
      chalk.yellow('[UNKNOWN]'),
      `No lead found for phone=${phone}. Creating anonymous entry.`
    );
    // Create a minimal anonymous lead so the conversation can still be tracked
    try {
      const newLead = await pool.query(
        `INSERT INTO leads (phone, source, status, created_at)
         VALUES ($1, 'whatsapp_inbound', 'new', NOW())
         RETURNING *`,
        [phone]
      );
      lead = newLead.rows[0];
    } catch (insertErr) {
      console.error(
        chalk.magenta('[WHATSAPP]'),
        chalk.red('[ERROR] Could not create anonymous lead:'),
        insertErr.message
      );
      return { handled: false, reason: 'lead_creation_error' };
    }
  }

  return handleMessage(lead.id, phone, messageObj);
}

// ─── Stats ────────────────────────────────────────────────────────────────────

/**
 * Return aggregated session statistics.
 * @returns {Promise<Object>} Stats object
 */
async function getSessionStats() {
  const result = await pool.query(
    `SELECT
       bot_active,
       human_takeover,
       COUNT(*) AS count
     FROM whatsapp_sessions
     GROUP BY bot_active, human_takeover`
  );

  const stats = {
    total: 0,
    bot_active: 0,
    human_takeover: 0,
    bot_inactive: 0,
    rows: result.rows,
  };

  for (const row of result.rows) {
    const n = parseInt(row.count, 10);
    stats.total += n;
    if (row.human_takeover) {
      stats.human_takeover += n;
    } else if (row.bot_active) {
      stats.bot_active += n;
    } else {
      stats.bot_inactive += n;
    }
  }

  console.log(
    chalk.magenta('[WHATSAPP]'),
    chalk.cyan('[STATS]'),
    `total=${stats.total} bot_active=${stats.bot_active} human_takeover=${stats.human_takeover}`
  );

  return stats;
}

// ─── Exports ──────────────────────────────────────────────────────────────────
module.exports = {
  sendMessage,
  sendTemplate,
  processIncomingMessage,
  handleMessage,
  getSessionStats,
};
