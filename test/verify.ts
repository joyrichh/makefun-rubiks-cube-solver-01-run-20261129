import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';

const kit = resolve(process.argv[2] || '../kit/rubiks-cube-solver-01-run-20261129-kit');
const { Cube, parseMoves } = await import(pathToFileURL(join(kit, 'program/generator/subject/cube.mjs')).href);
const { generate } = await import(pathToFileURL(join(kit, 'program/generator/subject/generate.mjs')).href);
const { streamFor } = await import(pathToFileURL(join(kit, 'program/generator/rng.ts')).href);
const count = Number(process.argv[3] || 30);
const label = process.argv[4] || 'sixfold-cube-verification-v1';
const seed = createHash('sha256').update(label).digest('hex');
assert(Number.isInteger(count) && count > 0);
const work = fileURLToPath(new URL('./.work/', import.meta.url));
const runner = fileURLToPath(new URL('./run.ts', import.meta.url));
mkdirSync(work, { recursive: true });
const histogram: Record<string, number> = {};
const batches: { count: number; firstSeconds: number; repeatSeconds: number }[] = [];
const cases: { index: number; scrambleLength: number; solutionLength: number; points: number }[] = [];
try {
  for (let start = 0; start < count; start += 10) {
    const root = join(work, `batch-${start}`);
    const input = join(root, 'input');
    const first = join(root, 'first');
    const repeat = join(root, 'repeat');
    const generated = Array.from({ length: Math.min(10, count - start) }, (_, offset) => generate(streamFor(seed, 'instance', start + offset)));
    for (let offset = 0; offset < generated.length; offset++) {
      const directory = join(input, `i${String(offset + 1).padStart(3, '0')}`);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'cube.txt'), generated[offset].files['cube.txt']);
    }
    const durations: number[] = [];
    for (const output of [first, repeat]) {
      const before = performance.now();
      const result = spawnSync(process.execPath, [runner, input, output], { encoding: 'utf8', timeout: 60_000 });
      durations.push((performance.now() - before) / 1000);
      assert.equal(result.status, 0, result.stderr || String(result.error));
    }
    for (let offset = 0; offset < generated.length; offset++) {
      const id = `i${String(offset + 1).padStart(3, '0')}`;
      const answer = readFileSync(join(first, id, 'solution.txt'));
      assert.deepEqual(answer, readFileSync(join(repeat, id, 'solution.txt')), `Nondeterministic ${start + offset}`);
      assert(answer.length <= 1024);
      const sequence = parseMoves(answer.toString('utf8'));
      assert(sequence);
      const cube = Cube.fromFacelets(generated[offset].files['cube.txt'].trim());
      assert(cube.apply(sequence).isSolved(), `Incorrect solution ${start + offset}`);
      assert(sequence.length <= 20, `Solution exceeds 20 moves at ${start + offset}`);
      const key = generated[offset].key;
      const points = 200 + 800 * Math.min(1, key.par / sequence.length) ** 2;
      cases.push({ index: start + offset, scrambleLength: key.L, solutionLength: sequence.length, points });
      histogram[sequence.length] = (histogram[sequence.length] || 0) + 1;
      console.log(`${String(start + offset + 1).padStart(3)}: scramble=${key.L}, solution=${sequence.length}`);
    }
    batches.push({ count: generated.length, firstSeconds: durations[0], repeatSeconds: durations[1] });
    console.log(`Batch: ${durations.map(duration => duration.toFixed(3) + 's').join(', ')}; outputs byte-identical`);
    assert(durations.every(duration => duration <= 30), '10-instance local target exceeds 30 seconds');
  }
  const report = {
    node: process.version, seedLabel: label, count, solved: cases.length, deterministic: true, histogram,
    meanLength: cases.reduce((sum, item) => sum + item.solutionLength, 0) / count,
    atMost18: cases.filter(item => item.solutionLength <= 18).length,
    score: Math.round(cases.reduce((sum, item) => sum + item.points, 0) / count * 1000), batches, cases,
  };
  writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  rmSync(work, { recursive: true, force: true });
}
