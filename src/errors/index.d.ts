export const DIAGNOSTIC_CODES: Readonly<{
  MISSING_FRONT_MATTER: 'MISSING_FRONT_MATTER';
  MALFORMED_FRONT_MATTER: 'MALFORMED_FRONT_MATTER';
  MISSING_REQUIRED_METADATA: 'MISSING_REQUIRED_METADATA';
  INVALID_FIELD: 'INVALID_FIELD';
  UNEXPECTED_FIELD: 'UNEXPECTED_FIELD';
  INVALID_DATE: 'INVALID_DATE';
  DUPLICATE_SLUG: 'DUPLICATE_SLUG';
  DUPLICATE_ID: 'DUPLICATE_ID';
  EMPTY_CONTENT: 'EMPTY_CONTENT';
  OVERSIZED_CONTENT: 'OVERSIZED_CONTENT';
  UNSUPPORTED_ENCODING: 'UNSUPPORTED_ENCODING';
  INVALID_FILENAME: 'INVALID_FILENAME';
  MISSING_FILE: 'MISSING_FILE';
}>;

export type DiagnosticCode = keyof typeof DIAGNOSTIC_CODES;
export type DiagnosticSeverity = 'error' | 'warning';

export const DEFAULT_HINTS: Readonly<Record<DiagnosticCode, string>>;

export interface DiagnosticDetails {
  [key: string]: unknown;
}

export interface DiagnosticInit {
  code: DiagnosticCode;
  message: string;
  path?: string | null;
  field?: string | null;
  hint?: string | null;
  severity?: DiagnosticSeverity;
  details?: DiagnosticDetails | null;
  cause?: unknown;
}

export class ContentValidationError extends Error {
  constructor(init: DiagnosticInit);
  readonly code: DiagnosticCode;
  readonly path: string | null;
  readonly field: string | null;
  readonly hint: string;
  readonly severity: DiagnosticSeverity;
  readonly details: DiagnosticDetails | null;
  toJSON(): {
    name: string;
    code: DiagnosticCode;
    path: string | null;
    field: string | null;
    message: string;
    hint: string;
    severity: DiagnosticSeverity;
    details: DiagnosticDetails | null;
  };
  format(): string;
}

export class MissingMetadataError extends ContentValidationError {
  constructor(init?: { path?: string | null; field?: string | null; hint?: string | null; details?: DiagnosticDetails | null });
}

export class InvalidDateError extends ContentValidationError {
  constructor(init?: { path?: string | null; field?: string; value?: string | null; hint?: string | null; details?: DiagnosticDetails | null });
}

export class DuplicateSlugError extends ContentValidationError {
  constructor(init?: { path?: string | null; slug?: string; existingPath?: string | null; hint?: string | null; details?: DiagnosticDetails | null });
}

export class DuplicateIdError extends ContentValidationError {
  constructor(init?: { path?: string | null; existingPath?: string | null; hint?: string | null; details?: DiagnosticDetails | null });
}

export class EmptyContentError extends ContentValidationError {
  constructor(init?: { path?: string | null; field?: string; hint?: string | null; details?: DiagnosticDetails | null });
}

export class OversizedContentError extends ContentValidationError {
  constructor(init?: { path?: string | null; field?: string; size?: number; limit?: number; hint?: string | null; details?: DiagnosticDetails | null });
}

export class UnsupportedEncodingError extends ContentValidationError {
  constructor(init?: { path?: string | null; reason?: string; hint?: string | null; details?: DiagnosticDetails | null });
}

export class MalformedFrontMatterError extends ContentValidationError {
  constructor(init?: { path?: string | null; reason?: string; field?: string | null; hint?: string | null; details?: DiagnosticDetails | null });
}

export function isValidationError(value: unknown): value is ContentValidationError;
export function toDiagnostic(value: unknown, defaults?: Partial<DiagnosticInit>): ContentValidationError;
export function formatDiagnostic(value: unknown): string;
