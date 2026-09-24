import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  checkLayout,
  formatReport,
  listContentDocs,
  loadOwnershipConfig,
  resolveWithinRoot,
  verifyBaselineContent,
} from '../src/layout.mjs';

function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'fpdi-layout-'));
  for (const dir of ['docs/content', 'src', 'tests', 'config', 'scripts']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  for (const file of ['README.md', 'CHANGELOG.md']) {
    writeFileSync(join(root, file), '# fixture\n');
  }
  writeFileSync(join(root, 'src', 'index.mjs'), 'export const ok = true;\n');
  writeFileSync(join(root, 'tests', 'index.test.mjs'), 'export {};\n');
  writeFileSync(join(root, 'scripts', 'check.mjs'), 'export {};\n');
  return root;
}

function writeConfig(root, contentBytes, checksum) {
  const config = {
    version: 1,
    baseline: {
      migratedFrom: 'legacy.md',
      contentFile: 'docs/content/legacy.md',
      contentBytes,
      contentSha256: checksum,
    },
    requiredRootFiles: ['README.md', 'CHANGELOG.md', 'package.json'],
    directories: [
      { path: 'docs/content', owns: 'content', rule: 'immutable-content', allowedExtensions: ['.md'] },
      { path: 'src', owns: 'source', rule: 'implementation-only', allowedExtensions: ['.mjs', '.d.ts'] },
      { path: 'tests', owns: 'tests', rule: 'test-suites', allowedExtensions: ['.mjs'] },
      { path: 'config', owns: 'config', rule: 'declarative-config', allowedExtensions: ['.json'] },
      { path: 'scripts', owns: 'scripts', rule: 'cli-entrypoints', allowedExtensions: ['.mjs'] },
    ],
  };
  writeFileSync(join(root, 'config', 'ownership.json'), JSON.stringify(config, null, 2));
  return config;
}

test('repository baseline layout and content checksum pass', () => {
  const report = checkLayout();
  assert.equal(report.ok, true, report.issues.join('\n'));
  assert.deepEqual(report.checked, ['docs/content', 'src', 'tests', 'config', 'scripts']);
  assert.ok(report.contentDocs.length >= 1);
  const baseline = verifyBaselineContent();
  assert.equal(baseline.ok, true);
  assert.match(formatReport(report, baseline), /OK: layout baseline is intact/);
});

test('resolveWithinRoot rejects absolute paths and parent traversal', () => {
  const root = makeFixture();
  try {
    assert.equal(resolveWithinRoot(root, 'docs/content'), join(root, 'docs/content'));
    assert.throws(() => resolveWithinRoot(root, ''), TypeError);
    assert.throws(() => resolveWithinRoot(root, '/etc/passwd'), RangeError);
    assert.throws(() => resolveWithinRoot(root, '../outside'), RangeError);
    assert.throws(() => resolveWithinRoot(root, 'docs/../../outside'), RangeError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
