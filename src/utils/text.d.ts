export const SLUG_MIN_LENGTH: number;
export const SLUG_MAX_LENGTH: number;

export function normalizeUnicode(value: string): string;
export function foldFullWidth(value: string): string;
export function stripDiacritics(value: string): string;
export function normalizeText(value: string): string;
export function hasNonAscii(value: string): boolean;
export function asciiTokens(value: string): string[];

export interface SlugBaseResult {
  base: string;
  truncated: boolean;
  hasNonAscii: boolean;
  tokens: string[];
}

export function slugBase(value: string, options?: { maxLength?: number; fallback?: string }): SlugBaseResult;
export function sha256Hex(value: string | Uint8Array): string;
export function shortHash(value: string | Uint8Array, length?: number): string;
