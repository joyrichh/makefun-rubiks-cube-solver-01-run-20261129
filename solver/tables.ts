import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { coordinateSpecs, encodeLayer, makeSymmetries, makeTransitions, pruningSpecs, rank, unrank } from './core.ts';

export function loadTables() {
  const transitions = makeTransitions();
  const data = brotliDecompressSync(readFileSync(new URL('../tables/pruning.br', import.meta.url)));
  const symmetries = new Map();
  const getSymmetry = (name) => {
    if (!symmetries.has(name)) symmetries.set(name, makeSymmetries(name));
    return symmetries.get(name);
  };
  const pruning: Uint8Array[] = [];
  let cursor = 0;
  for (const [left, right] of pruningSpecs) {
    const length = data.readUInt32LE(cursor);
    cursor += 4;
    const packed = data.subarray(cursor, cursor + length);
    cursor += length;
    const leftSize = coordinateSpecs[left].size;
    const rightSize = coordinateSpecs[right].size;
    const firstSymmetry = getSymmetry(left);
    const secondSymmetry = getSymmetry(right);
    const expanded = new Uint8Array(leftSize * rightSize);
    for (let first = 0; first < leftSize; first++) {
      const base = firstSymmetry.canonical[first] * rightSize;
      const symmetry = firstSymmetry.symmetry[first];
      for (let second = 0; second < rightSize; second++) {
        const position = base + secondSymmetry.transforms[second * 8 + symmetry];
        expanded[first * rightSize + second] = (packed[position >> 1] >> ((position & 1) * 4)) & 15;
      }
    }
    pruning.push(expanded);
  }
  if (cursor !== data.length) throw new Error('Unexpected table data');
  const layer = new Uint8Array(40320);
  const inversePermutation = new Uint16Array(40320);
  for (let state = 0; state < 40320; state++) {
    const permutation = unrank(state, 8);
    layer[state] = encodeLayer(permutation);
    const inverted = Array(8).fill(0);
    for (let position = 0; position < 8; position++) inverted[permutation[position]] = position;
    inversePermutation[state] = rank(inverted);
  }
  return { transitions, pruning, layer, inversePermutation };
}

export function loadLayerPolicies(): Uint8Array[] {
  const data = brotliDecompressSync(readFileSync(new URL('../tables/layers.br', import.meta.url)));
  const result: Uint8Array[] = [];
  let cursor = 0;
  while (cursor < data.length) {
    const length = data.readUInt32LE(cursor);
    cursor += 4;
    result.push(data.subarray(cursor, cursor + length));
    cursor += length;
  }
  if (result.length !== 4 || cursor !== data.length) throw new Error('Invalid layer policies');
  return result;
}
