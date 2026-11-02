import { parseContentFilename, normalizeFilenameStem, isMarkdownFilename } from '../utils/filename.mjs';
import { normalizeText, slugBase } from '../utils/text.mjs';

/**
 * Normalize discovered filenames into deterministic identity facts.
 * Shared utilities handle Chinese text, fullwidth punctuation and casing.
 */
export function normalizeFilename(filename) {
  return parseContentFilename(filename);
}

export function buildFilenameMap(descriptors) {
  if (!Array.isArray(descriptors)) {
    throw new TypeError('Expected an array of content descriptors');
  }
  const byFilename = new Map();
  const byId = new Map();
  for (const descriptor of descriptors) {
    const info = descriptor.filenameInfo ?? normalizeFilename(descriptor.filename);
    byFilename.set(info.filename, info);
    byId.set(info.id, info);
  }
  return { byFilename, byId };
}

export { normalizeFilenameStem, isMarkdownFilename, normalizeText, slugBase };
