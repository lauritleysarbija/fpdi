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
