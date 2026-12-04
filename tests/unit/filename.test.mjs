import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeContentId,
  CONTENT_EXTENSION,
  ID_NAMESPACE,
  isMarkdownFilename,
  normalizeFilenameStem,
  parseContentFilename,
  splitFilename,
} from '../../src/utils/filename.mjs';
import {
  asciiTokens,
  foldFullWidth,
  hasNonAscii,
  hasUtf8Bom,
  normalizeText,
  normalizeUnicode,
  sha256Hex,
  shortHash,
  slugBase,
  stripDiacritics,
  stripUtf8Bom,
  UTF8_BOM,
} from '../../src/utils/text.mjs';
import { buildFilenameMap, normalizeFilename } from '../../src/ingest/normalize.mjs';
import { compareCodePoints, compareIssues, loadCompatibilityConfig } from '../../src/utils/index.mjs';
