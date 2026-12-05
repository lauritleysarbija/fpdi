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
