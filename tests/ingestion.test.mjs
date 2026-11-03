import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  foldFullWidth,
  hasNonAscii,
  normalizeText,
  sha256Hex,
  shortHash,
  slugBase,
  stripDiacritics,
} from '../src/utils/text.mjs';
import {
  assertMarkdownFilename,
  computeContentId,
  isMarkdownFilename,
  normalizeFilenameStem,
  parseContentFilename,
  splitFilename,
} from '../src/utils/filename.mjs';
import { resolveWithinRoot } from '../src/utils/paths.mjs';
import { parseFrontMatter, parseEntryMetadata, splitFrontMatter } from '../src/ingest/metadata.mjs';
import { loadContentSchema, validateFrontMatter } from '../src/ingest/schema.mjs';
import { discoverContentFiles, readContentFile } from '../src/ingest/discover.mjs';
import { buildFilenameMap, normalizeFilename } from '../src/ingest/normalize.mjs';
import { generateSlug, isValidSlug, resolveSlug } from '../src/ingest/slug.mjs';
import { createEntry } from '../src/models/entry.mjs';
import { buildContentIndex, indexDocuments } from '../src/content-index/build.mjs';
import { checkContentDocs } from '../src/content-index/check.mjs';

const LEGACY_FILENAME = '2026今日精选：《金彩汇-用户注册-顺丰家居.md';
const LEGACY_PATH = join('docs', 'content', LEGACY_FILENAME);

function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'fpdi-ingest-'));
  for (const dir of ['docs/content', 'config']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  writeFileSync(join(root, 'config', 'content.schema.json'), JSON.stringify({
    type: 'object',
    additionalProperties: false,
    required: ['slug', 'publishDate', 'title', 'source', 'campaign', 'brand', 'tags', 'status'],
    properties: {
      slug: { type: 'string', minLength: 3, maxLength: 96, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' },
      publishDate: { type: 'string', format: 'date', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
      title: { type: 'string', minLength: 1, maxLength: 160 },
      source: { type: 'string', minLength: 1, maxLength: 200 },
      campaign: { type: 'string', minLength: 2, maxLength: 96, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' },
      brand: { type: 'string', minLength: 1, maxLength: 80 },
      tags: {
        type: 'array', minItems: 1, maxItems: 10, uniqueItems: true,
        items: { type: 'string', minLength: 1, maxLength: 40, pattern: '^[\\p{L}\\p{N}_-]+$' },
      },
      status: { type: 'string', enum: ['draft', 'published', 'archived', 'quarantined'] },
    },
  }));
  return root;
}

function frontMatter(overrides = {}) {
  const fields = {
    slug: 'sample-entry',
    publishDate: '2026-09-24',
    title: 'Sample entry',
    source: 'legacy-import',
    campaign: 'sample-campaign',
    brand: '示例品牌',
    tags: ['legacy-import', 'curated'],
    status: 'archived',
    ...overrides,
  };
  const lines = Object.entries(fields).map(([key, value]) =>
    `${key}: ${Array.isArray(value) ? `[${value.join(', ')}]` : `"${value}"`}`);
  return `---\r\n${lines.join('\r\n')}\r\n---\r\n`;
}
