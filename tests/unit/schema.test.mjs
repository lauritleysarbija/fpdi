import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  CONTENT_DEFAULTS_PATH,
  CONTENT_SCHEMA_PATH,
  loadContentDefaults,
  loadContentSchema,
  validateFrontMatter,
} from '../../src/ingest/schema.mjs';
import { loadValidationConfig } from '../../src/validation/index.mjs';

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'fpdi-schema-'));
  mkdirSync(join(root, 'config'), { recursive: true });
  return root;
}

function validMetadata(overrides = {}) {
  return {
    slug: 'sample-entry',
    publishDate: '2026-09-24',
    title: 'Sample title',
    source: 'legacy-import',
    campaign: 'sample-campaign',
    brand: '示例品牌',
    tags: ['legacy-import', 'curated'],
    status: 'archived',
    ...overrides,
  };
}

test('repository content schema and defaults load and validate', () => {
  assert.equal(CONTENT_SCHEMA_PATH, join('config', 'content.schema.json'));
  assert.equal(CONTENT_DEFAULTS_PATH, join('config', 'defaults.json'));
  const schema = loadContentSchema();
  assert.equal(schema.type, 'object');
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.required.length, 8);
  assert.deepEqual(validateFrontMatter(validMetadata(), schema), []);

  const defaults = loadContentDefaults();
  assert.equal(defaults.frontMatter.lineEnding, 'CRLF');
  assert.equal(defaults.authoring.bodyMustRemainVerbatim, true);
  assert.deepEqual(defaults.fields.tags, ['uncategorized']);
});

test('validateFrontMatter rejects missing, unexpected, null and empty values', () => {
  const schema = loadContentSchema();
  assert.deepEqual(validateFrontMatter(null, schema), ['Front matter must be an object']);
  assert.deepEqual(validateFrontMatter([], schema), ['Front matter must be an object']);

  const issues = validateFrontMatter({
    title: 'Only title',
    source: null,
    campaign: undefined,
    extra: 'unknown',
  }, schema);
  assert.ok(issues.includes('Missing required field: slug'));
  assert.ok(issues.includes('Missing required field: publishDate'));
  assert.ok(issues.includes('Field "source" must not be null or undefined'));
  assert.ok(issues.includes('Field "campaign" must not be null or undefined'));
  assert.ok(issues.includes('Unexpected field: extra'));
});

test('validateFrontMatter enforces patterns, lengths, enums, tags and calendar dates', () => {
  const schema = loadContentSchema();
  const issues = validateFrontMatter(validMetadata({
    slug: 'Bad_Slug',
    publishDate: '2026-02-30',
    title: '',
    source: 's'.repeat(201),
    campaign: 'X',
    brand: 'b'.repeat(81),
    tags: ['ok-tag', 'ok-tag', 'bad tag', 't'.repeat(41)],
    status: 'published-soon',
  }), schema);
  assert.ok(issues.some((issue) => issue.includes('slug')), issues.join('\n'));
  assert.ok(issues.some((issue) => issue.includes('not a valid calendar date')));
  assert.ok(issues.some((issue) => issue.includes('Missing required field: title')));
  assert.ok(issues.some((issue) => issue.includes('source')));
  assert.ok(issues.some((issue) => issue.includes('campaign')));
  assert.ok(issues.some((issue) => issue.includes('brand')));
  assert.ok(issues.some((issue) => issue.includes('duplicate items')));
  assert.ok(issues.some((issue) => issue.includes('item has invalid characters')));
  assert.ok(issues.some((issue) => issue.includes('status')));
  assert.deepEqual(validateFrontMatter({ ...validMetadata(), tags: 'not-an-array' }, schema)
    .filter((issue) => issue.includes('must be an array')), ['Field "tags" must be an array']);
  assert.deepEqual(validateFrontMatter({ ...validMetadata(), tags: Array.from({ length: 11 }, (_, i) => `tag-${i}`) }, schema)
    .filter((issue) => issue.includes('at most')), ['Field "tags" allows at most 10 item(s)']);
  assert.deepEqual(validateFrontMatter({ ...validMetadata(), tags: [] }, schema)
    .filter((issue) => issue.includes('at least')), ['Field "tags" needs at least 1 item(s)']);
  assert.deepEqual(validateFrontMatter(validMetadata({ publishDate: '2024-02-29' }), schema), []);
});

test('loadContentSchema and loadContentDefaults report malformed config files', () => {
  const root = makeRoot();
  try {
    assert.throws(() => loadContentSchema(root), /Missing content schema/);
    assert.throws(() => loadContentDefaults(root), /Missing content defaults/);

    writeFileSync(join(root, 'config', 'content.schema.json'), '{bad json');
    writeFileSync(join(root, 'config', 'defaults.json'), '{bad json');
    assert.throws(() => loadContentSchema(root), /Invalid content schema JSON/);
    assert.throws(() => loadContentDefaults(root), /Invalid content defaults JSON/);

    writeFileSync(join(root, 'config', 'content.schema.json'), JSON.stringify({ type: 'array', required: [] }));
    assert.throws(() => loadContentSchema(root), /non-empty "required" array/);

    writeFileSync(join(root, 'config', 'content.schema.json'), JSON.stringify({
      type: 'object', required: ['missing'], properties: { slug: { type: 'string' } },
    }));
    assert.throws(() => loadContentSchema(root), /required field is not declared: missing/);

    writeFileSync(join(root, 'config', 'content.schema.json'), JSON.stringify({
      type: 'object', required: ['slug'], properties: { slug: { type: 'string', pattern: '[' } },
    }));
    assert.throws(() => loadContentSchema(root), /Invalid pattern for "slug"/);

    writeFileSync(join(root, 'config', 'content.schema.json'), JSON.stringify({
      type: 'object', required: ['slug'], properties: { slug: { type: 'string', enum: 'nope' } },
    }));
    assert.throws(() => loadContentSchema(root), /Invalid enum for "slug"/);

    writeFileSync(join(root, 'config', 'defaults.json'), JSON.stringify({ frontMatter: {} }));
    assert.throws(() => loadContentDefaults(root), /requires a "fields" object/);
    writeFileSync(join(root, 'config', 'defaults.json'), JSON.stringify({ fields: {} }));
    assert.throws(() => loadContentDefaults(root), /requires a "frontMatter" object/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('loadValidationConfig merges hints and rejects inconsistent limits', () => {
  const config = loadValidationConfig();
  assert.equal(config.limits.maxTags, 10);
  assert.equal(config.hints.INVALID_DATE, 'Use a real calendar date in YYYY-MM-DD format within the configured year range.');
  assert.equal(config.modes.strict.failFast, true);
});
