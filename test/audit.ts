import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files: { path: string; bytes: number; countedBytes: number }[] = [];
function visit(relative: string) {
  const absolute = join(root, relative);
  for (const name of readdirSync(absolute).sort()) {
    if (name === '.git' || name === '.work') continue;
    const path = relative ? `${relative}/${name}` : name;
    const details = lstatSync(join(root, path));
    assert(!details.isSymbolicLink(), `Unexpected link: ${path}`);
    if (details.isDirectory()) visit(path);
    else {
      assert(details.isFile());
      files.push({ path, bytes: details.size, countedBytes: details.size + Buffer.byteLength(path) });
    }
  }
}
visit('');
const snapshotBytes = files.reduce((sum, file) => sum + file.countedBytes, 0);
assert(snapshotBytes <= 1_048_576, `Repository exceeds 1 MiB: ${snapshotBytes}`);
assert.equal(readFileSync(join(root, 'prompt.txt'), 'utf8'), 'garap bounty ini sampai jadi yang terbaik\n');
assert.equal(readFileSync(join(root, '.makefun/owner.json'), 'utf8').trim(), '{"wallet":"3jcYvH5x8TXgGK4W4Qpx7FHrjYJJAEUn7uCw775hWMmx"}');
const license = readFileSync(join(root, 'LICENSE'), 'utf8');
assert(license.startsWith('SPDX-License-Identifier: MIT\n'));
assert(license.includes('Copyright (c) 2026 joyrichh'));
for (const file of files) console.log(`${String(file.bytes).padStart(8)}  ${file.path}`);
console.log(JSON.stringify({ files: files.length, fileBytes: files.reduce((sum, file) => sum + file.bytes, 0), pathInclusiveSnapshotBytes: snapshotBytes, maximumBytes: 1_048_576, checks: 'passed' }));
