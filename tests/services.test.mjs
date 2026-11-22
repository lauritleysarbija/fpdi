import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  applyFieldPolicy,
  containsSensitiveToken,
  FIELD_POLICY_PATH,
  loadFieldPolicy,
  maskSensitiveText,
  normalizeFieldPolicy,
} from '../src/security/field-policy.mjs';
import {
  DEFAULT_QUERY_LIMIT,
  ENTRY_SUMMARY_FIELDS,
  findEntryBySlug,
  normalizeDateRange,
  normalizeQueryOptions,
  normalizeTitleKeyword,
  queryEntries,
  renderEntry,
  renderEntryBySlug,
  renderEntrySummaries,
  renderEntrySummary,
} from '../src/services/index.mjs';
import { buildContentIndex } from '../src/content-index/build.mjs';

function makeEntry(overrides = {}) {
  return {
    id: 'a'.repeat(64),
    shortId: 'aaaaaaaa',
    path: 'docs/content/private.md',
    filename: 'private.md',
    normalizedStem: 'private',
    slug: 'jincaihui-user-registration-sample',
    status: 'archived',
    publishDate: '2026-09-24',
    title: '2026今日精选：《金彩汇-用户注册-顺丰家居',
    campaign: 'jincaihui-user-registration',
    brand: '金彩汇',
    source: 'legacy-import',
    tags: ['legacy-import', 'lottery', 'curated'],
    bodyBytes: 19931,
    bodySha256: 'b'.repeat(64),
    ...overrides,
  };
}

function makeIndex(entries) {
  return {
    entries,
    byId: new Map(entries.map((entry) => [entry.id, entry])),
    bySlug: new Map(entries.map((entry) => [entry.slug, entry])),
  };
}

test('field policy loads repository config and redacts registration tokens', () => {
  assert.equal(FIELD_POLICY_PATH, join('config', 'field-policy.json'));
  const policy = loadFieldPolicy();
  assert.ok(policy.sensitiveTokens.length > 0);
  assert.ok(containsSensitiveToken('点击注册即可', policy));
  assert.equal(containsSensitiveToken('普通历史资料', policy), false);
  const text = '点击开户 http://88JX.CC 点击进入注册即可 用户注册';
  const masked = maskSensitiveText(text, policy);
  assert.equal(containsSensitiveToken(masked, policy), false);
  assert.ok(masked.includes(policy.mask));
});

test('field policy drops excluded fields and masks only declared fields', () => {
  const policy = normalizeFieldPolicy({
    excludedFields: ['path', 'bodySha256'],
    maskedFields: ['title', 'tags'],
    sensitiveTokens: ['注册', '开户'],
    mask: '[X]',
  });
  const entry = makeEntry({ title: '用户注册专线', tags: ['注册-福利', 'curated'] });
  const { summary, masked } = applyFieldPolicy(entry, policy);
  assert.equal(masked, true);
  assert.equal(summary.path, undefined);
  assert.equal(summary.bodySha256, undefined);
  assert.equal(summary.title, '用户[X]专线');
  assert.deepEqual(summary.tags, ['[X]-福利', 'curated']);
  assert.equal(summary.brand, '金彩汇');
  assert.equal(entry.title, '用户注册专线', 'source entry must not be mutated');
});
