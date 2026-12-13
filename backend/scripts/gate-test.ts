import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { OlostepClient } from '../src/integrations/olostep/olostep-client.js';

const query = process.argv[2] ?? 'grocery stores in Johar Town, Lahore, Pakistan';

const started = Date.now();
const response = await new OlostepClient().discover(query);
const links = response.result.links.slice(0, 20);
await mkdir('var', { recursive: true });
const payload = {
  query,
  retrievedAt: new Date().toISOString(),
  durationMs: Date.now() - started,
  creditsConsumed: response.credits_consumed ?? null,
  links: links.map((link) => ({ url: link.url, title: link.title ?? null, description: link.description ?? null }))
};
await writeFile('var/gate-test.json', JSON.stringify(payload, null, 2));

const hostOf = (value: string) => { try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return 'invalid'; } };
const unique = [...new Set(links.map((link) => hostOf(link.url)))];
console.log(JSON.stringify({ query, count: links.length, uniqueHosts: unique.length, hosts: unique, durationMs: payload.durationMs, credits: payload.creditsConsumed }, null, 2));
