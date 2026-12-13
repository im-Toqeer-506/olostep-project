export const SOURCE_KINDS = ['directory', 'social', 'official', 'other'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const SOURCE_STATES = ['found', 'classified', 'verified', 'blocked', 'dead'] as const;
export type SourceState = (typeof SOURCE_STATES)[number];

export type DeadReason = 'http' | 'dns' | 'tls' | 'timeout' | 'soft404';

export type SourceCard = {
  cardId: string;
  url: string;
  title: string | null;
  description: string | null;
  kind: SourceKind;
  state: SourceState;
  finalUrl: string | null;
  statusCode: number | null;
  ms: number | null;
  checkedAt: string | null;
  reason: DeadReason | null;
};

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

export type RecordedRun = {
  recordedAt: string;
  query: string;
  cards: SourceCard[];
  counts: SourceCounts;
};
