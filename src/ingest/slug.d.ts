import type { FrontMatterMetadata } from '../content.d.ts';
import type { ContentFilenameInfo } from '../utils/filename.d.ts';

export const SLUG_PATTERN: RegExp;
export function generateSlug(value: string, options?: { maxLength?: number; fallback?: string }): string;
export function isValidSlug(value: unknown): boolean;
export function resolveSlug(
  input?: { metadata?: FrontMatterMetadata | Record<string, unknown>; filenameInfo?: ContentFilenameInfo; bodySha256?: string },
  taken?: Set<string>,
): string;
