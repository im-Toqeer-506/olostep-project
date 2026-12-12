import { Router } from 'express';
import { z } from 'zod';
import { SavedLeadModel } from './saved-lead.model.js';
const router = Router();
router.post('/', async (req, res, next) => { try { const input = z.object({ businessId: z.string().regex(/^[a-f\d]{24}$/i), note: z.string().max(1_000).optional(), tags: z.array(z.string().max(40)).max(10).default([]) }).parse(req.body); const lead = await SavedLeadModel.create(input); res.status(201).json({ data: lead }); } catch (error) { next(error); } });
router.get('/', async (_req, res, next) => { try { res.json({ data: await SavedLeadModel.find().populate('businessId').sort({ createdAt: -1 }).lean() }); } catch (error) { next(error); } });
router.get('/export', async (_req, res, next) => { try { const leads = await SavedLeadModel.find().populate<{ businessId: { name: string; category?: string; address?: string; phone?: string } }>('businessId').lean(); const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`; const lines = ['name,category,address,phone,note,tags', ...leads.map((lead) => [lead.businessId?.name, lead.businessId?.category, lead.businessId?.address, lead.businessId?.phone, lead.note, lead.tags.join('|')].map(escape).join(','))]; res.type('text/csv').attachment('shoptrace-leads.csv').send(lines.join('\n')); } catch (error) { next(error); } });
export default router;
