/**
 * NexusCRM - Real-time Middleware (Socket.io)
 * Singleton para Socket.io con rooms, eventos tipados y helper functions.
 */

'use strict';

const { Server } = require('socket.io');

// ─── Singleton instance ───────────────────────────────────────────────────────
let io = null;

// Estadísticas de conexiones
const stats = {
  totalConnections: 0,
  currentConnections: 0,
  eventsEmitted: 0,
};

// ─── initSocket ───────────────────────────────────────────────────────────────
/**
 * Inicializa Socket.io con el servidor HTTP y configura CORS + rooms.
 * Debe llamarse una sola vez en bootstrap del server.
 * @param {http.Server} server - Instancia del servidor HTTP
 * @returns {Server} instancia de Socket.io
 */
function initSocket(server) {
  if (io) {
    console.warn('[Realtime] Socket.io already initialized. Returning existing instance.');
    return io;
  }

  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim());

  io = new Server(server, {
    cors: {
      origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6, // 1 MB
  });

  // ─── Middleware de autenticación opcional ─────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;

    // En desarrollo, permitir sin token
    if (process.env.NODE_ENV === 'development' && !token) {
      socket.user = { id: 'dev-user', role: 'admin' };
      return next();
    }

    if (!token && process.env.NODE_ENV !== 'development') {
      return next(new Error('Authentication required'));
    }

    // Verificar JWT si está disponible
    try {
      const jwt = require('jsonwebtoken');
      const secret = process.env.JWT_SECRET || 'nexuscrm-dev-secret-change-in-production';
      socket.user = jwt.verify(token, secret);
    } catch (err) {
      // En desarrollo, continuar aunque el token sea inválido
      if (process.env.NODE_ENV === 'development') {
        socket.user = { id: 'dev-user', role: 'admin' };
      } else {
        return next(new Error('Invalid token'));
      }
    }

    next();
  });

  // ─── Connection handler ───────────────────────────────────────────────────
  io.on('connection', (socket) => {
    stats.totalConnections++;
    stats.currentConnections++;

    const userId = socket.user?.id || socket.id;
    console.log(`[Realtime] Client connected: ${socket.id} (user: ${userId})`);

    // Unirse a room general de leads
    socket.join('leads');
    socket.join('analytics');

    // Enviar estado inicial al conectarse
    socket.emit('connection:established', {
      socketId: socket.id,
      userId,
      rooms: ['leads', 'analytics'],
      serverTime: new Date().toISOString(),
    });

    // ─── Client → Server events ─────────────────────────────────────────────

    // Suscribirse a actualizaciones de un lead específico
    socket.on('lead:subscribe', (leadId) => {
      if (typeof leadId === 'string' && leadId.length > 0) {
        socket.join(`lead:${leadId}`);
        socket.emit('lead:subscribed', { leadId });
        console.log(`[Realtime] ${socket.id} subscribed to lead:${leadId}`);
      }
    });

    // Desuscribirse de un lead específico
    socket.on('lead:unsubscribe', (leadId) => {
      if (typeof leadId === 'string') {
        socket.leave(`lead:${leadId}`);
        socket.emit('lead:unsubscribed', { leadId });
      }
    });

    // Ping/pong manual
    socket.on('ping', (callback) => {
      if (typeof callback === 'function') {
        callback({ pong: true, serverTime: new Date().toISOString() });
      } else {
        socket.emit('pong', { serverTime: new Date().toISOString() });
      }
    });

    // Disconnect handler
    socket.on('disconnect', (reason) => {
      stats.currentConnections = Math.max(0, stats.currentConnections - 1);
      console.log(`[Realtime] Client disconnected: ${socket.id} — reason: ${reason}`);
    });

    socket.on('error', (err) => {
      console.error(`[Realtime] Socket error (${socket.id}):`, err.message);
    });
  });

  console.log('[Realtime] Socket.io initialized');
  return io;
}

// ─── getIO ────────────────────────────────────────────────────────────────────
/**
 * Retorna la instancia singleton de Socket.io.
 * @returns {Server|null}
 */
function getIO() {
  return io;
}

// ─── emitLeadUpdate ───────────────────────────────────────────────────────────
/**
 * Emite actualización de lead a la sala 'leads' y a la sala específica del lead.
 * @param {string} leadId
 * @param {Object} data
 */
function emitLeadUpdate(leadId, data) {
  if (!io) return;

  stats.eventsEmitted++;
  const payload = { leadId, data, timestamp: new Date().toISOString() };

  io.to('leads').emit('lead:updated', payload);
  io.to(`lead:${leadId}`).emit('lead:updated', payload);
}

// ─── emitNewInteraction ───────────────────────────────────────────────────────
/**
 * Emite nueva interacción a la sala del lead y a la sala general.
 * @param {string} leadId
 * @param {Object} interaction
 */
function emitNewInteraction(leadId, interaction) {
  if (!io) return;

  stats.eventsEmitted++;
  const payload = {
    leadId,
    interaction,
    timestamp: new Date().toISOString(),
  };

  io.to(`lead:${leadId}`).emit('interaction:new', payload);
  io.to('leads').emit('interaction:new', payload);
}

// ─── emitScoreUpdate ─────────────────────────────────────────────────────────
/**
 * Emite actualización de score AI a la sala del lead y a la sala general.
 * @param {string} leadId
 * @param {{ score: number, grade: string }} scoreData
 */
function emitScoreUpdate(leadId, scoreData) {
  if (!io) return;

  stats.eventsEmitted++;
  const payload = {
    leadId,
    score: scoreData.score,
    grade: scoreData.grade,
    reasoning: scoreData.reasoning,
    timestamp: new Date().toISOString(),
  };

  io.to(`lead:${leadId}`).emit('score:updated', payload);
  io.to('leads').emit('score:updated', payload);
}

// ─── emitStatusChange ────────────────────────────────────────────────────────
/**
 * Emite cambio de status de lead.
 * @param {string} leadId
 * @param {string} previousStatus
 * @param {string} newStatus
 * @param {Object} lead - Datos actualizados del lead
 */
function emitStatusChange(leadId, previousStatus, newStatus, lead = {}) {
  if (!io) return;

  stats.eventsEmitted++;
  const payload = {
    leadId,
    previousStatus,
    newStatus,
    lead,
    timestamp: new Date().toISOString(),
  };

  io.to('leads').emit('lead:status_changed', payload);
  io.to(`lead:${leadId}`).emit('lead:status_changed', payload);
}

// ─── emitBroadcast ────────────────────────────────────────────────────────────
/**
 * Emite un evento a todos los clientes conectados.
 * @param {string} event - Nombre del evento
 * @param {Object} data - Payload
 */
function emitBroadcast(event, data) {
  if (!io) return;
  stats.eventsEmitted++;
  io.emit(event, { ...data, timestamp: new Date().toISOString() });
}

// ─── getStats ─────────────────────────────────────────────────────────────────
/**
 * Retorna estadísticas de conexión.
 */
function getStats() {
  return {
    ...stats,
    initialized: !!io,
  };
}

module.exports = {
  initSocket,
  getIO,
  emitLeadUpdate,
  emitNewInteraction,
  emitScoreUpdate,
  emitStatusChange,
  emitBroadcast,
  getStats,
};
