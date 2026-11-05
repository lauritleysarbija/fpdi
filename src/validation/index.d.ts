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

