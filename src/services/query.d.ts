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

