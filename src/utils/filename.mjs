import { extname } from 'node:path';
import { normalizeText, normalizeUnicode, sha256Hex, slugBase, stripUtf8Bom } from './text.mjs';

export const CONTENT_EXTENSION = '.md';
export const ID_NAMESPACE = 'fpdi:content:v1';

const SEPARATOR_CHARS = /[《》〈〉「」『』【】\[\]（）(){}：:，,、。．.；;！!？?·…—–_\/\\|"'`~#$%^&*+=<>]+/gu;
const LEGACY_TRAILING_CHARS = /[\s\-–—·.,，。:：;；!！?？]+$/gu;
const LEGACY_PREFIX_CHARS = /^[\s\-–—·.,，。:：;；!！?？]+/gu;

/**
 * Split a bare filename into stem and lowercase extension.
 * Rejects path separators and control characters, tolerating a leading BOM.
 */
export function splitFilename(filename) {
  if (typeof filename !== 'string' || filename.length === 0) {
    throw new TypeError('Filename must be a non-empty string');
  }
  const cleaned = stripUtf8Bom(filename);
  if (/[\/\\\0\r\n]/.test(cleaned)) {
    throw new RangeError(`Filename must be a bare file name: ${filename}`);
  }
  const extension = extname(cleaned).toLowerCase();
  const stem = extension ? cleaned.slice(0, -extension.length) : cleaned;
  if (stem.length === 0) {
    throw new RangeError(`Filename has no stem: ${filename}`);
  }
  return { filename: cleaned, stem, extension };
}

/**
 * Normalize a filename stem while preserving Unicode (including Chinese) letters.
 * Fullwidth punctuation, brackets and whitespace become single ASCII separators.
 */
export function normalizeFilenameStem(stem) {
  if (typeof stem !== 'string' || stem.length === 0) {
    throw new TypeError('Filename stem must be a non-empty string');
  }
  const folded = normalizeText(stem);
  return folded
    .replace(SEPARATOR_CHARS, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Deterministic content ID derived from the normalized filename stem.
 * The same logical document always yields the same ID regardless of path or case.
 */
export function computeContentId(normalizedStem, salt = '') {
  if (typeof normalizedStem !== 'string' || normalizedStem.length === 0) {
    throw new TypeError('A non-empty normalized stem is required');
  }
  const key = `${ID_NAMESPACE}:${normalizeFilenameStem(normalizedStem)}`;
  return sha256Hex(salt ? `${key}:${salt}` : key);
}

/**
 * Produce all filename-derived facts used by the ingestion pipeline.
 */
export function parseContentFilename(filename) {
  const { stem, extension } = splitFilename(filename);
  const normalizedStem = normalizeFilenameStem(stem);
  if (normalizedStem.length === 0) {
    throw new RangeError(`Filename has no usable characters: ${filename}`);
  }
  const slugInfo = slugBase(normalizedStem, { fallback: 'entry' });
  const id = computeContentId(normalizedStem);
  return {
    filename,
    stem,
    extension,
    normalizedStem,
    id,
    shortId: id.slice(0, 12),
    asciiBase: slugInfo.base,
    hasNonAscii: slugInfo.hasNonAscii,
  };
}

export function isMarkdownFilename(filename) {
  try {
    return splitFilename(filename).extension === CONTENT_EXTENSION;
  } catch {
    return false;
  }
}

/**
 * Validate that a bare filename is a markdown document with a usable stem.
 */
export function assertMarkdownFilename(filename) {
  const parsed = splitFilename(filename);
  if (parsed.extension !== CONTENT_EXTENSION) {
    throw new RangeError(`Expected a ${CONTENT_EXTENSION} file: ${filename}`);
  }
  if (normalizeFilenameStem(parsed.stem).length === 0) {
    throw new RangeError(`Filename has no usable characters: ${filename}`);
  }
  return parsed;
}
