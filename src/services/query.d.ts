export interface QueryOptions {
  date?: string | null;
  from?: string | null;
  to?: string | null;
  titleKeyword?: string | null;
  brand?: string | null;
  campaign?: string | null;
  tag?: string | string[] | null;
  status?: 'draft' | 'published' | 'archived' | 'quarantined' | null;
  limit?: number;
  offset?: number;
}

export interface NormalizedQueryOptions {
  dateRange: { from: string | null; to: string | null; date: string | null };
  date: string | null;
  titleKeyword: string | null;
  brand: string | null;
  campaign: string | null;
  tag: string | string[] | null;
  status: string | null;
  limit: number;
  offset: number;
}

export interface QueryResult<T = unknown> {
  total: number;
  offset: number;
  limit: number;
  items: T[];
}

export interface EntrySummaryFacet {
  brands: string[];
  campaigns: string[];
  tags: string[];
}

export interface RenderedEntrySummaryResult {
  total: number;
  offset: number;
  limit: number;
  items: EntrySummary[];
  facets: EntrySummaryFacet;
}

export interface EntrySummary {
  id: string;
  shortId?: string;
  slug?: string;
  status?: string | null;
  publishDate?: string | null;
  title?: string | null;
  campaign?: string | null;
  brand?: string | null;
  tags?: string[];
  masked: boolean;
}

export interface RenderOptions {
  policy?: unknown;
  maxSummaryBytes?: number;
}

export const DEFAULT_QUERY_LIMIT: number;
export const ENTRY_SUMMARY_FIELDS: readonly string[];

export function normalizeDateRange(input?: { from?: string | null; to?: string | null; date?: string | null }): {
  from: string | null;
  to: string | null;
  date: string | null;
};
export function normalizeTitleKeyword(keyword?: string | null): string | null;
export function normalizeQueryOptions(options?: QueryOptions): NormalizedQueryOptions;
export function queryEntries(index: { entries: readonly Record<string, unknown>[] }, options?: QueryOptions): QueryResult;
export function findEntryBySlug(index: { entries: readonly Record<string, unknown>[]; bySlug?: Map<string, unknown> }, slug: string): Record<string, unknown> | null;
export function renderEntrySummary(entry: Record<string, unknown>, policy?: unknown): {
  summary: Record<string, unknown>;
  masked: boolean;
};
export function renderEntry(entry: Record<string, unknown>, options?: RenderOptions): EntrySummary;
export function renderEntrySummaries(index: { entries: readonly Record<string, unknown>[] }, options?: QueryOptions & {
  policy?: unknown;
  maxResults?: number;
}): RenderedEntrySummaryResult;
export function renderEntryBySlug(index: { entries: readonly Record<string, unknown>[]; bySlug?: Map<string, unknown> }, slug: string, options?: RenderOptions): EntrySummary | null;
