/**
 * Canonical in-memory representation of an ingested content entry.
 * `id` is derived from the normalized filename; `slug` is derived from
 * metadata or filename text and guaranteed unique within an index.
 */
export function createEntry({ id, shortId, path, filename, normalizedStem, slug, metadata, bodyBytes, bodySha256 }) {
  if (typeof id !== 'string' || id.length !== 64) {
    throw new TypeError('Entry id must be a 64-character SHA-256 hex digest');
  }
  if (typeof slug !== 'string' || slug.length === 0) {
    throw new TypeError('Entry slug must be a non-empty string');
  }
  return {
    id,
    shortId,
    path,
    filename,
    normalizedStem,
    slug,
    status: metadata?.status ?? null,
    publishDate: metadata?.publishDate ?? null,
    title: metadata?.title ?? null,
    tags: Array.isArray(metadata?.tags) ? [...metadata.tags] : [],
    bodyBytes,
    bodySha256,
  };
}
