---
name: game-design
description: Use when a task changes game rules, mechanics, flow, scoring, modes, difficulty, bot behaviour, or player experience. Covers reading the current pack, writing a testable design, and recording approval.
---

# Game design

## When to use

An Issue asks for a rule change, a new mode or preset, a balance change, a bot personality change,
a new game, or a change to how play feels. Small presentation-only work does not need this skill.

## Inputs

- The owner's Issue and any decision recorded there.
- The current pack: `packages/game-<id>/src/{rules,state,config,howto,catalog}.ts`.
- Existing GDDs in `docs/game-design/`.
- Simulation reports, with their command, seed, and sample size.

## Steps

1. **State the goal and the experience.** One short paragraph: what should the player feel or
   decide differently after this change?
2. **Establish current behaviour.** Read the pack's rules and config. Quote what the code actually
   does today. If the README, a comment, or an old GDD disagrees with the code, say so and treat
   the code as current behaviour.
3. **Describe the change as rules.** Cover setup, turn order, legal actions, resolution, scoring,
   and the end condition. Name every new state field or move the rules imply.
4. **Work the edge cases.** Empty hand, last card, tied score, disconnected seat, bot-only table,
   maximum and minimum seat counts, redeal, and wasted stock.
5. **Define modes and presets.** Which `configSchema` keys exist, their defaults, and which preset
   enables them. Keep named modes meaningful; do not add a toggle for a single fixed rule.
6. **Design bot behaviour.** What a bot considers, how tiers differ, and why the change should not
   make one tier unbeatable. Do not specify implementation code.
7. **Set balance criteria.** Quantitative where simulation can measure it (win-rate band, stall
   rate, match length), qualitative where it cannot (tension, clarity, fairness). Simulation is
   evidence about bots, not proof that the game is enjoyable.
8. **Write acceptance criteria.** Observable statements a test or a reviewer can check:
   "A player who knocks on 28 with no live opponent receives `knock.no-rival` and the turn passes."
9. **Record the decision.** Small change: a design comment on the Issue. New game or fundamental
   change: `docs/game-design/<game-id>.md` using `docs/game-design/README.md`. Mark decisions that
   need owner approval and do not proceed without them.

## Limits

- Do not modify production code as the designer.
- Do not change approved rules, modes, or balance without an explicit owner decision.
- Do not add a game, mode, or mechanic only to test the agent workflow.
- Do not require engine changes when a config field, move, or flow rule in the package would do.
- Do not copy long generic game-design theory into the repository. Keep it specific to Parlour.

## Output

- A design section or GDD with goal, rules, flow, edge cases, bots, balance criteria, and
  acceptance criteria.
- A current-versus-desired note when they differ.
- An explicit list of decisions requiring the owner.
- A handoff to the Software Engineer.

## Verification

- An engineer can implement the design without asking a product question.
- Every rule maps to a state field, move, flow decision, or clearly marked presentation detail.
- Every acceptance criterion is observable from a player action or a simulation report.
- The design fits `GameDef` in `packages/engine/src/types.ts` and the constraints in `AGENTS.md`.
- Required approval is recorded on the Issue before implementation starts.
