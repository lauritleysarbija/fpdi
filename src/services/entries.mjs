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

