import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { classifySource, summarize, type SourceKind, type SourceState, type DeadReason } from '../src/pipeline/classify.js';
import { verifySource } from '../src/integrations/verify/verify-source.js';

type GateLink = { url: string; title: string | null; description: string | null };
type GateRun = { query: string; retrievedAt: string; links: GateLink[] };

type Card = {
  cardId: string;
  url: string;
  title: string | null;
  description: string | null;
  kind: SourceKind;
  state: SourceState;
  finalUrl: string | null;
  statusCode: number | null;
  ms: number | null;
  checkedAt: string | null;
  reason: DeadReason | null;
};

const input = process.argv[2] ?? 'var/gate-test.json';
const output = process.argv[3] ?? '../frontend/public/recorded-run.json';
const run = JSON.parse(await readFile(input, 'utf8')) as GateRun;

const cards: Card[] = run.links.map((link) => ({
  cardId: randomUUID(),
  url: link.url,
  title: link.title,
  description: link.description,
  kind: classifySource(link.url),
  state: 'found',
  finalUrl: null,
  statusCode: null,
  ms: null,
  checkedAt: null,
  reason: null
}));

let next = 0;
await Promise.all(Array.from({ length: Math.min(6, cards.length) }, async () => {
  while (next < cards.length) {
    const card = cards[next];
    next += 1;
    if (!card) continue;
    const result = await verifySource(card.url, { timeoutMs: 12_000 });
    card.kind = classifySource(result.finalUrl || card.url, result.title);
    card.state = result.state;
    card.finalUrl = result.finalUrl;
    card.statusCode = result.statusCode;
    card.ms = result.ms;
    card.reason = result.reason;
    card.checkedAt = new Date().toISOString();
    process.stderr.write(`${result.state.padEnd(9)} ${result.statusCode ?? '—'} ${card.url}\n`);
  }
}));

const payload = {
  recordedAt: new Date().toISOString(),
  query: run.query,
  sourceRunAt: run.retrievedAt,
  cards,
  counts: summarize(cards)
};
await writeFile(output, JSON.stringify(payload, null, 2));
process.stderr.write(`\n${payload.counts.found} cards → ${output}\n`);
process.stderr.write(`${payload.counts.directorySocial} directory/social · ${payload.counts.official} official · ${payload.counts.live} live · ${payload.counts.dead} dead · ${payload.counts.blocked} blocked\n`);
