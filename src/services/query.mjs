import { loadFieldPolicy, applyFieldPolicy, maskSensitiveText } from '../security/field-policy.mjs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LIMIT = 1000;

export const DEFAULT_QUERY_LIMIT = 50;

function isCalendarDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function assertIndex(index) {
  if (!index || typeof index !== 'object' || !Array.isArray(index.entries)) {
    throw new TypeError('Expected a curated index with an "entries" array');
  }
}

function assertPolicy(policy) {
  const resolved = policy ?? loadFieldPolicy();
  if (!resolved || !(typeof resolved.pattern === 'object' || resolved.pattern === null) || !Array.isArray(resolved.excludedFields)) {
    // A raw policy object is accepted and normalized by applyFieldPolicy.
    return resolved;
  }
  return resolved;
}

/**
 * Validate and normalize a date range filter. Bounds are inclusive YYYY-MM-DD dates.
 */
export function normalizeDateRange({ from = null, to = null, date = null } = {}) {
  for (const [name, value] of Object.entries({ from, to, date })) {
    if (value !== null && (typeof value !== 'string' || !isCalendarDate(value))) {
      throw new RangeError(`Query "${name}" must be a valid calendar date in YYYY-MM-DD format`);
    }
  }
  if (from !== null && to !== null && from > to) {
    throw new RangeError(`Query "from" (${from}) cannot be later than "to" (${to})`);
  }
  return { from, to, date };
}

/**
 * Validate and normalize a title keyword. Keywords are literal case-insensitive substrings
 * (Unicode-aware) with a bounded length to prevent pathological queries.
 */
export function normalizeTitleKeyword(keyword) {
  if (keyword === undefined || keyword === null || keyword === '') return null;
  if (typeof keyword !== 'string') {
    throw new TypeError('Query "titleKeyword" must be a string');
  }
  const trimmed = keyword.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 160) {
    throw new RangeError('Query "titleKeyword" cannot exceed 160 characters');
  }
  return trimmed;
}

function normalizeExactFilter(value, name, maxLength = 96) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new TypeError(`Query "${name}" must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) {
    throw new RangeError(`Query "${name}" cannot exceed ${maxLength} characters`);
  }
  return trimmed;
}

function normalizeTagFilter(tag) {
  if (tag === undefined || tag === null || tag === '') return null;
  if (typeof tag === 'string') return normalizeExactFilter(tag, 'tag', 40);
  if (Array.isArray(tag) && tag.length > 0 && tag.every((item) => typeof item === 'string')) {
    if (tag.length > 10) throw new RangeError('Query "tag" cannot contain more than 10 values');
    const normalized = tag.map((item) => normalizeExactFilter(item, 'tag', 40)).filter(Boolean);
    return normalized.length > 0 ? normalized : null;
  }
  throw new TypeError('Query "tag" must be a string or an array of strings');
}

function normalizeStatusFilter(status) {
  const value = normalizeExactFilter(status, 'status', 32);
  if (value === null) return null;
  if (!['draft', 'published', 'archived', 'quarantined'].includes(value)) {
    throw new RangeError(`Query "status" must be one of: draft, published, archived, quarantined`);
  }
  return value;
}

export function normalizeQueryOptions(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Query options must be an object');
  }
  const limit = options.limit === undefined || options.limit === null ? DEFAULT_QUERY_LIMIT : options.limit;
  const offset = options.offset === undefined || options.offset === null ? 0 : options.offset;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new RangeError(`Query "limit" must be an integer between 1 and ${MAX_LIMIT}`);
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new RangeError('Query "offset" must be a non-negative integer');
  }
  return {
    dateRange: normalizeDateRange(options),
    date: normalizeExactFilter(options.date, 'date', 10),
    titleKeyword: normalizeTitleKeyword(options.titleKeyword),
    brand: normalizeExactFilter(options.brand, 'brand', 80),
    campaign: normalizeExactFilter(options.campaign, 'campaign', 96),
    tag: normalizeTagFilter(options.tag),
    status: normalizeStatusFilter(options.status),
    limit,
    offset,
  };
}

function matchesQuery(entry, query) {
  if (query.status !== null && entry.status !== query.status) return false;
  if (query.date !== null && entry.publishDate !== query.date) return false;
  const { from, to } = query.dateRange;
  const publishDate = entry.publishDate;
  if (from !== null || to !== null) {
    if (typeof publishDate !== 'string' || !isCalendarDate(publishDate)) return false;
    if (from !== null && publishDate < from) return false;
    if (to !== null && publishDate > to) return false;
  }
  if (query.brand !== null && entry.brand !== query.brand) return false;
  if (query.campaign !== null && entry.campaign !== query.campaign) return false;
  if (query.titleKeyword !== null) {
    const haystack = typeof entry.title === 'string'
      ? entry.title.toLocaleLowerCase('und')
      : '';
    if (!haystack.includes(query.titleKeyword.toLocaleLowerCase('und'))) return false;
  }
  if (query.tag !== null) {
    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    const required = Array.isArray(query.tag) ? query.tag : [query.tag];
    if (!required.every((needed) => tags.includes(needed))) return false;
  }
  return true;
}

/**
 * Filter a curated index using validated date, title, brand, campaign, tag and status criteria.
 * Results are deterministically ordered by publishDate (descending), then slug (ascending).
 */
export function queryEntries(index, options = {}) {
  assertIndex(index);
  const query = normalizeQueryOptions(options);
  const matched = index.entries.filter((entry) => matchesQuery(entry, query));
  matched.sort((a, b) => {
    const dateA = typeof a.publishDate === 'string' ? a.publishDate : '';
    const dateB = typeof b.publishDate === 'string' ? b.publishDate : '';
    if (dateA !== dateB) return dateB.localeCompare(dateA, 'en');
    return String(a.slug ?? '').localeCompare(String(b.slug ?? ''), 'en');
  });
  return {
    total: matched.length,
    offset: query.offset,
    limit: query.limit,
    items: matched.slice(query.offset, query.offset + query.limit),
  };
}

/**
 * Look up a single entry by canonical slug. Throws for invalid input; returns null when absent.
 */
export function findEntryBySlug(index, slug) {
  assertIndex(index);
  const normalized = normalizeExactFilter(slug, 'slug', 96);
  if (normalized === null) throw new TypeError('Query "slug" must be a non-empty string');
  if (index.bySlug instanceof Map && index.bySlug.has(normalized)) {
    return index.bySlug.get(normalized) ?? null;
  }
  return index.entries.find((entry) => entry.slug === normalized) ?? null;
}

/**
 * Produce a safe, redacted summary of an entry summary for downstream consumers.
 * Truncates long titles and caps tags according to the configured field policy.
 */
export function renderEntrySummary(entry, policy) {
  const effectivePolicy = assertPolicy(policy);
  const { summary, masked } = applyFieldPolicy(entry, effectivePolicy);
  if (typeof summary.title === 'string') {
    const maxTitleLength = effectivePolicy.summary?.maxTitleLength ?? 120;
    const safeTitle = maskSensitiveText(summary.title, effectivePolicy);
    summary.title = safeTitle.length > maxTitleLength
      ? `${safeTitle.slice(0, maxTitleLength).trimEnd()}…`
      : safeTitle;
  }
  if (Array.isArray(summary.tags)) {
    const maxTags = effectivePolicy.summary?.maxTags ?? 10;
    summary.tags = summary.tags.slice(0, maxTags);
  }
  return { summary, masked };
}
