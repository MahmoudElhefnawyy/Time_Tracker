import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env';
import { errorHandler } from './lib/errors';
import { authRoutes } from './routes/auth';
import { employeeRoutes } from './routes/employees';
import { reportRoutes } from './routes/reports';
import { shiftRoutes } from './routes/shifts';
import { timeEntryRoutes } from './routes/timeEntries';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
  });

  const allowedOrigins =
    env.CORS_ORIGIN === '*'
      ? true
      : env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

  app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ['X-Storage-Path', 'Content-Disposition'],
  });

  app.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024,
    },
  });

  app.setErrorHandler(errorHandler);

  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      statusCode: 404,
      error: 'Not Found',
      message: `Route ${request.method} ${request.url} not found`,
    });
  });

  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  app.register(authRoutes);
  app.register(shiftRoutes);
  app.register(timeEntryRoutes);
  app.register(reportRoutes);
  app.register(employeeRoutes);

  return app;
}
