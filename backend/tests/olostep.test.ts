import { describe, expect, it } from 'vitest';
import { searchResponse } from '../src/integrations/olostep/olostep-client.js';
import { generateQueries } from '../src/pipeline/queries.js';

describe('discovery input and response', () => {
  it('accepts null provider titles and rejects missing links', () => {
    expect(searchResponse.safeParse({ id: 'search_test', result: { links: [{ url: 'https://example.com', title: null }] } }).success).toBe(true);
    expect(searchResponse.safeParse({ id: 'search_test', result: {} }).success).toBe(false);
  });
  it('generates one query per distinct category', () => {
    expect(generateQueries('Lahore', 'Johar Town', ['grocery', 'grocery', 'supermarket'])).toEqual(['grocery in Johar Town Lahore Pakistan', 'supermarket in Johar Town Lahore Pakistan']);
  });
});
