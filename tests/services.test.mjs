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

test('field policy rejects invalid configurations', () => {
  assert.throws(() => normalizeFieldPolicy(null), TypeError);
  assert.throws(() => normalizeFieldPolicy({ excludedFields: ['title'], maskedFields: ['title'], mask: '[X]' }), TypeError);
  assert.throws(() => normalizeFieldPolicy({ mask: '' }), TypeError);
  assert.throws(() => normalizeFieldPolicy({ mask: '[X]', sensitiveTokens: ['a'.repeat(121)] }), RangeError);
  assert.throws(() => normalizeFieldPolicy({ mask: '[X]', summary: { maxTags: 0 } }), RangeError);
  assert.throws(() => maskSensitiveText(42, normalizeFieldPolicy({ mask: '[X]' })), TypeError);
});

test('query entries by exact date, inclusive range and calendar validity', () => {
  const index = makeIndex([
    makeEntry({ slug: 'a', publishDate: '2026-09-20' }),
    makeEntry({ slug: 'b', publishDate: '2026-09-24' }),
    makeEntry({ slug: 'c', publishDate: '2026-09-30' }),
    makeEntry({ slug: 'd', publishDate: null }),
  ]);
  assert.equal(queryEntries(index, { date: '2026-09-24' }).items.length, 1);
  assert.deepEqual(queryEntries(index, { from: '2026-09-20', to: '2026-09-24' }).items.map((e) => e.slug), ['b', 'a']);
  assert.equal(queryEntries(index, { from: '2026-09-01' }).total, 3);
  assert.throws(() => normalizeDateRange({ from: '2026-09-30', to: '2026-09-01' }), RangeError);
  assert.throws(() => normalizeDateRange({ date: '2026-02-30' }), RangeError);
  assert.throws(() => normalizeDateRange({ date: '2026/09/24' }), RangeError);
});

test('query entries by title keyword, brand, campaign, tag and status', () => {
  const index = makeIndex([
    makeEntry({ slug: 'one', title: '2026今日精选：《金彩汇-用户注册', brand: '金彩汇', campaign: 'jincaihui-user-registration', tags: ['lottery', 'curated'] }),
    makeEntry({ slug: 'two', title: '秋季家居优惠精选', brand: '顺丰家居', campaign: 'home-autumn', tags: ['home', 'curated'], status: 'published' }),
  ]);
  assert.equal(queryEntries(index, { titleKeyword: '家居' }).items[0].slug, 'two');
  assert.equal(queryEntries(index, { titleKeyword: 'JINCAIHUI' }).total, 0);
  assert.equal(queryEntries(index, { titleKeyword: '精选' }).total, 2);
  assert.equal(queryEntries(index, { brand: '金彩汇' }).items[0].slug, 'one');
  assert.equal(queryEntries(index, { campaign: 'home-autumn' }).items[0].slug, 'two');
  assert.equal(queryEntries(index, { tag: 'curated' }).total, 2);
  assert.equal(queryEntries(index, { tag: ['curated', 'lottery'] }).items[0].slug, 'one');
  assert.equal(queryEntries(index, { status: 'published' }).items[0].slug, 'two');
  assert.equal(normalizeTitleKeyword('   '), null);
  assert.throws(() => normalizeTitleKeyword('x'.repeat(161)), RangeError);
  assert.throws(() => normalizeQueryOptions({ status: 'unknown' }), RangeError);
  assert.throws(() => normalizeQueryOptions({ limit: 0 }), RangeError);
  assert.throws(() => normalizeQueryOptions({ offset: -1 }), RangeError);
  assert.throws(() => normalizeQueryOptions({ tag: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] }), RangeError);
});

test('query pagination and slug lookup are deterministic', () => {
  const index = makeIndex([
    makeEntry({ slug: 'a', publishDate: '2026-09-20' }),
    makeEntry({ slug: 'b', publishDate: '2026-09-24' }),
    makeEntry({ slug: 'c', publishDate: '2026-09-24' }),
  ]);
  const first = queryEntries(index, { limit: 2, offset: 0 });
  const second = queryEntries(index, { limit: 2, offset: 2 });
  assert.equal(first.total, 3);
  assert.deepEqual(first.items.map((e) => e.slug), ['b', 'c']);
  assert.deepEqual(second.items.map((e) => e.slug), ['a']);
  assert.equal(findEntryBySlug(index, 'b').slug, 'b');
  assert.equal(findEntryBySlug(index, 'missing'), null);
  assert.throws(() => findEntryBySlug(index, '   '), TypeError);
  assert.equal(DEFAULT_QUERY_LIMIT, 50);
});

test('renderEntry excludes internal fields and masks registration tokens in output', () => {
  const entry = makeEntry();
  const rendered = renderEntry(entry);
  assert.equal(rendered.masked, true);
  assert.equal(rendered.id, entry.id);
  assert.equal(rendered.brand, '金彩汇');
  assert.equal(containsSensitiveToken(rendered.title, loadFieldPolicy()), false);
  assert.equal(containsSensitiveToken(rendered.campaign, loadFieldPolicy()), false);
  for (const field of ENTRY_SUMMARY_FIELDS) {
    assert.ok(Object.hasOwn(rendered, field));
  }
  assert.equal(rendered.path, undefined);
  assert.equal(rendered.filename, undefined);
  assert.equal(rendered.bodySha256, undefined);
  assert.equal(rendered.source, undefined);
  assert.equal(JSON.stringify(rendered).includes('用户注册'), false);
});

test('renderEntrySummaries derives facets from redacted summaries and honors limits', () => {
  const index = makeIndex([makeEntry(), makeEntry({ id: 'c'.repeat(64), slug: 'home-edition', title: '家居精选', campaign: 'home-autumn', brand: '顺丰家居', tags: ['home', 'curated'] })]);
  const result = renderEntrySummaries(index, { limit: 10 });
  assert.equal(result.total, 2);
  assert.equal(result.items.length, 2);
  assert.equal(result.items.every((item) => !containsSensitiveToken(item.campaign, loadFieldPolicy())), true);
  assert.deepEqual(result.facets.brands, ['金彩汇', '顺丰家居']);
  assert.ok(result.facets.campaigns.every((c) => !containsSensitiveToken(c, loadFieldPolicy())));
  assert.equal(renderEntrySummaries(index, { maxResults: 0 }).total, undefined || 0);
});

test('renderEntryBySlug and renderEntrySummary handle missing and oversized inputs', () => {
  const index = makeIndex([makeEntry()]);
  assert.equal(renderEntryBySlug(index, 'missing'), null);
  assert.equal(renderEntryBySlug(index, 'jincaihui-user-registration-sample').masked, true);
  const { masked } = renderEntrySummary(makeEntry(), loadFieldPolicy());
  assert.equal(masked, true);
  assert.throws(() => renderEntry(makeEntry(), { maxSummaryBytes: 0 }), RangeError);
  assert.throws(() => renderEntry({ ...makeEntry(), title: 'x'.repeat(300) }, { maxSummaryBytes: 100 }), RangeError);
  assert.throws(() => renderEntry(null), TypeError);
});

test('services operate on a real curated index from docs/content', () => {
  const index = buildContentIndex();
  assert.equal(index.ok, true);
  const result = renderEntrySummaries(index, { date: '2026-09-24', tag: 'legacy-import' });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].status, 'archived');
  assert.equal(containsSensitiveToken(result.items[0].title, loadFieldPolicy()), false);
  assert.equal(containsSensitiveToken(result.items[0].campaign, loadFieldPolicy()), false);
});
