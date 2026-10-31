import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContentSchema, validateFrontMatter } from '../ingest/schema.mjs';
import { listContentDocs, resolveWithinRoot } from '../layout.mjs';
import { parseContentFilename } from '../utils/filename.mjs';
import { DEFAULT_ROOT } from '../utils/paths.mjs';
import { parseEntryMetadata } from '../ingest/metadata.mjs';
import { isValidSlug } from '../ingest/slug.mjs';

/**
 * Validate front matter across all markdown files in docs/content, including slug uniqueness.
 */
export function checkContentDocs(rootDir = DEFAULT_ROOT, filenames) {
  const schema = loadContentSchema(rootDir);
  const files = filenames ?? listContentDocs(rootDir);
  const issues = [];
  const entries = [];
  const slugs = new Map();
  const ids = new Map();

  for (const name of files) {
    const path = join('docs', 'content', name);
    const target = resolveWithinRoot(rootDir, path);
    let filenameInfo;
    try {
      filenameInfo = parseContentFilename(name);
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
      continue;
    }
    if (ids.has(filenameInfo.id)) {
      issues.push(`${path}: duplicate normalized filename ID with ${ids.get(filenameInfo.id)}`);
    } else {
      ids.set(filenameInfo.id, path);
    }
    let raw;
    try {
      raw = readFileSync(target);
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
      continue;
    }
    const parsed = parseEntryMetadata(raw);
    for (const issue of parsed.issues) {
      issues.push(`${path}: ${issue}`);
    }
    const metadata = parsed.metadata;
    if (metadata) {
      for (const issue of validateFrontMatter(metadata, schema)) {
        issues.push(`${path}: ${issue}`);
      }
      if (typeof metadata.slug === 'string' && isValidSlug(metadata.slug)) {
        if (slugs.has(metadata.slug)) {
          issues.push(`${path}: duplicate slug "${metadata.slug}" (already used by ${slugs.get(metadata.slug)})`);
        } else {
          slugs.set(metadata.slug, path);
        }
      }
    }
    entries.push({
      id: filenameInfo.id,
      path,
      slug: metadata?.slug ?? null,
      status: metadata?.status ?? null,
      bodyBytes: parsed.bodyBytes,
    });
  }

  return { ok: issues.length === 0, entries, issues };
}
