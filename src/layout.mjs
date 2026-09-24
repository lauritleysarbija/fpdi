import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OWNERSHIP_PATH = join('config', 'ownership.json');

/**
 * Resolve a repository-relative path and reject escapes outside the root.
 */
export function resolveWithinRoot(rootDir, relativePath) {
  const root = resolve(rootDir);
  if (typeof relativePath !== 'string' || relativePath.length === 0) {
    throw new TypeError('A non-empty relative path is required');
  }
  if (isAbsolute(relativePath)) {
    throw new RangeError(`Absolute paths are not allowed: ${relativePath}`);
  }
  const target = resolve(root, relativePath);
  const rel = relative(root, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new RangeError(`Path escapes repository root: ${relativePath}`);
  }
  return target;
}

/**
 * Load and validate the ownership manifest.
 */
export function loadOwnershipConfig(rootDir = DEFAULT_ROOT) {
  const configPath = resolveWithinRoot(rootDir, OWNERSHIP_PATH);
  if (!existsSync(configPath)) {
    throw new Error(`Missing ownership manifest: ${OWNERSHIP_PATH}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid ownership manifest JSON: ${error.message}`, { cause: error });
  }
  if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.version) || parsed.version < 1) {
    throw new Error('Ownership manifest requires a positive integer "version"');
  }
  if (!Array.isArray(parsed.directories) || parsed.directories.length === 0) {
    throw new Error('Ownership manifest requires a non-empty "directories" array');
  }
  for (const entry of parsed.directories) {
    if (!entry || typeof entry.path !== 'string' || !Array.isArray(entry.allowedExtensions)) {
      throw new Error('Each ownership rule needs "path" and "allowedExtensions"');
    }
    resolveWithinRoot(rootDir, entry.path);
  }
  if (!parsed.baseline || typeof parsed.baseline.contentSha256 !== 'string') {
    throw new Error('Ownership manifest requires "baseline.contentSha256"');
  }
  return parsed;
}

/**
 * Return sorted markdown filenames inside docs/content.
 */
