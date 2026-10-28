import type { ContentFilenameInfo } from '../utils/filename.d.ts';
import type { DiscoveredContentFile } from './discover.d.ts';

export function normalizeFilename(filename: string): ContentFilenameInfo;
export function buildFilenameMap(descriptors: DiscoveredContentFile[] | Array<{ filename: string; filenameInfo?: ContentFilenameInfo }>): {
  byFilename: Map<string, ContentFilenameInfo>;
  byId: Map<string, ContentFilenameInfo>;
};
export { normalizeFilenameStem, isMarkdownFilename, normalizeText, slugBase };
