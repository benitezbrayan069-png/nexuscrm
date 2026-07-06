/**
 * NexusCRM - Queue Setup
 * BullMQ con Redis como backend principal y MemoryQueue como fallback.
 * Workers integrados para ingestion, enrichment, scoring, email y WhatsApp.
 */

'use strict';

const { v4: uuidv4 } = require('uuid');

let Queue, Worker, QueueEvents;
let Redis;

// Flag de estado
let isUsingRedis = false;
let redisConnection = null;

// Instancias de queues
let ingestionQueue = null;
let enrichmentQueue = null;
let scoringQueue = null;
let emailQueue = null;
let whatsappQueue = null;

// Workers
const workers = [];

// Pool de DB (inyectado en setupQueues)
let dbPool = null;

// ─── MemoryQueue Fallback ─────────────────────────────────────────────────────
/**
 * Implementación en memoria que replica la interface de BullMQ Queue.
 * Usada cuando Redis no está disponible.
 */
class MemoryQueue {
  constructor(name) {
    this.name = name;
    this._jobs = [];
    this._handlers = {};
    this._listeners = {};
    this._processing = false;
    console.log(`[Queue] MemoryQueue '${name}' initialized (Redis fallback)`);
  }

  /**
   * Agrega un job a la cola en memoria.
   * @param {string} jobName - Nombre del job
   * @param {Object} data - Payload del job
   * @param {Object} opts - Opciones (attempts, backoff, etc.)
   */
  async add(jobName, data, opts = {}) {
    const job = {
      id: uuidv4(),
      name: jobName,
      data,
      opts,
      attempts: 0,
      maxAttempts: opts.attempts || 1,
      createdAt: new Date(),
      status: 'waiting',
    };
    this._jobs.push(job);

    // Procesar asincrónicamente
    setImmediate(() => this._processNext());

    return job;
  }

  /**
   * Registra un handler para procesar jobs (equivalente a Worker en BullMQ).
   */
  process(handler) {
    this._defaultHandler = handler;
  }

  /**
   * Registra listeners de eventos.
   */
  on(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
    return this;
  }

  _emit(event, ...args) {
    for (const cb of this._listeners[event] || []) {
      try { cb(...args); } catch (e) { /* ignore */ }
    }
  }

  async _processNext() {
    if (this._processing) return;
    const job = this._jobs.find((j) => j.status === 'waiting');
    if (!job || !this._defaultHandler) return;

    this._processing = true;
    job.status = 'active';

    try {
      await this._defaultHandler(job);
      job.status = 'completed';
      this._emit('completed', job);
    } catch (err) {
      job.attempts++;
      if (job.attempts < job.maxAttempts) {
        job.status = 'waiting';
        const delay = job.opts?.backoff?.delay || 1000;
        setTimeout(() => this._processNext(), delay * job.attempts);
      } else {
        job.status = 'failed';
        job.failedReason = err.message;
        this._emit('failed', job, err);
        console.error(`[MemoryQueue] Job '${job.name}' failed after ${job.attempts} attempts:`, err.message);
      }
    } finally {
      this._processing = false;
      // Continuar procesando
      setImmediate(() => this._processNext());
    }
  }

  async getJobCounts() {
    const counts = { waiting: 0, active: 0, completed: 0, failed: 0 };
    for (const j of this._jobs) counts[j.status] = (counts[j.status] || 0) + 1;
    return counts;
  }

  async close() {
    this._jobs = [];
    console.log(`[MemoryQueue] '${this.name}' closed`);
  }
}

// ─── Intentar cargar BullMQ y ioredis ────────────────────────────────────────
async function tryLoadBullMQ() {
  try {
    const bullmq = require('bullmq');
    const ioredis = require('ioredis');
    Queue = bullmq.Queue;
    Worker = bullmq.Worker;
    QueueEvents = bullmq.QueueEvents;
    Redis = ioredis;
    return true;
  } catch (err) {
    console.warn('[Queue] BullMQ/ioredis not available:', err.message);
    return false;
  }
}

// ─── Intentar conectar a Redis ────────────────────────────────────────────────
async function tryConnectRedis() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      console.warn('[Queue] Redis connection timeout (3s). Using in-memory fallback.');
      resolve(null);
    }, 3000);

    try {
      const client = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        lazyConnect: true,
        retryStrategy: () => null, // Desactiva reconexiones automáticas en el test inicial
      });

      client.on('error', (err) => {
        clearTimeout(timeout);
        console.warn('[Queue] Redis connection error:', err.message);
        try { client.disconnect(false); } catch (_) {}
        resolve(null);
      });

      client.connect().then(() => {
        clearTimeout(timeout);
        console.log(`[Queue] Redis connected: ${redisUrl}`);
        resolve(client);
      }).catch((err) => {
        clearTimeout(timeout);
        console.warn('[Queue] Redis connect failed:', err.message);
        try { client.disconnect(false); } catch (_) {}
        resolve(null);
      });
    } catch (err) {
      clearTimeout(timeout);
      console.warn('[Queue] Redis instantiation error:', err.message);
      resolve(null);
    }
  });
}

