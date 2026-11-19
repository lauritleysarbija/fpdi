import { loadFieldPolicy, applyFieldPolicy, containsSensitiveToken, maskSensitiveText } from '../security/field-policy.mjs';
import { queryEntries, findEntryBySlug, normalizeQueryOptions, DEFAULT_QUERY_LIMIT } from './query.mjs';

export const ENTRY_SUMMARY_FIELDS = Object.freeze([
  'id',
  'shortId',
  'slug',
  'status',
  'publishDate',
  'title',
  'campaign',
  'brand',
  'tags',
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resolvePolicy(policy) {
  return policy ?? loadFieldPolicy();
}

function projectEntry(entry, policy, maxSummaryBytes) {
  const { summary, masked } = applyFieldPolicy(entry, policy);
  const safe = {};
  for (const field of ENTRY_SUMMARY_FIELDS) {
    if (Object.hasOwn(summary, field)) safe[field] = summary[field];
  }
  if (typeof safe.title === 'string') {
    const limit = policy.summary?.maxTitleLength ?? 120;
    const title = maskSensitiveText(safe.title, policy);
    safe.title = title.length > limit ? `${title.slice(0, limit).trimEnd()}…` : title;
  }
  if (Array.isArray(safe.tags)) {
    safe.tags = safe.tags.slice(0, policy.summary?.maxTags ?? 10);
  }
  const serialized = JSON.stringify(safe);
  if (maxSummaryBytes !== null && Buffer.byteLength(serialized, 'utf8') > maxSummaryBytes) {
    throw new RangeError(`Rendered entry summary exceeds ${maxSummaryBytes} bytes`);
  }
  return { summary: safe, masked };
}

/**
 * Render a single curated entry into a safe downstream summary.
 * The policy removes internal fields (path, filename, hashes, raw body) and
 * masks registration-related tokens in every exposed text value.
 */
export function renderEntry(entry, options = {}) {
  if (!isPlainObject(entry)) {
    throw new TypeError('Expected an entry object to render');
  }
  if (typeof entry.id !== 'string' || entry.id.length === 0) {
    throw new TypeError('Entry requires a non-empty string "id"');
  }
  if (options === null || !isPlainObject(options)) {
    throw new TypeError('Render options must be an object');
  }
  const maxSummaryBytes = options.maxSummaryBytes ?? null;
  if (maxSummaryBytes !== null && (!Number.isInteger(maxSummaryBytes) || maxSummaryBytes < 1)) {
    throw new RangeError('Render option "maxSummaryBytes" must be a positive integer');
  }
  const policy = resolvePolicy(options.policy);
  const { summary, masked } = projectEntry(entry, policy, maxSummaryBytes);
  return {
    id: summary.id,
    shortId: summary.shortId,
    slug: summary.slug,
    status: summary.status,
    publishDate: summary.publishDate,
    title: summary.title,
    campaign: summary.campaign,
    brand: summary.brand,
    tags: summary.tags,
    masked,
  };
}
