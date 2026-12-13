import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import type { LookupFunction } from 'node:net';

export type VerifyState = 'verified' | 'blocked' | 'dead';
export type VerifyReason = 'http' | 'dns' | 'tls' | 'timeout' | 'soft404';

export type VerifyResult = {
  state: VerifyState;
  finalUrl: string;
  statusCode: number | null;
  ms: number;
  reason: VerifyReason | null;
  title: string | null;
  hops: number;
};

const MAX_HOPS = 5;
const MAX_BYTES = 1_048_576;
const PER_HOP_MS = 5_000;
const CARD_MS = 12_000;
const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 ShopTraceVerify/1.0';
const CHALLENGE = /just a moment|attention required|enable javascript and cookies|cf-challenge|checking your browser/i;

function isPrivateV4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b, c] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 192 && b === 0 && c === 0)
    || (a === 198 && (b === 18 || b === 19))
    || (a === 198 && b === 51 && c === 100)
    || (a === 203 && b === 0 && c === 113);
}

export function isPrivateIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isPrivateV4(ip);
  if (family !== 6) return true;
  const value = ip.toLowerCase().replace(/^\[|\]$/g, '');
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateV4(mapped[1]);
  return value === '::1' || value === '::'
    || /^fe[89ab]/.test(value) || /^fc/.test(value) || /^fd/.test(value) || /^ff/.test(value);
}

/**
 * Resolves and pins every connection. The check cannot be done before fetch:
 * the resolver must be the one the socket actually uses.
 */
function makeLookup(allowPrivate: boolean): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
      const all = callback as unknown as (err: NodeJS.ErrnoException | null, addresses: { address: string; family: number }[]) => void;
      if (error) { callback(error, '', 0); return; }
      const wanted = options.family === 4 || options.family === 6 ? options.family : 0;
      const safe = addresses.filter((address) => (wanted === 0 || address.family === wanted) && (allowPrivate || !isPrivateIp(address.address)));
      if (safe.length === 0) {
        callback(Object.assign(new Error('Blocked address'), { code: 'EBLOCKED' }), '', 0);
        return;
      }
      // Node's Happy Eyeballs path calls lookup with { all: true } and expects the array form.
      if (options.all) { all(null, safe); return; }
      callback(null, safe[0].address, safe[0].family);
    });
  };
}

const guardedLookup = makeLookup(false);

type Hop = { status: number; location: string | null; body: Buffer; truncated: boolean; contentType: string };

