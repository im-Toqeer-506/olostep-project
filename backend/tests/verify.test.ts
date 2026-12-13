import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifySource } from '../src/integrations/verify/verify-source.js';

let server: Server;
let base = '';

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/ok') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<html><head><title>Al Fatah Johar Town</title></head><body>${'stock '.repeat(120)}</body></html>`);
      return;
    }
    if (req.url === '/redirect') { res.writeHead(302, { location: '/ok' }); res.end(); return; }
    if (req.url === '/forbidden') { res.writeHead(403); res.end(); return; }
    if (req.url === '/server-error') { res.writeHead(500); res.end(); return; }
    if (req.url === '/soft') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<html><body></body></html>'); return; }
    if (req.url === '/slow') {
      setTimeout(() => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<title>Slow shop</title>'); }, 300);
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });

describe('verifySource', () => {
  it('marks a 2xx page with a title as verified', async () => {
    const result = await verifySource(`${base}/ok`, { allowPrivate: true });
    expect(result.state).toBe('verified');
    expect(result.statusCode).toBe(200);
    expect(result.title).toBe('Al Fatah Johar Town');
  });

  it('follows redirects and reports the final URL', async () => {
    const result = await verifySource(`${base}/redirect`, { allowPrivate: true });
    expect(result.state).toBe('verified');
    expect(result.finalUrl.endsWith('/ok')).toBe(true);
    expect(result.hops).toBe(1);
  });

  it('keeps a challenge code separate from dead', async () => {
    const result = await verifySource(`${base}/forbidden`, { allowPrivate: true });
    expect(result.state).toBe('blocked');
    expect(result.statusCode).toBe(403);
    expect(result.reason).toBeNull();
  });

  it('marks a plain 5xx as dead', async () => {
    const result = await verifySource(`${base}/server-error`, { allowPrivate: true });
    expect(result.state).toBe('dead');
    expect(result.reason).toBe('http');
  });

  it('treats an empty 2xx document as a soft 404', async () => {
    const result = await verifySource(`${base}/soft`, { allowPrivate: true });
    expect(result.state).toBe('dead');
    expect(result.reason).toBe('soft404');
  });

  it('honours the deadline', async () => {
    const result = await verifySource(`${base}/slow`, { allowPrivate: true, timeoutMs: 60 });
    expect(result.state).toBe('dead');
    expect(result.reason).toBe('timeout');
  });

  it('refuses loopback by default even when the page is reachable', async () => {
    const result = await verifySource(`${base}/ok`);
    expect(result.state).toBe('dead');
    expect(result.reason).toBe('http');
  });
});
