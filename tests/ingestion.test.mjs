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

test('shared text utilities fold fullwidth, diacritics and whitespace deterministically', () => {
  assert.equal(foldFullWidth('ＡＢＣ１２３　：'), 'ABC123 :');
  assert.equal(stripDiacritics('Café'), 'Cafe');
  assert.equal(normalizeText('  金彩汇　注册 ：  ABC  '), '金彩汇 注册 : ABC');
  assert.equal(hasNonAscii('金彩汇'), true);
  assert.equal(hasNonAscii('ＡＢＣ１２３'), false);
  assert.deepEqual(slugBase('金彩汇-用户注册-2026'), {
    base: '2026', truncated: true, hasNonAscii: true, tokens: ['2026'],
  });
  assert.equal(slugBase('Hello, World! 2026').base, 'hello-world-2026');
  assert.equal(sha256Hex('abc'), sha256Hex(Buffer.from('abc')));
  assert.equal(shortHash('abc', 8), sha256Hex('abc').slice(0, 8));
  assert.throws(() => shortHash('abc', 0), RangeError);
  assert.throws(() => slugBase('abc', { maxLength: 2 }), RangeError);
  assert.throws(() => normalizeText(null), TypeError);
});

test('filename normalization preserves Chinese text and produces stable IDs', () => {
  const info = parseContentFilename(LEGACY_FILENAME);
  assert.equal(info.extension, '.md');
  assert.equal(info.stem, '2026今日精选：《金彩汇-用户注册-顺丰家居');
  assert.equal(info.normalizedStem, '2026今日精选 金彩汇 用户注册 顺丰家居');
  assert.equal(info.hasNonAscii, true);
  assert.equal(info.id, computeContentId(info.normalizedStem));
  assert.match(info.id, /^[0-9a-f]{64}$/);
  assert.equal(info.shortId, info.id.slice(0, 12));
  assert.equal(info.asciiBase, '2026');
  assert.equal(parseContentFilename(LEGACY_FILENAME).id, info.id);
  assert.equal(isMarkdownFilename('文件.MD'), true);
  assert.equal(isMarkdownFilename('notes.txt'), false);
  assert.throws(() => splitFilename('../escape.md'), RangeError);
  assert.throws(() => assertMarkdownFilename('notes.txt'), RangeError);
  assert.throws(() => normalizeFilenameStem(''), TypeError);
  assert.equal(normalizeFilename(LEGACY_FILENAME).id, info.id);
  assert.equal(buildFilenameMap([{ filename: LEGACY_FILENAME, filenameInfo: info }]).byId.get(info.id).id, info.id);
});

test('metadata parsing handles CRLF, inline lists and errors without throwing', () => {
  const raw = `${frontMatter()}body line\r\n`;
  const split = splitFrontMatter(raw);
  assert.equal(split.hasFrontMatter, true);
  assert.equal(split.body.toString('utf8'), 'body line\r\n');
  assert.deepEqual(parseFrontMatter(split.frontMatter).tags, ['legacy-import', 'curated']);
  const parsed = parseEntryMetadata(Buffer.from(raw));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.bodyBytes, Buffer.byteLength('body line\r\n'));
  assert.equal(parsed.bodySha256, sha256Hex('body line\r\n'));
  assert.deepEqual(parsed.issues, []);

  assert.equal(parseEntryMetadata('no front matter').issues[0], 'missing front matter delimited by "---"');
  assert.throws(() => splitFrontMatter(Buffer.from([0xef, 0xbb, 0xbf, 0x2d, 0x2d, 0x2d])), /BOM/);
  assert.throws(() => parseFrontMatter('slug: a\nslug: b'), /Duplicate/);
  assert.throws(() => parseFrontMatter('tags: [a, "unclosed]'), /Unterminated quote/);
  assert.match(parseEntryMetadata('---\r\nslug: x\r\n').issues[0], /closing delimiter/);
});

