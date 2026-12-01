import { apply, encodeFlip, encodeSlice, encodeTwist, identity, inverse, invertMoves, multiply, normalize, phase2Moves, rank, rotateCube, type Cube } from './core.ts';
import type { loadTables } from './tables.ts';

export const NODE_BUDGET = 28_000_000;
export const DEEP_BUDGET = 40_000_000;
export const DEEP_SLICE_SCALE = 10;
export const MAX_DEEP_PER_RUN = 4;
type Tables = ReturnType<typeof loadTables>;
export type SearchResult = { solution: number[] | null; nodes: number; probes: number };
export type SearchOptions = { sliceScale?: number; initialLimit?: number; stopAt?: number };

export function search(original: Cube, tables: Tables, budget = NODE_BUDGET, opts: SearchOptions = {}): SearchResult {
  const { transitions, pruning, layer, inversePermutation } = tables;
  const [twistSlice, flipSlice, twistFlip, cornerMiddle, edgeMiddle, cornerLayer, edgeLayer] = pruning;
  const twistMove = transitions.twist;
  const flipMove = transitions.flip;
  const sliceMove = transitions.slice;
  const cornerMove = transitions.corner;
  const edgeMove = transitions.edge;
  const middleMove = transitions.middle;
  const path = new Int8Array(32);
  const secondPath = new Int8Array(24);
  const subgroupMove = new Uint8Array(18);
  for (const move of phase2Moves) subgroupMove[move] = 1;
  let nodes = 0;
  let probes = 0;
  let cutoff = budget;
  let best: number[] | null = null;
  let limit = opts.initialLimit ?? 20;
  const stopAt = opts.stopAt ?? 15;
  const sliceScale = opts.sliceScale ?? 1;
  let currentCube = original;
  let currentFaceMap = [0, 1, 2, 3, 4, 5];
  let currentInverse = false;
  let currentPremoves: number[] = [];
  let firstDepth = 0;
  let foundSecond = 0;
  const otherTwist = [new Uint16Array(32), new Uint16Array(32)];
  const otherFlip = [new Uint16Array(32), new Uint16Array(32)];
  const otherSlice = [new Uint16Array(32), new Uint16Array(32)];
  const rotatedMoves = [1, 2].map(turns => {
    const map = rotateCube(identity(), turns).faceMap;
    return Array.from({ length: 18 }, (_, move) => map[Math.floor(move / 3)] * 3 + move % 3);
  });
  const phase2Bound = (corner: number, edge: number, middle: number) => Math.max(cornerMiddle[corner * 24 + middle], edgeMiddle[edge * 24 + middle], cornerLayer[corner * 140 + layer[edge]], edgeLayer[edge * 140 + layer[corner]]);

  function phase2(corner: number, edge: number, middle: number, remaining: number, lastFace: number, position: number): boolean {
    if (nodes >= cutoff) return false;
    nodes++;
    if (cornerMiddle[corner * 24 + middle] > remaining || edgeMiddle[edge * 24 + middle] > remaining || cornerLayer[corner * 140 + layer[edge]] > remaining || edgeLayer[edge * 140 + layer[corner]] > remaining) return false;
    if (cornerLayer[inversePermutation[corner] * 140 + layer[inversePermutation[edge]]] > remaining || edgeLayer[inversePermutation[edge] * 140 + layer[inversePermutation[corner]]] > remaining) return false;
    if (remaining === 0) {
      if (currentPremoves.length && firstDepth + position + currentPremoves.length > limit) {
        const candidate = normalize([...path.subarray(0, firstDepth), ...secondPath.subarray(0, position), ...currentPremoves]);
        if (candidate.length > limit) return false;
      }
      foundSecond = position;
      return true;
    }
    const cornerBase = corner * 18;
    const edgeBase = edge * 10;
    const middleBase = middle * 10;
    for (let index = 0; index < 10; index++) {
      const move = phase2Moves[index];
      const face = Math.floor(move / 3);
      if (face === lastFace || face === lastFace - 3) continue;
      secondPath[position] = move;
      if (phase2(cornerMove[cornerBase + move], edgeMove[edgeBase + index], middleMove[middleBase + index], remaining - 1, face, position + 1)) return true;
      if (nodes >= cutoff) return false;
    }
    return false;
  }

  function complete(lastFace: number) {
    probes++;
    const cube = apply(currentCube, Array.from(path.subarray(0, firstDepth)));
    const corner = rank(cube.cp);
    const edge = rank(cube.ep.slice(0, 8));
    const middle = rank(cube.ep.slice(8).map(piece => piece - 8));
    const maximum = limit - firstDepth - Math.max(0, currentPremoves.length - 1);
    for (let depth = phase2Bound(corner, edge, middle); depth <= maximum && nodes < cutoff; depth++) {
      if (!phase2(corner, edge, middle, depth, lastFace, 0)) continue;
      const transformed = [...path.subarray(0, firstDepth), ...secondPath.subarray(0, foundSecond)];
      transformed.push(...currentPremoves);
      const backMap = currentFaceMap.map((_, face) => currentFaceMap.indexOf(face));
      let answer = transformed.map(move => backMap[Math.floor(move / 3)] * 3 + move % 3);
      if (currentInverse) answer = invertMoves(answer);
      answer = normalize(answer);
      if (!best || answer.length < best.length) { best = answer; limit = best.length - 1; }
      return;
    }
  }

  function phase1(twist: number, flip: number, slice: number, remaining: number, lastFace: number, position: number) {
    if (nodes >= cutoff || firstDepth > limit - currentPremoves.length) return;
    nodes++;
    if (twistSlice[twist * 495 + slice] > remaining || flipSlice[flip * 495 + slice] > remaining || twistFlip[twist * 2048 + flip] > remaining) return;
    for (let axis = 0; axis < 2; axis++) {
      if (position) {
        const move = rotatedMoves[axis][path[position - 1]];
        otherTwist[axis][position] = twistMove[otherTwist[axis][position - 1] * 18 + move];
        otherFlip[axis][position] = flipMove[otherFlip[axis][position - 1] * 18 + move];
        otherSlice[axis][position] = sliceMove[otherSlice[axis][position - 1] * 18 + move];
      }
      const alternateTwist = otherTwist[axis][position];
      const alternateFlip = otherFlip[axis][position];
      const alternateSlice = otherSlice[axis][position];
      const totalRemaining = limit - position;
      if (twistSlice[alternateTwist * 495 + alternateSlice] > totalRemaining || flipSlice[alternateFlip * 495 + alternateSlice] > totalRemaining || twistFlip[alternateTwist * 2048 + alternateFlip] > totalRemaining) return;
    }
    if (remaining === 0) {
      if (!position || !subgroupMove[path[position - 1]]) complete(lastFace);
      return;
    }
    const twistBase = twist * 18;
    const flipBase = flip * 18;
    const sliceBase = slice * 18;
    for (let face = 0; face < 6; face++) {
      if (face === lastFace || face === lastFace - 3) continue;
      for (let power = 0; power < 3; power++) {
        const move = face * 3 + power;
        path[position] = move;
        phase1(twistMove[twistBase + move], flipMove[flipBase + move], sliceMove[sliceBase + move], remaining - 1, face, position + 1);
        if (nodes >= cutoff) return;
      }
    }
  }

  const premoveWords = [[], ...[3, 6, 12, 15].map(move => [move])];
  for (const first of [3, 6]) for (let second = 0; second < 18; second++) {
    const firstFace = Math.floor(first / 3);
    const secondFace = Math.floor(second / 3);
    if (firstFace === secondFace || secondFace === firstFace - 3) continue;
    premoveWords.push([first, second]);
  }
  const views = Array.from({ length: 6 }, (_, index) => {
    const rotated = rotateCube(index >= 3 ? inverse(original) : original, index % 3);
    const seen = new Set<number>();
    return premoveWords.map(premoves => {
      const cube = premoves.length ? multiply(apply(identity(), premoves), rotated.cube) : rotated.cube;
      const twist = encodeTwist(cube.co);
      const flip = encodeFlip(cube.eo);
      const slice = encodeSlice(cube.ep);
      return { ...rotated, cube, premoves, inverted: index >= 3, twist, flip, slice, lower: Math.max(twistSlice[twist * 495 + slice], flipSlice[flip * 495 + slice], twistFlip[twist * 2048 + flip]) };
    }).filter(view => {
      const coordinate = (view.twist * 2048 + view.flip) * 495 + view.slice;
      if (seen.has(coordinate)) return false;
      seen.add(coordinate);
      return true;
    });
  }).flat();
  views.sort((left, right) => left.lower + left.premoves.length - right.lower - right.premoves.length);
  for (let round = 0; round < 7 && nodes < budget && limit >= 0; round++) {
    for (const view of views) {
      if (nodes >= budget) break;
      currentCube = view.cube;
      currentFaceMap = view.faceMap;
      currentInverse = view.inverted;
      currentPremoves = view.premoves;
      for (let axis = 0; axis < 2; axis++) {
        const rotated = rotateCube(currentCube, axis + 1).cube;
        otherTwist[axis][0] = encodeTwist(rotated.co);
        otherFlip[axis][0] = encodeFlip(rotated.eo);
        otherSlice[axis][0] = encodeSlice(rotated.ep);
      }
      firstDepth = view.lower + round;
      if (firstDepth > 13 || firstDepth > limit) continue;
      const sliceBudget = (round < 2 ? (view.premoves.length < 2 ? 60_000 : 15_000) : (view.premoves.length === 0 ? 1_000_000 : view.premoves.length === 1 ? 250_000 : 70_000)) * sliceScale;
      cutoff = Math.min(budget, nodes + sliceBudget);
      phase1(view.twist, view.flip, view.slice, firstDepth, -1, 0);
      if (best && best.length <= stopAt) break;
    }
    if (best && best.length <= stopAt) break;
  }
  return { solution: best, nodes, probes };
}
