import { OlostepClient } from '../src/integrations/olostep/olostep-client.js';
import { env } from '../src/config/env.js';

async function main() {
  const client = new OlostepClient();
  const queries = ['Grocery stores in Johar Town Lahore Pakistan', 'Supermarkets in Johar Town Lahore', 'Kiryana stores in Johar Town Lahore'];
  let calls = 0;
  for (const query of queries) {
    if (calls >= Math.min(env.OLOSTEP_REQUEST_BUDGET, 10)) break;
    calls++;
    try {
      const result = await client.discover(query);
      console.log(JSON.stringify({ query, id: result.id, credits: result.credits_consumed, links: result.result.links.slice(0, 3) }));
    } catch (error) { console.error(JSON.stringify({ query, error: error instanceof Error ? error.message : 'failed' })); }
  }
  if (calls < Math.min(env.OLOSTEP_REQUEST_BUDGET, 10)) {
    calls++;
    try { console.log(JSON.stringify({ scrape: await client.extractBusiness('https://grocer.pk/grocery-stores-in-johar-town') })); }
    catch (error) { console.error(JSON.stringify({ scrapeError: error instanceof Error ? error.message : 'failed' })); }
  }
  console.log(JSON.stringify({ requestsAttempted: calls }));
}
void main();
