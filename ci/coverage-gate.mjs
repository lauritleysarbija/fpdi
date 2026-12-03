import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(join(rootDir, 'ci', 'coverage.json'), 'utf8'));
const coverageDir = join(tmpdir(), `fpdi-coverage-${process.pid}`);

const uniqueFiles = config.testGlobs
  .flatMap((glob) => {
    const [dir, pattern] = glob.split('/');
    if (!pattern.endsWith('*.test.mjs')) throw new Error(`Unsupported test glob: ${glob}`);
    const fullDir = join(rootDir, dir);
    if (!existsSync(fullDir)) return [];
    return readdirSync(fullDir)
      .filter((name) => name.endsWith('.test.mjs'))
      .sort()
      .map((name) => relative(rootDir, join(fullDir, name)).replace(/\\/g, '/'));
  })
  .filter((rel, index, all) => all.indexOf(rel) === index);

if (uniqueFiles.length === 0) {
  throw new Error('No test files matched the coverage configuration');
}

mkdirSync(coverageDir, { recursive: true });
const v8Result = spawnSync(process.execPath, ['--test', ...uniqueFiles], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_V8_COVERAGE: coverageDir },
});
if (v8Result.status !== 0) {
  rmSync(coverageDir, { recursive: true, force: true });
  process.exit(v8Result.status ?? 1);
}

/** Union overlapping V8 ranges collected from independent test processes. */
function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a.startOffset - b.startOffset || a.endOffset - b.endOffset);
  const merged = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.startOffset <= last.endOffset) {
      last.endOffset = Math.max(last.endOffset, range.endOffset);
      last.count += range.count;
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

const scripts = new Map();
for (const name of readdirSync(coverageDir)) {
  if (!name.endsWith('.json')) continue;
  let data;
  try {
    data = JSON.parse(readFileSync(join(coverageDir, name), 'utf8'));
  } catch {
    continue;
  }
  for (const entry of data.result ?? []) {
    if (!entry.url.startsWith('file://')) continue;
    const rel = relative(rootDir, new URL(entry.url)).replace(/\\/g, '/');
    if (!rel.startsWith('src/') || !rel.endsWith('.mjs')) continue;
    if (!config.include.some((prefix) => rel.startsWith(prefix))) continue;
    if (!scripts.has(rel)) scripts.set(rel, new Map());
    const fnMap = scripts.get(rel);
    for (const fn of entry.functions ?? []) {
      const key = `${fn.functionName}:${fn.ranges[0]?.startOffset ?? 0}:${fn.ranges[0]?.endOffset ?? 0}`;
      const existing = fnMap.get(key);
      if (existing) {
        existing.isBlockCoverage = existing.isBlockCoverage || fn.isBlockCoverage;
        existing.ranges.push(...fn.ranges);
      } else {
        fnMap.set(key, {
          functionName: fn.functionName,
          isBlockCoverage: Boolean(fn.isBlockCoverage),
          ranges: [...fn.ranges],
        });
      }
    }
  }
}
rmSync(coverageDir, { recursive: true, force: true });

let totalLines = 0;
let coveredLines = 0;
let totalFunctions = 0;
let coveredFunctions = 0;
let totalBranches = 0;
let coveredBranches = 0;

for (const [rel, fnMap] of scripts) {
  const source = readFileSync(join(rootDir, rel), 'utf8');
  const lines = [];
  let offset = 0;
  for (const text of source.split(/\r?\n/)) {
    lines.push({ start: offset, end: offset + text.length, text: text.trim() });
    offset += text.length + 1;
  }

  const executableLines = new Set();
  const coveredLineSet = new Set();
  const branchBlocks = new Map();

  for (const fn of fnMap.values()) {
    const ranges = mergeRanges(fn.ranges);
    totalFunctions += 1;
    if (ranges.some((range) => range.count > 0)) coveredFunctions += 1;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line.text || line.text.startsWith('//') || line.text.startsWith('*') || line.text === '*/') continue;
      if (!ranges.some((range) => line.end > range.startOffset && line.start < range.endOffset)) continue;
      executableLines.add(i);
      if (ranges.some((range) => range.count > 0 && line.end > range.startOffset && line.start < range.endOffset)) {
        coveredLineSet.add(i);
      }
    }

    if (fn.isBlockCoverage) {
      for (const range of ranges) {
        const key = `${range.startOffset}:${range.endOffset}`;
        if (!branchBlocks.has(key)) branchBlocks.set(key, false);
        if (ranges.some((r) => r.count > 0 && r.startOffset <= range.startOffset && r.endOffset >= range.endOffset)) {
          branchBlocks.set(key, true);
        }
      }
    }
  }

  totalLines += executableLines.size;
  coveredLines += coveredLineSet.size;
  totalBranches += branchBlocks.size;
  coveredBranches += [...branchBlocks.values()].filter(Boolean).length;
}

const report = {
  files: scripts.size,
  lines: totalLines ? Number(((coveredLines / totalLines) * 100).toFixed(2)) : 0,
  functions: totalFunctions ? Number(((coveredFunctions / totalFunctions) * 100).toFixed(2)) : 0,
  branches: totalBranches ? Number(((coveredBranches / totalBranches) * 100).toFixed(2)) : 0,
};
console.log('Coverage report:', report);
for (const [metric, minimum] of Object.entries(config.thresholds)) {
  if (report[metric] < minimum) {
    console.error(`Coverage gate failed: ${metric} ${report[metric]}% < ${minimum}%`);
    process.exitCode = 1;
  }
}
