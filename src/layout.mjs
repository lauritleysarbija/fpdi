import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { hashBody, splitFrontMatter } from './ingest/metadata.mjs';
import { resolveWithinRoot } from './utils/paths.mjs';
import { DEFAULT_ROOT } from './utils/paths.mjs';

export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OWNERSHIP_PATH = join('config', 'ownership.json');

/**
 * Resolve a repository-relative path and reject escapes outside the root.
 */
export function resolveWithinRoot(rootDir, relativePath) {
  const root = resolve(rootDir);
  if (typeof relativePath !== 'string' || relativePath.length === 0) {
    throw new TypeError('A non-empty relative path is required');
  }
  if (isAbsolute(relativePath)) {
    throw new RangeError(`Absolute paths are not allowed: ${relativePath}`);
  }
  const target = resolve(root, relativePath);
  const rel = relative(root, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new RangeError(`Path escapes repository root: ${relativePath}`);
  }
  return target;
}

/**
 * Load and validate the ownership manifest.
 */
export function loadOwnershipConfig(rootDir = DEFAULT_ROOT) {
  const configPath = resolveWithinRoot(rootDir, OWNERSHIP_PATH);
  if (!existsSync(configPath)) {
    throw new Error(`Missing ownership manifest: ${OWNERSHIP_PATH}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid ownership manifest JSON: ${error.message}`, { cause: error });
  }
  if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.version) || parsed.version < 1) {
    throw new Error('Ownership manifest requires a positive integer "version"');
  }
  if (!Array.isArray(parsed.directories) || parsed.directories.length === 0) {
    throw new Error('Ownership manifest requires a non-empty "directories" array');
  }
  for (const entry of parsed.directories) {
    if (!entry || typeof entry.path !== 'string' || !Array.isArray(entry.allowedExtensions)) {
      throw new Error('Each ownership rule needs "path" and "allowedExtensions"');
    }
    resolveWithinRoot(rootDir, entry.path);
  }
  if (!parsed.baseline || typeof parsed.baseline.contentSha256 !== 'string') {
    throw new Error('Ownership manifest requires "baseline.contentSha256"');
  }
  return parsed;
}

/**
 * Return sorted markdown filenames inside docs/content.
 */
export function listContentDocs(rootDir = DEFAULT_ROOT) {
  const dir = resolveWithinRoot(rootDir, 'docs/content');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error('Missing docs/content directory');
  }
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.md')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

/**
 * Verify the migrated baseline markdown is byte-identical to the recorded checksum.
 */
export function verifyBaselineContent(rootDir = DEFAULT_ROOT) {
  const config = loadOwnershipConfig(rootDir);
  const relPath = config.baseline.contentFile;
  if (typeof relPath !== 'string') {
    throw new Error('Ownership manifest requires "baseline.contentFile"');
  }
  const target = resolveWithinRoot(rootDir, relPath);
  if (!existsSync(target) || !statSync(target).isFile()) {
    return { ok: false, path: relPath, reason: 'missing' };
  }
  const bytes = readFileSync(target);
  const checksum = createHash('sha256').update(bytes).digest('hex');
  let bodyChecksum = null;
  let bodyBytes = null;
  let bodyOk = true;
  if (config.baseline.bodySha256 || config.baseline.bodyBytes !== undefined) {
    try {
      const split = splitFrontMatter(bytes);
      if (!split.hasFrontMatter) {
        bodyOk = false;
      } else {
        bodyChecksum = hashBody(split);
        bodyBytes = split.bodyBytes;
        bodyOk = bodyChecksum === config.baseline.bodySha256
          && (config.baseline.bodyBytes === undefined || bodyBytes === config.baseline.bodyBytes);
      }
    } catch {
      bodyOk = false;
    }
  }
  const ok = checksum === config.baseline.contentSha256
    && bytes.length === config.baseline.contentBytes
    && bodyOk;
  const reason = ok ? null
    : checksum !== config.baseline.contentSha256 || bytes.length !== config.baseline.contentBytes
      ? 'checksum-mismatch'
      : 'body-checksum-mismatch';
  return {
    ok,
    path: relPath,
    bytes: bytes.length,
    checksum,
    bodyBytes,
    bodyChecksum,
    reason,
  };
}

/**
 * Validate required directories, root files, and per-directory ownership extensions.
 */
export function checkLayout(rootDir = DEFAULT_ROOT) {
  const config = loadOwnershipConfig(rootDir);
  const issues = [];
  const checked = [];

  for (const relFile of config.requiredRootFiles || []) {
    const target = resolveWithinRoot(rootDir, relFile);
    if (!existsSync(target) || !statSync(target).isFile()) {
      issues.push(`Missing required root file: ${relFile}`);
    }
  }

  for (const rule of config.directories) {
    const dir = resolveWithinRoot(rootDir, rule.path);
    checked.push(rule.path);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      issues.push(`Missing owned directory: ${rule.path}`);
      continue;
    }
    const entries = readdirSync(dir, { withFileTypes: true });
    if (entries.length === 0) {
      issues.push(`Owned directory has no files: ${rule.path}`);
    }
    const allowed = new Set(rule.allowedExtensions.map((ext) => ext.toLowerCase()));
    for (const entry of entries) {
      const rel = join(rule.path, entry.name);
      const ext = entry.isDirectory() ? '' : extname(entry.name).toLowerCase();
      const matches = entry.isDirectory()
        ? allowed.has('/')
        : allowed.has(ext) || (allowed.has('.d.ts') && entry.name.endsWith('.d.ts'));
      if (!matches) {
        issues.push(`File violates ownership rule for ${rule.path}: ${rel} (${entry.name})`);
      }
    }
  }

  const docs = listContentDocs(rootDir);
  if (!docs.includes(basename(config.baseline.contentFile))) {
    issues.push(`Baseline markdown not present in docs/content: ${basename(config.baseline.contentFile)}`);
  }

  return { ok: issues.length === 0, checked, contentDocs: docs, issues };
}

/**
 * Format a layout report for CLI output.
 */
export function formatReport(report, baseline) {
  const lines = [
    `Owned directories: ${report.checked.join(', ')}`,
    `Content documents: ${report.contentDocs.length}`,
  ];
  for (const issue of report.issues) {
    lines.push(`FAIL: ${issue}`);
  }
  if (baseline) {
    lines.push(baseline.ok
      ? `Baseline content verified: ${baseline.path} (${baseline.bytes} bytes)`
      : `FAIL: baseline content ${baseline.reason}: ${baseline.path}`);
  }
  lines.push(report.ok && (!baseline || baseline.ok) ? 'OK: layout baseline is intact' : 'ERROR: layout baseline check failed');
  return lines.join('\n');
}
