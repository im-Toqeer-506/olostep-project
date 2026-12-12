import { env } from '../src/config/env.js';
import { OlostepClient } from '../src/integrations/olostep/olostep-client.js';

async function main() {
  if (!env.OLOSTEP_API_KEY) { console.log('OLOSTEP_API_KEY is not configured; live experiment skipped.'); return; }
  const client = new OlostepClient();
  const result = await client.discover('Grocery stores and supermarkets in Johar Town Lahore Pakistan');
  console.log(JSON.stringify({ id: result.id, creditsConsumed: result.credits_consumed ?? null, links: result.result.links.slice(0, env.OLOSTEP_REQUEST_BUDGET).map(({ url, title, description }) => ({ url, title, description })) }, null, 2));
}
void main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : 'Olostep experiment failed'); process.exitCode = 1; });
