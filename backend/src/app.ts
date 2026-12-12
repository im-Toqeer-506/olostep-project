import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { env, missingInfrastructure } from './config/env.js';
import { mongoReady } from './config/mongodb.js';
import { redisReady } from './config/redis.js';
import { errorHandler, notFound } from './middlewares/error-handler.js';
import { requestId } from './middlewares/request-id.js';
import searchRoutes from './modules/search/search.routes.js';
import businessRoutes from './modules/business/business.routes.js';
import categoryRoutes from './modules/business/categories.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import leadsRoutes from './modules/leads/leads.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.CLIENT_URL, methods: ['GET', 'POST'], credentials: false }));
  app.use(express.json({ limit: '100kb', type: 'application/json' }));
  app.use(requestId);
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.get('/health', (_req, res) => res.json({ data: { status: 'ok' } }));
  app.get('/ready', (_req, res) => { const missing = missingInfrastructure(); const dependencies = { mongo: mongoReady(), redis: redisReady(), olostep: Boolean(env.OLOSTEP_API_KEY) }; const ready = missing.length === 0 && dependencies.mongo && dependencies.redis; res.status(ready ? 200 : 503).json({ data: { status: ready ? 'ready' : 'not_ready', dependencies, missingConfiguration: missing } }); });
  app.use('/api/v1/search', searchRoutes);
  app.use('/api/v1/businesses', businessRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/leads', leadsRoutes);
  app.use(notFound); app.use(errorHandler);
  return app;
}
