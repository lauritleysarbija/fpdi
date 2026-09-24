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

test('loadOwnershipConfig reports missing or malformed manifests', () => {
  const root = makeFixture();
  try {
    assert.throws(() => loadOwnershipConfig(root), /Missing ownership manifest/);
    writeFileSync(join(root, 'config', 'ownership.json'), '{not json');
    assert.throws(() => loadOwnershipConfig(root), /Invalid ownership manifest JSON/);
    writeFileSync(join(root, 'config', 'ownership.json'), '{"version":0,"directories":[]}');
    assert.throws(() => loadOwnershipConfig(root), /positive integer/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checkLayout detects missing files and foreign extensions', () => {
  const root = makeFixture();
  try {
    const content = 'hello baseline';
    writeFileSync(join(root, 'docs/content/legacy.md'), content);
    writeConfig(root, Buffer.byteLength(content), 'deadbeef');
    assert.equal(checkLayout(root).ok, false);

    writeFileSync(join(root, 'package.json'), '{}\n');
    assert.equal(checkLayout(root).ok, true);
    assert.deepEqual(listContentDocs(root), ['legacy.md']);

    writeFileSync(join(root, 'src', 'notes.txt'), 'not allowed');
    const broken = checkLayout(root);
    assert.equal(broken.ok, false);
    assert.ok(broken.issues.some((issue) => issue.includes('notes.txt')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('verifyBaselineContent detects missing and modified baseline files', () => {
  const root = makeFixture();
  try {
    const content = 'immutable baseline content';
    const checksum = '0'.repeat(64);
    writeConfig(root, Buffer.byteLength(content), checksum);
    assert.equal(verifyBaselineContent(root).reason, 'missing');

    writeFileSync(join(root, 'docs/content/legacy.md'), content);
    const mismatch = verifyBaselineContent(root);
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.reason, 'checksum-mismatch');
    assert.match(formatReport(checkLayout(root), mismatch), /FAIL/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
