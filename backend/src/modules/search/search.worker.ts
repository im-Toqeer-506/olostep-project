import { cacheKey, cacheSet } from '../../cache/cache-service.js';
import { env } from '../../config/env.js';
import { mongoReady } from '../../config/mongodb.js';
import { OlostepClient } from '../../integrations/olostep/olostep-client.js';
import { logger } from '../../utils/logger.js';
import { SearchJobModel } from './search-job.model.js';

export function startSearchWorker() {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy || !mongoReady()) return;
    busy = true;
    try {
      // Interrupted requests may have consumed credits. Mark them failed instead of retrying automatically.
      await SearchJobModel.updateMany({ sourceDiscovery: true, status: 'processing', startedAt: { $lt: new Date(Date.now() - 120_000) } }, { $set: { status: 'failed', error: 'Discovery was interrupted. Please try again.' } });
      const job = await SearchJobModel.findOneAndUpdate({ sourceDiscovery: true, status: 'pending' }, { $set: { status: 'processing', startedAt: new Date() }, $inc: { attempts: 1 } }, { new: true, sort: { createdAt: 1 } });
      if (!job) return;
      try {
        const response = await new OlostepClient().discover(`${job.categories.join(' or ')} in ${job.area}, ${job.city}, Pakistan for ${job.product}`);
        const sources = response.result.links.flatMap((link) => {
          try { const url = new URL(link.url); if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return []; return [{ url: url.href, title: link.title?.slice(0, 300) ?? null, description: link.description?.slice(0, 1500) ?? null }]; } catch { return []; }
        }).slice(0, 20);
        const completed = await SearchJobModel.findOneAndUpdate({ _id: job._id, status: 'processing', startedAt: job.startedAt }, { $set: { status: 'completed', sources, completedAt: new Date(), error: null } }, { new: true });
        if (completed) await cacheSet(cacheKey('source-search', job.requestHash), { id: job.id, status: 'completed' }, env.SEARCH_CACHE_TTL);
      } catch { await SearchJobModel.updateOne({ _id: job._id, status: 'processing', startedAt: job.startedAt }, { $set: { status: 'failed', error: 'Discovery could not be completed. Please try again later.' } }); logger.warn('Source discovery failed'); }
    } catch { logger.warn('Search worker could not access MongoDB'); }
    finally { busy = false; }
  }, 2_000);
  return () => clearInterval(timer);
}
