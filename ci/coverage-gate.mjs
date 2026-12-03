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

