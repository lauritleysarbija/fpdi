import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH, shortHash, slugBase } from '../utils/text.mjs';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const RESERVED_SLUGS = new Set(['index', 'README', 'content']);

/**
 * Generate a valid, deterministic kebab-case slug from arbitrary text.
 * Non-ASCII text (e.g. Chinese titles) falls back to a stable ASCII prefix
 * plus a short hash of the normalized source so distinct titles stay unique.
 */
export function generateSlug(value, options = {}) {
  const { maxLength = SLUG_MAX_LENGTH, fallback = 'entry' } = options;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError('Slug source must be a non-empty string');
  }
  const info = slugBase(value, { maxLength, fallback });
  let base = info.base;
  if (info.hasNonAscii || info.truncated) {
    const suffix = shortHash(value, 8);
    const budget = SLUG_MAX_LENGTH - suffix.length - 1;
    const short = slugBase(value, { maxLength: Math.max(SLUG_MIN_LENGTH, Math.min(budget, maxLength)), fallback }).base;
    base = `${short}-${suffix}`.slice(0, SLUG_MAX_LENGTH).replace(/-+$/, '');
  }
  if (!SLUG_PATTERN.test(base)) {
    throw new Error(`Generated slug is invalid: ${base}`);
  }
  return base;
}

export function isValidSlug(value) {
  return typeof value === 'string'
    && value.length >= SLUG_MIN_LENGTH
    && value.length <= SLUG_MAX_LENGTH
    && SLUG_PATTERN.test(value)
    && !RESERVED_SLUGS.has(value.toLowerCase());
}

/**
 * Resolve the canonical slug for an entry from its metadata and filename.
 * Explicit front matter slugs win unless invalid or already taken; collisions
 * are resolved deterministically with a numeric suffix, then a content hash.
 */
export function resolveSlug({ metadata = {}, filenameInfo, bodySha256 = '' } = {}, taken = new Set()) {
  const candidate = typeof metadata.slug === 'string' && isValidSlug(metadata.slug)
    ? metadata.slug
    : generateSlug(metadata.title || filenameInfo?.normalizedStem || filenameInfo?.filename || 'entry');

  if (!taken.has(candidate)) return candidate;
  for (let n = 2; n < 1000; n++) {
    const suffix = `-${n}`;
    const next = `${candidate.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, '')}${suffix}`;
    if (!taken.has(next)) return next;
  }
  const digest = shortHash(`${candidate}:${filenameInfo?.id ?? ''}:${bodySha256}`, 10);
  return `${candidate.slice(0, SLUG_MAX_LENGTH - digest.length - 1).replace(/-+$/, '')}-${digest}`;
}
