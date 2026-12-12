import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';

export const searchResponse = z.object({ id: z.string(), credits_consumed: z.number().nullish(), result: z.object({ links: z.array(z.object({ url: z.string().url(), title: z.string().nullish(), description: z.string().nullish(), markdown_content: z.string().nullish() })) }) }).passthrough();
export type OlostepSearch = z.infer<typeof searchResponse>;

export class OlostepClient {
  private readonly baseUrl = 'https://api.olostep.com/v1';
  async discover(query: string): Promise<OlostepSearch> {
    if (!env.OLOSTEP_API_KEY) throw new AppError(503, 'Olostep is not configured');
    return this.request('/searches', { query, storage: { expires_in: '7d' } });
  }
  async extractBusiness(url: string): Promise<unknown> {
    return this.requestRaw('/scrapes', {
      url_to_scrape: url,
      formats: ['markdown', 'json'],
      llm_extract: {
        schema: {
          type: 'object',
          properties: {
            businesses: {
              type: 'array',
              items: { type: 'object', properties: { name: { type: 'string' }, category: { type: 'string' }, address: { type: 'string' }, phone: { type: 'string' }, website: { type: 'string' } } }
            }
          }
        }
      }
    });
  }
  private async request(path: string, body: unknown): Promise<OlostepSearch> {
    const result = searchResponse.safeParse(await this.requestRaw(path, body));
    if (!result.success) throw new AppError(502, 'Olostep returned an invalid search response');
    return result.data;
  }
  private async requestRaw(path: string, body: unknown): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(`${this.baseUrl}${path}`, { method: 'POST', signal: controller.signal, headers: { Authorization: `Bearer ${env.OLOSTEP_API_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new AppError(response.status >= 500 ? 502 : response.status, 'Olostep request failed');
      return await response.json();
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, 'Olostep request could not be completed');
    } finally { clearTimeout(timer); }
  }
}
