# Game design documents

`docs/game-design/` holds approved design intent: why a game works the way it does, in enough
detail that an engineer and a reviewer can implement and check it.

## When a GDD is required

- A new game.
- A fundamental change to rules, scoring, modes, or the shape of a match.
- A balance change whose target needs a written rationale.

A small rule tweak does not need a file. Record the design in the Issue and link it from the PR.
When in doubt, prefer the Issue comment: a short accurate note beats a long stale document.

## One file per game

Name the file after the shelf id: `docs/game-design/blitz.md`, `docs/game-design/spades.md`. Update
it in place. Do not create a document per task or per version.

Start with a status block:

```markdown
Status: Draft | Approved
Owner decision: #42 (link, when approval was required)
Last updated: YYYY-MM-DD
```

Only approved behaviour belongs in the rules sections. Open questions stay in their own section
until the owner decides.

## Relationship to the code

The pack remains the source of truth for exact rule values and player-facing words:

- `packages/game-<id>/src/rules.ts` — implemented rules and moves.
- `packages/game-<id>/src/config.ts` — toggles, defaults, and presets.
- `packages/game-<id>/src/howto.ts` — player-facing rules text.
- `packages/game-<id>/src/catalog.ts` — shelf pitch and modes.

The GDD explains intent and trade-offs. Do not copy the whole `howToPlay` text into it, and do not
let the GDD and the pack disagree. If the code is ahead of the document, update the document in the
same PR.

## Template

```markdown
# <Game> — game design

Status: Draft
Owner decision: none yet
Last updated: YYYY-MM-DD

## Goal

What this game or change is for, in two or three sentences.

## Player Experience

What a player should feel, notice, and decide. Name the tension and the pacing.

## Game Rules

Setup, turn order, legal actions, resolution, and the exact values that matter.

## Game Flow

The phases of a round and a match: deal, play, score, redeal, end.

## Game Mechanics

The small number of systems that make the game work, and how they interact.

## Win and Lose Conditions

How a round and a match end, including ties and abandoned seats.

## Scoring

What is counted, when, and how the result becomes rankings.

## Edge Cases

Empty deck, last card, tied score, disconnected player, bot-only table, minimum and maximum seats,
redeal, and any rule that changes at a boundary.

## Bot Behaviour

What bots evaluate, how difficulty tiers differ, and what should remain unpredictable. Do not
specify code.

## Balance Criteria

Measurable targets (win-rate band, stall rate, match length) with the simulation command and seed.
Qualitative targets (clarity, tension, fairness) stated separately.

## Acceptance Criteria

- [ ] Observable, testable statement.
- [ ] Another observable, testable statement.

## Open Decisions

Questions that need the owner. Each with options and a recommendation.
```

## Balance evidence

Simulation supports a balance claim; it does not establish fun. Record:

- command, package, games, seed, and whether `PARLOUR_FULL_SIM=1` was set,
- thresholds and observed values,
- what the numbers cannot tell you.

See `.agents/skills/simulation/SKILL.md`. Never tune a threshold to make a gate pass; changing the
target is a design decision for the owner.

## Review

The evaluator checks that the implementation matches the approved GDD and that the GDD was updated
when the implementation changed the design. A disagreement between the GDD and the pack is a
finding, not a style note.
