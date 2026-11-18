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
