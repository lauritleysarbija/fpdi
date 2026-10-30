export const CONTENT_EXTENSION: string;
export const ID_NAMESPACE: string;

export interface SplitFilename {
  filename: string;
  stem: string;
  extension: string;
}

export interface ContentFilenameInfo {
  filename: string;
  stem: string;
  extension: string;
  normalizedStem: string;
  id: string;
  shortId: string;
  asciiBase: string;
  hasNonAscii: boolean;
}

export function splitFilename(filename: string): SplitFilename;
export function normalizeFilenameStem(stem: string): string;
export function computeContentId(normalizedStem: string, salt?: string): string;
export function parseContentFilename(filename: string): ContentFilenameInfo;
export function isMarkdownFilename(filename: string): boolean;
export function assertMarkdownFilename(filename: string): SplitFilename;
