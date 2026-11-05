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
