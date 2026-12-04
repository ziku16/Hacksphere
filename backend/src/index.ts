import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import { operationsRoutes } from './routes/operations.js';
import { closeDatabase } from './db/database.js';
import dotenv from 'dotenv';

dotenv.config();

const app = Fastify({
  logger: {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    },
  },
});

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Allow the existing Next.js frontend (localhost:3000) to call the API on 3001.
// Keep the origin configurable for deployed environments without adding a new dependency.
app.addHook('onRequest', async (request, reply) => {
  const origin = process.env.CORS_ORIGIN || 'http://localhost:3000';
  reply.header('Access-Control-Allow-Origin', origin);
  reply.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  reply.header('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (request.method === 'OPTIONS') return reply.code(204).send();
});

// Register routes
async function registerRoutes() {
  await app.register(multipart, {
    limits: {
      files: 1,
      fields: 0,
      parts: 1,
      fileSize: MAX_UPLOAD_BYTES,
    },
  });
  await app.register(operationsRoutes);
}

// Global error handler
app.setErrorHandler((error, request, reply) => {
  request.log.error(error);
  return reply.status(500).send({
    success: false,
    error: error.message,
    message: 'Internal server error',
  });
});

// Graceful shutdown
const shutdown = async () => {
  app.log.info('Shutting down...');
  await closeDatabase();
  await app.close();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
async function start() {
  try {
    await registerRoutes();
    const port = parseInt(process.env.PORT || '3001', 10);
    await app.listen({ port, host: '0.0.0.0' });
    app.log.info(`ReliefOps AI Backend running on http://localhost:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
