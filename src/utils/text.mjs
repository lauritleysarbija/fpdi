import { createHash } from 'node:crypto';

export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 96;

const FULLWIDTH_START = 0xff01;
const FULLWIDTH_END = 0xff5e;
const FULLWIDTH_OFFSET = 0xfee0;
const IDEOGRAPHIC_SPACE = 0x3000;
const COMBINING_MARKS = /\p{M}/gu;
const NON_ASCII_RE = /[^\x00-\x7f]/;
export const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);

/**
 * Canonical CJK normalization: NFKC folds compatibility ideographs and fullwidth
 * forms, while NFC keeps composed ideographs stable across platforms.
 */
export function normalizeUnicode(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Expected a string for text normalization');
  }
  return value.normalize('NFKC').normalize('NFC');
}

/**
 * Strip a single leading UTF-8 BOM from raw bytes or text without touching content.
 */
export function stripUtf8Bom(raw) {
  if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
    const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    return buf.subarray(0, 3).equals(UTF8_BOM) ? buf.subarray(3) : buf;
  }
  if (typeof raw !== 'string') {
    throw new TypeError('Expected a Buffer, Uint8Array or string when stripping UTF-8 BOM');
  }
  return raw.startsWith('\ufeff') ? raw.slice(1) : raw;
}

export function hasUtf8Bom(raw) {
  if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).subarray(0, 3).equals(UTF8_BOM);
  }
  return typeof raw === 'string' && raw.startsWith('\ufeff');
}

/**
 * Fold fullwidth Latin/digit/punctuation forms into their ASCII equivalents.
 */
export function foldFullWidth(value) {
  let out = '';
  for (const ch of normalizeUnicode(value)) {
    const code = ch.codePointAt(0);
    if (code >= FULLWIDTH_START && code <= FULLWIDTH_END) {
      out += String.fromCodePoint(code - FULLWIDTH_OFFSET);
    } else if (code === IDEOGRAPHIC_SPACE) {
      out += ' ';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Remove combining diacritical marks after canonical decomposition.
 */
export function stripDiacritics(value) {
  return normalizeUnicode(value).normalize('NFD').replace(COMBINING_MARKS, '').normalize('NFC');
}

/**
 * Canonical text folding used by both filename normalization and ID generation.
 */
export function normalizeText(value) {
  return foldFullWidth(stripDiacritics(stripUtf8Bom(value))).replace(/\s+/gu, ' ').trim();
}

export function hasNonAscii(value) {
  return NON_ASCII_RE.test(normalizeText(value));
}

/**
 * Extract ordered lowercase ASCII word tokens; non-ASCII letters are ignored.
 */
export function asciiTokens(value) {
  return normalizeText(value).toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/**
 * Build a deterministic ASCII kebab-case base from arbitrary text.
 * Non-ASCII content (such as Chinese characters) is signalled via hasNonAscii
 * so callers can append a stable fingerprint instead of losing information.
 */
export function slugBase(value, { maxLength = SLUG_MAX_LENGTH, fallback = 'entry' } = {}) {
  if (!Number.isInteger(maxLength) || maxLength < SLUG_MIN_LENGTH || maxLength > SLUG_MAX_LENGTH) {
    throw new RangeError(`Slug maxLength must be an integer between ${SLUG_MIN_LENGTH} and ${SLUG_MAX_LENGTH}`);
  }
  const text = normalizeText(value);
  const tokens = asciiTokens(text);
  let base = '';
  for (const token of tokens) {
    const next = base ? `${base}-${token}` : token;
    if (next.length > maxLength) break;
    base = next;
  }
  if (!base) base = fallback;
  const full = tokens.join('-') || fallback;
  return {
    base,
    truncated: base !== full,
    hasNonAscii: hasNonAscii(text),
    tokens,
  };
}

/**
 * SHA-256 hex digest of a string or byte buffer, encoded as UTF-8.
 */
export function sha256Hex(value) {
  const buffer = Buffer.isBuffer(value) || value instanceof Uint8Array
    ? value
    : Buffer.from(String(value), 'utf8');
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Deterministic short hex fingerprint.
 */
export function shortHash(value, length = 8) {
  if (!Number.isInteger(length) || length < 1 || length > 64) {
    throw new RangeError('Hash length must be an integer between 1 and 64');
  }
  return sha256Hex(value).slice(0, length);
}
