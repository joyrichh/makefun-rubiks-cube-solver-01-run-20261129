import { writeFileSync } from 'node:fs';
import { solveDirectory } from '../main.ts';

solveDirectory(process.argv[2], process.argv[3]);
const metrics = JSON.stringify({ maxRssKiB: process.resourceUsage().maxRSS }) + '\n';
if (process.argv[4]) writeFileSync(process.argv[4], metrics);
else process.stdout.write(metrics);
