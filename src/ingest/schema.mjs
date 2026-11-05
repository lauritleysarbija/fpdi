import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_ROOT, resolveWithinRoot } from '../utils/paths.mjs';
import { ContentValidationError, DIAGNOSTIC_CODES, InvalidDateError, MissingMetadataError } from '../errors/index.mjs';

export const CONTENT_SCHEMA_PATH = join('config', 'content.schema.json');
export const CONTENT_DEFAULTS_PATH = join('config', 'defaults.json');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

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
    } else if (metadata[required] === '' || (Array.isArray(metadata[required]) && metadata[required].length === 0)) {
      issues.push(`Missing required field: ${required}`);
    }
  }
  for (const [key, value] of Object.entries(metadata)) {
    if (schema.additionalProperties === false && !Object.hasOwn(properties, key)) {
      issues.push(`Unexpected field: ${key}`);
      continue;
    }
    if (value === null || value === undefined) {
      issues.push(`Field "${key}" must not be null or undefined`);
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
