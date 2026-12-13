import { describe, expect, it } from 'vitest';
import { classifySource, summarize } from '../src/pipeline/classify.js';
import { isPrivateIp } from '../src/integrations/verify/verify-source.js';

describe('source classification', () => {
  it('classifies the measured Lahore source mix', () => {
    expect(classifySource('https://grocer.pk/l/al-fatah-johar-town-lahore')).toBe('directory');
    expect(classifySource('https://m.facebook.com/some-shop')).toBe('social');
    expect(classifySource('https://gogrocer.pk')).toBe('official');
    expect(classifySource('https://www.google.com/maps?q=Johar+Town')).toBe('other');
    expect(classifySource('https://some-shop.blogspot.com')).toBe('other');
    expect(classifySource('https://www.airbnb.co.uk/s/guidebooks')).toBe('other');
    expect(classifySource('https://pk.indeed.com/q-grocery-store-jobs.html')).toBe('other');
  });

  it('matches hosts by suffix, not by substring', () => {
    expect(classifySource('https://notfacebook.com')).toBe('official');
    expect(classifySource('https://facebook.com.evil.test')).toBe('official');
    expect(classifySource('https://olx.com.pk/ads')).toBe('directory');
  });

  it('uses only the fetched title as a classification signal', () => {
    expect(classifySource('https://random-shop.example', null)).toBe('official');
    expect(classifySource('https://random-shop.example', 'Lahore Business Directory')).toBe('directory');
  });

  it('rejects unsupported or credentialed URLs', () => {
    expect(classifySource('ftp://example.com')).toBe('other');
    expect(classifySource('https://user:pass@example.com')).toBe('other');
    expect(classifySource('not a url')).toBe('other');
  });
});

describe('counts', () => {
  it('keeps dead and blocked apart and tracks network deadness separately', () => {
    const counts = summarize([
      { kind: 'official', state: 'verified' },
      { kind: 'directory', state: 'verified' },
      { kind: 'social', state: 'blocked' },
      { kind: 'official', state: 'dead', reason: 'http' },
      { kind: 'other', state: 'dead', reason: 'dns' },
      { kind: 'other', state: 'dead', reason: 'timeout' }
    ]);
    expect(counts).toEqual({ found: 6, official: 2, directorySocial: 2, other: 2, live: 2, dead: 3, deadNetwork: 2, blocked: 1 });
  });
});

describe('private address guard', () => {
  it('rejects loopback, private, link-local and mapped addresses', () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1']) {
      expect(isPrivateIp(address), address).toBe(true);
    }
  });

  it('accepts public addresses', () => {
    for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
      expect(isPrivateIp(address), address).toBe(false);
    }
  });
});
