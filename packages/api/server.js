/**
 * NexusCRM API Server
 * Express server with Socket.io, rate limiting, compression, and graceful shutdown.
 */

'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Pool } = require('pg');
const { initSocket } = require('./middleware/realtime');
const { setupQueues, ingestionQueue, enrichmentQueue } = require('./middleware/queueSetup');

// ─── App & Server ─────────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);
const PORT = process.env.API_PORT || 3001;

// ─── PostgreSQL Pool ───────────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://nexus:nexuspass@localhost:5433/nexuscrm',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected error on idle client:', err.message);
});

pool.on('connect', () => {
  console.log('[DB] New client connected to PostgreSQL pool');
});

// Export pool so routes can use it
app.set('db', pool);

// ─── Trust Proxy ──────────────────────────────────────────────────────────────
app.set('trust proxy', 1);

// ─── Security Middleware ───────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

// ─── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS policy: origin '${origin}' not allowed`));
      }
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Hub-Signature-256'],
    credentials: true,
    optionsSuccessStatus: 200,
  })
);

// ─── Compression ──────────────────────────────────────────────────────────────
app.use(compression({ level: 6, threshold: 1024 }));

// ─── Body Parsers ─────────────────────────────────────────────────────────────
// Raw body needed for webhook HMAC verification - must come before json()
app.use(
  '/webhooks',
  express.raw({ type: 'application/json', limit: '5mb' }),
  (req, _res, next) => {
    if (req.body && Buffer.isBuffer(req.body)) {
      req.rawBody = req.body;
      try {
        req.body = JSON.parse(req.body.toString('utf8'));
      } catch {
        req.body = {};
      }
    }
    next();
  }
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Logging ──────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many webhook requests, please try again later.' },
  keyGenerator: (req) => req.ip,
});

const generalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
  skip: (req) => req.path === '/health',
});

app.use('/webhooks', webhookLimiter);
app.use('/api', generalLimiter);

// ─── Socket.io ────────────────────────────────────────────────────────────────
initSocket(server);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', async (req, res) => {
  let dbStatus = 'ok';
  let dbLatencyMs = null;

  try {
    const start = Date.now();
    await pool.query('SELECT 1');
    dbLatencyMs = Date.now() - start;
  } catch (err) {
    dbStatus = 'error';
    console.error('[Health] DB check failed:', err.message);
  }

  let queueStatus = 'unknown';
  try {
    const { isUsingRedis } = require('./middleware/queueSetup');
    queueStatus = isUsingRedis ? 'redis' : 'memory-fallback';
  } catch {
    queueStatus = 'unavailable';
  }

  const statusCode = dbStatus === 'ok' ? 200 : 503;

  res.status(statusCode).json({
    status: dbStatus === 'ok' ? 'healthy' : 'degraded',
    uptime: Math.floor(process.uptime()),
    version: process.env.npm_package_version || '1.0.0',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
      },
      queue: {
        status: queueStatus,
      },
    },
    environment: process.env.NODE_ENV || 'development',
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
const leadsRouter = require('./routes/leads');
const analyticsRouter = require('./routes/analytics');
const campaignsRouter = require('./routes/campaigns');
const webhooksRouter = require('./routes/webhooks');

app.use('/api/leads', leadsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/webhooks', webhooksRouter);

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} does not exist`,
    timestamp: new Date().toISOString(),
  });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || err.status || 500;
  const isDev = process.env.NODE_ENV === 'development';

  console.error(`[Error] ${req.method} ${req.path} →`, err.message);
  if (isDev) console.error(err.stack);

  res.status(statusCode).json({
    error: err.name || 'InternalServerError',
    message: err.message || 'An unexpected error occurred',
    ...(isDev && { stack: err.stack }),
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
  });
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n[Server] Received ${signal}. Starting graceful shutdown...`);

  // Stop accepting new connections
  server.close(async (err) => {
    if (err) {
      console.error('[Server] Error closing HTTP server:', err.message);
    } else {
      console.log('[Server] HTTP server closed');
    }

    // Close DB pool
    try {
      await pool.end();
      console.log('[DB] Connection pool closed');
    } catch (dbErr) {
      console.error('[DB] Error closing pool:', dbErr.message);
    }

    // Close queues
    try {
      const { closeQueues } = require('./middleware/queueSetup');
      if (typeof closeQueues === 'function') {
        await closeQueues();
        console.log('[Queue] All queues closed');
      }
    } catch (qErr) {
      console.error('[Queue] Error closing queues:', qErr.message);
    }

    console.log('[Server] Graceful shutdown complete. Exiting.');
    process.exit(err ? 1 : 0);
  });

  // Force exit after 10 seconds
  setTimeout(() => {
    console.error('[Server] Forced shutdown after 10s timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught exception:', err.message);
  console.error(err.stack);
  gracefulShutdown('uncaughtException');
});
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled rejection:', reason);
});

// ─── Bootstrap ────────────────────────────────────────────────────────────────
async function bootstrap() {
  try {
    // Setup queues (Redis or in-memory fallback)
    try {
      await setupQueues(pool);
    } catch (qErr) {
      console.warn('[Bootstrap] Queue setup failed, but continuing with memory fallback:', qErr.message);
    }

    // Verify DB connection
    await pool.query('SELECT NOW()');
    console.log('[DB] PostgreSQL connected successfully');

    // Start HTTP server
    server.listen(PORT, () => {
      console.log(`\n╔══════════════════════════════════════════╗`);
      console.log(`║        NexusCRM API Server               ║`);
      console.log(`╠══════════════════════════════════════════╣`);
      console.log(`║  Port    : ${String(PORT).padEnd(30)}║`);
      console.log(`║  ENV     : ${String(process.env.NODE_ENV || 'development').padEnd(30)}║`);
      console.log(`║  Mock    : ${String(process.env.MOCK_MODE === 'true').padEnd(30)}║`);
      console.log(`╚══════════════════════════════════════════╝\n`);
    });
  } catch (err) {
    console.error('[Bootstrap] Fatal error during startup:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

bootstrap();

module.exports = { app, server, pool };
