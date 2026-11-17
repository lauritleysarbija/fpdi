export interface FieldPolicySummary {
  maxTitleLength: number;
  maxTags: number;
  maxBrands: number;
}

export interface NormalizedFieldPolicy {
  readonly version: number;
  readonly generatedAt: string | null;
  readonly excludedFields: readonly string[];
  readonly maskedFields: readonly string[];
  readonly sensitiveTokens: readonly string[];
  readonly mask: string;
  readonly summary: Readonly<FieldPolicySummary>;
  readonly pattern: RegExp | null;
}

export function loadFieldPolicy(rootDir?: string): NormalizedFieldPolicy;
export function normalizeFieldPolicy(policy: unknown): NormalizedFieldPolicy;
export function containsSensitiveToken(value: string, policy: NormalizedFieldPolicy | unknown): boolean;
export function maskSensitiveText(value: string, policy: NormalizedFieldPolicy | unknown): string;
export function applyFieldPolicy(entry: Record<string, unknown>, policy: NormalizedFieldPolicy | unknown): {
  summary: Record<string, unknown>;
  masked: boolean;
};
