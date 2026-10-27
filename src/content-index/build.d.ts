import type { ContentSchema } from '../content.d.ts';
import type { ContentEntry } from '../models/entry.d.ts';
import type { ContentFilenameInfo } from '../utils/filename.d.ts';

export interface ContentIndex {
  ok: boolean;
  entries: ContentEntry[];
  byId: Map<string, ContentEntry>;
  bySlug: Map<string, ContentEntry>;
  filenames?: Map<string, ContentFilenameInfo>;
  issues: string[];
}

export function buildContentIndex(rootDir?: string, options?: { schema?: ContentSchema }): ContentIndex;
export function indexDocuments(
  documents: Array<{ filename: string; path?: string; raw?: Buffer | string; content?: Buffer | string }>,
  schema?: ContentSchema,
): ContentIndex;