// ─── Crear instancias de queues ───────────────────────────────────────────────
function createQueues(connection) {
  const queueNames = ['ingestion', 'enrichment', 'scoring', 'email', 'whatsapp'];
  const instances = {};

  for (const name of queueNames) {
    if (connection) {
      // BullMQ con Redis
      instances[name] = new Queue(`nexuscrm:${name}`, {
        connection,
        defaultJobOptions: {
          removeOnComplete: { count: 500 },
          removeOnFail: { count: 100 },
        },
      });
    } else {
      // Fallback in-memory
      instances[name] = new MemoryQueue(`nexuscrm:${name}`);
    }
  }

  return instances;
}

// ─── Workers ──────────────────────────────────────────────────────────────────

/**
 * Ingestion Worker: procesa leads crudos, verifica duplicados, inserta en DB, encola enrichment.
 */
async function processIngestion(job) {
  const { leadId, email, phone, name, company, position, source, metadata = {} } = job.data;

  if (!dbPool) {
    throw new Error('DB pool not initialized');
  }

  // Verificar duplicado
  if (email) {
    const dup = await dbPool.query(
      'SELECT id FROM leads WHERE email = $1 AND deleted_at IS NULL LIMIT 1',
      [email.toLowerCase()]
    );
    if (dup.rows.length > 0) {
      console.log(`[Ingestion] Skipping duplicate lead: ${email}`);
      return { skipped: true, reason: 'duplicate_email', existingId: dup.rows[0].id };
    }
  }

  // Insertar en DB
  const id = leadId || uuidv4();
  const nameParts = (name || '').trim().split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  await dbPool.query(
    `INSERT INTO leads (id, first_name, last_name, email, phone, company, source, status, score_grade, priority_score, custom_fields)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'new', 'C', 0, $8)`,
    [id, firstName, lastName, email?.toLowerCase(), phone, company, source || 'manual', JSON.stringify(metadata)]
  );

  console.log(`[Ingestion] Lead ingested: ${id} (${email || phone})`);

  // Encolar enrichment
  if (process.env.MOCK_MODE !== 'true' && enrichmentQueue && email) {
    await enrichmentQueue.add(
      'enrich-lead',
      { leadId: id, email, name, company },
      { attempts: 3, backoff: { type: 'exponential', delay: 5000 } }
    );
  }

  return { success: true, leadId: id };
}

/**
 * Enrichment Worker: enriquece datos del lead con APIs externas (simulado en MOCK_MODE).
 */
async function processEnrichment(job) {
  const { leadId, email, name, company } = job.data;

  if (process.env.MOCK_MODE === 'true') {
    // Datos simulados en MOCK_MODE
    const mockData = {
      linkedin_url: `https://linkedin.com/in/${name?.toLowerCase().replace(/\s/g, '-')}`,
      company_size: ['1-10', '11-50', '51-200', '201-500', '500+'][Math.floor(Math.random() * 5)],
      industry: ['Technology', 'Finance', 'Healthcare', 'Retail', 'Manufacturing'][Math.floor(Math.random() * 5)],
      annual_revenue: Math.floor(Math.random() * 10000000),
      enriched_at: new Date().toISOString(),
      enrichment_source: 'mock',
    };

    if (dbPool) {
      await dbPool.query(
        `INSERT INTO enrichment (id, lead_id, linkedin_url, company_size, industry, annual_revenue, enriched_at, enrichment_source)
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
         ON CONFLICT (lead_id) DO UPDATE SET
           linkedin_url = EXCLUDED.linkedin_url,
           company_size = EXCLUDED.company_size,
           industry = EXCLUDED.industry,
           annual_revenue = EXCLUDED.annual_revenue,
           enriched_at = NOW()`,
        [uuidv4(), leadId, mockData.linkedin_url, mockData.company_size, mockData.industry, mockData.annual_revenue, mockData.enrichment_source]
      );
    }

    // Encolar scoring
    if (scoringQueue) {
      await scoringQueue.add('score-lead', { leadId, enrichmentData: mockData }, { attempts: 2 });
    }

    console.log(`[Enrichment] Lead ${leadId} enriched (mock)`);
    return { success: true, leadId, source: 'mock' };
  }

  // Aquí iría la integración real con Clearbit, Hunter, Apollo, etc.
  console.log(`[Enrichment] Skipping real enrichment for ${email} (implement API integration)`);
  return { success: true, leadId, skipped: true };
}

