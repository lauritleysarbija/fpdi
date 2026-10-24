import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_ROOT, listContentDocs, resolveWithinRoot } from './layout.mjs';

export const FRONT_MATTER_DELIMITER = '---';
export const CONTENT_SCHEMA_PATH = join('config', 'content.schema.json');
export const CONTENT_DEFAULTS_PATH = join('config', 'defaults.json');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const KEY_RE = /^([A-Za-z][A-Za-z0-9_]*):(?:\s+(.*))?$/;
const ITEM_RE = /^\s+-\s+(.+)$/;

/**
 * Split a markdown file into its front matter block and byte-identical body.
 * Accepts CRLF and LF line endings; the body starts right after the closing delimiter.
 */
export function splitFrontMatter(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    throw new Error('Front matter cannot start with a UTF-8 BOM');
  }
  if (!buf.subarray(0, 3).equals(Buffer.from(FRONT_MATTER_DELIMITER))) {
    return { hasFrontMatter: false, frontMatter: '', body: buf, frontMatterBytes: 0, bodyBytes: buf.length };
  }

  const firstEol = findLineEnding(buf, 3);
  if (!firstEol) {
    throw new Error('Malformed front matter: missing newline after opening delimiter');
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
  throw new Error('Malformed front matter: missing closing delimiter "---"');
}

function findLineEnding(buf, from) {
  for (let i = from; i < buf.length; i++) {
    if (buf[i] === 0x0a) {
      return { start: buf[i - 1] === 0x0d ? i - 1 : i, end: i + 1 };
    }
  }
  return null;
}

function unquote(value) {
  const text = value.trim();
  if (text.length >= 2 && text[0] === '"' && text.at(-1) === '"') {
    return text.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  if (text.length >= 2 && text[0] === "'" && text.at(-1) === "'") {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if (text.includes('"') || text.includes("'")) {
    throw new Error(`Invalid quoted scalar: ${text}`);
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
      items.push(unquote(current));
      current = '';
    } else {
      current += ch;
    }
  }
  if (quote) throw new Error('Unterminated quote in inline list');
  if (current.trim() !== '') items.push(unquote(current));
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
        throw new Error(`Malformed list item for "${activeKey}": ${line}`);
      }
      result[activeKey].push(unquote(item[1]));
      continue;
    }

    const match = KEY_RE.exec(line);
    if (!match) {
      throw new Error(`Malformed front matter line: ${line}`);
    }
    const [, key, rawValue] = match;
    if (Object.hasOwn(result, key)) {
      throw new Error(`Duplicate front matter key: ${key}`);
    }
    const value = (rawValue ?? '').trim();
    if (value === '') {
      result[key] = [];
      activeKey = key;
    } else if (value.startsWith('[') || value.endsWith(']')) {
      if (!value.startsWith('[') || !value.endsWith(']')) {
        throw new Error(`Malformed inline list for "${key}": ${value}`);
      }
      result[key] = splitInlineList(value.slice(1, -1));
    } else {
      result[key] = unquote(value);
    }
  }
  if (activeKey !== null && result[activeKey].length === 0) {
    throw new Error(`Empty list for "${activeKey}"`);
  }
  return { ...result };
}

/**
 * Load and validate the machine-readable metadata schema.
 */
export function loadContentSchema(rootDir = DEFAULT_ROOT) {
  const target = resolveWithinRoot(rootDir, CONTENT_SCHEMA_PATH);
  if (!existsSync(target)) throw new Error(`Missing content schema: ${CONTENT_SCHEMA_PATH}`);
  let schema;
  try {
    schema = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid content schema JSON: ${error.message}`, { cause: error });
  }
  if (schema.type !== 'object' || !Array.isArray(schema.required) || schema.required.length === 0) {
    throw new Error('Content schema requires "type": "object" and a non-empty "required" array');
  }
  if (!schema.properties || typeof schema.properties !== 'object') {
    throw new Error('Content schema requires a "properties" object');
  }
  for (const key of schema.required) {
    if (!Object.hasOwn(schema.properties, key)) {
      throw new Error(`Content schema required field is not declared: ${key}`);
    }
  }
  for (const [key, def] of Object.entries(schema.properties)) {
    if (def.pattern) {
      try {
        new RegExp(def.pattern, def.pattern.includes('\\p{') ? 'u' : '');
      } catch (error) {
        throw new Error(`Invalid pattern for "${key}": ${error.message}`, { cause: error });
      }
    }
    if (def.enum !== undefined && !Array.isArray(def.enum)) {
      throw new Error(`Invalid enum for "${key}"`);
    }
  }
  return schema;
}

/**
 * Load defaults used to seed new curated entries.
 */
export function loadContentDefaults(rootDir = DEFAULT_ROOT) {
  const target = resolveWithinRoot(rootDir, CONTENT_DEFAULTS_PATH);
  if (!existsSync(target)) throw new Error(`Missing content defaults: ${CONTENT_DEFAULTS_PATH}`);
  let defaults;
  try {
    defaults = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid content defaults JSON: ${error.message}`, { cause: error });
  }
  if (!defaults.fields || typeof defaults.fields !== 'object') {
    throw new Error('Content defaults requires a "fields" object');
  }
  if (!defaults.frontMatter || typeof defaults.frontMatter !== 'object') {
    throw new Error('Content defaults requires a "frontMatter" object');
  }
  return defaults;
}

