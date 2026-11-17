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
