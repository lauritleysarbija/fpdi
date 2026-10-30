import { extname } from 'node:path';
import { normalizeText, sha256Hex, slugBase } from './text.mjs';

export const CONTENT_EXTENSION = '.md';
export const ID_NAMESPACE = 'fpdi:content:v1';

const SEPARATOR_CHARS = /[《》〈〉「」『』【】\[\]（）(){}：:，,、。．.；;！!？?·…—–_\/\\|"'`~#$%^&*+=<>]+/gu;

/**
 * Split a bare filename into stem and lowercase extension.
 * Rejects path separators so filename text never doubles as a path.
 */
export function splitFilename(filename) {
  if (typeof filename !== 'string' || filename.length === 0) {
    throw new TypeError('Filename must be a non-empty string');
  }
  if (filename.includes('/') || filename.includes('\\') || filename.includes('\0')) {
    throw new RangeError(`Filename must be a bare file name: ${filename}`);
  }
  const extension = extname(filename).toLowerCase();
  const stem = extension ? filename.slice(0, -extension.length) : filename;
  if (stem.length === 0) {
    throw new RangeError(`Filename has no stem: ${filename}`);
  }
  return { filename, stem, extension };
}
