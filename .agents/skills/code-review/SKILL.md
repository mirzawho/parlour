---
name: code-review
description: Use when reviewing a Parlour pull request as the Evaluator. Covers fetching the real diff at the reviewed SHA, checking acceptance criteria, architecture, overengineering, tests, security, determinism, and recording a PASS, FAIL, or BLOCKED verdict.
---

# Code review

## When to use

A PR is in `status:in-review` and the Evaluator is asked for a verdict. Review in a session
separate from the implementer when the runtime allows it.

## Inputs

- The Issue, acceptance criteria, and latest handoff.
- The PR description and full diff.
- The head commit SHA.
- CI results for that SHA.
- Approved design docs or GDD.
- `docs/engineering/architecture.md`.

## Steps

1. **Pin the version.** Record the head SHA and confirm the PR is not a draft:

   ```sh
   gh pr view 58 --json headRefOid,isDraft,baseRefName,statusCheckRollup
   gh pr diff 58
   ```

2. **Read the Issue first.** List each acceptance criterion. Do not accept the PR's checkbox list
   as evidence.
3. **Inspect the diff, not the summary.** For a large PR:

   ```sh
   git fetch origin pull/58/head
   git diff --stat main...FETCH_HEAD
   git diff main...FETCH_HEAD -- packages/ apps/web/src
   ```

4. **Answer the review questions.**

   | #   | Question                                                                        |
   | --- | ------------------------------------------------------------------------------- |
   | 1   | Is every Issue requirement implemented?                                         |
   | 2   | Is anything outside the Issue's scope changed?                                  |
   | 3   | Does it fit the current architecture and package boundaries?                    |
   | 4   | Did it add overengineering — abstractions, files, config, or deps with no need? |
   | 5   | Are the tests sufficient, meaningful, and actually run?                         |
   | 6   | Are there security or regression risks?                                         |
   | 7   | Is engine determinism and replay preserved?                                     |
   | 8   | Do game design changes match the approved decision?                             |

5. **Check the specific Parlour hazards.**
   - `Math.random`, `Date.now`, `new Date`, ambient `crypto`, DOM, storage, or network in
     `packages/engine` or `packages/game-*` production code.
   - State mutated in place, or a move returning shared references.
   - `playerView` leaking another seat's cards; veil support added without tests.
   - A `GameDef` contract change without owner approval.
   - A new game id, config key, route, or wire field that breaks saved history or peers.
   - A fallback that silently substitutes one game for another.
   - A skipped test, lowered threshold, or `tolerateStalls` added to pass.
   - Secrets, private paths, or personal data in the diff.
6. **Run the evidence you can.** Targeted tests or the package type-check. If full CI has not
   finished, say so; do not assume it passed.
7. **Write the verdict** as a PR review comment. Same account as the implementer means
   `gh pr review 58 --comment`, never `--approve`.
8. **Re-review after any new commit.** A previous PASS does not cover a new head SHA.

## Verdict rules

- **PASS** — every criterion is met, required checks are green on this SHA, and no blocker remains.
- **FAIL** — correctable problems: missing criterion, wrong layering, a weak test, scope creep.
  Name the exact change required.
- **BLOCKED** — an owner decision, missing access, or infrastructure failure prevents judgement.
  State the decision or dependency.

## Review comment template

```markdown
## Agent Review

Reviewed commit: <SHA>

Result: PASS | FAIL | BLOCKED

## Findings

- `path/to/file.ts:42` — finding.

## Validation

- `command` — result.
- CI: <status for this SHA>.

## Required Changes

- [ ] Required fix, if any.
```

Use line references for findings. Separate blockers from optional suggestions under the same
heading with "Optional" if needed.

## Limits

- Do not modify code, push commits, or merge.
- Do not approve your own PR or invent a second identity.
- Do not rely on the implementer's validation table.
- Do not fail for taste when lint and format pass and the project style is followed.
- Do not pass with an unresolved acceptance criterion or a red required check.

## Output

- One review comment with the reviewed SHA and verdict.
- Findings with file references and required changes.
- A clear next action for the implementer or the owner.

## Verification

- The SHA in the review equals the current `headRefOid`.
- Each acceptance criterion is marked with evidence.
- Every required check result is stated, not implied.
- A later commit invalidates the verdict, and the review is updated.
