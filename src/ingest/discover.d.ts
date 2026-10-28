import type { ContentFilenameInfo } from '../utils/filename.d.ts';

export const CONTENT_DIRECTORY: string;

export interface DiscoveredContentFile {
  filename: string;
  path: string;
  absolutePath: string;
  filenameInfo: ContentFilenameInfo;
}

export interface DiscoveryResult {
  files: DiscoveredContentFile[];
  issues: string[];
}

export function discoverContentFiles(rootDir?: string): DiscoveryResult;
export function readContentFile(descriptor: DiscoveredContentFile): Buffer;
