import { createHash } from 'node:crypto';
import { getRedis } from '../config/redis.js';
import { logger } from '../utils/logger.js';

export const cacheKey = (namespace: string, value: string) => `shoptrace:v1:${namespace}:${createHash('sha256').update(value).digest('hex')}`;
export async function cacheGet<T>(key: string): Promise<T | undefined> {
  try { const data = await getRedis()?.get(key); return data ? JSON.parse(data) as T : undefined; }
  catch { logger.warn('Redis cache read failed'); return undefined; }
}
export async function cacheSet(key: string, value: unknown, ttl: number): Promise<void> {
  try { await getRedis()?.set(key, JSON.stringify(value), 'EX', ttl); } catch { logger.warn('Redis cache write failed'); }
}
export async function cacheDelete(key: string): Promise<void> { try { await getRedis()?.del(key); } catch { logger.warn('Redis cache invalidation failed'); } }
