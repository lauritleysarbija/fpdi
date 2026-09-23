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
