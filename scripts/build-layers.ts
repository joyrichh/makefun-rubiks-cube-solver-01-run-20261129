import { writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { identity } from '../solver/core.ts';
import { lastTransitions, layerCoordinate, layerSpecs, layerStepTables, rankPartial, unrankPartial } from '../solver/layers.ts';

const chunks: Buffer[] = [];
let lengthBound = 0;
for (const spec of layerSpecs) {
  const size = spec.positions.length;
  const base = spec.base;
  const orientationCount = base ** 4;
  const count = size * (size - 1) * (size - 2) * (size - 3) * orientationCount;
  const policy = new Uint8Array(count).fill(255);
  const costs = new Uint16Array(count);
  let maximumCost = 0;
  const { backward } = layerStepTables(spec);
  const queue = new Uint32Array(count);
  let head = 0;
  let tail = 1;
  const goal = layerCoordinate(identity(), spec);
  queue[0] = goal;
  policy[goal] = 254;
  while (head < tail) {
    const state = queue[head++];
    const positions = unrankPartial(Math.floor(state / orientationCount), size);
    let orientation = state % orientationCount;
    const pieces = Array(4).fill(0);
    for (let piece = 3; piece >= 0; piece--) { pieces[piece] = positions[piece] * base + orientation % base; orientation = Math.floor(orientation / base); }
    for (let action = 0; action < spec.actions.length; action++) {
      const nextPieces = pieces.map(piece => backward[action * size * base + piece]);
      let next = rankPartial(nextPieces.map(piece => Math.floor(piece / base)), size);
      for (const piece of nextPieces) next = next * base + piece % base;
      if (policy[next] !== 255) continue;
      policy[next] = action;
      costs[next] = costs[state] + spec.actions[action].length;
      maximumCost = Math.max(maximumCost, costs[next]);
      queue[tail++] = next;
    }
  }
  if (tail !== count) throw new Error(`Incomplete layer policy ${tail}/${count}`);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(count);
  chunks.push(length, Buffer.from(policy));
  lengthBound += maximumCost;
  console.log(`Layer ${spec.kind} ${spec.pieces}: ${tail} states, at most ${maximumCost} moves`);
}
const { corners, edges, actions } = lastTransitions();
const policy = new Uint8Array(648 * 192).fill(255);
const queue = new Uint32Array(policy.length);
const costs = new Uint16Array(policy.length);
let maximumCost = 0;
let head = 0;
let tail = 1;
policy[0] = 254;
const inverseActions = actions.map((_, action) => action < 3 ? 2 - action : action % 2 ? action + 1 : action - 1);
while (head < tail) {
  const state = queue[head++];
  for (let action = 0; action < actions.length; action++) {
    const inverse = inverseActions[action];
    const next = corners[Math.floor(state / 192) * actions.length + inverse] * 192 + edges[(state % 192) * actions.length + inverse];
    if (policy[next] !== 255) continue;
    policy[next] = action;
    costs[next] = costs[state] + actions[action].length;
    maximumCost = Math.max(maximumCost, costs[next]);
    queue[tail++] = next;
  }
}
if (tail !== 62208) throw new Error(`Incomplete last layer ${tail}/62208`);
lengthBound += maximumCost;
if (lengthBound > 162) throw new Error(`Layer length bound ${lengthBound} exceeds cap`);
const length = Buffer.alloc(4);
length.writeUInt32LE(policy.length);
chunks.push(length, Buffer.from(policy));
const compressed = brotliCompressSync(Buffer.concat(chunks), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
writeFileSync(new URL('../tables/layers.br', import.meta.url), compressed);
console.log(`Last layer: ${tail} states, at most ${maximumCost} moves; all policies ${compressed.length} bytes; complete bound ${lengthBound} moves`);
