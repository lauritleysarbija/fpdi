import { parseContentFilename } from '../utils/filename.mjs';
import { discoverContentFiles, readContentFile } from '../ingest/discover.mjs';
import { buildFilenameMap } from '../ingest/normalize.mjs';
import { parseEntryMetadata } from '../ingest/metadata.mjs';
import { resolveSlug } from '../ingest/slug.mjs';
import { createEntry } from '../models/entry.mjs';
import { loadContentSchema, validateFrontMatter } from '../ingest/schema.mjs';
import { DEFAULT_ROOT } from '../utils/paths.mjs';

/**
 * Build a deterministic content index from docs/content.
 * Purely reads the repository; never mutates archived markdown files.
 */
export function buildContentIndex(rootDir = DEFAULT_ROOT, options = {}) {
  const schema = options.schema ?? loadContentSchema(rootDir);
  const discovery = discoverContentFiles(rootDir);
  const issues = [...discovery.issues];
  const entries = [];
  const byId = new Map();
  const bySlug = new Map();
  const takenSlugs = new Set();

  for (const descriptor of discovery.files) {
    const { path, filename, filenameInfo } = descriptor;
    let raw;
    try {
      raw = readContentFile(descriptor);
    } catch (error) {
      issues.push(`${path}: ${error.message}`);
      continue;
    }
    const parsed = parseEntryMetadata(raw);
    for (const issue of parsed.issues) {
      issues.push(`${path}: ${issue}`);
    }
    if (parsed.metadata) {
      for (const issue of validateFrontMatter(parsed.metadata, schema)) {
        issues.push(`${path}: ${issue}`);
      }
    }
    const slug = resolveSlug({
      metadata: parsed.metadata ?? {},
      filenameInfo,
      bodySha256: parsed.bodySha256 ?? '',
    }, takenSlugs);
    takenSlugs.add(slug);

    const entry = createEntry({
      id: filenameInfo.id,
      shortId: filenameInfo.shortId,
      path,
      filename,
      normalizedStem: filenameInfo.normalizedStem,
      slug,
      metadata: parsed.metadata,
      bodyBytes: parsed.bodyBytes,
      bodySha256: parsed.bodySha256,
    });
    entries.push(entry);
    byId.set(entry.id, entry);
    bySlug.set(entry.slug, entry);
  }

  entries.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
  const filenameMap = buildFilenameMap(discovery.files);
  return {
    ok: issues.length === 0,
    entries,
    byId,
    bySlug,
    filenames: filenameMap.byFilename,
    issues,
  };
}
