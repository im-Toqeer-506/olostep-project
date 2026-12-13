import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = (value: unknown) => value === '' ? undefined : value;
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  HOST: z.string().min(1).default('127.0.0.1'),
  MONGODB_URI: optionalUrl,
  REDIS_URL: optionalUrl,
  OLOSTEP_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  CLIENT_URL: z.string().url().default('http://localhost:3000'),
  SEARCH_CACHE_TTL: z.coerce.number().int().positive().default(1800),
  BUSINESS_CACHE_TTL: z.coerce.number().int().positive().default(3600),
  ANALYTICS_CACHE_TTL: z.coerce.number().int().positive().default(3600),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  OLOSTEP_REQUEST_BUDGET: z.coerce.number().int().min(1).max(10).default(3)
});

export type Env = z.infer<typeof schema>;
export const env = schema.parse(process.env);

export function missingInfrastructure(): string[] {
  return ['MONGODB_URI', 'REDIS_URL', 'OLOSTEP_API_KEY'].filter((key) => !env[key as keyof Env]);
}
