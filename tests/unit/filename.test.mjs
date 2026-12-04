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

const LEGACY = '2026今日精选：《金彩汇-用户注册-顺丰家居.md';

test('text helpers normalize Unicode, fullwidth forms, diacritics and whitespace', () => {
  assert.equal(normalizeUnicode('e\u0301'), 'é');
  assert.equal(foldFullWidth('ＡＢＣ　：！'), 'ABC :!');
  assert.equal(stripDiacritics('Crème Brûlée'), 'Creme Brulee');
  assert.equal(normalizeText('  金彩汇　注册 ：  ABC  '), '金彩汇 注册 : ABC');
  assert.equal(hasNonAscii('金彩汇'), true);
  assert.equal(hasNonAscii('ＡＢＣ'), false);
  assert.deepEqual(asciiTokens('2026 金彩汇 2025'), ['2026', '2025']);
  assert.equal(stripUtf8Bom(Buffer.concat([UTF8_BOM, Buffer.from('abc')])).toString('utf8'), 'abc');
  assert.equal(hasUtf8Bom(Buffer.from('abc')), false);
  assert.equal(hasUtf8Bom(UTF8_BOM), true);
  assert.equal(sha256Hex(Buffer.from('abc')), sha256Hex('abc'));
  assert.equal(shortHash('abc', 10), sha256Hex('abc').slice(0, 10));
  assert.throws(() => normalizeUnicode(42), TypeError);
  assert.throws(() => shortHash('abc', 0), RangeError);
  assert.throws(() => shortHash('abc', 65), RangeError);
});

test('slugBase enforces length and fallback constraints', () => {
  assert.deepEqual(slugBase('Hello, World! 2026'), {
    base: 'hello-world-2026', truncated: false, hasNonAscii: false, tokens: ['hello', 'world', '2026'],
  });
  assert.equal(slugBase('金彩汇-用户注册-2026').base, '2026');
  assert.equal(slugBase('金彩汇').base, 'entry');
  assert.equal(slugBase('a'.repeat(200), { maxLength: 10 }).base.length, 10);
  assert.throws(() => slugBase('abc', { maxLength: 2 }), RangeError);
  assert.throws(() => slugBase('abc', { fallback: '' }), RangeError);
});

test('filename splitting and normalization preserve CJK and reject unsafe names', () => {
  assert.equal(CONTENT_EXTENSION, '.md');
  assert.match(ID_NAMESPACE, /^fpdi:content:/);
  const parts = splitFilename(LEGACY);
  assert.equal(parts.extension, '.md');
  assert.equal(parts.stem, '2026今日精选：《金彩汇-用户注册-顺丰家居');
  assert.equal(splitFilename('NOTES.MD').stem, 'NOTES');
  assert.equal(splitFilename('NOTES.MD').extension, '.md');

  const info = parseContentFilename(LEGACY);
  assert.equal(info.normalizedStem, '2026今日精选 金彩汇-用户注册-顺丰家居');
  assert.equal(info.hasNonAscii, true);
  assert.equal(info.id, computeContentId(info.normalizedStem));
  assert.equal(info.shortId, info.id.slice(0, 12));
  assert.equal(info.asciiBase, '2026');
  assert.equal(parseContentFilename(`﻿${LEGACY}`).id, info.id);
  assert.equal(parseContentFilename(LEGACY).id, info.id);

  assert.equal(isMarkdownFilename('文件.MD'), true);
  assert.equal(isMarkdownFilename('notes.txt'), false);
  assert.equal(isMarkdownFilename(''), false);
  assert.equal(normalizeFilenameStem('ＡＢＣ　：　１２３'), 'ABC 123');

  for (const bad of ['../escape.md', 'a/b.md', 'a\\b.md', 'nul\u0000.md', '.md', 'notes.txt']) {
    assert.throws(() => parseContentFilename(bad), RangeError, bad);
  }
  assert.throws(() => splitFilename('a/b.md'), RangeError);
  assert.throws(() => normalizeFilenameStem(''), TypeError);
  assert.throws(() => computeContentId(''), TypeError);
});

test('filename map detects duplicate normalized IDs deterministically', () => {
  const info = parseContentFilename(LEGACY);
  const map = buildFilenameMap([
    { filename: LEGACY, filenameInfo: info },
    { filename: `﻿${LEGACY}`, filenameInfo: info },
  ]);
  assert.equal(map.byFilename.size, 1);
  assert.equal(map.byId.size, 1);
  assert.equal(map.byId.get(info.id).filename, LEGACY);
  assert.equal(map.byId.get(info.id).id, info.id);
  assert.equal(normalizeFilename(LEGACY).id, info.id);
  assert.equal(normalizeFilename('notes.txt'), null);
  assert.throws(() => buildFilenameMap(null), TypeError);
});

test('compatibility config and deterministic issue ordering work', () => {
  const config = loadCompatibilityConfig();
  assert.equal(config.filenames.normalizeUnicode, 'NFC');
  assert.equal(config.candidates.onDuplicateMatch, 'prefer-exact');
  assert.equal(compareCodePoints('a', 'b'), -1);
  assert.equal(compareIssues('docs/content/a.md', 'docs/content/b.md'), -1);
  assert.equal(compareIssues('a.md: issue', 'a.md: other'), -1);
});
