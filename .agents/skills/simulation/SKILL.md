---
name: simulation
description: Use when a change touches bots, difficulty, balance, pacing, or game length, or when an Issue asks for simulation evidence. Covers quick versus full samples, per-game commands, metrics, and reproducibility.
---

# Simulation

## When to use

- A bot policy, persona, tier, or difficulty change.
- A rules change that can move win rates, match length, or stall rate.
- An Issue asks for balance or playtest analysis.
- A new game ships bots.

Not a substitute for playtesting or design judgement.

## Inputs

- The game package and the bot policies it uses.
- The gate file `packages/game-<id>/src/sim/gates.ts` (or `src/gates.test.ts`).
- A seed and sample size you will record.
- The thresholds the gate asserts, read from source.

## Quick versus full sample

| Mode  | Trigger              | What it asserts                                                                       |
| ----- | -------------------- | ------------------------------------------------------------------------------------- |
| Quick | default `vitest run` | deterministic reports, no stalls, persona coverage, negative gates; bands are skipped |
| Full  | `PARLOUR_FULL_SIM=1` | the win-rate bands at a sample size where they mean something                         |

Quick is exact and cheap enough for every PR. Full is a statistical claim and runs in the manual
`Balance and soak gates` workflow, never in the blocking CI lane. A skipped band reports itself as
skipped; never describe a quick run as a full-sample result.

The scale helpers live in `packages/engine/src/sim/scale.ts`: `simGames(quick, full)`,
`isFullSim()`, `isSlowLane()`.

## Steps

1. **Read the gate.** Open the package's `sim/gates.ts`. Note the thresholds, the seeds, the seat
   rotation, and what counts as a stall.
2. **Run the package tests first.** They exercise the quick gates and the deterministic checks.
3. **Run the CLI for a real sample.** The CLI prints the gate report and exits non-zero on failure.

   ```sh
   # Games with a sim CLI (package.json script "sim"):
   # blitz, cribbage, euchre, gin, hearts, ohhell, pinochle,
   # president, ratscrew, scopa, spades, spite
   pnpm --filter @parlour/game-<id> sim -- --games 2000 --seed 20260823

   # Blitz also has the root alias:
   pnpm sim -- --games 10000
   ```

   Packages without a CLI (`durak`, `eights`, `poker`, `wildpile`, solitaires) still have
   `src/sim/gates.test.ts`; run the package tests with `PARLOUR_FULL_SIM=1` for the full sample.

4. **Run the full statistical gate when the claim is about balance.**

   ```sh
   PARLOUR_FULL_SIM=1 pnpm -r --filter './packages/game-*' test
   ```

   Or dispatch the workflow with a sample override:

   ```sh
   gh workflow run balance.yml -f games=10000
   gh run list --workflow balance.yml --limit 5
   ```

5. **Read the report.** Check:
   - head-to-head win rate for the strongest versus weakest tier (seats alternate),
   - each persona's win rate against its band,
   - stall count and rate,
   - match length or round count where reported,
   - the base seed and games per phase.
6. **Check seat bias.** Compare seats or seat groups. A stable bias can be legitimate (dealer
   advantage); a large unexplained one is a finding.
7. **Reproduce before reporting.** Rerun with the same package, games, seed, and env flag. Identical
   numbers mean the result is deterministic and worth acting on.
8. **Record the evidence.** Put the command, seed, sample size, thresholds, observed values, and
   commit SHA in the Issue or PR.

## Limits

- Statistical results describe bots playing bots, not player enjoyment.
- Small samples are noisy; do not tune a rule against a 20-game run.
- Do not change a threshold to make a gate pass. A moved threshold is a design decision for the
  owner.
- Do not `tolerateStalls` to hide a stalled game; investigate the flow first.
- Do not present the quick lane's skipped bands as passing evidence.
- Do not add a new simulation framework; extend the package's existing gates and CLI.

## Output

- A table: metric, threshold, observed, verdict.
- The exact command, seed, games, and env flags.
- A short interpretation: is the change real, is it in the intended direction, what remains
  unknown.
- Any stalled seed, with the package and move sequence that wedged.

## Verification

- A rerun with the same inputs produces identical numbers.
- The claim matches the sample size that was actually run.
- Every quoted threshold comes from the package's gate source, not memory.
- The commit under test is named, so the result can be tied to a review.
