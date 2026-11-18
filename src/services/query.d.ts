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

