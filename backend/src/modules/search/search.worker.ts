import { randomUUID } from 'node:crypto';
import { cacheKey, cacheSet } from '../../cache/cache-service.js';
import { env } from '../../config/env.js';
import { mongoReady } from '../../config/mongodb.js';
import { publish, retire } from '../../events/search-events.js';
import { OlostepClient } from '../../integrations/olostep/olostep-client.js';
import { verifySource } from '../../integrations/verify/verify-source.js';
import { classifySource, summarize, type DeadReason, type SourceKind, type SourceState } from '../../pipeline/classify.js';
import { logger } from '../../utils/logger.js';
import { SearchJobModel } from './search-job.model.js';

const MAX_SOURCES = 20;
const CONCURRENCY = 12;
const GLOBAL_DEADLINE_MS = 25_000;
const CARD_DEADLINE_MS = 12_000;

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
  checkedAt: Date | null;
  reason: DeadReason | null;
};

function sanitize(link: { url: string; title?: string | null; description?: string | null }): { url: string; title: string | null; description: string | null } | null {
  try {
    const url = new URL(link.url);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return { url: url.href, title: link.title?.slice(0, 300) ?? null, description: link.description?.slice(0, 1_500) ?? null };
  } catch {
    return null;
  }
}

async function mapPool<T>(items: readonly T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index];
      if (item !== undefined) await worker(item);
    }
  });
  await Promise.all(runners);
}

async function persistCard(jobId: string, cardId: string, patch: Record<string, unknown>): Promise<void> {
  const set = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`sources.$[card].${key}`, value]));
  await SearchJobModel.updateOne({ _id: jobId }, { $set: set }, { arrayFilters: [{ 'card.cardId': cardId }] });
}

async function failJob(jobId: string, stage: string, message: string, error: string): Promise<void> {
  await SearchJobModel.updateOne({ _id: jobId }, { $set: { status: 'failed', error } });
  publish(jobId, 'error', { stage, message });
  retire(jobId);
}

async function completeJob(jobId: string, requestHash: string): Promise<void> {
  const job = await SearchJobModel.findById(jobId).lean();
  if (!job) return;
  const counts = summarize((job.sources ?? []) as Card[]);
  await SearchJobModel.updateOne({ _id: jobId }, { $set: { status: 'completed', counts, completedAt: new Date(), error: null } });
  publish(jobId, 'done', { counts });
  retire(jobId);
  await cacheSet(cacheKey('source-search', requestHash), { id: jobId, status: 'completed' }, env.SEARCH_CACHE_TTL);
}

async function runJob(jobId: string, requestHash: string, query: string, attempts: number): Promise<void> {
  if (attempts > 1) {
    await failJob(jobId, 'worker', 'This search already used its provider request.', 'Provider request limit reached. Start a new search.');
    return;
  }

  let response;
  try {
    response = await new OlostepClient().discover(query);
  } catch {
    logger.warn('Source discovery failed');
    await failJob(jobId, 'olostep', 'The provider could not complete this search.', 'Discovery could not be completed. Please try again later.');
    return;
  }

  const seen = new Set<string>();
  const cards: Card[] = [];
  for (const link of response.result.links) {
    const sanitized = sanitize(link);
    if (!sanitized || seen.has(sanitized.url)) continue;
    seen.add(sanitized.url);
    cards.push({
      cardId: randomUUID(),
      ...sanitized,
      kind: classifySource(sanitized.url),
      state: 'found',
      finalUrl: null,
      statusCode: null,
      ms: null,
      checkedAt: null,
      reason: null
    });
    if (cards.length >= MAX_SOURCES) break;
  }

  await SearchJobModel.updateOne({ _id: jobId }, { $set: { sources: cards } });
  for (const card of cards) publish(jobId, 'found', { cardId: card.cardId, url: card.url, title: card.title, kind: card.kind });

  await SearchJobModel.updateOne({ _id: jobId }, { $set: { 'sources.$[].state': 'classified' } });
  for (const card of cards) publish(jobId, 'classified', { cardId: card.cardId, kind: card.kind });

  const deadline = Date.now() + GLOBAL_DEADLINE_MS;
  const started = new Set<string>();
  await mapPool(cards, CONCURRENCY, async (card) => {
    const remaining = deadline - Date.now();
    if (remaining < 200) return;
    started.add(card.cardId);
    try {
      const result = await verifySource(card.url, { timeoutMs: Math.min(CARD_DEADLINE_MS, remaining) });
      const kind = classifySource(result.finalUrl || card.url, result.title);
      const checkedAt = new Date();
      await persistCard(jobId, card.cardId, {
        kind, state: result.state, finalUrl: result.finalUrl, statusCode: result.statusCode,
        ms: result.ms, checkedAt, reason: result.reason
      });
      publish(jobId, 'checked', {
        cardId: card.cardId, finalUrl: result.finalUrl, statusCode: result.statusCode,
        ms: result.ms, kind, state: result.state, checkedAt, reason: result.reason
      });
    } catch {
      const checkedAt = new Date();
      await persistCard(jobId, card.cardId, { state: 'dead', reason: 'http', checkedAt });
      publish(jobId, 'checked', { cardId: card.cardId, finalUrl: card.url, statusCode: null, ms: null, kind: card.kind, state: 'dead', checkedAt, reason: 'http' });
    }
  });

  for (const card of cards) {
    if (started.has(card.cardId)) continue;
    const checkedAt = new Date();
    await persistCard(jobId, card.cardId, { state: 'dead', reason: 'timeout', checkedAt });
    publish(jobId, 'checked', { cardId: card.cardId, finalUrl: card.url, statusCode: null, ms: null, kind: card.kind, state: 'dead', checkedAt, reason: 'timeout' });
  }

  await completeJob(jobId, requestHash);
}

export function startSearchWorker() {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy || !mongoReady()) return;
    busy = true;
    try {
      // Interrupted requests may have consumed credits. Mark them failed instead of retrying automatically,
      // and tell anyone still listening so the wall does not sit on "checking" forever.
      const stale = await SearchJobModel.find({ sourceDiscovery: true, status: 'processing', startedAt: { $lt: new Date(Date.now() - 120_000) } }).select('_id').lean();
      for (const entry of stale) {
        const result = await SearchJobModel.updateOne({ _id: entry._id, status: 'processing' }, { $set: { status: 'failed', error: 'Discovery was interrupted. Please try again.' } });
        if (result.modifiedCount === 0) continue;
        publish(String(entry._id), 'error', { stage: 'worker', message: 'Discovery was interrupted. Please try again.' });
        retire(String(entry._id));
      }
      const job = await SearchJobModel.findOneAndUpdate(
        { sourceDiscovery: true, status: 'pending' },
        { $set: { status: 'processing', startedAt: new Date() }, $inc: { attempts: 1 } },
        { new: true, sort: { createdAt: 1 } }
      );
      if (!job) return;
      const query = job.categories.length > 0
        ? `${job.categories.join(' or ')} in ${job.area}, ${job.city}, Pakistan`
        : `${job.product} in ${job.area}, ${job.city}, Pakistan`;
      try {
        await runJob(job.id, job.requestHash, query, job.attempts);
      } catch {
        logger.warn('Search worker could not finish a job');
        await failJob(job.id, 'worker', 'The search could not be completed.', 'Discovery failed unexpectedly. Please try again.');
      }
    } catch {
      logger.warn('Search worker could not access MongoDB');
    } finally {
      busy = false;
    }
  }, 2_000);
  return () => clearInterval(timer);
}
