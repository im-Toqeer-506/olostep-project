import { connectMongo, disconnectMongo } from '../src/config/mongodb.js';
import { connectRedis, disconnectRedis, getRedis } from '../src/config/redis.js';
import { env } from '../src/config/env.js';
import { randomUUID } from 'node:crypto';

async function main() {
  const mongo = env.MONGODB_URI ? await connectMongo().then(() => 'connected').catch(() => 'failed') : 'not configured';
  const redis = env.REDIS_URL ? await connectRedis().then(async (ok) => {
    if (!ok) return 'failed';
    const key = `shoptrace:v1:connection-check:${randomUUID()}`;
    await getRedis()?.set(key, 'ok', 'EX', 60);
    const value = await getRedis()?.get(key);
    return value === 'ok' ? 'connected (ping and expiring key verified)' : 'failed';
  }).catch(() => 'failed') : 'not configured';
  console.log(JSON.stringify({ mongo, redis }));
  await Promise.all([disconnectMongo(), disconnectRedis()]);
}
void main();
