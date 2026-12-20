---
name: testing
description: Use when choosing, writing, or running tests for a Parlour change. Maps a changed area to the smallest sufficient suite, keeps the TDD loop honest, and matches the CI gate before a PR.
---

# Testing

## When to use

Every code change. Use it to pick the smallest suite that can fail for the reason you care about,
to write an acceptance test first, and to report results that CI can reproduce.

## Inputs

- The Issue's acceptance criteria.
- The changed files and their neighbours.
- The commands table in `AGENTS.md`.

## Test map

| Change touches                                   | Minimum local evidence                                      |
| ------------------------------------------------ | ----------------------------------------------------------- |
| `packages/engine` runtime, rng, replay, veil     | `pnpm --filter @parlour/engine test`                        |
| One game's rules, state, flow, config            | `pnpm --filter @parlour/game-<id> test`                     |
| Bots, tiers, personas, balance                   | that package's tests plus a simulation run                  |
| `apps/web` stores, views, components             | `pnpm --filter @parlour/web test`                           |
| Multiplayer room, authority, veil, reconnect     | `pnpm --filter @parlour/web exec vitest run --project duel` |
| Static export, routing, PWA, real browser input  | build, then `pnpm --filter @parlour/web test:e2e`           |
| Friend-room create/join/deal/play/host migration | the friend-room Playwright suite, after a build             |
| Docs, agent files, templates                     | `pnpm format:check`; `pnpm lint` if TypeScript changed      |

When a change spans layers, run each affected suite, not just the first.

## Steps

1. **Derive tests from the acceptance criteria.** Write one test per observable criterion. If a
   criterion cannot be tested, say why and name the manual check.
2. **Reproduce first where practical.** For a bug, add a test that fails on the current code, then
   fix it. For a new rule, write the acceptance test before the rule when the interface is clear.
3. **Choose the level.** Unit test for pure rules and state; component test for views and stores;
   duel for two-client room behaviour; Playwright only for what jsdom cannot see (export boot, PWA,
   service worker, real input, WebRTC).
4. **Run the narrow suite while iterating**, then the package or app suite before the PR.
5. **Match CI before claiming green.** CI runs format, lint, type-check, packages, web, build, and
   the browser and friend-room gates. Run what your change can break; the PR runs the rest.
6. **Record the command and result.** "Tests pass" is not evidence. Write the command and the
   actual result in the PR.

## Commands

```sh
# Fast local signals
pnpm format:check
pnpm lint
pnpm --filter @parlour/engine test
pnpm --filter @parlour/game-<id> test
pnpm --filter @parlour/web test
pnpm --filter @parlour/web exec vitest run --project duel

# Package gate as CI runs it (avoids the root test script re-entering itself)
pnpm -r --no-bail --filter './packages/**' test

# Build and browser gates
pnpm --filter @parlour/web build
pnpm --filter @parlour/web test:e2e
pnpm --filter @parlour/web test:e2e:install   # once, for chromium and webkit

# Friend-room suite (after the build, chromium only)
PARLOUR_MULTIPLAYER_E2E=1 pnpm --filter @parlour/web exec playwright test \
  --config playwright.config.ts --project=chromium e2e/multiplayer.spec.ts

# Full-sample statistical gates
PARLOUR_FULL_SIM=1 pnpm -r --filter './packages/game-*' test

# Real-time duel soak
PARLOUR_SLOW_LANES=1 pnpm --filter @parlour/web exec vitest run --project duel
```

## What good tests look like here

- Assert player-visible behaviour: the move is rejected with a code, the state changed, the fx
  event was emitted, the other seat cannot see the card.
- For replay, assert that the same seed and log produce the same state, not just that replay runs.
- For rooms, assert convergence or recovery, not that a callback fired.
- Keep fixtures small and named; use seeds, not sleeps.
- Add a failing test before fixing a bug; a test that never failed has not been shown to catch it.

## Limits

- Do not modify production code to make a test pass when the production behaviour is wrong.
- Do not lower thresholds, delete assertions, or add `.skip` to obtain green.
- Do not run the full e2e or soak lanes for a docs-only change.
- Do not present a quick-sample simulation as a full-sample result.
- Do not retry a flaky test indefinitely. Retry once, capture the failure, and report it as a
  finding or a blocker.
- On a many-core host the web project runs six jsdom workers and can hit its 5s test timeout under
  load. Rerun the failing file alone before calling it a regression; CI runs one worker.
- `pnpm --filter @parlour/web build` rewrites `apps/web/next-env.d.ts` between dev and build
  variants. If it appears in `git status` after a build and the task did not change it, restore it.

## Output

- Tests committed with the change.
- A validation table: command, scope, result.
- Any test not run, with the reason.
- A note on coverage gaps that matter to the acceptance criteria.

## Verification

- The new test fails for the right reason before the fix (when a bug or new rule).
- The targeted suite passes on the final head commit.
- The same commands appear in CI or are reproduced locally.
- No existing test was weakened, skipped, or deleted without an approved reason.
