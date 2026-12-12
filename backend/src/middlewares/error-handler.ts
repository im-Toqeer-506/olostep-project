import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

export const notFound: RequestHandler = (_req, _res, next) => next(new AppError(404, 'Route not found'));
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const appError = error instanceof AppError ? error : undefined;
  const status = error instanceof ZodError ? 400 : appError?.statusCode ?? 500;
  if (status >= 500 && !appError) logger.error('Unhandled request error', { name: error?.name });
  res.status(status).json({ error: { message: error instanceof ZodError ? 'Invalid request data' : appError?.message ?? 'Internal server error', details: error instanceof ZodError ? error.flatten() : appError?.details } });
};
