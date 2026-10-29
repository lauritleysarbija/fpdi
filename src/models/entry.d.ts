import type { FrontMatterMetadata } from '../content.d.ts';

export interface ContentEntry {
  id: string;
  shortId: string;
  path: string;
  filename: string;
  normalizedStem: string;
  slug: string;
  status: string | null;
  publishDate: string | null;
  title: string | null;
  tags: string[];
  bodyBytes: number;
  bodySha256: string | null;
}

export function createEntry(input: {
  id: string;
  shortId: string;
  path: string;
  filename: string;
  normalizedStem: string;
  slug: string;
  metadata: FrontMatterMetadata | null;
  bodyBytes: number;
  bodySha256: string | null;
}): ContentEntry;