function requestOnce(url: URL, timeoutMs: number, allowPrivate: boolean): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = request(url, {
      method: 'GET',
      agent: false,
      // Venue and mobile networks frequently advertise an IPv6 route that blackholes.
      // IPv4 only keeps the demo's dead/alive counts about the sites, not the network.
      family: 4,
      lookup: allowPrivate ? undefined : guardedLookup,
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1',
        'accept-language': 'en-US,en;q=0.9'
      }
    }, (res) => {
      const status = res.statusCode ?? 0;
      const contentType = String(res.headers['content-type'] ?? '');
      const location = status >= 300 && status < 400 ? res.headers.location ?? null : null;
      if (location || status < 200 || status >= 300) {
        res.resume();
        resolve({ status, location: location ? new URL(location, url).href : null, body: Buffer.alloc(0), truncated: false, contentType });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      let truncated = false;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        res.removeListener('data', onData);
        resolve({ status, location: null, body: Buffer.concat(chunks), truncated, contentType });
      };
      const onData = (chunk: Buffer) => {
        if (settled) return;
        if (size + chunk.length > MAX_BYTES) {
          chunks.push(chunk.subarray(0, MAX_BYTES - size));
          size = MAX_BYTES;
          truncated = true;
          res.destroy();
          finish();
          return;
        }
        chunks.push(chunk);
        size += chunk.length;
      };
      res.on('data', onData);
      res.on('end', finish);
      res.on('error', finish);
    });
    req.setTimeout(timeoutMs, () => req.destroy(Object.assign(new Error('Request timed out'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });
}

function reasonFor(error: NodeJS.ErrnoException): VerifyReason {
  const code = error.code ?? '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_NODATA') return 'dns';
  if (code === 'ETIMEDOUT' || code === 'ABORT_ERR') return 'timeout';
  if (code.startsWith('CERT_') || code.startsWith('ERR_TLS') || code === 'EPROTO' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || code === 'SELF_SIGNED_CERT_IN_CHAIN' || code === 'ERR_SSL_WRONG_VERSION_NUMBER') return 'tls';
  return 'http';
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

function extractTitle(html: string): string | null {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (title) return decodeEntities(title).replace(/\s+/g, ' ').trim().slice(0, 300) || null;
  const og =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i)?.[1]
    ?? html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:title["']/i)?.[1];
  return og ? decodeEntities(og).replace(/\s+/g, ' ').trim().slice(0, 300) || null : null;
}

function plainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSoft404(title: string | null, text: string, bytes: number): boolean {
  if (title && /domain (is )?for sale|buy this domain|parked|coming soon|under construction|account suspended|site not found|page not found|\b404\b/i.test(title)) return true;
  if (bytes < 400 && !title) return true;
  if (title && /^(untitled|home|index|welcome|error)$/i.test(title.trim()) && text.length < 120) return true;
  return false;
}

function dead(value: string, reason: VerifyReason, started: number, hops: number, statusCode: number | null = null): VerifyResult {
  return { state: 'dead', finalUrl: value, statusCode, ms: Date.now() - started, reason, title: null, hops };
}

export async function verifySource(value: string, options: { timeoutMs?: number; allowPrivate?: boolean } = {}): Promise<VerifyResult> {
  const started = Date.now();
  const deadline = started + (options.timeoutMs ?? CARD_MS);
  const allowPrivate = options.allowPrivate === true;
  let current: URL;
  try {
    current = new URL(value);
  } catch {
    return dead(value, 'http', started, 0);
  }

  let hops = 0;
  let retried = false;
  for (;;) {
    if (!['http:', 'https:'].includes(current.protocol) || current.username || current.password) return dead(current.href, 'http', started, hops);
    // An IP-literal hostname never reaches the DNS hook, so it is checked here.
    const literal = current.hostname.replace(/^\[|\]$/g, '');
    if (!allowPrivate && isIP(literal) !== 0 && isPrivateIp(literal)) return dead(current.href, 'http', started, hops);
    const remaining = deadline - Date.now();
    if (remaining <= 0) return dead(current.href, 'timeout', started, hops);

    let hop: Hop;
    try {
      hop = await requestOnce(current, Math.min(PER_HOP_MS, remaining), allowPrivate);
    } catch (error) {
      if (process.env.VERIFY_DEBUG) {
        const failure = error as NodeJS.ErrnoException;
        console.error('[verify] hop failed', current.href, failure.code, failure.message);
      }
      return dead(current.href, reasonFor(error as NodeJS.ErrnoException), started, hops);
    }

    if ((hop.status === 429 || hop.status === 503) && !retried) {
      retried = true;
      const retryBudget = deadline - Date.now();
      if (retryBudget <= 0) return dead(current.href, 'timeout', started, hops);
      try {
        hop = await requestOnce(current, Math.min(PER_HOP_MS, retryBudget), allowPrivate);
      } catch (error) {
        return dead(current.href, reasonFor(error as NodeJS.ErrnoException), started, hops);
      }
    }

    if (hop.location) {
      hops += 1;
      if (hops > MAX_HOPS) return dead(current.href, 'http', started, hops, hop.status);
      try {
        current = new URL(hop.location);
      } catch {
        return dead(current.href, 'http', started, hops, hop.status);
      }
      continue;
    }

    const status = hop.status;
    if ([401, 403, 429, 503].includes(status)) {
      return { state: 'blocked', finalUrl: current.href, statusCode: status, ms: Date.now() - started, reason: null, title: null, hops };
    }
    if (status < 200 || status >= 300) return dead(current.href, 'http', started, hops, status);

    const parsable = hop.contentType === '' || /text\/html|application\/xhtml|text\/plain/i.test(hop.contentType);
    const html = parsable ? hop.body.toString('utf8') : '';
    const title = parsable ? extractTitle(html) : null;
    const text = parsable ? plainText(html) : '';

    if (parsable && (CHALLENGE.test(title ?? '') || CHALLENGE.test(text.slice(0, 2_000)))) {
      return { state: 'blocked', finalUrl: current.href, statusCode: status, ms: Date.now() - started, reason: null, title, hops };
    }
    if (parsable && isSoft404(title, text, hop.body.length)) return dead(current.href, 'soft404', started, hops, status);

    return { state: 'verified', finalUrl: current.href, statusCode: status, ms: Date.now() - started, reason: null, title, hops };
  }
}
