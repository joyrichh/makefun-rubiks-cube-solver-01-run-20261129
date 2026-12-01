import { mkdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { coordinateSpecs, makeSymmetries, makeTransitions, pruningSpecs } from '../solver/core.ts';

const transitions = makeTransitions();
const symmetryCache = new Map();
const getSymmetry = (name) => {
  if (!symmetryCache.has(name)) symmetryCache.set(name, makeSymmetries(name));
  return symmetryCache.get(name);
};
const chunks: Buffer[] = [];
for (const [left, right, leftGoal, rightGoal] of pruningSpecs) {
  const leftSize = coordinateSpecs[left].size;
  const rightSize = coordinateSpecs[right].size;
  const width = coordinateSpecs[right].width;
  const leftWidth = coordinateSpecs[left].width;
  const distance = new Uint8Array(leftSize * rightSize).fill(255);
  const queue = new Uint32Array(distance.length);
  let head = 0;
  let tail = 1;
  queue[0] = leftGoal * rightSize + rightGoal;
  distance[queue[0]] = 0;
  while (head < tail) {
    const state = queue[head++];
    const first = Math.floor(state / rightSize);
    const second = state % rightSize;
    const nextDistance = distance[state] + 1;
    for (let move = 0; move < width; move++) {
      const mappedMove = leftWidth === width ? move : [0, 1, 2, 4, 7, 9, 10, 11, 13, 16][move];
      const next = transitions[left][first * leftWidth + mappedMove] * rightSize + transitions[right][second * width + move];
      if (distance[next] !== 255) continue;
      distance[next] = nextDistance;
      queue[tail++] = next;
    }
  }
  const symmetry = getSymmetry(left);
  const packed = Buffer.alloc(Math.ceil(symmetry.representatives.length * rightSize / 2));
  let position = 0;
  for (const representative of symmetry.representatives) for (let second = 0; second < rightSize; second++) {
    const value = distance[representative * rightSize + second];
    if (value > 15) throw new Error(`Unreachable or over-wide ${left}/${right}: ${value}`);
    packed[position >> 1] |= value << ((position & 1) * 4);
    position++;
  }
  const rightSymmetry = getSymmetry(right);
  for (let first = 0; first < leftSize; first++) for (let second = 0; second < rightSize; second++) {
    const offset = symmetry.canonical[first] * rightSize + rightSymmetry.transforms[second * 8 + symmetry.symmetry[first]];
    const unpacked = (packed[offset >> 1] >> ((offset & 1) * 4)) & 15;
    if (unpacked !== distance[first * rightSize + second]) throw new Error(`Invalid symmetry ${left}/${right} at ${first},${second}`);
  }
  const length = Buffer.alloc(4);
  length.writeUInt32LE(packed.length);
  chunks.push(length, packed);
  console.log(`${left}/${right}: ${tail} states, ${symmetry.representatives.length} representatives, ${packed.length} packed bytes`);
}
mkdirSync(new URL('../tables/', import.meta.url), { recursive: true });
const compressed = brotliCompressSync(Buffer.concat(chunks), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
writeFileSync(new URL('../tables/pruning.br', import.meta.url), compressed);
console.log(`Pruning data: ${compressed.length} bytes`);
