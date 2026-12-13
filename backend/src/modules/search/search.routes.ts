import { Router } from 'express';
import mongoose from 'mongoose';
import { getJobEmitter, type StreamEvent } from '../../events/search-events.js';
import { verifySource } from '../../integrations/verify/verify-source.js';
import { classifySource, summarize, type DeadReason, type SourceKind, type SourceState, type SourceCounts } from '../../pipeline/classify.js';
import { AppError } from '../../utils/app-error.js';
import { searchRequestSchema } from './search.schemas.js';
import { SearchService } from './search.service.js';
import { SearchJobModel } from './search-job.model.js';
import { SearchResultModel } from './search-result.model.js';

type StoredCard = {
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

const router = Router();
const service = new SearchService();

router.post('/', async (req, res, next) => {
  try {
    const result = await service.create(searchRequestSchema.parse(req.body));
    res.status(result.status === 'completed' ? 200 : 202).json({ data: result });
  } catch (error) { next(error); }
});

router.get('/:id/stream', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) { next(new AppError(400, 'Invalid search ID')); return; }

  const write = (event: string, payload: unknown) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const emitter = getJobEmitter(req.params.id);
  const buffered: StreamEvent[] = [];
  let live = false;
  let heartbeat: NodeJS.Timeout | undefined;

  const onEvent = (event: StreamEvent) => {
    if (live) write(event.event, event.payload);
    else buffered.push(event);
  };
  const cleanup = () => {
    if (heartbeat) clearInterval(heartbeat);
    emitter.off('event', onEvent);
  };

  // Subscribe before reading the snapshot: every transition is persisted before it is emitted,
  // so an event is either in the snapshot or in the buffer, never lost.
  emitter.on('event', onEvent);
  res.on('close', cleanup);

  try {
    const job = await service.get(req.params.id);
    const cards = (job.sources ?? []) as StoredCard[];
    const counts = (job.counts ?? summarize(cards)) as SourceCounts;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    write('snapshot', { id: String(job._id), status: job.status, cards, counts });

    if (job.status === 'completed') { write('done', { counts }); res.end(); cleanup(); return; }
    if (job.status === 'failed') { write('error', { stage: 'job', message: job.error ?? 'The search failed.' }); res.end(); cleanup(); return; }

    for (const event of buffered) write(event.event, event.payload);
    buffered.length = 0;
    live = true;
    heartbeat = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 15_000);
  } catch (error) {
    cleanup();
    next(error);
  }
});

router.get('/:id/results', async (req, res, next) => {
  try { const data = await SearchResultModel.find({ searchJobId: req.params.id }).populate('businessId').lean(); res.json({ data }); }
  catch (error) { next(error); }
});

router.post('/:id/sources/:cardId/verify', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, 'Invalid search ID');
    const job = await SearchJobModel.findById(req.params.id).lean();
    if (!job) throw new AppError(404, 'Search job not found');
    if (job.status !== 'completed') throw new AppError(409, 'Search is still running');
    const cards = (job.sources ?? []) as StoredCard[];
    const card = cards.find((entry) => entry.cardId === req.params.cardId);
    if (!card) throw new AppError(404, 'Source not found');

    const result = await verifySource(card.url, { timeoutMs: 12_000 });
    const kind = classifySource(result.finalUrl || card.url, result.title);
    const checkedAt = new Date();
    await SearchJobModel.updateOne({ _id: job._id }, {
      $set: {
        'sources.$[card].kind': kind,
        'sources.$[card].state': result.state,
        'sources.$[card].finalUrl': result.finalUrl,
        'sources.$[card].statusCode': result.statusCode,
        'sources.$[card].ms': result.ms,
        'sources.$[card].checkedAt': checkedAt,
        'sources.$[card].reason': result.reason
      }
    }, { arrayFilters: [{ 'card.cardId': card.cardId }] });

    const updated: StoredCard = {
      ...card, kind, state: result.state, finalUrl: result.finalUrl, statusCode: result.statusCode,
      ms: result.ms, checkedAt, reason: result.reason
    };
    const counts = summarize(cards.map((entry) => entry.cardId === card.cardId ? updated : entry));
    await SearchJobModel.updateOne({ _id: job._id }, { $set: { counts } });
    res.json({ data: updated, counts });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try { res.json({ data: await service.get(req.params.id) }); }
  catch (error) { next(error); }
});

export default router;
