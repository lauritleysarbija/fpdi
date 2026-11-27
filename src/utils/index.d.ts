export const COMPATIBILITY_CONFIG_PATH: string;
export const DEFAULT_COMPATIBILITY: Readonly<{
  version: number;
  encoding: Readonly<{ stripUtf8Bom: boolean; strictUtf8: boolean; rejectNullBytes: boolean }>;
  filenames: Readonly<{ legacyPunctuation: boolean; collapsedWhitespace: boolean }>;
  cjk: Readonly<{ normalizationForm: string; compatibilityVariants: boolean; preserveCjkIdeographs: boolean }>;
  candidates: Readonly<{ onDuplicateMatch: string; deterministicTieBreak: string }>;
  metadata: Readonly<{ partialFallback: boolean; fallbackSource: string; reportMissingFields: boolean }>;
  output: Readonly<{ deterministicOrder: boolean; issuesSort: string; localeIndependent: boolean }>;
  dryRun: Readonly<{ enabled: boolean; mutateFiles: boolean }>;
}>;

export interface CompatibilityConfig {
  version: number;
  encoding: { stripUtf8Bom: boolean; strictUtf8: boolean; rejectNullBytes: boolean };
  filenames: { legacyPunctuation: boolean; collapsedWhitespace: boolean; legacySeparators?: string[] };
  cjk: { normalizationForm: string; compatibilityVariants: boolean; preserveCjkIdeographs: boolean };
  candidates: { onDuplicateMatch: string; deterministicTieBreak: string; deduplicateSlugs?: boolean };
  metadata: { partialFallback: boolean; fallbackSource: string; reportMissingFields: boolean };
  output: { deterministicOrder: boolean; issuesSort: string; localeIndependent: boolean };
  dryRun: { enabled: boolean; mutateFiles: boolean };
  source?: string;
}

export function loadCompatibilityConfig(rootDir?: string): CompatibilityConfig;
export function compareCodePoints(a: unknown, b: unknown): number;
export function compareIssues(a: string, b: string): number;
