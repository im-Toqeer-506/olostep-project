'use client';

import { useEffect, useRef, useState } from 'react';
import type { RecordedRun, SourceCard, SourceCounts, SourceKind, SourceState } from '../lib/types';

export type LiveRun = { kind: 'live'; jobId: string; status: string; cards: SourceCard[]; counts: SourceCounts | null };
export type RecordedRunState = { kind: 'recorded'; data: RecordedRun };
export type ProofRun = LiveRun | RecordedRunState;

type ViewCard = SourceCard & {
  foundAt: number;
  revealAt: number;
  classifiedAt: number | null;
  checkedRevealAt: number | null;
  verifying?: boolean;
};

const HOLD = Number.POSITIVE_INFINITY;
const KIND_LABEL: Record<SourceKind, string> = { directory: 'Directory', social: 'Social', official: 'Official', other: 'Other' };
const STATE_LABEL: Record<SourceState, string> = { found: 'Found', classified: 'Classified', verified: 'Live', blocked: 'Blocked', dead: 'Dead' };

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
}

function hostOf(value: string | null): string {
  try {
    return new URL(value ?? '').hostname.replace(/^www\./, '');
  } catch {
    return 'source unavailable';
  }
}

function seed(cards: SourceCard[], now: number): ViewCard[] {
  return cards.map((card, index) => {
    const terminal = card.state === 'verified' || card.state === 'blocked' || card.state === 'dead';
    return {
      ...card,
      foundAt: now,
      revealAt: now + index * 120,
      classifiedAt: card.state === 'found' ? null : now,
      checkedRevealAt: terminal ? now + index * 60 : null
    };
  });
}

function isHeld(card: ViewCard): boolean {
  return card.checkedRevealAt === HOLD;
}

function shownState(card: ViewCard, now: number): 'found' | 'classified' | SourceState {
  if (card.checkedRevealAt !== null && now >= card.checkedRevealAt) return card.state;
  if (card.classifiedAt !== null && now >= card.classifiedAt) return 'classified';
  return 'found';
}

function verdict(card: ViewCard, shown: string): string {
  if (shown === 'found') return 'Found — waiting for classification';
  if (shown === 'classified') return 'Classified — checking the source';
  if (card.state === 'verified') {
    if (card.kind === 'official') return 'Official site · reachable';
    if (card.kind === 'directory') return 'Directory listing · reachable';
    if (card.kind === 'social') return 'Social page · reachable';
    return 'Live source · reachable';
  }
  if (card.state === 'blocked') return 'Challenge or login wall — not dead';
  return `Dead · ${card.reason ?? 'http'}`;
}

function ratioLine(counts: SourceCounts): string {
  return `${counts.found} found · ${counts.official} official · ${counts.directorySocial} directory/social · ${counts.other} other · ${counts.live} live · ${counts.dead} dead · ${counts.blocked} blocked`;
}

function closingLine(counts: SourceCounts): string {
  const network = counts.deadNetwork > 0 ? ` (${counts.deadNetwork} network-caused)` : '';
  return `${counts.directorySocial} directory/social vs ${counts.official} official; ${counts.dead} dead${network}, ${counts.blocked} blocked.`;
}

function progressCounts(cards: ViewCard[], now: number): SourceCounts {
  const counts: SourceCounts = { found: 0, official: 0, directorySocial: 0, other: 0, live: 0, dead: 0, deadNetwork: 0, blocked: 0 };
  for (const card of cards) {
    if (now < card.revealAt) continue;
    counts.found += 1;
    if (card.kind === 'official') counts.official += 1;
    else if (card.kind === 'directory' || card.kind === 'social') counts.directorySocial += 1;
    else counts.other += 1;
    if (shownState(card, now) === 'verified') counts.live += 1;
    else if (shownState(card, now) === 'dead') {
      counts.dead += 1;
      if (card.reason === 'dns' || card.reason === 'tls' || card.reason === 'timeout') counts.deadNetwork += 1;
    } else if (shownState(card, now) === 'blocked') counts.blocked += 1;
  }
  return counts;
}

