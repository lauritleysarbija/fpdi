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
