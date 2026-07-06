/**
 * NexusCRM - Webhooks Router
 * Webhook endpoints seguros con verificación HMAC SHA-256 para Meta, WhatsApp y custom sources.
 */

'use strict';

const express = require('express');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getQueues() {
  try {
    const { ingestionQueue, whatsappQueue } = require('../middleware/queueSetup');
    return { ingestionQueue, whatsappQueue };
  } catch {
    return {};
  }
}

/**
 * Verifica firma HMAC-SHA256 en formato X-Hub-Signature-256
 * @param {Buffer|string} rawBody - Raw request body
 * @param {string} signature - Header X-Hub-Signature-256 (e.g. 'sha256=abc123')
 * @param {string} secret - Secret para HMAC
 * @returns {boolean}
 */
function verifyHmacSignature(rawBody, signature, secret) {
  if (!signature || !secret || !rawBody) return false;

  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody);
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

/**
 * Convierte entry de Meta Lead Form a formato interno
 */
function parseMetaLeadEntry(entry, pageId) {
  const fieldData = {};
  if (Array.isArray(entry.field_data)) {
    for (const field of entry.field_data) {
      fieldData[field.name] = field.values?.[0] || null;
    }
  }

  return {
    leadId: uuidv4(),
    externalId: entry.id,
    source: 'meta_ads',
    name: fieldData.full_name || fieldData.first_name
      ? `${fieldData.first_name || ''} ${fieldData.last_name || ''}`.trim()
      : fieldData.full_name || null,
    email: fieldData.email || null,
    phone: fieldData.phone_number || fieldData.phone || null,
    company: fieldData.company_name || fieldData.company || null,
    position: fieldData.job_title || null,
    adId: entry.ad_id,
    formId: entry.form_id,
    pageId,
    metadata: { raw: entry, fieldData },
  };
}

// ─── META: GET /webhooks/meta ─────────────────────────────────────────────────
// Verificación de challenge para configurar webhook en Meta Business
router.get('/meta', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    console.log('[Webhook] Meta webhook verified successfully');
    return res.status(200).send(challenge);
  }

  console.warn('[Webhook] Meta verification failed - invalid token or mode', { mode, token });
  res.status(403).json({ error: 'Forbidden', message: 'Invalid verification token' });
});

// ─── META: POST /webhooks/meta ────────────────────────────────────────────────
// Recibe leads de Meta Lead Forms con verificación HMAC
router.post('/meta', async (req, res, next) => {
  try {
    const signature = req.headers['x-hub-signature-256'];
    const secret = process.env.META_APP_SECRET;

    // Verificar firma HMAC
    if (!verifyHmacSignature(req.rawBody || JSON.stringify(req.body), signature, secret)) {
      console.warn('[Webhook] Meta HMAC verification failed');
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid HMAC signature' });
    }

    const payload = req.body;
    const { ingestionQueue } = getQueues();

    // Validar estructura del payload
    if (!payload || payload.object !== 'page') {
      return res.status(400).json({ error: 'Invalid payload structure' });
    }

    let enqueued = 0;
    const errors = [];

    // Parsear entries de Meta Lead Forms
    for (const entry of payload.entry || []) {
      const pageId = entry.id;

      for (const change of entry.changes || []) {
        if (change.field !== 'leadgen') continue;

        const leadData = parseMetaLeadEntry(change.value, pageId);

        if (!leadData.email && !leadData.phone) {
          errors.push({ entryId: change.value?.id, reason: 'No email or phone in lead data' });
          continue;
        }

        if (ingestionQueue) {
          await ingestionQueue.add('ingest-meta-lead', leadData, {
            attempts: 3,
            backoff: { type: 'exponential', delay: 3000 },
            removeOnComplete: 200,
            removeOnFail: 50,
          });
          enqueued++;
          console.log(`[Webhook] Meta lead enqueued: ${leadData.email || leadData.phone}`);
        } else {
          console.warn('[Webhook] ingestionQueue not available, lead not enqueued');
        }
      }
    }

    res.status(200).json({ received: true, enqueued, errors });
  } catch (err) {
    next(err);
  }
});

