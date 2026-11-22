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
