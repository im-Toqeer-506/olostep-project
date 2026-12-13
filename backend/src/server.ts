import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectMongo, disconnectMongo } from './config/mongodb.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { logger } from './utils/logger.js';
import { startSearchWorker } from './modules/search/search.worker.js';

const app = createApp();
const server = app.listen(env.PORT, env.HOST, () => logger.info('API listening', { host: env.HOST, port: env.PORT }));
const stopWorker = startSearchWorker();
void connectMongo().catch(() => logger.warn('MongoDB unavailable; API will report not ready'));
void connectRedis().catch(() => logger.warn('Redis unavailable; cache will be bypassed'));
async function shutdown() { stopWorker(); server.close(); await Promise.all([disconnectMongo(), disconnectRedis()]); process.exit(0); }
process.once('SIGINT', () => void shutdown()); process.once('SIGTERM', () => void shutdown());
