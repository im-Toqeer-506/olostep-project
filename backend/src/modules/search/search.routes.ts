import { Router } from 'express';
import { searchRequestSchema } from './search.schemas.js';
import { SearchService } from './search.service.js';
import { SearchResultModel } from './search-result.model.js';
const router = Router(); const service = new SearchService();
router.post('/', async (req, res, next) => { try { const result = await service.create(searchRequestSchema.parse(req.body)); res.status(result.status === 'completed' ? 200 : 202).json({ data: result }); } catch (error) { next(error); } });
router.get('/:id/results', async (req, res, next) => { try { const data = await SearchResultModel.find({ searchJobId: req.params.id }).populate('businessId').lean(); res.json({ data }); } catch (error) { next(error); } });
router.get('/:id', async (req, res, next) => { try { res.json({ data: await service.get(req.params.id) }); } catch (error) { next(error); } });
export default router;
