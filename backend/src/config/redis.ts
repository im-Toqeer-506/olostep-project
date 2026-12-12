import { Redis } from 'ioredis';
import { env } from './env.js';

let client: Redis | undefined;

export function getRedis(): Redis | undefined {
  if (!env.REDIS_URL) return undefined;
  client ??= new Redis(env.REDIS_URL, {
    connectTimeout: 5_000,
    maxRetriesPerRequest: 1,
    retryStrategy: (attempt: number) => attempt > 2 ? null : attempt * 250,
    lazyConnect: true
  });
  client.on('error', () => undefined); // callers degrade safely to MongoDB
  return client;
}

export async function connectRedis(): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;
  if (redis.status === 'wait') await redis.connect();
  return await redis.ping() === 'PONG';
}

export async function disconnectRedis(): Promise<void> { await client?.quit(); client = undefined; }

export function redisReady(): boolean { return client?.status === 'ready'; }
