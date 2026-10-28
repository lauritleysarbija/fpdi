import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_ROOT, resolveWithinRoot } from '../utils/paths.mjs';

export const CONTENT_SCHEMA_PATH = join('config', 'content.schema.json');
export const CONTENT_DEFAULTS_PATH = join('config', 'defaults.json');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Load and validate the machine-readable metadata schema.
 */
