import { sha256Hex } from '../utils/text.mjs';
import { ContentValidationError, DIAGNOSTIC_CODES, EmptyContentError, MalformedFrontMatterError, UnsupportedEncodingError } from '../errors/index.mjs';

export const FRONT_MATTER_DELIMITER = '---';

function frontMatterError(reason, { field = null, cause } = {}) {
  return new MalformedFrontMatterError({ reason, field, cause });
}

const KEY_RE = /^([A-Za-z][A-Za-z0-9_]*):(?:\s+(.*))?$/;
const ITEM_RE = /^\s+-\s+(.+)$/;

function findLineEnding(buf, from) {
  for (let i = from; i < buf.length; i++) {
    if (buf[i] === 0x0a) {
      return { start: buf[i - 1] === 0x0d ? i - 1 : i, end: i + 1 };
    }
  }
  return null;
}

/**
 * Split a markdown file into its front matter block and byte-identical body.
 * Accepts CRLF and LF line endings; the body starts right after the closing delimiter.
 */
export function splitFrontMatter(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    throw new UnsupportedEncodingError({ reason: 'UTF-8 BOM is not permitted', field: 'encoding' });
  }
  if (buf.includes(0)) {
    throw new UnsupportedEncodingError({ reason: 'NUL byte in document', field: 'encoding' });
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch (error) {
    throw new UnsupportedEncodingError({
      reason: `invalid UTF-8 sequence: ${error.message}`,
      field: 'encoding',
      cause: error,
    });
  }
  if (!buf.subarray(0, 3).equals(Buffer.from(FRONT_MATTER_DELIMITER))) {
    return { hasFrontMatter: false, frontMatter: '', body: buf, frontMatterBytes: 0, bodyBytes: buf.length };
  }

  const firstEol = findLineEnding(buf, 3);
  if (!firstEol) {
    throw frontMatterError('missing newline after opening delimiter');
  }
  const headerStart = firstEol.end;
  let lineStart = headerStart;
  while (lineStart < buf.length) {
    const eol = findLineEnding(buf, lineStart);
    const lineEnd = eol ? eol.start : buf.length;
    if (buf.subarray(lineStart, lineEnd).equals(Buffer.from(FRONT_MATTER_DELIMITER))) {
      const bodyStart = eol ? eol.end : buf.length;
      return {
        hasFrontMatter: true,
        frontMatter: buf.subarray(headerStart, lineStart).toString('utf8'),
        body: buf.subarray(bodyStart),
        frontMatterBytes: bodyStart,
        bodyBytes: buf.length - bodyStart,
      };
    }
    if (!eol) break;
    lineStart = eol.end;
  }
  throw frontMatterError('missing closing delimiter "---"');
}

function unquote(value, field = null) {
  const text = value.trim();
  if (text.length >= 2 && text[0] === '"' && text.at(-1) === '"') {
    const inner = text.slice(1, -1);
    if (/\\(?!["\\])/.test(inner)) {
      throw frontMatterError(`invalid escape sequence in "${field ?? 'value'}"`, { field });
    }
    return inner.replace(/\\(["\\])/g, '$1');
  }
  if (text.length >= 2 && text[0] === "'" && text.at(-1) === "'") {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if ((text[0] === '"' && !text.endsWith('"')) || (text[0] === "'" && !text.endsWith("'"))) {
    throw frontMatterError(`unterminated quote in "${field ?? 'value'}"`, { field });
  }
  if (text.includes('"') || text.includes("'")) {
    throw frontMatterError(`invalid quoted scalar: ${text}`, { field });
  }
  return text;
}

function splitInlineList(text) {
  const items = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ',') {
      items.push(unquote(current, 'tags'));
      current = '';
    } else {
      current += ch;
    }
  }
  if (quote) throw frontMatterError('unterminated quote in inline list', { field: 'tags' });
  if (current.trim() !== '') items.push(unquote(current, 'tags'));
  return items;
}

/**
 * Parse the restricted YAML front matter subset used for entry metadata.
 * Supports scalar fields, inline arrays ([a, b]) and dash-prefixed block arrays.
 */
export function parseFrontMatter(text) {
  const result = Object.create(null);
  const lines = String(text).split(/\r?\n/);
  let activeKey = null;

  for (const line of lines) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;

    if (activeKey !== null) {
      const item = ITEM_RE.exec(line);
      if (!item) {
        throw frontMatterError(`malformed list item for "${activeKey}": ${line}`, { field: activeKey });
      }
      result[activeKey].push(unquote(item[1], activeKey));
      continue;
    }

    const match = KEY_RE.exec(line);
    if (!match) {
      if (/^[^:]+:/.test(line)) {
        throw frontMatterError(`invalid key name: ${line}`, { field: line.slice(0, line.indexOf(':')).trim() });
      }
      throw frontMatterError(`malformed line: ${line}`);
    }
    const [, key, rawValue] = match;
    if (Object.hasOwn(result, key)) {
      throw frontMatterError(`duplicate key: ${key}`, { field: key });
    }
    const value = (rawValue ?? '').trim();
    if (value === '') {
      result[key] = [];
      activeKey = key;
    } else if (value.startsWith('[') || value.endsWith(']')) {
      if (!value.startsWith('[') || !value.endsWith(']')) {
        throw frontMatterError(`malformed inline list for "${key}": ${value}`, { field: key });
      }
      result[key] = splitInlineList(value.slice(1, -1));
    } else {
      result[key] = unquote(value, key);
    }
  }
  if (activeKey !== null && result[activeKey].length === 0) {
    throw frontMatterError(`empty list for "${activeKey}"`, { field: activeKey });
  }
  return { ...result };
}

/**
 * SHA-256 hex digest of the byte-identical body following front matter.
 */
export function hashBody(split) {
  return sha256Hex(split.body);
}

/**
 * Parse raw markdown bytes into front matter metadata plus body integrity facts.
 * Structural errors are returned as issues rather than thrown so callers can
 * aggregate them across a batch of documents.
 */
export function parseEntryMetadata(raw) {
  try {
    const split = splitFrontMatter(raw);
    if (!split.hasFrontMatter) {
      return {
        ok: false,
        metadata: null,
        body: split.body,
        bodyBytes: split.bodyBytes,
        bodySha256: sha256Hex(split.body),
        issues: ['missing front matter delimited by "---"'],
        diagnostics: [new ContentValidationError({
          code: DIAGNOSTIC_CODES.MISSING_FRONT_MATTER,
          message: 'missing front matter delimited by "---"',
          field: 'frontMatter',
        })],
      };
    }
    const metadata = parseFrontMatter(split.frontMatter);
    return {
      ok: true,
      metadata,
      body: split.body,
      bodyBytes: split.bodyBytes,
      bodySha256: hashBody(split),
      issues: [],
      diagnostics: [],
    };
  } catch (error) {
    const diagnostic = error instanceof ContentValidationError
      ? error
      : new ContentValidationError({
        code: DIAGNOSTIC_CODES.MALFORMED_FRONT_MATTER,
        message: error.message,
        cause: error,
      });
    return {
      ok: false,
      metadata: null,
      body: null,
      bodyBytes: 0,
      bodySha256: null,
      issues: [diagnostic.message],
      diagnostics: [diagnostic],
    };
  }
}
