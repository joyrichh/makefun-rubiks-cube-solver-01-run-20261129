import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const kit = resolve(process.argv[2] || '../kit/rubiks-cube-solver-01-run-20261129-kit');
const entry = fileURLToPath(new URL('../', import.meta.url));
const work = fileURLToPath(new URL('./.work/practice/', import.meta.url));
const input = join(kit, 'practice/input');
const manifest = JSON.parse(readFileSync(join(kit, 'practice/reference/manifest.json'), 'utf8'));
const { points } = await import(pathToFileURL(join(kit, 'program/scorer/checker/check.mjs')).href);
const { parseMoves } = await import(pathToFileURL(join(kit, 'program/scorer/checker/cube.mjs')).href);
const { Cube } = await import(pathToFileURL(join(kit, 'baselines/two-phase/cube.mjs')).href);
const { initTables, solve } = await import(pathToFileURL(join(kit, 'baselines/two-phase/twophase.mjs')).href);
const durations: number[] = [];
const memory: number[] = [];
const cases: { id: string; length: number; points: number; baselineLength: number; baselinePoints: number }[] = [];
try {
  for (const repeat of ['first', 'repeat']) {
    const output = join(work, repeat);
    mkdirSync(output, { recursive: true });
    const before = performance.now();
    const metrics = join(output, 'metrics.json');
    const result = spawnSync(process.execPath, ['--permission', `--allow-fs-read=${entry}`, `--allow-fs-read=${input}`, `--allow-fs-write=${output}`, fileURLToPath(new URL('./run.ts', import.meta.url)), input, output, metrics], { encoding: 'utf8', timeout: 60_000 });
    durations.push((performance.now() - before) / 1000);
    assert.equal(result.status, 0, result.stderr || String(result.error));
    memory.push(JSON.parse(readFileSync(metrics, 'utf8')).maxRssKiB);
  }
  initTables();
  for (const instance of manifest.instances) {
    const solution = readFileSync(join(work, 'first', instance.id, 'solution.txt'));
    assert.deepEqual(solution, readFileSync(join(work, 'repeat', instance.id, 'solution.txt')));
    assert(solution.length <= 1024);
    const files = { 'cube.txt': readFileSync(join(input, instance.id, 'cube.txt'), 'utf8') };
    const answer = points(files, instance.key, { 'solution.txt': solution.toString('utf8') });
    const length = parseMoves(solution.toString('utf8')).length;
    assert(answer.valid && answer.points >= 200 && length <= 20);
    const baseline = solve(Cube.fromFacelets(files['cube.txt'].trim()), { maxLength: 22, first: true });
    assert(baseline.moves);
    cases.push({ id: instance.id, length, points: answer.points, baselineLength: baseline.moves.length, baselinePoints: 200 + 800 * Math.min(1, instance.key.par / baseline.moves.length) ** 2 });
  }
  const score = Math.round(cases.reduce((sum, item) => sum + item.points, 0) / cases.length * 1000);
  const baselineScore = Math.round(cases.reduce((sum, item) => sum + item.baselinePoints, 0) / cases.length * 1000);
  assert(score > baselineScore);
  assert(durations.every(seconds => seconds <= 30));
  assert(memory.every(kib => kib < 512 * 1024));
  const report = { node: process.version, score, baselineScore, durationsSeconds: durations, maxRssKiB: memory, deterministic: true, filePermissions: 'entry and practice input read-only; output writable; no child-process permission', cases };
  writeFileSync(new URL('./practice-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  rmSync(work, { recursive: true, force: true });
}
