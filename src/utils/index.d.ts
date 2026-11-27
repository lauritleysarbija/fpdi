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

