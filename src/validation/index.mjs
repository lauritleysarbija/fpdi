import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_HINTS, ContentValidationError, DIAGNOSTIC_CODES, EmptyContentError, InvalidDateError, MissingMetadataError, OversizedContentError, UnsupportedEncodingError, toDiagnostic } from '../errors/index.mjs';
import { DEFAULT_ROOT, resolveWithinRoot } from '../utils/paths.mjs';
import { validateFrontMatter } from '../ingest/schema.mjs';

export const VALIDATION_CONFIG_PATH = join('config', 'validation.json');

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Load and sanity-check config/validation.json, merging code hints with defaults.
 */
export function loadValidationConfig(rootDir = DEFAULT_ROOT) {
  const target = resolveWithinRoot(rootDir, VALIDATION_CONFIG_PATH);
  if (!existsSync(target)) {
    throw new Error(`Missing validation config: ${VALIDATION_CONFIG_PATH}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid validation config JSON: ${error.message}`, { cause: error });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Validation config must be an object');
  }
  const limits = parsed.limits;
  if (!limits || typeof limits !== 'object') {
    throw new Error('Validation config requires a "limits" object');
  }
  for (const key of ['maxFileBytes', 'minBodyBytes', 'maxBodyBytes', 'maxFrontMatterBytes']) {
    if (!Number.isInteger(limits[key]) || limits[key] < 0) {
      throw new Error(`Validation config limit "${key}" must be a non-negative integer`);
    }
  }
  if (limits.maxBodyBytes > limits.maxFileBytes) {
    throw new Error('Validation config "maxBodyBytes" cannot exceed "maxFileBytes"');
  }
  const modes = parsed.modes;
  if (!modes || !modes.strict || !modes.lenient) {
    throw new Error('Validation config requires "modes.strict" and "modes.lenient"');
  }
  return {
    ...parsed,
    hints: { ...DEFAULT_HINTS, ...(parsed.hints ?? {}) },
  };
}

export function resolveValidationMode(options = {}) {
  const mode = options.mode ?? 'lenient';
  if (mode !== 'strict' && mode !== 'lenient') {
    throw new RangeError(`Validation mode must be "strict" or "lenient", received: ${mode}`);
  }
  return mode;
}

/**
 * Create a diagnostic sink: fail-fast in strict mode, collect warnings in lenient mode.
 */
export function createDiagnosticCollector({ mode = 'lenient', config = loadValidationConfig() } = {}) {
  const resolvedMode = resolveValidationMode({ mode });
  const diagnostics = [];
  const issues = [];
  const warnings = [];

  function add(value) {
    const base = value instanceof ContentValidationError ? value : toDiagnostic(value);
    const hint = config.hints?.[base.code] ?? base.hint;
    const diagnostic = new ContentValidationError({
      code: base.code,
      message: base.message,
      path: base.path,
      field: base.field,
      hint,
      severity: resolvedMode === 'strict' ? 'error' : base.severity,
      details: base.details,
      cause: base.cause,
    });
    const formatted = diagnostic.format();
    diagnostics.push(diagnostic);
    issues.push(formatted);
    warnings.push(diagnostic);
    if (resolvedMode === 'strict') {
      throw diagnostic;
    }
    return diagnostic;
  }

  return {
    mode: resolvedMode,
    config,
    diagnostics,
    issues,
    warnings,
    add,
    get ok() {
      return diagnostics.length === 0;
    },
    throwIfFailed() {
      if (diagnostics.length > 0) {
        throw diagnostics[0];
      }
    },
  };
}

export function toBuffer(raw) {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw);
  if (typeof raw === 'string') return Buffer.from(raw, 'utf8');
  throw new TypeError('Document content must be a Buffer, Uint8Array or string');
}

/**
 * Verify UTF-8 encoding, absence of BOM/NUL bytes, and file-level byte limits.
 */
export function validateEncoding(raw, { path = null, config = loadValidationConfig(), field = 'body' } = {}) {
  const buf = toBuffer(raw);
  const encoding = config.encoding ?? {};
  if (encoding.rejectBom !== false && buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return new UnsupportedEncodingError({ path, reason: 'UTF-8 BOM is not permitted', hint: config.hints?.[DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING] });
  }
  if (encoding.rejectNullBytes !== false && buf.includes(0)) {
    return new UnsupportedEncodingError({ path, reason: 'NUL byte in document', hint: config.hints?.[DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING] });
  }
  if (!(encoding.allowed ?? ['utf8']).includes('utf8')) {
    return new UnsupportedEncodingError({ path, reason: 'only UTF-8 is supported', hint: config.hints?.[DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING] });
  }
  try {
    UTF8_DECODER.decode(buf);
  } catch (error) {
    return new UnsupportedEncodingError({
      path,
      reason: `invalid UTF-8 sequence: ${error.message}`,
      hint: config.hints?.[DIAGNOSTIC_CODES.UNSUPPORTED_ENCODING],
      cause: error,
    });
  }
  const max = config.limits.maxFileBytes;
  if (max > 0 && buf.length > max) {
    return new OversizedContentError({
      path,
      field,
      size: buf.length,
      limit: max,
      hint: config.hints?.[DIAGNOSTIC_CODES.OVERSIZED_CONTENT],
    });
  }
  return null;
}

/**
 * Validate front matter and body byte boundaries of a split document.
 */
