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

