import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets, moveName } from './solver/core.ts';
import { solveLayers } from './solver/layers.ts';
import { DEEP_BUDGET, DEEP_SLICE_SCALE, MAX_DEEP_PER_RUN, search } from './solver/search.ts';
import { loadLayerPolicies, loadTables } from './solver/tables.ts';

export function solveDirectory(input = '/input', output = '/output') {
  const tables = loadTables();
  let policies: ReturnType<typeof loadLayerPolicies> | null = null;
  const instances = readdirSync(input, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  let deepUsed = 0;
  for (const instance of instances) {
    const cube = fromFacelets(readFileSync(join(input, instance, 'cube.txt'), 'utf8'));
    const answer = search(cube, tables);
    let solution = answer.solution;
    if ((!solution || solution.length > 18) && deepUsed < MAX_DEEP_PER_RUN) {
      deepUsed++;
      const deep = search(cube, tables, DEEP_BUDGET, { sliceScale: DEEP_SLICE_SCALE, initialLimit: solution ? solution.length - 1 : 20, stopAt: 18 });
      if (deep.solution && (!solution || deep.solution.length < solution.length)) solution = deep.solution;
    }
    solution ??= solveLayers(cube, policies ??= loadLayerPolicies());
    const destination = join(output, instance);
    mkdirSync(destination, { recursive: true });
    writeFileSync(join(destination, 'solution.txt'), solution.map(moveName).join(' ') + '\n');
  }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) solveDirectory();