export function ProofWall({ run, onFallback }: { run: ProofRun; onFallback: () => void }) {
  const recorded = run.kind === 'recorded' ? run.data : null;
  const initialNow = Date.now();
  const [cards, setCards] = useState<ViewCard[]>(() => seed(recorded?.cards ?? (run.kind === 'live' ? run.cards : []), initialNow));
  const [counts, setCounts] = useState<SourceCounts | null>(recorded?.counts ?? (run.kind === 'live' ? run.counts : null));
  const [phase, setPhase] = useState<'live' | 'done' | 'failed' | 'recorded'>(
    recorded ? 'recorded' : run.kind === 'live' && run.status === 'completed' ? 'done' : 'live'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(initialNow);
  const arrival = useRef(cards.length);
  const finished = useRef(false);
  const transportErrors = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (run.kind !== 'live' || (run.status !== 'processing' && run.status !== 'pending')) return;
    const source = new EventSource(`${apiBase()}/search/${run.jobId}/stream`);

    const onSnapshot = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data) as { status: string; cards: SourceCard[]; counts: SourceCounts | null };
      const at = Date.now();
      setCards(seed(data.cards ?? [], at));
      arrival.current = (data.cards ?? []).length;
      if (data.counts) setCounts(data.counts);
      if (data.status === 'completed') { finished.current = true; setPhase('done'); source.close(); }
      if (data.status === 'failed') { finished.current = true; setPhase('failed'); source.close(); onFallback(); }
    };

    const onFound = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data) as { cardId: string; url: string; title: string | null; kind?: SourceKind };
      const at = Date.now();
      setCards((previous) => {
        if (previous.some((card) => card.cardId === data.cardId)) return previous;
        const index = arrival.current;
        arrival.current += 1;
        return [...previous, {
          cardId: data.cardId, url: data.url, title: data.title, description: null,
          kind: data.kind ?? 'other', state: 'found', finalUrl: null, statusCode: null, ms: null, checkedAt: null, reason: null,
          foundAt: at, revealAt: at + index * 170, classifiedAt: null, checkedRevealAt: null
        }];
      });
    };

    const onClassified = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data) as { cardId: string; kind: SourceKind };
      const at = Date.now();
      setCards((previous) => previous.map((card) => card.cardId === data.cardId ? { ...card, kind: data.kind, state: 'classified', classifiedAt: at } : card));
    };

    const onChecked = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data) as SourceCard;
      const at = Date.now();
      setCards((previous) => previous.map((card) => {
        if (card.cardId !== data.cardId) return card;
        const hold = data.state === 'dead' || data.state === 'blocked';
        return {
          ...card, ...data,
          classifiedAt: card.classifiedAt ?? at,
          checkedRevealAt: hold ? HOLD : Math.max(at, (card.classifiedAt ?? at) + 800)
        };
      }));
    };

    const onDone = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data) as { counts: SourceCounts };
      const at = Date.now();
      finished.current = true;
      setCounts(data.counts);
      setCards((previous) => previous.map((card, index) => isHeld(card) ? { ...card, checkedRevealAt: at + Math.min(index * 60, 1_000) } : card));
      setPhase('done');
      source.close();
    };

    const onError = (event: Event) => {
      const message = event as MessageEvent<string>;
      if (typeof message.data === 'string' && message.data.length > 0) {
        finished.current = true;
        source.close();
        setPhase('failed');
        onFallback();
        return;
      }
      if (finished.current) return;
      transportErrors.current += 1;
      if (transportErrors.current >= 2) {
        finished.current = true;
        source.close();
        onFallback();
      }
    };

    source.addEventListener('snapshot', onSnapshot as EventListener);
    source.addEventListener('found', onFound as EventListener);
    source.addEventListener('classified', onClassified as EventListener);
    source.addEventListener('checked', onChecked as EventListener);
    source.addEventListener('done', onDone as EventListener);
    source.addEventListener('error', onError);

    return () => {
      source.removeEventListener('snapshot', onSnapshot as EventListener);
      source.removeEventListener('found', onFound as EventListener);
      source.removeEventListener('classified', onClassified as EventListener);
      source.removeEventListener('checked', onChecked as EventListener);
      source.removeEventListener('done', onDone as EventListener);
      source.removeEventListener('error', onError);
      source.close();
    };
  }, [run, onFallback]);

  async function reverify(card: ViewCard) {
    if (run.kind !== 'live' || phase !== 'done') return;
    setNotice(null);
    setCards((previous) => previous.map((entry) => entry.cardId === card.cardId ? { ...entry, verifying: true } : entry));
    try {
      const response = await fetch(`${apiBase()}/search/${run.jobId}/sources/${card.cardId}/verify`, { method: 'POST' });
      const payload = await response.json() as { data: SourceCard; counts?: SourceCounts };
      if (!response.ok) throw new Error('Re-verify failed');
      const updated = payload.data;
      if (payload.counts) setCounts(payload.counts);
      setCards((previous) => previous.map((entry) => entry.cardId === card.cardId ? { ...entry, ...updated, checkedRevealAt: Date.now(), verifying: false } : entry));
    } catch {
      setCards((previous) => previous.map((entry) => entry.cardId === card.cardId ? { ...entry, verifying: false } : entry));
      setNotice('Re-verify failed. The source may be offline or unreachable from this machine.');
    }
  }

  const visible = cards.filter((card) => now >= card.revealAt);
  const live = phase === 'done' || phase === 'recorded' ? counts : progressCounts(cards, now);
  const held = phase === 'done' || phase === 'recorded' ? 0 : cards.filter(isHeld).length;

  return <section className="proof-wall" aria-labelledby="proof-wall-title">
    {recorded && <div className="recorded-banner" role="status">
      Recorded run · {new Date(recorded.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {recorded.query}
    </div>}

    <div className="proof-heading">
      <div>
        <p className="results-label">LIVE PROOF WALL</p>
        <h2 id="proof-wall-title">What the open web returned <span className="results-count">{visible.length}</span></h2>
        <p className="results-context">{phase === 'done' || phase === 'recorded' ? 'Every card was checked by this machine. Open any source, or re-verify it in place.' : 'Found sources are being classified, then fetched and checked.'}</p>
      </div>
      <span className={`proof-phase ${phase}`} aria-live="polite">{phase === 'done' ? 'Checked' : phase === 'recorded' ? 'Recorded' : phase === 'failed' ? 'Unavailable' : 'Checking'}</span>
    </div>

    {live && <div className="proof-counter" aria-live="polite">
      <strong>{live.found} found</strong>
      <span>{live.official} official</span>
      <span>{live.directorySocial} directory/social</span>
      <span>{live.other} other</span>
      <span>{live.live} live</span>
      <span>{live.dead} dead</span>
      <span>{live.blocked} blocked</span>
    </div>}

    {visible.length === 0 ? <div className="results-empty"><h3>Waiting for the first source</h3><p>The provider returns the whole set at once; cards appear as they are persisted.</p></div> : <div className="proof-grid">
      {visible.map((card) => {
        const shown = shownState(card, now);
        const host = hostOf(card.finalUrl ?? card.url);
        const terminal = shown === 'verified' || shown === 'blocked' || shown === 'dead';
        return <article className={`proof-card ${terminal ? card.state : 'pending'}`} key={card.cardId}>
          <div className="proof-topline">
            <span className="proof-domain"><i aria-hidden="true">{host.charAt(0).toUpperCase()}</i>{host}</span>
            <span className={`proof-pill ${card.kind}`}>{KIND_LABEL[card.kind]}</span>
          </div>
          <h3>{card.title || host}</h3>
          <p className={`proof-verdict ${terminal ? card.state : 'checking'}`}>{verdict(card, shown)}</p>
          {terminal && <p className="proof-meta">
            {STATE_LABEL[card.state]}{card.statusCode ? ` · ${card.statusCode}` : ''}{card.ms !== null ? ` · ${card.ms} ms` : ''}
            {card.reason ? ` · ${card.reason}` : ''}
          </p>}
          <div className="proof-actions">
            <a className="source-link" href={card.finalUrl ?? card.url} target="_blank" rel="noopener noreferrer">Open source <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>
            {run.kind === 'live' && phase === 'done' && <button type="button" className="reverify" onClick={() => void reverify(card)} disabled={card.verifying}>
              {card.verifying ? 'Checking…' : 'Re-verify'}
            </button>}
          </div>
        </article>;
      })}
    </div>}

    {phase === 'done' && counts && <div className="proof-close" aria-live="polite">
      <p className="proof-ratio">{ratioLine(counts)}</p>
      <p className="proof-finding">{closingLine(counts)}</p>
      <p className="proof-caveat">Checked by this machine, not a business directory. Network-caused failures are reported separately, and blocked is not dead.</p>
    </div>}

    {held > 0 && <p className="proof-holding">{held} dead or blocked card{held === 1 ? '' : 's'} land{held === 1 ? 's' : ''} last.</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
  </section>;
}
