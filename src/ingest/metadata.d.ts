import type { FrontMatterSplit, FrontMatterMetadata } from '../content.d.ts';

export const FRONT_MATTER_DELIMITER: string;

export function splitFrontMatter(raw: Buffer | string): FrontMatterSplit;
export function parseFrontMatter(text: string): FrontMatterMetadata;
export function hashBody(split: FrontMatterSplit): string;

export interface ParsedEntryMetadata {
  ok: boolean;
  metadata: FrontMatterMetadata | null;
  body: Buffer | null;
  bodyBytes: number;
  bodySha256: string | null;
  issues: string[];
}

export function parseEntryMetadata(raw: Buffer | string): ParsedEntryMetadata;
