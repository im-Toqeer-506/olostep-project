'use client';
import { useCallback, useEffect, useState } from 'react';
import { ProofWall, type ProofRun } from '../components/proof-wall';
import type { RecordedRun, SourceCard, SourceCounts } from '../lib/types';

const areas = ['Johar Town', 'Gulberg', 'DHA', 'Model Town', 'Wapda Town'];
const categories = ['Grocery stores', 'General stores', 'Supermarkets'];
const sections = ['Overview', 'Business Finder', 'Business Explorer', 'Market Analytics', 'Saved Leads'] as const;
type Section = typeof sections[number];

type Snapshot = { status: string; sources?: SourceCard[]; counts?: SourceCounts | null; error?: string | null };
type ApiEnvelope<T> = { data: T; error?: { message?: string } };

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
}

export default function Home() {
  const [section, setSection] = useState<Section>('Overview');
  const [product, setProduct] = useState('Groceries');
  const [area, setArea] = useState('Johar Town');
  const [selected, setSelected] = useState(categories);
  const [notice, setNotice] = useState<string>();
  const [run, setRun] = useState<ProofRun | null>(null);
  const [loading, setLoading] = useState(false);
  const [context, setContext] = useState('');

  const loadRecorded = useCallback(async (message?: string) => {
    try {
      const response = await fetch('/recorded-run.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('missing fixture');
      const data = (await response.json()) as RecordedRun;
      setRun({ kind: 'recorded', data });
      setContext(data.query);
      if (message) setNotice(message);
    } catch {
      setNotice(`${message ?? 'Live search unavailable.'} No recorded run is available at /recorded-run.json.`);
    }
  }, []);

  const onFallback = useCallback(() => {
    void loadRecorded('Live stream unavailable — showing the recorded run.');
  }, [loadRecorded]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('recorded') === '1') {
      void loadRecorded();
      return;
    }
    const id = params.get('job');
    if (!id) return;
    void (async () => {
      try {
        const response = await fetch(`${apiBase()}/search/${encodeURIComponent(id)}`);
        if (!response.ok) return;
        const snapshot = ((await response.json()) as ApiEnvelope<Snapshot>).data;
        setRun({ kind: 'live', jobId: id, status: snapshot.status, cards: snapshot.sources ?? [], counts: snapshot.counts ?? null });
      } catch { /* the form still works */ }
    })();
  }, [loadRecorded]);

  // Land on the wall when a run starts or resumes; the form stays above for the next run.
  useEffect(() => {
    if (!run) return;
    const timer = window.setTimeout(() => {
      document.getElementById('proof-wall-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [run]);

  async function discover() {
    setLoading(true);
    setRun(null);
    setNotice('Starting a live run…');
    try {
      const response = await fetch(`${apiBase()}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product, city: 'Lahore', area, categories: selected,
          demoRun: true, demoNonce: crypto.randomUUID()
        })
      });
      const payload = (await response.json()) as ApiEnvelope<{ id: string }>;
      if (!response.ok) throw new Error(payload.error?.message ?? 'Unable to create the search.');
      const id = payload.data.id;
      const snapshotResponse = await fetch(`${apiBase()}/search/${encodeURIComponent(id)}`);
      if (!snapshotResponse.ok) throw new Error('Unable to load the search.');
      const snapshot = ((await snapshotResponse.json()) as ApiEnvelope<Snapshot>).data;
      if (snapshot.status === 'failed') {
        await loadRecorded(`Live search failed: ${snapshot.error ?? 'provider error'}. Showing the recorded run.`);
        return;
      }
      setContext(`${product.trim()} · ${area}, Lahore · ${selected.join(', ')}`);
      setRun({ kind: 'live', jobId: id, status: snapshot.status, cards: snapshot.sources ?? [], counts: snapshot.counts ?? null });
      setNotice(undefined);
      window.history.replaceState(null, '', `?job=${id}`);
    } catch (error) {
      await loadRecorded(`Live search unavailable (${error instanceof Error ? error.message : 'unknown error'}). Showing the recorded run.`);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setRun(null);
    setNotice(undefined);
    window.history.replaceState(null, '', window.location.pathname);
  }

  const showFinder = section === 'Overview' || section === 'Business Finder';
  const runKey = run ? (run.kind === 'live' ? run.jobId : `recorded-${run.data.recordedAt}`) : 'none';

  return <main className="shell">
    <aside>
      <div className="brand">ShopTrace <span>PK</span></div><p className="tagline">Lahore retail intelligence</p>
      <nav aria-label="Main navigation">{sections.map((item) => <button type="button" key={item} className={section === item ? 'active' : undefined} aria-current={section === item ? 'page' : undefined} onClick={() => setSection(item)}>{item}</button>)}</nav>
      <div className="status"><i /> Data sources connect securely through the backend</div>
    </aside>
    <section className="content">
      {showFinder ? <>
        <header><div><p className="eyebrow">BUSINESS FINDER</p><h1>Find your next retail partner.</h1><p className="muted">Discover public business information across Lahore, then qualify opportunities with source-backed evidence.</p></div><span className="location">Lahore, Pakistan</span></header>
        <section className="finder"><div className="finder-heading"><div><h2>Start a discovery</h2><p>Search a product and area to create a discovery job.</p></div><span className="step">01 / 01</span></div>
          <div className="form-grid"><label>Product<input value={product} onChange={(event) => setProduct(event.target.value)} placeholder="e.g. Groceries" /></label><label>Area<select value={area} onChange={(event) => setArea(event.target.value)}>{areas.map((item) => <option key={item}>{item}</option>)}</select></label></div>
          <fieldset><legend>Business categories</legend><div className="chips">{categories.map((category) => <button type="button" className={selected.includes(category) ? 'chip selected' : 'chip'} key={category} onClick={() => setSelected((value) => value.includes(category) ? value.filter((item) => item !== category) : [...value, category])}>{category}</button>)}</div></fieldset>
          <button className="primary" onClick={() => void discover()} disabled={loading || !product.trim() || !selected.length}>{loading ? 'Searching…' : 'Discover businesses'} <span>→</span></button>{notice && <p className="notice" role="status">{notice}</p>}
          {run && <button type="button" className="reset" onClick={reset}>New search</button>}
        </section>
        {run ? <ProofWall key={runKey} run={run} onFallback={onFallback} /> : !loading && !notice && <section className="empty"><div className="empty-icon">⌕</div><h2>Ready when you are</h2><p>Search results include public sources that you can review.</p></section>}
        {run && context && <p className="run-context">{context}</p>}
      </> : <><header><div><p className="eyebrow">SHOPTRACE PK</p><h1>{section}</h1><p className="muted">This section is still being developed.</p></div></header><section className="finder"><h2>Coming soon</h2><p className="muted">You can use Business Finder while we build this section.</p><button className="primary" onClick={() => setSection('Business Finder')}>Go to Business Finder <span>→</span></button></section></>}
    </section>
  </main>;
}
