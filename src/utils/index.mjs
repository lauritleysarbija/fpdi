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
