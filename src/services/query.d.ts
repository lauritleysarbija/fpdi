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