// ─── CUSTOM: POST /webhooks/custom ────────────────────────────────────────────
// Endpoint genérico para cualquier fuente externa
router.post('/custom', async (req, res, next) => {
  try {
    const { ingestionQueue } = getQueues();
    const apiKey = req.headers['x-api-key'];

    // Verificar API Key si está configurada
    if (process.env.WEBHOOK_API_KEY && apiKey !== process.env.WEBHOOK_API_KEY) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid API Key' });
    }

    const {
      email,
      phone,
      name,
      company,
      position,
      source = 'custom_webhook',
      notes,
      metadata = {},
      ...extraFields
    } = req.body;

    if (!name || (!email && !phone)) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'name and at least one of email or phone are required',
      });
    }

    const leadData = {
      leadId: uuidv4(),
      source,
      name,
      email: email?.toLowerCase().trim(),
      phone,
      company,
      position,
      notes,
      metadata: { ...metadata, ...extraFields },
    };

    if (ingestionQueue) {
      await ingestionQueue.add('ingest-custom-lead', leadData, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 200,
      });
      console.log(`[Webhook] Custom lead enqueued: ${email || phone}`);
    }

    res.status(202).json({
      received: true,
      leadId: leadData.leadId,
      message: 'Lead queued for processing',
    });
  } catch (err) {
    next(err);
  }
});

// ─── WHATSAPP: GET /webhooks/whatsapp ─────────────────────────────────────────
// Verificación de challenge para WhatsApp Business API
router.get('/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log('[Webhook] WhatsApp webhook verified successfully');
    return res.status(200).send(challenge);
  }

  console.warn('[Webhook] WhatsApp verification failed', { mode, token });
  res.status(403).json({ error: 'Forbidden', message: 'Invalid verification token' });
});

// ─── WHATSAPP: POST /webhooks/whatsapp ────────────────────────────────────────
// Recibe mensajes de WhatsApp Business con verificación HMAC
router.post('/whatsapp', async (req, res, next) => {
  try {
    const signature = req.headers['x-hub-signature-256'];
    const secret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET;

    // Verificar firma HMAC
    if (!verifyHmacSignature(req.rawBody || JSON.stringify(req.body), signature, secret)) {
      console.warn('[Webhook] WhatsApp HMAC verification failed');
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid HMAC signature' });
    }

    // Responder 200 inmediatamente a WhatsApp (requerido < 5s)
    res.status(200).json({ received: true });

    const payload = req.body;
    const { whatsappQueue } = getQueues();

    // Parsear estructura de WhatsApp Cloud API
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value;
        if (!value) continue;

        const contacts = value.contacts || [];
        const messages = value.messages || [];

        for (const message of messages) {
          const contact = contacts.find((c) => c.wa_id === message.from);

          const messageData = {
            messageId: message.id,
            waId: message.from,
            phone: `+${message.from}`,
            name: contact?.profile?.name || null,
            type: message.type,
            timestamp: message.timestamp,
            text: message.text?.body || null,
            // Media
            image: message.image || null,
            audio: message.audio || null,
            document: message.document || null,
            // Location
            location: message.location || null,
            metadata: { raw: message, contact },
          };

          if (whatsappQueue) {
            await whatsappQueue.add('process-whatsapp-message', messageData, {
              attempts: 3,
              backoff: { type: 'exponential', delay: 2000 },
              removeOnComplete: 500,
            });
            console.log(`[Webhook] WhatsApp message enqueued from ${messageData.phone}`);
          }
        }
      }
    }
  } catch (err) {
    // No relanzar el error ya que ya respondimos 200
    console.error('[Webhook] WhatsApp processing error:', err.message);
  }
});

// ─── PING: GET /webhooks/ping ─────────────────────────────────────────────────
// Endpoint de prueba para verificar conectividad
router.get('/ping', (req, res) => {
  res.json({ pong: true, timestamp: new Date().toISOString() });
});

module.exports = router;
