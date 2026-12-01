import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const kit = resolve(process.argv[2] || '../kit/rubiks-cube-solver-01-run-20261129-kit');
const { Cube } = await import(pathToFileURL(join(kit, 'baselines/two-phase/cube.mjs')).href);
const { initTables, solve } = await import(pathToFileURL(join(kit, 'baselines/two-phase/twophase.mjs')).href);
const { Cube: CheckerCube } = await import(pathToFileURL(join(kit, 'program/scorer/checker/cube.mjs')).href);
const { generate } = await import(pathToFileURL(join(kit, 'program/generator/subject/generate.mjs')).href);
const { streamFor } = await import(pathToFileURL(join(kit, 'program/generator/rng.ts')).href);
const report = JSON.parse(readFileSync(new URL('./results.json', import.meta.url), 'utf8'));
const seed = createHash('sha256').update(report.seedLabel).digest('hex');
const histogram: Record<string, number> = {};
const cases: { index: number; solutionLength: number; points: number }[] = [];
const started = performance.now();
initTables();
for (let index = 0; index < report.count; index++) {
  const generated = generate(streamFor(seed, 'instance', index));
  const facelets = generated.files['cube.txt'].trim();
  const result = solve(Cube.fromFacelets(facelets), { maxLength: 22, first: true });
  assert(result.moves);
  assert(CheckerCube.fromFacelets(facelets).apply(result.moves).isSolved());
  histogram[result.moves.length] = (histogram[result.moves.length] || 0) + 1;
  cases.push({ index, solutionLength: result.moves.length, points: 200 + 800 * Math.min(1, generated.key.par / result.moves.length) ** 2 });
}
const baseline = { name: 'make.fun two-phase 1.0.0', count: report.count, histogram, meanLength: cases.reduce((sum, item) => sum + item.solutionLength, 0) / report.count, score: Math.round(cases.reduce((sum, item) => sum + item.points, 0) / report.count * 1000), seconds: (performance.now() - started) / 1000, cases };
assert(report.score > baseline.score, 'Entry does not beat baseline on the local corpus');
writeFileSync(new URL('./baseline-results.json', import.meta.url), JSON.stringify(baseline, null, 2) + '\n');
console.log(JSON.stringify(baseline));
