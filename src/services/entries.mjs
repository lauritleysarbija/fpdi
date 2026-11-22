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

/**
 * Query the curated index and render every match as a safe summary.
 * Exposed metadata facets (brands, campaigns, tags) are computed from the
 * redacted summaries so sensitive tokens never leak through facet values.
 */
export function renderEntrySummaries(index, options = {}) {
  if (options === null || !isPlainObject(options)) {
    throw new TypeError('Query options must be an object');
  }
  const policy = resolvePolicy(options.policy);
  const maxResults = options.maxResults ?? 100;
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 1000) {
    throw new RangeError('Option "maxResults" must be an integer between 1 and 1000');
  }
  const result = queryEntries(index, { ...options, limit: Math.min(options.limit ?? maxResults, maxResults) });
  const items = result.items.map((entry) => renderEntry(entry, { policy }));
  const brands = new Set();
  const campaigns = new Set();
  const tags = new Set();
  for (const item of items) {
    if (typeof item.brand === 'string') brands.add(item.brand);
    if (typeof item.campaign === 'string') campaigns.add(item.campaign);
    if (Array.isArray(item.tags)) {
      for (const tag of item.tags) {
        if (typeof tag === 'string') tags.add(tag);
      }
    }
  }
  return {
    total: result.total,
    offset: result.offset,
    limit: result.limit,
    items,
    facets: {
      brands: [...brands].sort((a, b) => a.localeCompare(b, 'en')).slice(0, policy.summary?.maxBrands ?? 3),
      campaigns: [...campaigns].sort((a, b) => a.localeCompare(b, 'en')),
      tags: [...tags].sort((a, b) => a.localeCompare(b, 'en')).slice(0, policy.summary?.maxTags ?? 10),
    },
  };
}

/**
 * Render a single entry resolved by slug, or null if no entry matches.
 */
export function renderEntryBySlug(index, slug, options = {}) {
  const entry = findEntryBySlug(index, slug);
  if (entry === null) return null;
  return renderEntry(entry, options);
}

export {
  normalizeQueryOptions,
  queryEntries,
  findEntryBySlug,
};
