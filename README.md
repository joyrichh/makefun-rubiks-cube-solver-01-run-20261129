# Sixfold — 30/30 solved, 18.03 moves, 762,537 score; deterministic Rubik's Cube solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/joyrichh/makefun-rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/joyrichh/makefun-rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

An independently written Kociemba two-phase solver for the [29 November 2026 competition](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129). Node built-ins only: no packages, network, native executable, or runtime table-generation search.

## Measured results

The exact kit generator, including its canonical neighbour restriction and xoshiro128** streams, supplies 30 independently drawn 16–18-move scrambles. Each batch starts a fresh Node process, loads the shipped tables, solves ten cubes through the file interface, and repeats in another fresh process. Every answer is independently replayed with the kit’s cube model.

| Metric | Result |
| --- | --- |
| Solved and independently verified | **30/30 (100%)**, no fallback |
| Solution lengths, half-turn metric | **16: 3, 17: 4, 18: 15, 19: 5, 20: 3** |
| Mean / maximum length | **18.03 / 20** |
| At most 18 moves | **22/30** |
| Ten instances, including cold startup | **22.19–28.80 seconds** across six executions |
| Repeated outputs | **30/30 byte-identical** |
| Local aggregate score using published formula | **762,537 / 1,000,000** |
| House two-phase 1.0.0, same 30 cubes | **585,390**, mean **21.77** moves |
| Public practice set, actual kit checker | **10/10**, score **750,346** vs house **564,967** |
| Practice set, permission-restricted fresh runs | **28.90 / 28.84 seconds**, peak **142.4 MiB RSS** |
| Layer fallback verification | **1,000/1,000**, observed maximum **119** moves |

Measurements were first taken on this build machine’s **Node 24.22.1**, then re-run under the pinned Node v22.23.4 with identical results (30/30 solved, mean 18.03, score 762,537, deterministic). Source uses Node 22-compatible built-ins and erasable TypeScript. Docker is not available here, so the official container grade has not been run. Times are measured by the external test harness, never read by the solver. `test/results.json` and `test/baseline-results.json` contain the reproducible seed label and per-cube measurements. These are local results, not a prediction of the sealed final set or a claim of optimality.

An initial verification attempt recorded a **30.72-second** repeat and failed the local timing target; the complete rerun reported above passed all six executions.

The 20-move maximum is verified for the measured corpus, not promised for every possible input: if the fixed two-phase budget yields no answer, the guaranteed layer fallback can return up to **162 moves**. Both paths always emit legal move strings within the 1,024-byte answer limit. The fallback’s bound is established exhaustively when its policies are built.

## Run

Use Node **22.18+**, with native TypeScript stripping. No install or build step is needed to solve: the generated pruning and fallback data already live in `tables/`.

```sh
node /bot/main.ts
```

The competition entry reads `/input/<id>/cube.txt`, sorts instance IDs, and creates `/output/<id>/solution.txt`. Input strings use Kociemba’s `URFDLB` face order. No environment variables configure the competition solver.

For a local path-mapped run without changing the entrypoint:

```sh
node test/run.ts /path/to/input /path/to/output
```

This test-only wrapper also prints peak RSS. It does not affect solution files.

## Verify and rebuild

Point the test scripts at an unpacked, unchanged competition kit:

```sh
KIT=../kit/rubiks-cube-solver-01-run-20261129-kit
node test/unit.ts "$KIT"
node test/verify.ts "$KIT" 30
node test/baseline.ts "$KIT"
node test/practice.ts "$KIT"
node test/audit.ts
```

`test/verify.ts` runs each batch twice, checks every output byte, replays every solution, enforces the measured 20-move ceiling and 30-second ten-cube target, and writes the distribution. An optional fourth argument changes the seed label. `test/baseline.ts` runs the kit’s unchanged house solver on exactly that recorded corpus. The kit is used only by tests, never by the deployed program. `test/practice.ts` checks the public practice set with the actual sealed checker and uses Node’s filesystem permission model to restrict the solver subprocess to the entry, input, and output directories.

```sh
node scripts/build-tables.ts
node scripts/build-layers.ts
```

Both build scripts are deterministic and require only built-in modules. They replace `tables/pruning.br` (**456,171 bytes**) and `tables/layers.br` (**205,036 bytes**). All expensive breadth-first pruning and policy searches happen here, before deployment. Runtime only constructs the small coordinate transitions, decodes the shipped compressed data, and searches the supplied cube.

## Algorithm

- Geometry-derived face turns and facelet parsing use corner permutation/orientation and edge permutation/orientation, with reachability validation.
- Phase 1 IDA* targets the `U,D,R2,F2,L2,B2` subgroup, bounded by twist/slice, flip/slice, and twist/flip pattern databases. Additional bounds track the other two axes.
- Phase 2 IDA* uses corner/middle-edge and outer-edge/middle-edge databases, plus corner/edge-layer and edge/corner-layer databases with permutation parity. Inverse-state bounds strengthen pruning.
- Three axes, forward/inverse views, and deterministic one- and two-move premoves diversify the phase boundary. Duplicate phase-1 premove coordinates are skipped, and commuting moves are canonicalized. Shorter candidates replace the incumbent; 15 moves is the initial search’s early-success target.
- Every instance’s initial search receives at most **28,000,000 visited search nodes**, with fixed per-view slices. The stopping rule never reads a clock, random source, environment setting, or other external state.
- Diagonal cube symmetries reduce stored pattern databases to orbit representatives; four-bit distances and Brotli compression keep the repository below the rules’ **1 MiB** cap. At load time they expand into direct typed-array lookups.
- If search finds no candidate within 20 moves, exhaustive policies solve the D cross, D corners, middle edges, and last layer. These cover every legal projected state; their stage bounds are **8 + 24 + 64 + 66 = 162** moves before cancellation. No fallback search or timeout is needed.

Adaptive deep search revisits a missing or longer-than-18-move solution for at most **four instances per run**, in sorted-name order. Each retry gets **40,000,000 nodes** and **10× per-view slices**, starts one move below the incumbent (or at 20 if none), and stops at a solution of at most 18 moves. Only a shorter answer replaces the incumbent; the layer fallback is unchanged.

Runtime source in `main.ts` and `solver/` contains no clock, network, subprocess, randomness, or environment reads. It reads only shipped data and cube inputs and writes only answer files. Test-only code may measure elapsed time and load the external kit.

## License and status

MIT, Copyright (c) 2026 joyrichh. Source and data generators are authored for this entry; no reference implementation is vendored. The kit’s MIT-licensed implementation remains external and is invoked only for verification and baseline comparisons. No repository has been published and no entry has been submitted from this session.

The local kit CLI intake check passed on 2026-12-01 with the fresh kit (`ok True`, 0 failed). The verification suite was re-run under the pinned Node v22.23.4 with identical results. The official container grade (`grade-local --driver docker`) has not been run because Docker is not available on this VM.
