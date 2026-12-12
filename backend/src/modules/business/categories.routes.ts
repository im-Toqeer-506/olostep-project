import { Router } from 'express';
import { BusinessModel } from './business.model.js';
const router = Router();
router.get('/', async (_req, res, next) => { try { const data = await BusinessModel.distinct('category', { category: { $ne: null } }); res.json({ data }); } catch (error) { next(error); } });
export default router;
