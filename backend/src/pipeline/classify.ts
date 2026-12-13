export const SOURCE_KINDS = ['directory', 'social', 'official', 'other'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const SOURCE_STATES = ['found', 'classified', 'verified', 'blocked', 'dead'] as const;
export type SourceState = (typeof SOURCE_STATES)[number];

export const DEAD_REASONS = ['http', 'dns', 'tls', 'timeout', 'soft404'] as const;
export type DeadReason = (typeof DEAD_REASONS)[number];

export type SourceCounts = {
  found: number;
  official: number;
  directorySocial: number;
  other: number;
  live: number;
  dead: number;
  deadNetwork: number;
  blocked: number;
};

export type CountableSource = { kind: SourceKind; state: SourceState; reason?: DeadReason | null };

const DIRECTORY_HOSTS = [
  'grocer.pk', 'locale.online', 'restomart.pk', 'markaz.pk', 'keenable.ai', 'exa.ai',
  'lahorewale.pk', 'yellowpage.pk', 'yellowpages.com.pk', 'businesslist.pk', 'pakbiz.com',
  'hamariweb.com', 'graana.com', 'zameen.com', 'ilaan.com', 'daraz.pk', 'priceoye.pk',
  'olx.com.pk', 'foodpanda.pk', 'foodpanda.com', 'zomato.com', 'tripadvisor.com', 'yelp.com',
  'urdupoint.com', 'findpk.com', 'bizportal.pk'
] as const;

const SOCIAL_HOSTS = [
  'facebook.com', 'fb.com', 'fb.me', 'instagram.com', 'linkedin.com', 'tiktok.com',
  'youtube.com', 'youtu.be', 'x.com', 'twitter.com', 'pinterest.com', 'wa.me', 'whatsapp.com'
] as const;

const PLATFORM_HOSTS = [
  'google.com', 'goo.gl', 'maps.app.goo.gl',
  'airbnb.com', 'airbnb.co.uk', 'airbnb.ca', 'airbnb.com.au', 'airbnb.de', 'airbnb.fr',
  'indeed.com', 'indeed.co.uk',
  'blogspot.com', 'wordpress.com', 'wixsite.com', 'business.site', 'linktr.ee',
  'sites.google.com', 'weebly.com', 'github.io', 'medium.com'
] as const;

function matchesSuffix(host: string, suffixes: readonly string[]): boolean {
  return suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

export function normalizeHost(value: string): string | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Kinds are provisional until the page resolves. `fetchedTitle` must be the title
 * read from the page itself, never the provider-supplied title.
 */
export function classifySource(value: string, fetchedTitle?: string | null): SourceKind {
  const host = normalizeHost(value);
  if (!host) return 'other';
  if (matchesSuffix(host, SOCIAL_HOSTS)) return 'social';
  if (matchesSuffix(host, DIRECTORY_HOSTS)) return 'directory';
  if (matchesSuffix(host, PLATFORM_HOSTS)) return 'other';
  if (fetchedTitle && /(business |local )?directory|yellow ?pages|listings/i.test(fetchedTitle)) return 'directory';
  return 'official';
}

export function summarize(cards: readonly CountableSource[]): SourceCounts {
  const counts: SourceCounts = { found: cards.length, official: 0, directorySocial: 0, other: 0, live: 0, dead: 0, deadNetwork: 0, blocked: 0 };
  for (const card of cards) {
    if (card.kind === 'official') counts.official += 1;
    else if (card.kind === 'directory' || card.kind === 'social') counts.directorySocial += 1;
    else counts.other += 1;
    if (card.state === 'verified') counts.live += 1;
    else if (card.state === 'blocked') counts.blocked += 1;
    else if (card.state === 'dead') {
      counts.dead += 1;
      if (card.reason === 'dns' || card.reason === 'tls' || card.reason === 'timeout') counts.deadNetwork += 1;
    }
  }
  return counts;
}
