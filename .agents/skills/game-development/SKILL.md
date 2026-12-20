---
name: game-development
description: Use when implementing or changing a Parlour game package — rules, state, moves, flow, config, how-to-play, bots, veil support, catalog, or wiring a game into the web app. Parlour-specific; read the engine contract before writing code.
---

# Game development

## When to use

The Issue changes a game's behaviour, adds a game, adds a mode or rule toggle, changes a bot, or
wires an existing pack into solo or friend rooms. For pure UI polish, the web app and testing
skills are enough.

## Inputs

- The Issue, acceptance criteria, and approved design or GDD.
- The target package under `packages/game-<id>/`.
- `packages/engine/src/types.ts` — the public contract.
- `docs/engineering/architecture.md` — boundaries and tests.

## Reference packs

| Pack            | Read it for                                                       |
| --------------- | ----------------------------------------------------------------- |
| `game-blitz`    | Smallest complete multiplayer pack: moves, flow, veil, bots, sim. |
| `game-spades`   | Teams and trick flow.                                             |
| `game-poker`    | Betting, private hole cards, public board opens.                  |
| `game-klondike` | Solitaire: no room support, daily deal, replay.                   |
| `game-tripeaks` | Small solo pack with a compact rules module.                      |

Read the closest reference completely before designing a new one.

## Steps

### 1. Locate current behaviour

```sh
ls packages/game-<id>/src
sed -n '1,120p' packages/game-<id>/src/index.ts
```

Read `rules.ts`, `state.ts`, `config.ts`, `howto.ts`, `catalog.ts`, `bots/`, `src/sim/gates.ts`,
and the tests beside them. Do not guess at the contract from the README.

### 2. Choose the layer

| Change                                        | Where it belongs                            |
| --------------------------------------------- | ------------------------------------------- |
| A rule, move, score, mode, or bot of one game | that game package                           |
| Shared trick-taking helpers                   | `packages/tricks`                           |
| A public contract, runtime, replay, or veil   | `packages/engine` — owner approval required |
| Shelf, room, table, or settings presentation  | `apps/web`                                  |

Prefer the package. Touch the engine only when the existing contract cannot express the rule. If
it cannot, explain why in the Issue and get approval before changing `packages/engine/src/types.ts`
or engine behaviour.

### 3. Implement the pack

A pack normally contains: `index.ts` (exports), `state.ts`, `rules.ts`, `config.ts`, `howto.ts`,
`catalog.ts`, `bots/`, and tests. The `GameDef<S, C>` fields and what they owe:

| Field          | Contract                                                                            |
| -------------- | ----------------------------------------------------------------------------------- |
| `id`           | Stable game id; saved matches and rooms key on it.                                  |
| `configSchema` | `defineConfig(fields, presets)`; the settings UI is generated from it.              |
| `howToPlay`    | Player-facing rules rendered verbatim; keep it accurate.                            |
| `setup`        | Pure; deal from `ctx.rng` or `dealOrder(ctx, deck)` when veiled.                    |
| `moves`        | `validate` returns `true` or `RuleError`; `apply` returns new state, never mutates. |
| `flow`         | Pure `start`, `legalMoves`, `advance`; optional `legalMovesFor` and `canInject`.    |
| `playerView`   | Redacts every other seat's private cards; never returns table secrets.              |
| `end`          | `MatchResult` or `null`. Rankings drive the podium.                                 |
| `bots`         | `BotPolicy` array; each chooses from the legal moves with the supplied rng.         |
| `veil`         | Opt-in hidden-hand support; absent means the game is open-information only.         |

Rules for move and flow code:

- Use `ctx.rng` for randomness. Never call `Math.random`, `Date.now`, `new Date`, `crypto`, or read
  the clock. Authority time arrives as `ctx.event.atMs`.
- Emit animation hints through `ctx.fx.emit(...)` using canonical `Fx` kinds where they fit. The
  UI replaying fx is what animates the table.
- For forced actions, return `autoMoves` from `flow.advance`; do not make the player click a
  formality.