/**
 * Scoring Worker: calcula AI score del lead.
 */
async function processScoring(job) {
  const { leadId, enrichmentData = {} } = job.data;

  // Scoring simulado basado en señales disponibles
  let score = 50; // Base
  if (enrichmentData.company_size === '500+') score += 20;
  if (enrichmentData.annual_revenue > 1000000) score += 15;
  if (enrichmentData.linkedin_url) score += 5;
  score = Math.min(100, Math.max(0, score));

  const grade = score >= 80 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';

  if (dbPool) {
    await dbPool.query(
      `INSERT INTO ai_scores (id, lead_id, score_value, score_grade, rationale, scored_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [uuidv4(), leadId, score, grade, `Auto-scored based on enrichment data. Score: ${score}`]
    );

    // Emitir real-time update
    try {
      const { emitScoreUpdate } = require('./realtime');
      emitScoreUpdate(leadId, { score, grade });
    } catch { /* realtime may not be initialized */ }
  }

  console.log(`[Scoring] Lead ${leadId} scored: ${score} (${grade})`);
  return { success: true, leadId, score, grade };
}

// ─── setupQueues ──────────────────────────────────────────────────────────────
/**
 * Inicializa todas las queues y workers.
 * Intenta Redis primero, hace fallback a MemoryQueue.
 * @param {Pool} pool - PostgreSQL connection pool
 */
async function setupQueues(pool) {
  dbPool = pool;

  const bullmqAvailable = await tryLoadBullMQ();
  let connection = null;

  if (bullmqAvailable) {
    connection = await tryConnectRedis();
  }

  isUsingRedis = !!connection;
  redisConnection = connection;

  if (isUsingRedis) {
    console.log('[Queue] ✅ Using BullMQ + Redis backend');
  } else {
    console.log('[Queue] ⚠️  Using in-memory queue fallback (data will be lost on restart)');
  }

  // Crear instancias de queues
  const queues = createQueues(connection);
  ingestionQueue = queues.ingestion;
  enrichmentQueue = queues.enrichment;
  scoringQueue = queues.scoring;
  emailQueue = queues.email;
  whatsappQueue = queues.whatsapp;

  // Crear workers si usamos BullMQ con Redis
  if (isUsingRedis && Worker && connection) {
    const workerOpts = { connection, concurrency: 5 };

    const ingestionWorker = new Worker('nexuscrm:ingestion', processIngestion, workerOpts);
    const enrichmentWorker = new Worker('nexuscrm:enrichment', processEnrichment, { ...workerOpts, concurrency: 3 });
    const scoringWorker = new Worker('nexuscrm:scoring', processScoring, { ...workerOpts, concurrency: 10 });

    for (const worker of [ingestionWorker, enrichmentWorker, scoringWorker]) {
      worker.on('completed', (job) => console.log(`[Worker] Job '${job.name}' completed (${job.id})`));
      worker.on('failed', (job, err) => console.error(`[Worker] Job '${job?.name}' failed:`, err.message));
      workers.push(worker);
    }

    console.log('[Queue] Workers started: ingestion, enrichment, scoring');
  } else if (!isUsingRedis) {
    // Registrar handlers en MemoryQueue
    ingestionQueue.process(processIngestion);
    enrichmentQueue.process(processEnrichment);
    scoringQueue.process(processScoring);
    console.log('[Queue] MemoryQueue handlers registered');
  }
}

// ─── closeQueues ──────────────────────────────────────────────────────────────
async function closeQueues() {
  // Cerrar workers
  for (const worker of workers) {
    try { await worker.close(); } catch { /* ignore */ }
  }

  // Cerrar queues
  for (const queue of [ingestionQueue, enrichmentQueue, scoringQueue, emailQueue, whatsappQueue]) {
    if (queue && typeof queue.close === 'function') {
      try { await queue.close(); } catch { /* ignore */ }
    }
  }

  // Cerrar conexión Redis
  if (redisConnection && typeof redisConnection.quit === 'function') {
    try { await redisConnection.quit(); } catch { /* ignore */ }
  }

  console.log('[Queue] All queues and workers closed');
}

module.exports = {
  setupQueues,
  closeQueues,
  get ingestionQueue() { return ingestionQueue; },
  get enrichmentQueue() { return enrichmentQueue; },
  get scoringQueue() { return scoringQueue; },
  get emailQueue() { return emailQueue; },
  get whatsappQueue() { return whatsappQueue; },
  get isUsingRedis() { return isUsingRedis; },
};
