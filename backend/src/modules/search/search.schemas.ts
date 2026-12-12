import { z } from 'zod';
export const searchRequestSchema = z.object({ product: z.string().trim().min(2).max(100), city: z.literal('Lahore').default('Lahore'), area: z.string().trim().min(2).max(100), categories: z.array(z.string().trim().min(2).max(80)).min(1).max(8) });
export type SearchRequest = z.infer<typeof searchRequestSchema>;
