export const faces = 'URFDLB';
export const cornerNames = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const edgeNames = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
export const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
export type Cube = { cp: number[]; co: number[]; ep: number[]; eo: number[] };
export const identity = (): Cube => ({ cp: [0, 1, 2, 3, 4, 5, 6, 7], co: Array(8).fill(0), ep: Array.from({ length: 12 }, (_, index) => index), eo: Array(12).fill(0) });
export const multiply = (left: Cube, right: Cube): Cube => ({
  cp: right.cp.map(position => left.cp[position]),
  co: right.cp.map((position, index) => (left.co[position] + right.co[index]) % 3),
  ep: right.ep.map(position => left.ep[position]),
  eo: right.ep.map((position, index) => left.eo[position] ^ right.eo[index]),
});
export function inverse(cube: Cube): Cube {
  const result = identity();
  for (let position = 0; position < 8; position++) {
    result.cp[cube.cp[position]] = position;
    result.co[cube.cp[position]] = (3 - cube.co[position]) % 3;
  }
  for (let position = 0; position < 12; position++) {
    result.ep[cube.ep[position]] = position;
    result.eo[cube.ep[position]] = cube.eo[position];
  }
  return result;
}
const dot = (left: number[], right: number[]) => left.reduce((sum, value, index) => sum + value * right[index], 0);
const positionOf = (name: string) => [...name].reduce((sum, face) => sum.map((value, axis) => value + normals[faces.indexOf(face)][axis]), [0, 0, 0]);
const stickerPositions: number[][] = [];
const stickerNormals: number[][] = [];
for (let face = 0; face < 6; face++) {
  for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
    const horizontal = column - 1;
    const vertical = 1 - row;
    stickerPositions.push([
      [horizontal, 1, -vertical], [1, vertical, -horizontal], [horizontal, vertical, 1],
      [horizontal, -1, vertical], [-1, vertical, horizontal], [-horizontal, vertical, -1],
    ][face]);
    stickerNormals.push(normals[face]);
  }
}
const stickerKey = (position: number[], normal: number[]) => `${position.join(',')}:${normal.join(',')}`;
const stickerLookup = new Map(stickerPositions.map((position, index) => [stickerKey(position, stickerNormals[index]), index]));
const pieceStickers = (names: string[]) => names.map(name => [...name].map(face => stickerLookup.get(stickerKey(positionOf(name), normals[faces.indexOf(face)]))!));
const cornerStickers = pieceStickers(cornerNames);
const edgeStickers = pieceStickers(edgeNames);
export function fromFacelets(text: string): Cube {
  const value = text.trim();
  if (!/^[URFDLB]{54}$/.test(value)) throw new Error('Expected 54 URFDLB facelets');
  for (let face = 0; face < 6; face++) if (value[face * 9 + 4] !== faces[face]) throw new Error('Invalid centres');
  const result = identity();
  for (let position = 0; position < 8; position++) {
    const colors = cornerStickers[position].map(index => value[index]);
    const orientation = colors.findIndex(color => color === 'U' || color === 'D');
    if (orientation < 0) throw new Error('Invalid corner');
    const name = [0, 1, 2].map(offset => colors[(orientation + offset) % 3]).join('');
    result.cp[position] = cornerNames.indexOf(name);
    result.co[position] = orientation;
  }
  for (let position = 0; position < 12; position++) {
    const name = edgeStickers[position].map(index => value[index]).join('');
    const direct = edgeNames.indexOf(name);
    result.ep[position] = direct >= 0 ? direct : edgeNames.indexOf([...name].reverse().join(''));
    result.eo[position] = direct >= 0 ? 0 : 1;
  }
  if (result.cp.some(piece => piece < 0) || new Set(result.cp).size !== 8 || result.ep.some(piece => piece < 0) || new Set(result.ep).size !== 12 || result.co.reduce((sum, value) => sum + value, 0) % 3 || result.eo.reduce((sum, value) => sum ^ value, 0) || parity(result.cp) !== parity(result.ep)) throw new Error('Unreachable cube');
  return result;
}
export function toFacelets(cube: Cube): string {
  const result = [...faces].flatMap(face => Array(9).fill(face));
  for (let position = 0; position < 8; position++) for (let orientation = 0; orientation < 3; orientation++) result[cornerStickers[position][(orientation + cube.co[position]) % 3]] = cornerNames[cube.cp[position]][orientation];
  for (let position = 0; position < 12; position++) for (let orientation = 0; orientation < 2; orientation++) result[edgeStickers[position][orientation ^ cube.eo[position]]] = edgeNames[cube.ep[position]][orientation];
  return result.join('');
}
const solvedFacelets = [...faces].map(face => face.repeat(9)).join('');
export const moves: Cube[] = [];
for (let face = 0; face < 6; face++) {
  const normal = normals[face];
  const text = [...solvedFacelets];
  const rotate = (vector: number[]) => {
    const along = dot(vector, normal);
    const cross = [normal[1] * vector[2] - normal[2] * vector[1], normal[2] * vector[0] - normal[0] * vector[2], normal[0] * vector[1] - normal[1] * vector[0]];
    return normal.map((component, axis) => component * along - cross[axis]);
  };
  for (let index = 0; index < 54; index++) {
    if (dot(stickerPositions[index], normal) === 1) text[stickerLookup.get(stickerKey(rotate(stickerPositions[index]), rotate(stickerNormals[index])))!] = solvedFacelets[index];
  }
  const quarter = fromFacelets(text.join(''));
  moves.push(quarter, multiply(quarter, quarter), multiply(multiply(quarter, quarter), quarter));
}
export const phase2Moves = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const moveName = (move: number) => faces[Math.floor(move / 3)] + ['', '2', "'"][move % 3];
export const parseMoves = (text: string) => text.trim() ? text.trim().split(/\s+/).map(token => {
  if (!/^[URFDLB](2|')?$/.test(token)) throw new Error('Invalid move');
  return faces.indexOf(token[0]) * 3 + (token[1] === '2' ? 1 : token[1] === "'" ? 2 : 0);
}) : [];
export const invertMoves = (sequence: number[]) => sequence.slice().reverse().map(move => Math.floor(move / 3) * 3 + 2 - move % 3);
export function apply(cube: Cube, sequence: number[]): Cube {
  for (const move of sequence) cube = multiply(cube, moves[move]);
  return cube;
}
export function normalize(sequence: number[]): number[] {
  const result: number[] = [];
  for (const move of sequence) {
    const face = Math.floor(move / 3);
    let position = result.length - 1;
    if (position >= 0 && Math.floor(result[position] / 3) === (face + 3) % 6) position--;
    if (position >= 0 && Math.floor(result[position] / 3) === face) {
      const power = (result[position] % 3 + move % 3 + 2) % 4;
      if (power) result[position] = face * 3 + power - 1;
      else result.splice(position, 1);
    } else result.push(move);
  }
  return result;
}
export function parity(permutation: number[]): number {
  let result = 0;
  for (let first = 0; first < permutation.length; first++) for (let second = first + 1; second < permutation.length; second++) result ^= +(permutation[first] > permutation[second]);
  return result;
}
export function rank(permutation: number[]): number {
  let result = 0;
  for (let first = 0; first < permutation.length - 1; first++) {
    let digit = 0;
    for (let second = first + 1; second < permutation.length; second++) if (permutation[second] < permutation[first]) digit++;
    result = (result + digit) * (permutation.length - first - 1);
  }
  return result;
}
export function unrank(value: number, size: number): number[] {
  const available = Array.from({ length: size }, (_, index) => index);
  const result: number[] = [];
  for (let position = 0; position < size; position++) {
    const unit = factorial[size - position - 1];
    const digit = Math.floor(value / unit);
    value %= unit;
    result.push(available.splice(digit, 1)[0]);
  }
  return result;
}
export const encodeTwist = (orientations: number[]) => orientations.slice(0, 7).reduce((value, digit) => value * 3 + digit, 0);
export const encodeFlip = (orientations: number[]) => orientations.slice(0, 11).reduce((value, digit) => value * 2 + digit, 0);
export function decodeOrientation(value: number, size: number, base: number): number[] {
  const result = Array(size).fill(0);
  let total = 0;
  for (let position = size - 2; position >= 0; position--) {
    result[position] = value % base;
    total += result[position];
    value = Math.floor(value / base);
  }
  result[size - 1] = (base - total % base) % base;
  return result;
}
export function combinations(size: number): { masks: number[]; index: Int16Array } {
  const masks: number[] = [];
  const index = new Int16Array(1 << size).fill(-1);
  for (let mask = 0; mask < 1 << size; mask++) {
    let bits = mask;
    let count = 0;
    while (bits) { bits &= bits - 1; count++; }
    if (count === 4) { index[mask] = masks.length; masks.push(mask); }
  }
  return { masks, index };
}
export const sliceCombinations = combinations(12);
export const layerCombinations = combinations(8);
export const sliceGoal = sliceCombinations.index[0xf00];
export const encodeSlice = (permutation: number[]) => sliceCombinations.index[permutation.reduce((mask, piece, position) => mask | (piece >= 8 ? 1 << position : 0), 0)];
export const encodeLayer = (permutation: number[]) => layerCombinations.index[permutation.reduce((mask, piece, position) => mask | (piece < 4 ? 1 << position : 0), 0)] * 2 + parity(permutation);
export const coordinateSpecs = {
  twist: { size: 2187, width: 18 }, flip: { size: 2048, width: 18 }, slice: { size: 495, width: 18 },
  corner: { size: 40320, width: 18 }, edge: { size: 40320, width: 10 }, middle: { size: 24, width: 10 },
  cornerLayer: { size: 140, width: 10 }, edgeLayer: { size: 140, width: 10 },
};
export type Coordinate = keyof typeof coordinateSpecs;
export type Transitions = Record<Coordinate, Uint16Array>;
export function makeTransitions(): Transitions {
  const result = {} as Transitions;
  for (const name of Object.keys(coordinateSpecs) as Coordinate[]) {
    const { size, width } = coordinateSpecs[name];
    const table = new Uint16Array(size * width);
    result[name] = table;
    for (let state = 0; state < size; state++) {
      const orientation = name === 'twist' ? decodeOrientation(state, 8, 3) : name === 'flip' ? decodeOrientation(state, 12, 2) : [];
      const permutation = name === 'corner' || name === 'edge' ? unrank(state, 8) : name === 'middle' ? unrank(state, 4) : [];
      for (let index = 0; index < width; index++) {
        const move = moves[width === 18 ? index : phase2Moves[index]];
        let next = 0;
        if (name === 'twist') {
          for (let position = 0; position < 7; position++) next = next * 3 + (orientation[move.cp[position]] + move.co[position]) % 3;
        } else if (name === 'flip') {
          for (let position = 0; position < 11; position++) next = next * 2 + (orientation[move.ep[position]] ^ move.eo[position]);
        } else if (name === 'corner') next = rank(move.cp.map(position => permutation[position]));
        else if (name === 'edge') next = rank(move.ep.slice(0, 8).map(position => permutation[position]));
        else if (name === 'middle') next = rank(move.ep.slice(8).map(position => permutation[position - 8]));
        else {
          const source = name === 'slice' ? sliceCombinations : layerCombinations;
          const mask = source.masks[name === 'slice' ? state : state >> 1];
          const mapping = name === 'cornerLayer' ? move.cp : move.ep;
          const length = name === 'slice' ? 12 : 8;
          let nextMask = 0;
          for (let position = 0; position < length; position++) if (mask & (1 << mapping[position])) nextMask |= 1 << position;
          next = source.index[nextMask];
          if (name !== 'slice') next = next * 2 + ((state & 1) ^ parity(mapping.slice(0, 8)));
        }
        table[state * width + index] = next;
      }
    }
  }
  return result;
}
export const diagonalMaps = Array.from({ length: 8 }, (_, symmetry) => {
  const faceMap = normals.map(normal => normals.findIndex(target => target.every((value, axis) => value === normal[axis] * (symmetry & (1 << axis) ? -1 : 1))));
  const mapPiece = (names: string[]) => names.map(name => {
    const transformed = [...name].map(face => faces[faceMap[faces.indexOf(face)]]).sort().join('');
    return names.findIndex(candidate => [...candidate].sort().join('') === transformed);
  });
  return { corners: mapPiece(cornerNames), edges: mapPiece(edgeNames), sign: [0, 1, 2].reduce((sign, axis) => sign * (symmetry & (1 << axis) ? -1 : 1), 1) };
});
export function symmetryCoordinate(name: Coordinate, state: number, symmetry: number): number {
  const mapping = diagonalMaps[symmetry];
  if (name === 'twist' || name === 'flip') {
    const twist = name === 'twist';
    const orientation = decodeOrientation(state, twist ? 8 : 12, twist ? 3 : 2);
    const transformed = Array(orientation.length).fill(0);
    const pieces = twist ? mapping.corners : mapping.edges;
    for (let position = 0; position < orientation.length; position++) transformed[pieces[position]] = twist ? (orientation[position] * mapping.sign + 3) % 3 : orientation[position];
    return twist ? encodeTwist(transformed) : encodeFlip(transformed);
  }
  if (name === 'corner' || name === 'edge' || name === 'middle') {
    const permutation = unrank(state, name === 'middle' ? 4 : 8);
    const pieces = name === 'corner' ? mapping.corners : name === 'middle' ? mapping.edges.slice(8).map(piece => piece - 8) : mapping.edges.slice(0, 8);
    const transformed = Array(permutation.length).fill(0);
    for (let position = 0; position < permutation.length; position++) transformed[pieces[position]] = pieces[permutation[position]];
    return rank(transformed);
  }
  const slice = name === 'slice';
  const source = slice ? sliceCombinations : layerCombinations;
  const mask = source.masks[slice ? state : state >> 1];
  const pieces = name === 'cornerLayer' ? mapping.corners : mapping.edges;
  let transformed = 0;
  for (let position = 0; position < (slice ? 12 : 8); position++) if (mask & (1 << position)) transformed |= 1 << pieces[position];
  if (slice) return source.index[transformed];
  if (pieces[0] >= 4) transformed ^= 255;
  return source.index[transformed] * 2 + (state & 1);
}
export const pruningSpecs: [Coordinate, Coordinate, number, number][] = [
  ['twist', 'slice', 0, sliceGoal], ['flip', 'slice', 0, sliceGoal], ['twist', 'flip', 0, 0],
  ['corner', 'middle', 0, 0], ['edge', 'middle', 0, 0],
  ['corner', 'edgeLayer', 0, 0], ['edge', 'cornerLayer', 0, 0],
];
export function makeSymmetries(name: Coordinate) {
  const size = coordinateSpecs[name].size;
  const transforms = new Uint16Array(size * 8);
  const canonical = new Uint16Array(size);
  const symmetry = new Uint8Array(size);
  const representatives: number[] = [];
  const representativeIndex = new Int32Array(size).fill(-1);
  for (let state = 0; state < size; state++) {
    let minimum = state;
    let chosen = 0;
    for (let transform = 0; transform < 8; transform++) {
      const next = symmetryCoordinate(name, state, transform);
      transforms[state * 8 + transform] = next;
      if (next < minimum) { minimum = next; chosen = transform; }
    }
    if (representativeIndex[minimum] < 0) { representativeIndex[minimum] = representatives.length; representatives.push(minimum); }
    canonical[state] = representativeIndex[minimum];
    symmetry[state] = chosen;
  }
  return { transforms, canonical, symmetry, representatives };
}
export function rotateCube(cube: Cube, turns: number): { cube: Cube; faceMap: number[] } {
  const transform = (vector: number[]) => turns === 0 ? vector : turns === 1 ? [vector[1], vector[2], vector[0]] : [vector[2], vector[0], vector[1]];
  const faceMap = normals.map(normal => normals.findIndex(target => target.every((value, axis) => value === transform(normal)[axis])));
  const source = toFacelets(cube);
  const text = [...source];
  for (let index = 0; index < 54; index++) text[stickerLookup.get(stickerKey(transform(stickerPositions[index]), transform(stickerNormals[index])))!] = faces[faceMap[faces.indexOf(source[index])]];
  return { cube: fromFacelets(text.join('')), faceMap };
}
