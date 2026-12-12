import { Router } from 'express';
import { z } from 'zod';
import { BusinessModel } from '../business/business.model.js';
const router = Router();
router.get('/area', async (req, res, next) => { try { const { area } = z.object({ area: z.string().trim().min(2).max(100) }).parse(req.query); const categories = await BusinessModel.aggregate([{ $match: { area } }, { $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]); res.json({ data: { area, categories: categories.map((entry) => ({ category: entry._id, count: entry.count })) } }); } catch (error) { next(error); } });
export default router;