test('slug generation and resolution are deterministic and collision-safe', () => {
  assert.equal(generateSlug('Hello World 2026'), 'hello-world-2026');
  assert.equal(generateSlug('Hello World 2026'), generateSlug('hello  world 2026'));
  const chineseSlug = generateSlug(LEGACY_FILENAME);
  assert.equal(isValidSlug(chineseSlug), true);
  assert.equal(chineseSlug, generateSlug(LEGACY_FILENAME));
  assert.equal(isValidSlug('index'), false);
  assert.equal(isValidSlug('Bad_Slug'), false);

  const taken = new Set(['sample-entry']);
  assert.equal(resolveSlug({ metadata: { slug: 'sample-entry' } }, taken), 'sample-entry-2');
  assert.equal(resolveSlug({ metadata: {}, filenameInfo: parseContentFilename(LEGACY_FILENAME) }, new Set()), chineseSlug);
  assert.equal(resolveSlug({ metadata: {}, filenameInfo: parseContentFilename(' Untitled .md'), bodySha256: 'abc' }), 'entry');
});

test('discovery and index building handle the Chinese baseline and duplicates', () => {
  const root = makeFixture();
  try {
    const raw = `${frontMatter({ slug: 'jincaihui-user-registration-2026-09-24' })}正文内容`;
    writeFileSync(join(root, LEGACY_PATH), raw);
    const discovery = discoverContentFiles(root);
    assert.equal(discovery.files.length, 1);
    assert.deepEqual(discovery.issues, []);
    assert.equal(readContentFile(discovery.files[0]).toString('utf8'), raw);
    assert.equal(discovery.files[0].absolutePath, resolveWithinRoot(root, LEGACY_PATH));

    const schema = loadContentSchema(root);
    const index = buildContentIndex(root, { schema });
    assert.equal(index.ok, true, index.issues.join('\n'));
    assert.equal(index.entries.length, 1);
    const entry = index.bySlug.get('jincaihui-user-registration-2026-09-24');
    assert.equal(entry.filename, LEGACY_FILENAME);
    assert.equal(entry.status, 'archived');
    assert.equal(entry.id, parseContentFilename(LEGACY_FILENAME).id);
    assert.equal(entry.bodySha256, sha256Hex('正文内容'));
    assert.deepEqual(createEntry({ ...entry, metadata: null }).tags, ['legacy-import', 'curated']);
    assert.equal(checkContentDocs(root).ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('indexDocuments validates schema issues and resolves duplicate slugs and IDs', () => {
  const schema = loadContentSchema();
  const good = frontMatter({ slug: 'first-entry' });
  const collision = frontMatter({ slug: 'first-entry', title: 'Second entry' });
  const invalid = frontMatter({ slug: 'BAD_SLUG', publishDate: '2026-02-30', status: 'unknown', tags: [] });

  const result = indexDocuments([
    { filename: 'first.md', raw: `${good}body` },
    { filename: 'second.md', raw: `${collision}body` },
    { filename: 'broken.md', raw: `${invalid}body` },
    { filename: 'first.md', raw: `${good}body` },
    { filename: '../escape.md', raw: 'body' },
  ], schema);

  assert.equal(result.ok, false);
  assert.equal(result.entries.length, 3);
  assert.equal(result.bySlug.has('first-entry'), true);
  assert.equal(result.bySlug.has('first-entry-2'), true);
  assert.ok(result.issues.some((issue) => issue.includes('duplicate normalized filename ID')));
  assert.ok(result.issues.some((issue) => issue.includes('not a valid calendar date')));
  assert.ok(result.issues.some((issue) => issue.includes('Filename must be a bare file name')));
  assert.deepEqual(
    validateFrontMatter({ slug: 'ok' }, schema).some((issue) => issue.includes('Missing required field')),
    true,
  );
  assert.throws(() => createEntry({ id: 'short', slug: 'ok' }), TypeError);
  assert.throws(() => indexDocuments('not-an-array'), TypeError);
});
