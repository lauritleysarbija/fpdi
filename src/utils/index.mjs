import { existsSync, readFileSync } from 'node:fs';
import { DEFAULT_ROOT, resolveWithinRoot } from './paths.mjs';

export const COMPATIBILITY_CONFIG_PATH = 'config/compatibility.json';

const DEFAULT_COMPATIBILITY = Object.freeze({
  version: 1,
  encoding: Object.freeze({ stripUtf8Bom: true, strictUtf8: true, rejectNullBytes: true }),
  filenames: Object.freeze({ legacyPunctuation: true, collapsedWhitespace: true }),
  cjk: Object.freeze({ normalizationForm: 'NFC', compatibilityVariants: true, preserveCjkIdeographs: true }),
  candidates: Object.freeze({ onDuplicateMatch: 'prefer-exact', deterministicTieBreak: 'codePointOrder' }),
  metadata: Object.freeze({ partialFallback: true, fallbackSource: 'filename', reportMissingFields: true }),
  output: Object.freeze({ deterministicOrder: true, issuesSort: 'codePointOrder', localeIndependent: true }),
  dryRun: Object.freeze({ enabled: true, mutateFiles: false }),
});

/**
 * Load and sanity-check config/compatibility.json from an explicit root.
 * Falls back to built-in defaults only when the optional file is absent.
 */
export function loadCompatibilityConfig(rootDir = DEFAULT_ROOT) {
  const target = resolveWithinRoot(rootDir, COMPATIBILITY_CONFIG_PATH);
  if (!existsSync(target)) {
    return { ...DEFAULT_COMPATIBILITY, source: 'defaults' };
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid compatibility config JSON: ${error.message}`, { cause: error });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Compatibility config must be an object');
  }
  return {
    ...DEFAULT_COMPATIBILITY,
    ...parsed,
    encoding: { ...DEFAULT_COMPATIBILITY.encoding, ...(parsed.encoding ?? {}) },
    filenames: { ...DEFAULT_COMPATIBILITY.filenames, ...(parsed.filenames ?? {}) },
    cjk: { ...DEFAULT_COMPATIBILITY.cjk, ...(parsed.cjk ?? {}) },
    candidates: { ...DEFAULT_COMPATIBILITY.candidates, ...(parsed.candidates ?? {}) },
    metadata: { ...DEFAULT_COMPATIBILITY.metadata, ...(parsed.metadata ?? {}) },
    output: { ...DEFAULT_COMPATIBILITY.output, ...(parsed.output ?? {}) },
    dryRun: { ...DEFAULT_COMPATIBILITY.dryRun, ...(parsed.dryRun ?? {}) },
    source: COMPATIBILITY_CONFIG_PATH,
  };
}

/**
 * Code-point order comparator that is independent of ICU locale and platform.
 */
export function compareCodePoints(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Deterministic comparator for issue strings across platforms.
 */
export function compareIssues(a, b) {
  return compareCodePoints(a, b);
}

export { DEFAULT_COMPATIBILITY };
