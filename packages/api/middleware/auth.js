/**
 * NexusCRM - Auth Middleware
 * JWT verification, API Key validation, and webhook HMAC signature verification.
 */

'use strict';

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'nexuscrm-dev-secret-change-in-production';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';

// ─── verifyToken ──────────────────────────────────────────────────────────────
/**
 * Middleware: Verifica Bearer JWT en Authorization header.
 * En development (NODE_ENV=development), es opcional si no hay header.
 */
function verifyToken(req, res, next) {
  // Skip en modo desarrollo si no hay header
  if (process.env.NODE_ENV === 'development' && !req.headers.authorization) {
    req.user = { id: 'dev-user', role: 'admin', email: 'dev@nexuscrm.local' };
    return next();
  }

  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header is required',
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header must be: Bearer <token>',
    });
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'TokenExpired',
        message: 'JWT token has expired. Please login again.',
        expiredAt: err.expiredAt,
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'InvalidToken',
        message: 'JWT token is invalid or malformed',
      });
    }
    return res.status(401).json({
      error: 'AuthError',
      message: 'Token verification failed',
    });
  }
}

// ─── verifyApiKey ──────────────────────────────────────────────────────────────
/**
 * Middleware: Verifica X-API-Key header como alternativa al JWT.
 * Útil para integraciones machine-to-machine.
 */
function verifyApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  const validApiKey = process.env.API_KEY;

  // Skip en desarrollo si no hay API key configurada
  if (process.env.NODE_ENV === 'development' && !validApiKey) {
    req.user = { id: 'apikey-user', role: 'integration', source: 'api-key' };
    return next();
  }

  if (!apiKey) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'X-API-Key header is required',
    });
  }

  // Usar comparación timing-safe para evitar timing attacks
  const provided = Buffer.from(apiKey);
  const expected = Buffer.from(validApiKey || '');

  if (provided.length !== expected.length) {
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Invalid API Key',
    });
  }

  try {
    if (crypto.timingSafeEqual(provided, expected)) {
      req.user = { id: 'apikey-user', role: 'integration', source: 'api-key' };
      return next();
    }
  } catch {
    // timingSafeEqual lanza si los buffers tienen distinto length
  }

  return res.status(403).json({
    error: 'Forbidden',
    message: 'Invalid API Key',
  });
}

// ─── verifyWebhookHMAC ────────────────────────────────────────────────────────
/**
 * Middleware factory: Verifica firma HMAC-SHA256 en webhooks.
 * @param {string} secretEnvVar - Nombre de la env var con el secret
 * @param {string} headerName - Nombre del header con la firma (default: X-Hub-Signature-256)
 * @returns {Function} Express middleware
 */
function verifyWebhookHMAC(secretEnvVar = 'META_APP_SECRET', headerName = 'x-hub-signature-256') {
  return (req, res, next) => {
    const secret = process.env[secretEnvVar];

    // En desarrollo sin secret configurado, permitir
    if (process.env.NODE_ENV === 'development' && !secret) {
      console.warn(`[Auth] HMAC skipped in development (${secretEnvVar} not set)`);
      return next();
    }

    if (!secret) {
      return res.status(500).json({
        error: 'ServerConfigError',
        message: `Webhook secret '${secretEnvVar}' not configured`,
      });
    }

    const signature = req.headers[headerName];
    if (!signature) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: `Missing ${headerName} header`,
      });
    }

    const rawBody = req.rawBody || (req.body ? JSON.stringify(req.body) : '');
    const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody);

    const expected = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
    const provided = signature;

    let valid = false;
    try {
      valid = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
    } catch {
      valid = false;
    }

    if (!valid) {
      console.warn(`[Auth] HMAC verification failed for ${req.path}`);
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'HMAC signature verification failed',
      });
    }

    next();
  };
}

// ─── requireRole ──────────────────────────────────────────────────────────────
/**
 * Middleware factory: Requiere que el usuario tenga uno de los roles especificados.
 * Debe usarse después de verifyToken o verifyApiKey.
 * @param {...string} roles - Roles permitidos
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Not authenticated' });
    }

    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access requires one of: ${roles.join(', ')}`,
        yourRole: req.user.role,
      });
    }

    next();
  };
}

// ─── authOrApiKey ─────────────────────────────────────────────────────────────
/**
 * Middleware combinado: acepta JWT Bearer O API Key.
 * Prueba JWT primero, luego API Key como fallback.
 */
function authOrApiKey(req, res, next) {
  const hasBearer = req.headers.authorization?.toLowerCase().startsWith('bearer ');
  const hasApiKey = !!req.headers['x-api-key'];

  if (hasBearer) {
    return verifyToken(req, res, next);
  }
  if (hasApiKey) {
    return verifyApiKey(req, res, next);
  }

  // En desarrollo, permitir sin auth
  if (process.env.NODE_ENV === 'development') {
    req.user = { id: 'dev-user', role: 'admin', email: 'dev@nexuscrm.local' };
    return next();
  }

  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Provide a Bearer token or X-API-Key header',
  });
}

// ─── generateToken ────────────────────────────────────────────────────────────
/**
 * Genera un JWT token para un usuario dado.
 * @param {Object} payload - Payload del token
 * @param {string} [expiry] - Expiración (default: JWT_EXPIRY env var)
 * @returns {string} JWT token
 */
function generateToken(payload, expiry = JWT_EXPIRY) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: expiry });
}

module.exports = {
  verifyToken,
  verifyApiKey,
  verifyWebhookHMAC,
  requireRole,
  authOrApiKey,
  generateToken,
};
