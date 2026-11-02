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

