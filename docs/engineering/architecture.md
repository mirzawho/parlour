# Engineering architecture

This document describes the repository as it is today. It is intentionally short: the contracts in
`packages/engine/src/types.ts` and the tests are the authority when prose and code disagree.

## Repository shape

```
parlour/
  packages/
    engine/        pure, deterministic, transport-agnostic core
    tricks/        shared trick-taking primitives
    game-*/        23 game packs: rules + state + config + bots + catalog + sim gates
  apps/
    web/           Next.js static export: shelf, rooms, tables, PWA
    desktop/       Tauri shell around apps/web/out
  docs/
    engineering/   this document
    game-design/   approved game design documents
  .agents/         profiles, skills, protocols for agent sessions
```

pnpm workspaces cover `packages/*` and `apps/*`. The web app depends on every game pack through
`workspace:*`.

## Engine contract

The core promise is:

```
state = replay(seed, eventLog)
```

- `packages/engine/src/types.ts` defines `GameDef`, `Move`, `Flow`, `GameSession`, `ConfigSchema`,
  `BotPolicy`, `FxEvent`, veil types, and the shelf catalog types.
- `packages/engine/src/runtime.ts` implements `createSession`, `sessionApply`, `sessionInject`,
  `replaySession`, `verifyLog`, and `stateHash`.
- `packages/engine/src/rng.ts` wraps `pure-rand`. Randomness is seeded, and each event gets a
  stream forked from `(seed, seq)` so replay never threads mutable RNG state.
- `packages/engine/src/veil.ts` implements the optional veiled-deck protocol: hands are dealt as
  opaque handles backed by an SRA commutative cipher, with public opens, self opens, threshold
  recovery, and match-end audit.
- `packages/engine/src/sim/scale.ts` chooses quick or full sample sizes and real-time budgets from
  environment flags. It lives under `src/sim/`, the one place host environment reads are allowed.

A game package supplies a `GameDef` and inherits replay, reconnect, bots, rooms, matching, audio
hooks, and the rules modal. A move is a pure reducer: `validate` returns `true` or a `RuleError`,
and `apply` returns a new state and emits fx. The UI animates from those fx events; it never diffs
state to guess what moved.

`playerView(state, seat)` is the privacy boundary. Veiled rooms additionally never put readable
faces for another seat into the state a client receives.

## Determinism and purity

ESLint (`eslint.config.mjs`) bans, in `packages/engine/src/**` and `packages/*/src/**` production
files:

- `Math.random`, `crypto.getRandomValues`, `performance.now`,
- `Date.now`, `new Date`, and `Date.now` used as a value,
- DOM, browser storage, `fetch`, `WebSocket`, and React/Next imports,
- Node builtins.

Tests, `src/cli/**`, and `src/sim/**` are exempt. Some packs add stricter local rules (for example
`game-blitz` bans `process`, `global`, and `globalThis` in rules code). Wall-clock facts enter a
game only through `ApplyMeta` and are replayed from the event log.

`stateHash` is a 32-bit FNV-1a checksum for detecting drift between honest peers. It is not a
tamper proof; `verifyLog` re-checks legality and is what peers use on packets from another player.

## App layers

| Layer         | Location                                          | Responsibility                                                                   |
| ------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Shelf         | `apps/web/src/lib/games/shelf.ts`                 | Pickers, modes, rule sheets, generated settings; `GameId` is the saved-match id. |
| Room registry | `apps/web/src/lib/rooms/gameRegistry.ts`          | Defs, config resolution, seat ranges, veil hooks, bot turns, recyclable stock.   |
| Table packs   | `apps/web/src/lib/games/tablePacks/*.tsx`         | One `defineTablePack` per game: solo deal, driver, screen, report, room render.  |
| Table shell   | `apps/web/src/components/table/GameTablePage.tsx` | fx scheduling, arrivals, dealing, podium, shared table chrome.                   |
| Solo          | `apps/web/src/lib/solo/*Transport.ts`             | Local authority and bots for offline play.                                       |
| Multiplayer   | `apps/web/src/lib/multiplayer/`                   | Nostr signaling, WebRTC mesh, host authority, rejoin, veil ceremony.             |
| Routes        | `apps/web/src/app/**`                             | Static routes; room table routes are total records keyed by game id.             |
| PWA           | `apps/web/scripts/generate-pwa.mjs`               | Post-build service worker and precache manifest.                                 |

