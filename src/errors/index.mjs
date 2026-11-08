/**
 * Structured diagnostics for content ingestion and validation.
 *
 * Every diagnostic carries a stable machine-readable `code`, the repository-relative
 * `path`, the offending front matter `field` (when applicable) and a remediation
 * `hint` so callers can report actionable errors instead of opaque strings.
 */

export const DIAGNOSTIC_CODES = Object.freeze({
  MISSING_FRONT_MATTER: 'MISSING_FRONT_MATTER',
  MALFORMED_FRONT_MATTER: 'MALFORMED_FRONT_MATTER',
  MISSING_REQUIRED_METADATA: 'MISSING_REQUIRED_METADATA',
  INVALID_FIELD: 'INVALID_FIELD',
  UNEXPECTED_FIELD: 'UNEXPECTED_FIELD',
  INVALID_DATE: 'INVALID_DATE',
  DUPLICATE_SLUG: 'DUPLICATE_SLUG',
  DUPLICATE_ID: 'DUPLICATE_ID',
  EMPTY_CONTENT: 'EMPTY_CONTENT',
  OVERSIZED_CONTENT: 'OVERSIZED_CONTENT',
  UNSUPPORTED_ENCODING: 'UNSUPPORTED_ENCODING',
  INVALID_FILENAME: 'INVALID_FILENAME',
  MISSING_FILE: 'MISSING_FILE',
});

export const DEFAULT_HINTS = Object.freeze({
  [DIAGNOSTIC_CODES.MISSING_FRONT_MATTER]: 'Add front matter delimited by "---" at the top of the file.',
  [DIAGNOSTIC_CODES.MALFORMED_FRONT_MATTER]: 'Correct the front matter syntax and close it with "---".',
  [DIAGNOSTIC_CODES.MISSING_REQUIRED_METADATA]: 'Add the required field declared in config/content.schema.json.',
  [DIAGNOSTIC_CODES.INVALID_FIELD]: 'Correct the value to satisfy config/content.schema.json.',
  [DIAGNOSTIC_CODES.UNEXPECTED_FIELD]: 'Remove the unknown field or update config/content.schema.json.',
  [DIAGNOSTIC_CODES.INVALID_DATE]: 'Use a valid calendar date in YYYY-MM-DD format.',
  [DIAGNOSTIC_CODES.DUPLICATE_SLUG]: 'Choose a unique kebab-case slug for this entry.',
  [DIAGNOSTIC_CODES.DUPLICATE_ID]: 'Rename the file so its normalized stem is unique.',
  [DIAGNOSTIC_CODES.EMPTY_CONTENT]: 'Add non-whitespace body content after the front matter.',
  [DIAGNOSTIC_CODES.OVERSIZED_CONTENT]: 'Reduce the document size to fit the configured byte limits.',
  [DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING]: 'Re-encode the document as UTF-8 without BOM or NUL bytes.',
  [DIAGNOSTIC_CODES.INVALID_FILENAME]: 'Use a bare .md filename with no path separators.',
  [DIAGNOSTIC_CODES.MISSING_FILE]: 'Restore the missing file or remove the stale descriptor.',
});

/**
 * Base structured error thrown in strict mode and collected in lenient mode.
 */
export class ContentValidationError extends Error {
  constructor({
    code,
    message,
    path = null,
    field = null,
    hint = null,
    severity = 'error',
    details = null,
    cause,
  }) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = new.target.name;
    this.code = code;
    this.path = path;
    this.field = field;
    this.hint = hint ?? DEFAULT_HINTS[code] ?? 'Review the document against config/validation.json and config/content.schema.json.';
    this.severity = severity;
    this.details = details;
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      path: this.path,
      field: this.field,
      message: this.message,
      hint: this.hint,
      severity: this.severity,
      details: this.details,
    };
  }

  format() {
    const location = this.path ?? '<in-memory>';
    const scope = this.field ? `${location} [${this.field}]` : location;
    return `${scope}: ${this.message} (${this.code}) — Hint: ${this.hint}`;
  }
}

export class MissingMetadataError extends ContentValidationError {
  constructor({ path, field, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.MISSING_REQUIRED_METADATA,
      message: `Missing required field: ${field ?? 'unknown'}`,
      path,
      field,
      hint,
      details,
    });
  }
}

export class InvalidDateError extends ContentValidationError {
  constructor({ path, field = 'publishDate', value, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.INVALID_DATE,
      message: `Field "${field}" is not a valid calendar date: ${value ?? ''}`,
      path,
      field,
      hint,
      details: { ...details, value },
    });
  }
}

export class DuplicateSlugError extends ContentValidationError {
  constructor({ path, slug, existingPath, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.DUPLICATE_SLUG,
      message: `duplicate slug "${slug}" (already used by ${existingPath})`,
      path,
      field: 'slug',
      hint,
      details: { ...details, slug, existingPath },
    });
  }
}

export class DuplicateIdError extends ContentValidationError {
  constructor({ path, existingPath, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.DUPLICATE_ID,
      message: `duplicate normalized filename ID with ${existingPath}`,
      path,
      field: 'filename',
      hint,
      details: { ...details, existingPath },
    });
  }
}

export class EmptyContentError extends ContentValidationError {
  constructor({ path, field = 'body', hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.EMPTY_CONTENT,
      message: field === 'body' ? 'Markdown body is empty or whitespace-only' : 'Markdown document is empty',
      path,
      field,
      hint,
      details,
    });
  }
}

export class OversizedContentError extends ContentValidationError {
  constructor({ path, field, size, limit, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.OVERSIZED_CONTENT,
      message: `${field ?? 'document'} exceeds the ${limit} byte limit (${size} bytes)`,
      path,
      field,
      hint,
      details: { ...details, size, limit },
    });
  }
}

export class UnsupportedEncodingError extends ContentValidationError {
  constructor({ path, reason, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING,
      message: `Unsupported encoding: ${reason}`,
      path,
      field: 'encoding',
      hint,
      details,
    });
  }
}

export class MalformedFrontMatterError extends ContentValidationError {
  constructor({ path, reason, field = null, hint, details } = {}) {
    super({
      code: DIAGNOSTIC_CODES.MALFORMED_FRONT_MATTER,
      message: `Malformed front matter: ${reason}`,
      path,
      field,
      hint,
      details,
    });
  }
}

export function isValidationError(value) {
  return value instanceof ContentValidationError;
}

export function toDiagnostic(value, defaults = {}) {
  if (value instanceof ContentValidationError) return value;
  return new ContentValidationError({
    code: DIAGNOSTIC_CODES.INVALID_FIELD,
    message: value instanceof Error ? value.message : String(value),
    ...defaults,
    cause: value instanceof Error ? value : undefined,
  });
}

export function formatDiagnostic(value) {
  return isValidationError(value) ? value.format() : toDiagnostic(value).format();
}
