import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_ROOT, resolveWithinRoot } from '../utils/paths.mjs';

export const FIELD_POLICY_PATH = join('config', 'field-policy.json');

const MAX_TOKEN_LENGTH = 120;
const MAX_TOKENS = 100;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertStringArray(value, name) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.trim() === '')) {
    throw new TypeError(`Field policy "${name}" must be an array of non-empty strings`);
  }
  return [...new Set(value.map((item) => item.trim()))];
}

/**
 * Validate a declarative field policy and compile case-insensitive literal token matchers.
 * Literal tokens (rather than arbitrary user regexes) avoid catastrophic backtracking.
 */
export function normalizeFieldPolicy(policy) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    throw new TypeError('Field policy must be an object');
  }
  const excludedFields = assertStringArray(policy.excludedFields ?? [], 'excludedFields');
  const maskedFields = assertStringArray(policy.maskedFields ?? [], 'maskedFields');
  const tokens = assertStringArray(policy.sensitiveTokens ?? [], 'sensitiveTokens');
  if (tokens.length > MAX_TOKENS) {
    throw new RangeError(`Field policy allows at most ${MAX_TOKENS} sensitive tokens`);
  }
  if (tokens.some((token) => token.length > MAX_TOKEN_LENGTH)) {
    throw new RangeError(`Field policy token exceeds ${MAX_TOKEN_LENGTH} characters`);
  }
  if (typeof policy.mask !== 'string' || policy.mask.length === 0 || policy.mask.length > 64) {
    throw new TypeError('Field policy "mask" must be a non-empty string of at most 64 characters');
  }
  const overlap = excludedFields.filter((field) => maskedFields.includes(field));
  if (overlap.length > 0) {
    throw new TypeError(`Field policy cannot both exclude and mask: ${overlap.join(', ')}`);
  }
  const summary = policy.summary ?? {};
  if (typeof summary !== 'object' || summary === null || Array.isArray(summary)) {
    throw new TypeError('Field policy "summary" must be an object');
  }
  for (const key of ['maxTitleLength', 'maxTags', 'maxBrands']) {
    if (summary[key] !== undefined && (!Number.isInteger(summary[key]) || summary[key] < 1)) {
      throw new RangeError(`Field policy summary."${key}" must be a positive integer`);
    }
  }
  // Longest tokens first so "用户注册" is redacted before "注册".
  const sortedTokens = [...tokens].sort((a, b) => b.length - a.length || a.localeCompare(b, 'en'));
  const pattern = sortedTokens.length > 0
    ? new RegExp(sortedTokens.map(escapeRegExp).join('|'), 'giu')
    : null;
  return Object.freeze({
    version: Number.isInteger(policy.version) ? policy.version : 1,
    generatedAt: typeof policy.generatedAt === 'string' ? policy.generatedAt : null,
    excludedFields: Object.freeze(excludedFields),
    maskedFields: Object.freeze(maskedFields),
    sensitiveTokens: Object.freeze(sortedTokens),
    mask: policy.mask,
    summary: Object.freeze({
      maxTitleLength: summary.maxTitleLength ?? 120,
      maxTags: summary.maxTags ?? 10,
      maxBrands: summary.maxBrands ?? 3,
    }),
    pattern,
  });
}

/**
 * Load config/field-policy.json from the repository (or an explicit root directory).
 */
export function loadFieldPolicy(rootDir = DEFAULT_ROOT) {
  const target = resolveWithinRoot(rootDir, FIELD_POLICY_PATH);
  if (!existsSync(target)) {
    throw new Error(`Missing field policy: ${FIELD_POLICY_PATH}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid field policy JSON: ${error.message}`, { cause: error });
  }
  return normalizeFieldPolicy(parsed);
}

/**
 * Report whether a string contains any configured sensitive token.
 */
export function containsSensitiveToken(value, policy) {
  if (typeof value !== 'string') {
    throw new TypeError('Expected a string when checking sensitive tokens');
  }
  const normalized = normalizeFieldPolicy(policy);
  if (!normalized.pattern) return false;
  normalized.pattern.lastIndex = 0;
  return normalized.pattern.test(value);
}

/**
 * Replace every configured sensitive token in a string with the policy mask.
 */
export function maskSensitiveText(value, policy) {
  if (typeof value !== 'string') {
    throw new TypeError('Expected a string when masking sensitive text');
  }
  const normalized = normalizeFieldPolicy(policy);
  if (!normalized.pattern) return value;
  normalized.pattern.lastIndex = 0;
  return value.replace(normalized.pattern, normalized.mask);
}

function maskValue(value, policy) {
  if (typeof value === 'string') {
    const masked = maskSensitiveText(value, policy);
    return { value: masked, masked: masked !== value };
  }
  if (Array.isArray(value)) {
    let masked = false;
    const items = value.map((item) => {
      if (typeof item !== 'string') return item;
      const result = maskValue(item, policy);
      masked = masked || result.masked;
      return result.value;
    });
    return { value: items, masked };
  }
  return { value, masked: false };
}

/**
 * Return a redacted, allow-listed view of an entry without mutating the source object.
 * Excluded fields are dropped entirely; masked fields have sensitive tokens replaced.
 */
export function applyFieldPolicy(entry, policy) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new TypeError('Expected an entry object for field policy application');
  }
  const normalized = normalizeFieldPolicy(policy);
  if (typeof entry.id !== 'string' || entry.id.length === 0) {
    throw new TypeError('Entry requires a non-empty string "id"');
  }
  const excluded = new Set(normalized.excludedFields);
  const maskedFields = new Set(normalized.maskedFields);
  const safe = Object.create(null);
  let masked = false;

  for (const key of Object.keys(entry)) {
    if (excluded.has(key)) continue;
    if (maskedFields.has(key)) {
      const result = maskValue(entry[key], normalized);
      safe[key] = result.value;
      masked = masked || result.masked;
    } else {
      safe[key] = entry[key];
    }
  }
  return { summary: { ...safe }, masked };
}
