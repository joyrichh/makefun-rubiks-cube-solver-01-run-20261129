import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { apply, encodeFlip, encodeSlice, encodeTwist, factorial, fromFacelets, identity, inverse, moveName, moves, multiply, normalize, rank, rotateCube, toFacelets, unrank } from '../solver/core.ts';
import { solveLayers } from '../solver/layers.ts';
import { search } from '../solver/search.ts';
import { loadLayerPolicies, loadTables } from '../solver/tables.ts';

const kit = resolve(process.argv[2] || '../kit/rubiks-cube-solver-01-run-20261129-kit');
const { Cube, parseMoves } = await import(pathToFileURL(join(kit, 'program/generator/subject/cube.mjs')).href);
const { generate } = await import(pathToFileURL(join(kit, 'program/generator/subject/generate.mjs')).href);
const { streamFor } = await import(pathToFileURL(join(kit, 'program/generator/rng.ts')).href);
for (let move = 0; move < 18; move++) assert.equal(toFacelets(moves[move]), new Cube().turn(move).toFacelets());
for (let size = 1; size <= 8; size++) for (let coordinate = 0; coordinate < factorial[size]; coordinate++) assert.equal(rank(unrank(coordinate, size)), coordinate);
const policies = loadLayerPolicies();
const tables = loadTables();
const seed = 'f3'.repeat(32);
let maximum = 0;
let total = 0;
for (let index = 0; index < 1000; index++) {
  const generated = generate(streamFor(seed, 'instance', index));
  const reference = Cube.fromFacelets(generated.files['cube.txt'].trim());
  const cube = fromFacelets(reference.toFacelets());
  assert.equal(toFacelets(cube), reference.toFacelets());
  assert.equal(toFacelets(multiply(cube, inverse(cube))), toFacelets(identity()));
  if (index < 30) {
    for (let move = 0; move < 18; move++) {
      const next = multiply(cube, moves[move]);
      assert.equal(encodeTwist(next.co), tables.transitions.twist[encodeTwist(cube.co) * 18 + move]);
      assert.equal(encodeFlip(next.eo), tables.transitions.flip[encodeFlip(cube.eo) * 18 + move]);
      assert.equal(encodeSlice(next.ep), tables.transitions.slice[encodeSlice(cube.ep) * 18 + move]);
      assert.equal(rank(next.cp), tables.transitions.corner[rank(cube.cp) * 18 + move]);
      for (let axis = 0; axis < 3; axis++) {
        const rotated = rotateCube(cube, axis);
        const mapped = rotated.faceMap[Math.floor(move / 3)] * 3 + move % 3;
        assert.equal(toFacelets(rotateCube(next, axis).cube), toFacelets(multiply(rotated.cube, moves[mapped])));
      }
    }
  }
  const answer = solveLayers(cube, policies);
  const text = answer.map(moveName).join(' ') + '\n';
  assert(reference.clone().apply(parseMoves(text)).isSolved());
  assert(answer.length <= 162);
  assert(Buffer.byteLength(text) <= 1024);
  maximum = Math.max(maximum, answer.length);
  total += answer.length;
  if (index < 4) {
    const budget = [0, 1, 19, 100][index];
    const result = search(cube, tables, budget);
    assert(result.nodes <= budget);
    if (!result.solution) assert.equal(toFacelets(apply(cube, answer)), toFacelets(identity()));
  }
}
assert.deepEqual(search(identity(), tables).solution, []);
assert.equal(toFacelets(apply(identity(), normalize([0, 9, 2, 11]))), toFacelets(identity()));
assert.throws(() => fromFacelets('U'.repeat(54)));
const forbidden = /\bDate\b|\bperformance\b|\bhrtime\b|\buptime\b|Math\.random|process\.env|node:(?:http|https|net|tls|dns|child_process|worker_threads)/;
const runtimeSources = [resolve('main.ts'), ...readdirSync(resolve('solver')).filter(name => name.endsWith('.ts')).map(name => resolve('solver', name))];
for (const source of runtimeSources) assert.doesNotMatch(readFileSync(source, 'utf8'), forbidden, source);
console.log(JSON.stringify({ moveDefinitions: 18, fallbackVerified: 1000, fallbackMaximum: maximum, fallbackMean: total / 1000, nodeBudgetChecks: 4, runtimeAudit: 'passed' }));
