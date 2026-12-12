import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { cacheGet, cacheKey, cacheSet } from '../../cache/cache-service.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { SearchJobModel } from './search-job.model.js';
import type { SearchRequest } from './search.schemas.js';

export class SearchService {
  async create(input: SearchRequest) {
    if (!env.OLOSTEP_API_KEY) throw new AppError(503, 'Business discovery is not configured.');
    const canonical = JSON.stringify({ ...input, product: input.product.toLowerCase(), area: input.area.toLowerCase(), categories: [...new Set(input.categories.map((c) => c.toLowerCase()))].sort() });
    const requestHash = createHash('sha256').update(canonical).digest('hex');
    const key = cacheKey('source-search', requestHash);
    const cached = await cacheGet<{ id: string; status: 'completed' }>(key);
    if (cached) return { ...cached, cacheStatus: 'hit' as const };
    const freshAfter = new Date(Date.now() - 24 * 60 * 60 * 1000);
    let job = await SearchJobModel.findOne({ requestHash });
    if (job?.sourceDiscovery && job.status === 'completed' && job.completedAt && job.completedAt > freshAfter) {
      const response = { id: job.id, status: job.status };
      await cacheSet(key, response, env.SEARCH_CACHE_TTL);
      return { ...response, cacheStatus: 'database' as const };
    }
    if (!job) {
      try { job = await SearchJobModel.create({ requestHash, ...input, sourceDiscovery: true, status: 'pending' }); }
      catch (error) { if ((error as { code?: number }).code !== 11000) throw error; job = await SearchJobModel.findOne({ requestHash }); }
    } else if (!job.sourceDiscovery || ['failed', 'completed', 'partially_completed'].includes(job.status)) {
      job = await SearchJobModel.findOneAndUpdate({ _id: job._id, updatedAt: job.updatedAt }, { $set: { ...input, sourceDiscovery: true, status: 'pending', attempts: 0, error: null, sources: [], completedAt: null } }, { new: true }) ?? await SearchJobModel.findById(job._id);
    }
    if (!job) throw new AppError(503, 'Search could not be started.');
    return { id: job.id, status: job.status, cacheStatus: 'miss' as const };
  }
  async get(id: string) {
    if (!mongoose.isValidObjectId(id)) throw new AppError(400, 'Invalid search ID');
    const job = await SearchJobModel.findById(id).select('-requestHash').lean();
    if (!job) throw new AppError(404, 'Search job not found');
    return job;
  }
}
