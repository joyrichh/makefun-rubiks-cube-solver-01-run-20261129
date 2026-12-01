import { apply, identity, invertMoves, normalize, parseMoves, rank, unrank, type Cube } from './core.ts';

const sideFaces = [1, 2, 4, 5];
const cornerActions = [[0], [1], [2]];
for (const face of sideFaces) for (const power of [0, 2]) for (let upper = 0; upper < 3; upper++) cornerActions.push([face * 3 + power, upper, face * 3 + 2 - power]);
const rotateSide = (move: number, turns: number) => {
  const face = Math.floor(move / 3);
  const index = sideFaces.indexOf(face);
  return index < 0 ? move : sideFaces[(index + turns) % 4] * 3 + move % 3;
};
const middleActions = [[0], [1], [2]];
for (const algorithm of ["U R U' R' U' F' U F", "U' L' U L U F U' F'"]) for (let rotation = 0; rotation < 4; rotation++) {
  const sequence = parseMoves(algorithm).map(move => rotateSide(move, rotation));
  middleActions.push(sequence, invertMoves(sequence));
}
const lastActions = [[0], [1], [2]];
for (const algorithm of ["R U R' U R U2 R'", "F R U R' U' F'", "R U R' U' R' F R2 U' R' U' R U R' F'", "R U' R U R U R U' R' U' R2"]) {
  const sequence = parseMoves(algorithm);
  lastActions.push(sequence, invertMoves(sequence));
}
export const layerSpecs = [
  { kind: 'edge', pieces: [4, 5, 6, 7], positions: Array.from({ length: 12 }, (_, position) => position), actions: Array.from({ length: 18 }, (_, move) => [move]), base: 2 },
  { kind: 'corner', pieces: [4, 5, 6, 7], positions: Array.from({ length: 8 }, (_, position) => position), actions: cornerActions, base: 3 },
  { kind: 'edge', pieces: [8, 9, 10, 11], positions: [0, 1, 2, 3, 8, 9, 10, 11], actions: middleActions, base: 2 },
];
export function rankPartial(positions: number[], size: number): number {
  let value = 0;
  for (let index = 0; index < positions.length; index++) {
    let digit = positions[index];
    for (let earlier = 0; earlier < index; earlier++) if (positions[earlier] < positions[index]) digit--;
    value = value * (size - index) + digit;
  }
  return value;
}
export function unrankPartial(value: number, size: number): number[] {
  const digits = Array(4).fill(0);
  for (let index = 3; index >= 0; index--) { digits[index] = value % (size - index); value = Math.floor(value / (size - index)); }
  const available = Array.from({ length: size }, (_, index) => index);
  return digits.map(digit => available.splice(digit, 1)[0]);
}
export function layerCoordinate(cube: Cube, spec: typeof layerSpecs[number]): number {
  const permutation = spec.kind === 'edge' ? cube.ep : cube.cp;
  const orientations = spec.kind === 'edge' ? cube.eo : cube.co;
  const positions = spec.pieces.map(piece => permutation.indexOf(piece));
  const permutationRank = rankPartial(positions.map(position => spec.positions.indexOf(position)), spec.positions.length);
  return positions.reduce((value, position) => value * spec.base + orientations[position], permutationRank);
}
export function lastCoordinate(cube: Cube): number {
  let corner = rank(cube.cp.slice(0, 4));
  let edge = rank(cube.ep.slice(0, 4));
  for (let position = 0; position < 3; position++) { corner = corner * 3 + cube.co[position]; edge = edge * 2 + cube.eo[position]; }
  return corner * 192 + edge;
}
export function layerStepTables(spec: typeof layerSpecs[number]) {
  const actionCubes = spec.actions.map(sequence => apply(identity(), sequence));
  const size = spec.positions.length;
  const base = spec.base;
  const inverseActions = spec.actions.map(sequence => apply(identity(), invertMoves(sequence)));
  const forward = new Uint8Array(spec.actions.length * size * base);
  const backward = new Uint8Array(forward.length);
  for (let action = 0; action < spec.actions.length; action++) for (let state = 0; state < size * base; state++) {
    const position = spec.positions[Math.floor(state / base)];
    const orientation = state % base;
    for (const [cube, table] of [[actionCubes[action], forward], [inverseActions[action], backward]] as const) {
      const permutation = spec.kind === 'edge' ? cube.ep : cube.cp;
      const change = spec.kind === 'edge' ? cube.eo : cube.co;
      const destination = permutation.indexOf(position);
      const local = spec.positions.indexOf(destination);
      if (local < 0) throw new Error('Layer algorithm breaks completed layer');
      table[action * size * base + state] = local * base + (orientation + change[destination]) % base;
    }
  }
  return { forward, backward };
}
export function lastTransitions() {
  const corners = new Uint16Array(648 * lastActions.length);
  const edges = new Uint8Array(192 * lastActions.length);
  const actionCubes = lastActions.map(sequence => apply(identity(), sequence));
  for (let state = 0; state < 648; state++) {
    const permutation = unrank(Math.floor(state / 27), 4);
    const orientation = [Math.floor(state / 9) % 3, Math.floor(state / 3) % 3, state % 3];
    orientation.push((9 - orientation.reduce((sum, value) => sum + value, 0)) % 3);
    for (let action = 0; action < lastActions.length; action++) {
      const cube = actionCubes[action];
      let next = rank(cube.cp.slice(0, 4).map(position => permutation[position]));
      for (let position = 0; position < 3; position++) next = next * 3 + (orientation[cube.cp[position]] + cube.co[position]) % 3;
      corners[state * lastActions.length + action] = next;
    }
  }
  for (let state = 0; state < 192; state++) {
    const permutation = unrank(Math.floor(state / 8), 4);
    const orientation = [(state >> 2) & 1, (state >> 1) & 1, state & 1];
    orientation.push(orientation[0] ^ orientation[1] ^ orientation[2]);
    for (let action = 0; action < lastActions.length; action++) {
      const cube = actionCubes[action];
      let next = rank(cube.ep.slice(0, 4).map(position => permutation[position]));
      for (let position = 0; position < 3; position++) next = next * 2 + (orientation[cube.ep[position]] ^ cube.eo[position]);
      edges[state * lastActions.length + action] = next;
    }
  }
  return { corners, edges, actions: lastActions };
}
export function solveLayers(original: Cube, policies: Uint8Array[]): number[] {
  let cube = original;
  const result: number[] = [];
  for (let stage = 0; stage < 4; stage++) {
    const actions = stage < 3 ? layerSpecs[stage].actions : lastActions;
    for (let iteration = 0; ; iteration++) {
      if (iteration > 100) throw new Error('Invalid layer policy');
      const coordinate = stage < 3 ? layerCoordinate(cube, layerSpecs[stage]) : lastCoordinate(cube);
      const action = policies[stage][coordinate];
      if (action === 254) break;
      if (action === 255) throw new Error('Unreachable layer state');
      const sequence = actions[action];
      cube = apply(cube, sequence);
      result.push(...sequence);
    }
  }
  const answer = normalize(result);
  if (answer.length > 162) throw new Error('Layer solution exceeds fixed 162-move cap');
  return answer;
}