- Validate against the acting seat from `phase.actors`/`isActingSeat`, not a hard-coded seat.
- Keep state JSON-serialisable: plain objects, arrays, strings, numbers, booleans, null. No class
  instances, Dates, Maps, or functions.
- Handle redeals and emptied decks explicitly; never return `undefined` state.

### 4. Add config and help

- Declare every knob in `configSchema`; add presets only for named ways people actually play.
- Write `howToPlay` as the final player-facing explanation of the changed rules.
- Put the shelf words in `catalog.ts` (`defineGameCatalog`) so pickers stay generated.

### 5. Register in the web app

Shelf (every playable game):

- `apps/web/package.json` — add `"@parlour/game-<id>": "workspace:*"`.
- `apps/web/src/lib/games/shelf.ts` — import the catalog, extend `GameId`, add it to `SHELF`.
- `apps/web/src/lib/games/tablePacks/<id>.tsx` — `defineTablePack(...)`.
- `apps/web/src/app/<segment>/table/page.tsx` — render `GameTablePage` with the pack.
- `apps/web/src/app/<id>/page.tsx` — the setup screen, plus its entry in
  `apps/web/src/lib/menu/paths.ts` and `apps/web/src/lib/menu/views.ts` (SPA transitions and
  prefetch).
- Solo wiring: `apps/web/src/lib/solo/<Game>Transport.ts`,
  `apps/web/src/lib/<id>/{view,modes}.ts`, `apps/web/src/stores/<id>Setup.ts`,
  `apps/web/src/components/table/<id>/<Game>TableScreen.tsx`.
- Optional translations: `apps/web/src/lib/i18n/gameContent/<locale>/<id>.ts` plus its index.
- `apps/web/next.config.ts` — add to `transpilePackages` only if the build needs it.

Friend rooms (multiplayer packs only):

- `apps/web/src/lib/rooms/gameIds.ts` — extend `MultiplayerGameId` and `MULTIPLAYER_GAME_IDS`.
- `apps/web/src/lib/rooms/seatRange.ts` — add the seat range.
- `apps/web/src/lib/rooms/gameRegistry.ts` — add the pack to `ROOM_GAMES` (`definePack`).
- `apps/web/src/lib/rooms/tableRoute.ts` — add the table route.
- `apps/web/src/lib/rooms/createScreens.tsx` — add the create-lobby copy and config resolution.
- Implement `privateHandles`, `spentStock`, `recyclableStock`, `publicOpenPending`,
  `selfOpenPending`, or `redealMove` only when the game needs them. The registry fields document
  each case.

The id lists are compile-enforced `Record`s. Omitting a registration is a build error by design;
do not replace one with a fallback.

### 6. Test and verify

Write tests beside the code. For a rule, assert the rejection and the accepted path. For a new
pack, cover setup, a full round, replay determinism, privacy (`playerView`), and a bot game.

```sh
pnpm --filter @parlour/game-<id> test
pnpm --filter @parlour/game-<id> type-check
pnpm --filter @parlour/web test
pnpm lint
pnpm --filter @parlour/web build
```

Add a simulation only when bots or balance changed (`pnpm --filter @parlour/game-<id> sim`).
A new multiplayer pack also needs the duel or friend-room lane if it touches the room runtime.

## Limits

- Do not change another game, shared UI, or engine code to make your pack easier.
- Do not rename a shipped `GameId` or `MultiplayerGameId`; saved history depends on it.
- Do not add a dependency when the engine, `packages/tricks`, or the standard library suffices.
- Do not rely on ambient wall-clock time, DOM, storage, or network inside a pack.
- Do not edit generated output (`apps/web/out`, `.next`, `dist`).
- Do not add a bespoke animation system; emit fx and let the table shell animate.

## Output

- The changed pack, tests, and any app registration.
- Updated `howToPlay` and catalog text.
- A PR whose validation names the commands that actually ran.

## Verification

- The package's tests and type-check pass.
- `pnpm lint` reports no determinism violation.
- A replay of the same seed and log reaches identical state (the pack's replay test).
- `playerView` reveals nothing another seat holds privately.
- The game appears on the shelf and its table route loads when the app is built.
- Bot and balance claims cite a reproducible simulation command and seed.
