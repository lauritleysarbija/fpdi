import type { ContentValidationError, DiagnosticCode, DiagnosticInit } from '../errors/index.d.ts';
import type { FrontMatterMetadata, FrontMatterSplit } from '../content.d.ts';

export const VALIDATION_CONFIG_PATH: string;

export interface ValidationLimits {
  maxFileBytes: number;
  minBodyBytes: number;
  maxBodyBytes: number;
  maxFrontMatterBytes: number;
  maxFieldLength?: number;
  maxTags?: number;
}

export interface ValidationConfig {
  version: number;
  generatedAt?: string;
  encoding: {
    default: string;
    allowed: string[];
    rejectBom?: boolean;
    rejectNullBytes?: boolean;
  };
  limits: ValidationLimits;
  dates: { minYear: number; maxYear: number };
  modes: {
    strict: { failFast: boolean; collectWarnings: boolean };
    lenient: { failFast: boolean; collectWarnings: boolean };
  };
  hints: Partial<Record<DiagnosticCode, string>>;
}

export type ValidationMode = 'strict' | 'lenient';

export function loadValidationConfig(rootDir?: string): ValidationConfig;
export function resolveValidationMode(options?: { mode?: ValidationMode }): ValidationMode;

export interface DiagnosticCollector {
  readonly mode: ValidationMode;
  readonly config: ValidationConfig;
  readonly diagnostics: ContentValidationError[];
  readonly issues: string[];
  readonly warnings: ContentValidationError[];
  readonly ok: boolean;
  add(value: unknown): ContentValidationError;
  throwIfFailed(): void;
}