function isValidDate(value) {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Validate a parsed metadata object against the content schema.
 * Returns an array of human-readable issues (empty when valid).
 */
export function validateFrontMatter(metadata, schema) {
  const issues = [];
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return ['Front matter must be an object'];
  }
  const properties = schema.properties;
  for (const required of schema.required) {
    if (!Object.hasOwn(metadata, required)) {
      issues.push(`Missing required field: ${required}`);
    }
  }
  for (const [key, value] of Object.entries(metadata)) {
    if (schema.additionalProperties === false && !Object.hasOwn(properties, key)) {
      issues.push(`Unexpected field: ${key}`);
      continue;
    }
    const def = properties[key];
    if (!def) continue;

    if (def.type === 'array') {
      if (!Array.isArray(value)) {
        issues.push(`Field "${key}" must be an array`);
        continue;
      }
      if (def.minItems !== undefined && value.length < def.minItems) {
        issues.push(`Field "${key}" needs at least ${def.minItems} item(s)`);
      }
      if (def.maxItems !== undefined && value.length > def.maxItems) {
        issues.push(`Field "${key}" allows at most ${def.maxItems} item(s)`);
      }
      if (def.uniqueItems && new Set(value).size !== value.length) {
        issues.push(`Field "${key}" contains duplicate items`);
      }
      const itemDef = def.items || {};
      for (const item of value) {
        if (typeof item !== 'string') {
          issues.push(`Field "${key}" items must be strings`);
          continue;
        }
        if (itemDef.minLength !== undefined && item.length < itemDef.minLength) {
          issues.push(`Field "${key}" contains an empty item`);
        }
        if (itemDef.maxLength !== undefined && item.length > itemDef.maxLength) {
          issues.push(`Field "${key}" item exceeds ${itemDef.maxLength} characters`);
        }
        if (itemDef.pattern && !new RegExp(itemDef.pattern, itemDef.pattern.includes('\\p{') ? 'u' : '').test(item)) {
          issues.push(`Field "${key}" item has invalid characters: ${item}`);
        }
      }
      continue;
    }

    if (def.type === 'string' && typeof value !== 'string') {
      issues.push(`Field "${key}" must be a string`);
      continue;
    }
    if (typeof value !== 'string') continue;
    if (def.minLength !== undefined && value.length < def.minLength) {
      issues.push(`Field "${key}" must not be empty`);
    }
    if (def.maxLength !== undefined && value.length > def.maxLength) {
      issues.push(`Field "${key}" exceeds ${def.maxLength} characters`);
    }
    if (def.pattern && !new RegExp(def.pattern, def.pattern.includes('\\p{') ? 'u' : '').test(value)) {
      issues.push(`Field "${key}" does not match required format: ${value}`);
    }
    if (def.format === 'date' && !isValidDate(value)) {
      issues.push(`Field "${key}" is not a valid calendar date: ${value}`);
    }
    if (def.enum && !def.enum.includes(value)) {
      issues.push(`Field "${key}" has unsupported value: ${value}`);
    }
  }
  return issues;
}

/**
 * Validate front matter across all markdown files in docs/content, including slug uniqueness.
 */
export function checkContentDocs(rootDir = DEFAULT_ROOT, filenames) {
  const schema = loadContentSchema(rootDir);
  const files = filenames ?? listContentDocs(rootDir);
  const issues = [];
  const entries = [];
  const slugs = new Map();

  for (const name of files) {
    const path = join('docs', 'content', name);
    const target = resolveWithinRoot(rootDir, path);
    let split;
    try {
      split = splitFrontMatter(readFileSync(target));
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
      continue;
    }
    if (!split.hasFrontMatter) {
      issues.push(`${path}: missing front matter delimited by "---"`);
      continue;
    }
    let metadata;
    try {
      metadata = parseFrontMatter(split.frontMatter);
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
      continue;
    }
    for (const issue of validateFrontMatter(metadata, schema)) {
      issues.push(`${path}: ${issue}`);
    }
    if (typeof metadata.slug === 'string' && schema.properties.slug.pattern
      && new RegExp(schema.properties.slug.pattern).test(metadata.slug)) {
      if (slugs.has(metadata.slug)) {
        issues.push(`${path}: duplicate slug "${metadata.slug}" (already used by ${slugs.get(metadata.slug)})`);
      } else {
        slugs.set(metadata.slug, path);
      }
    }
    entries.push({ path, slug: metadata.slug ?? null, status: metadata.status ?? null, bodyBytes: split.bodyBytes });
  }

  return { ok: issues.length === 0, entries, issues };
}

/**
 * SHA-256 hex digest of the byte-identical body following front matter.
 */
export function hashBody(split) {
  return createHash('sha256').update(split.body).digest('hex');
}
