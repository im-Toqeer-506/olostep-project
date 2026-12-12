'use client';
import { useState } from 'react';
import { SourceResults } from '../components/source-results';

const areas = ['Johar Town', 'Gulberg', 'DHA', 'Model Town', 'Wapda Town'];
const categories = ['Grocery stores', 'General stores', 'Supermarkets'];
const sections = ['Overview', 'Business Finder', 'Business Explorer', 'Market Analytics', 'Saved Leads'] as const;
type Section = typeof sections[number];
type Source = { url: string; title: string | null; description: string | null };

export default function Home() {
  const [section, setSection] = useState<Section>('Overview');
  const [product, setProduct] = useState('Tea');
  const [area, setArea] = useState('Johar Town');
  const [selected, setSelected] = useState(categories);
  const [notice, setNotice] = useState<string>();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [resultContext, setResultContext] = useState('');

  async function discover() {
    const context = `${product.trim()} · ${area}, Lahore · ${selected.join(', ')}`;
    setLoading(true); setSources(null);
    setNotice('Creating discovery job…');
    try {
      const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
      const response = await fetch(`${base}/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product, city: 'Lahore', area, categories: selected }) });
      const json = await response.json();
      if (!response.ok) { setNotice(json.error?.message ?? 'Unable to create discovery job.'); return; }
      for (let attempt = 0; attempt < 30; attempt++) {
        const statusResponse = await fetch(`${base}/search/${encodeURIComponent(json.data.id)}`);
        if (!statusResponse.ok) throw new Error('status unavailable');
        const { data } = await statusResponse.json();
        if (data.status === 'completed') { setResultContext(context); setSources(data.sources ?? []); setNotice('Discovery complete.'); return; }
        if (data.status === 'failed') { setNotice(data.error ?? 'Discovery failed. Please try again later.'); return; }
        setNotice(data.status === 'processing' ? 'Searching public sources…' : 'Search queued…');
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      setNotice('Search is taking longer than expected. Please try again later.');
    } catch { setNotice('The API is unavailable. Start the backend, then try again.'); }
    finally { setLoading(false); }
  }

  const showFinder = section === 'Overview' || section === 'Business Finder';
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
          <div className="form-grid"><label>Product<input value={product} onChange={(event) => setProduct(event.target.value)} placeholder="e.g. Tea" /></label><label>Area<select value={area} onChange={(event) => setArea(event.target.value)}>{areas.map((item) => <option key={item}>{item}</option>)}</select></label></div>
          <fieldset><legend>Business categories</legend><div className="chips">{categories.map((category) => <button type="button" className={selected.includes(category) ? 'chip selected' : 'chip'} key={category} onClick={() => setSelected((value) => value.includes(category) ? value.filter((item) => item !== category) : [...value, category])}>{category}</button>)}</div></fieldset>
          <button className="primary" onClick={discover} disabled={loading || !product.trim() || !selected.length}>{loading ? 'Searching…' : 'Discover businesses'} <span>→</span></button>{notice && <p className="notice" role="status">{notice}</p>}
        </section>
        {sources !== null ? <SourceResults sources={sources} context={resultContext} /> : !loading && !notice && <section className="empty"><div className="empty-icon">⌕</div><h2>Ready when you are</h2><p>Search results include public sources that you can review.</p></section>}
      </> : <><header><div><p className="eyebrow">SHOPTRACE PK</p><h1>{section}</h1><p className="muted">This section is still being developed.</p></div></header><section className="finder"><h2>Coming soon</h2><p className="muted">You can use Business Finder while we build this section.</p><button className="primary" onClick={() => setSection('Business Finder')}>Go to Business Finder <span>→</span></button></section></>}
    </section>
  </main>;
}