The room registry, seat ranges, and table routes are total `Record`s over `MultiplayerGameId`.
Omitting a game is a compile error, not a silent fallback to Blitz. Multiplayer rides encrypted
WebRTC data channels; signaling uses public Nostr relays and a bundled TURN relay that can be
replaced at build time with `NEXT_PUBLIC_PARLOUR_TURN_*`.

The web build is a static export (`output: 'export'`). The Tauri shell loads the same `out/`
directory. Playwright runs against that export, not `next dev`, because the export is what ships.

## Tests and CI

| Suite       | Command                                                                    | Covers                                                   |
| ----------- | -------------------------------------------------------------------------- | -------------------------------------------------------- |
| Engine      | `pnpm --filter @parlour/engine test`                                       | runtime, replay, RNG, veil, bots, match, undo, pacing    |
| Game packs  | `pnpm --filter @parlour/game-<id> test`                                    | rules, privacy, replay, fuzz, quick balance gates        |
| Web unit    | `pnpm --filter @parlour/web test`                                          | stores, views, components, solo transports               |
| Duel        | `pnpm --filter @parlour/web exec vitest run --project duel`                | two-client rooms, reconnect, host migration, real timers |
| Browser e2e | `pnpm --filter @parlour/web test:e2e`                                      | export boot, PWA, language, setup, table, accessibility  |
| Friend room | `PARLOUR_MULTIPLAYER_E2E=1 ... --project=chromium e2e/multiplayer.spec.ts` | create, join, deal, play, host death, walkover           |
| Desktop     | `pnpm --filter @parlour/desktop type-check`                                | Tauri shell compiles                                     |

`.github/workflows/ci.yml` runs four jobs on PRs and `main`: **Web and engine gates** (format, lint,
type-check, packages, web, build), **Browser gate** (build plus Playwright), **Friend room**
(chromium multiplayer suite), and **Desktop shell gate** (cargo check). Node 26 on ubuntu-latest.

`.github/workflows/balance.yml` is manual (`workflow_dispatch`): a full-sample simulation over
`packages/game-*` with `PARLOUR_FULL_SIM=1`, and a real-time duel soak with `PARLOUR_SLOW_LANES=1`.
Both are deliberately outside the PR lane.

This repository is a fork; Actions are enabled and the three workflows are registered. Branch
`main` is protected by the `main` ruleset: a pull request is required, force pushes and deletion are
blocked, and the four CI jobs above are required on an up-to-date branch. If `gh pr checks` reports
nothing on a PR, do not merge: the workflow did not start.

## Agent layer

`AGENTS.md` is the entry point. `.agents/profiles/` holds the four roles, `.agents/skills/` the six
skills (auto-discovered by OpenCode), and `.agents/protocols/` the workflow, handoff,
communication, and security rules. GitHub Issues and PRs hold volatile task state; this document
and the GDDs hold durable decisions.

The agent layer is documentation and instruction only. It adds no runtime service, scheduler,
database, queue, dashboard, MCP server, or task tracker.

## Current source versus older documentation

These are real inconsistencies in the repository today. Source behaviour is authoritative; the
notes are here so a session does not "fix" code to match stale prose.

| Claim                                                            | Current code                                                                                                                            |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| README: "Nineteen card games"                                    | 23 packs are on the shelf. Durak, Palace, Pinochle, TriPeaks are missing from the README table.                                         |
| README: "All fourteen multiplayer packs are covered"             | `MULTIPLAYER_GAME_IDS` has 17 entries.                                                                                                  |
| README run instructions include `pnpm -r test`                   | The root `test` script is itself `pnpm -r test`; CI filters `./packages/**` and runs web separately to avoid recursion and load flakes. |
| `playwright.config.ts` names `.github/workflows/multiplayer.yml` | There is no such file; the friend-room suite is the `multiplayer` job in `ci.yml`.                                                      |
| Source comments cite `BUILD-SPEC.md §…`                          | `BUILD-SPEC.md` is gitignored and not in the repository. The contract is `types.ts` plus tests.                                         |
| `game-ratscrew/src/cli/sim.ts` header suggests `pnpm sim`        | The root `pnpm sim` alias runs Blitz. Use the filtered command for Ratscrew.                                                            |

When changing any of these, update the prose in the same PR rather than leaving a new
contradiction.
