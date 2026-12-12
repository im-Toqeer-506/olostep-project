import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
export const requestId: RequestHandler = (req, res, next) => { const id = randomUUID(); res.setHeader('X-Request-Id', id); req.headers['x-request-id'] = id; next(); };
