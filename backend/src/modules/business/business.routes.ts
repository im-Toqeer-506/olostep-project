import { Router } from 'express';
import { z } from 'zod';
import { BusinessModel } from './business.model.js';
import { AppError } from '../../utils/app-error.js';
const router = Router();
router.get('/nearby', async (req, res, next) => { try { const q = z.object({ lng: z.coerce.number().min(-180).max(180), lat: z.coerce.number().min(-90).max(90), distance: z.coerce.number().positive().max(50_000).default(5_000) }).parse(req.query); const data = await BusinessModel.find({ location: { $near: { $geometry: { type: 'Point', coordinates: [q.lng, q.lat] }, $maxDistance: q.distance } } }).limit(50).lean(); res.json({ data }); } catch (error) { next(error); } });
router.get('/', async (req, res, next) => { try { const q = z.object({ area: z.string().max(100).optional(), category: z.string().max(100).optional(), page: z.coerce.number().int().positive().default(1), limit: z.coerce.number().int().positive().max(100).default(20) }).parse(req.query); const filter = { ...(q.area ? { area: q.area } : {}), ...(q.category ? { category: q.category } : {}) }; const [data, total] = await Promise.all([BusinessModel.find(filter).skip((q.page - 1) * q.limit).limit(q.limit).lean(), BusinessModel.countDocuments(filter)]); res.json({ data, meta: { page: q.page, limit: q.limit, total } }); } catch (error) { next(error); } });
router.get('/:id', async (req, res, next) => { try { const data = await BusinessModel.findById(req.params.id).lean(); if (!data) throw new AppError(404, 'Business not found'); res.json({ data }); } catch (error) { next(error); } });
export default router;
