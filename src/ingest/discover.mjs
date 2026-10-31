import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { listContentDocs, resolveWithinRoot } from '../layout.mjs';
import { assertMarkdownFilename, parseContentFilename } from '../utils/filename.mjs';
import { DEFAULT_ROOT } from '../utils/paths.mjs';

export const CONTENT_DIRECTORY = join('docs', 'content');

/**
 * Discover markdown documents in docs/content as sorted, path-safe descriptors.
 */
export function discoverContentFiles(rootDir = DEFAULT_ROOT) {
  const filenames = listContentDocs(rootDir);
  const seen = new Map();
  const files = [];
  const issues = [];

  for (const filename of filenames) {
    const path = join(CONTENT_DIRECTORY, filename);
    const absolutePath = resolveWithinRoot(rootDir, path);
    try {
      assertMarkdownFilename(filename);
      const filenameInfo = parseContentFilename(filename);
      if (seen.has(filenameInfo.id)) {
        issues.push(`${path}: duplicate normalized filename ID with ${seen.get(filenameInfo.id)}`);
        continue;
      }
      seen.set(filenameInfo.id, path);
      files.push({ filename, path, absolutePath, filenameInfo });
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
    }
  }
  return { files, issues };
}

/**
 * Read a discovered document's raw bytes with explicit existence and type checks.
 */
export function readContentFile(descriptor) {
  if (!descriptor || typeof descriptor.absolutePath !== 'string') {
    throw new TypeError('A content file descriptor with absolutePath is required');
  }
  if (!existsSync(descriptor.absolutePath) || !statSync(descriptor.absolutePath).isFile()) {
    throw new Error(`Missing content file: ${descriptor.path ?? basename(descriptor.absolutePath)}`);
  }
  return readFileSync(descriptor.absolutePath);
}
