import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { cacheGet, cacheKey, cacheSet } from '../../cache/cache-service.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { SearchJobModel } from './search-job.model.js';
import type { SearchRequest } from './search.schemas.js';

const TERMINAL = ['completed', 'failed', 'partially_completed'];

export class SearchService {
  async create(input: SearchRequest) {
    if (!env.OLOSTEP_API_KEY) throw new AppError(503, 'Business discovery is not configured.');
    const demoRun = input.demoRun === true;
    const canonical = JSON.stringify({
      product: input.product.toLowerCase(),
      city: input.city,
      area: input.area.toLowerCase(),
      categories: [...new Set(input.categories.map((category) => category.toLowerCase()))].sort(),
      demoNonce: input.demoNonce ?? null
    });
    const requestHash = createHash('sha256').update(canonical).digest('hex');
    const key = cacheKey('source-search', requestHash);

    // A rehearsal must never replay an earlier run, so both reuse paths are skipped.
    const cached = demoRun ? undefined : await cacheGet<{ id: string; status: 'completed' }>(key);
    if (cached) return { ...cached, cacheStatus: 'hit' as const };

    const freshAfter = new Date(Date.now() - 24 * 60 * 60 * 1000);
    let job = await SearchJobModel.findOne({ requestHash });
    if (!demoRun && job?.sourceDiscovery && job.status === 'completed' && job.completedAt && job.completedAt > freshAfter) {
      const response = { id: job.id, status: job.status };
      await cacheSet(key, response, env.SEARCH_CACHE_TTL);
      return { ...response, cacheStatus: 'database' as const };
    }

    if (!job) {
      try {
        job = await SearchJobModel.create({ requestHash, ...input, demoNonce: input.demoNonce ?? null, sourceDiscovery: true, status: 'pending' });
      } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
        job = await SearchJobModel.findOne({ requestHash });
      }
    } else if (!job.sourceDiscovery || TERMINAL.includes(job.status)) {
      // A new POST is a user-initiated attempt: reset the per-job attempt counter so it may claim once more.
      job = await SearchJobModel.findOneAndUpdate(
        { _id: job._id, updatedAt: job.updatedAt },
        { $set: { ...input, demoNonce: input.demoNonce ?? null, sourceDiscovery: true, status: 'pending', attempts: 0, error: null, sources: [], counts: null, completedAt: null } },
        { new: true }
      ) ?? await SearchJobModel.findById(job._id);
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
