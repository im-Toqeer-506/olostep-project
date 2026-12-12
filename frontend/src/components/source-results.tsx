type Source = { url: string; title: string | null; description: string | null };

// Provider snippets are untrusted text. Clean up common Markdown for readability,
// while leaving the source itself as the authority for the complete information.
function readableExcerpt(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\(<?[^)]+>?\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*|__/g, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function safeUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch { return null; }
}

export function SourceResults({ sources, context }: { sources: Source[]; context: string }) {
  return <section className="source-results" aria-labelledby="source-results-title">
    <div className="results-heading">
      <div><p className="results-label">DISCOVERY RESULTS</p><h2 id="source-results-title">Public sources <span className="results-count">{sources.length}</span></h2><p className="results-context">{context}</p></div>
      <span className="results-status">Review required</span>
    </div>
    <p className="results-disclaimer">These are public web sources, not verified business listings. Open a source to confirm its relevance, location, and contact details.</p>
    {sources.length === 0 ? <div className="results-empty"><h3>No sources found</h3><p>Try another area or select additional categories.</p></div> : <div className="source-list">
      {sources.map((source, index) => {
        const url = safeUrl(source.url);
        const excerpt = source.description ? readableExcerpt(source.description) : '';
        const preview = excerpt.replace(/\s+/g, ' ');
        const short = preview.length > 240 ? `${preview.slice(0, 240).trimEnd()}…` : preview;
        return <article className="source-card" key={`${source.url}-${index}`}>
          <div className="source-topline"><span className="source-domain">{url?.hostname.replace(/^www\./, '') ?? 'Source unavailable'}</span><span className="source-number">{String(index + 1).padStart(2, '0')}</span></div>
          <h3>{source.title || url?.hostname || 'Untitled source'}</h3>
          <p className="source-preview">{short || 'No description was provided for this source.'}</p>
          <div className="source-actions">{url && <a className="source-link" href={url.href} target="_blank" rel="noopener noreferrer">Open original source <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>}
            {excerpt && (preview.length > 240 || excerpt.includes('\n')) && <details className="source-details"><summary>Read source excerpt</summary><p>{excerpt}</p><small>Excerpt supplied by the search provider; it may be incomplete or outdated.</small></details>}
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
