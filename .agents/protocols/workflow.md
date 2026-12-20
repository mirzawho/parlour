# Workflow protocol

GitHub is the single source of truth for tasks. Issues, labels, PRs, reviews, and CI results are
the record. There is no TASKS file, progress database, or local task tracker.

## Labels

One status per open Issue. One type. One priority. `needs-owner` only when an owner decision is
required.

| Label                | Meaning                                              |
| -------------------- | ---------------------------------------------------- |
| `status:backlog`     | Known work, not yet authorized for implementation.   |
| `status:ready`       | Authorized and ready to be claimed.                  |
| `status:in-progress` | Claimed and being worked on.                         |
| `status:in-review`   | A PR exists and is awaiting review.                  |
| `status:blocked`     | Cannot proceed; the reason is in the latest comment. |
| `type:feature`       | New behaviour or capability.                         |
| `type:bug`           | Existing behaviour is wrong.                         |
| `type:game-design`   | Rules, balance, modes, or player experience.         |
| `type:refactor`      | Behaviour-preserving change to structure.            |
| `type:documentation` | Docs, templates, or agent instructions.              |
| `priority:high`      | Do before medium and low.                            |
| `priority:medium`    | Normal work.                                         |
| `priority:low`       | When higher priority work is clear.                  |
| `needs-owner`        | Waiting for a decision only the owner can make.      |

The default GitHub labels (`bug`, `enhancement`, `documentation`, …) are left in place for human
use. Agents use the namespaced set above; `type:bug` is the agent-facing bug label.

Create or update the labels idempotently (safe to rerun):

```sh
gh label create "status:backlog"     --color 6e7781 --description "Known work, not yet authorized" --force
gh label create "status:ready"       --color 0e8a16 --description "Authorized and ready to claim" --force
gh label create "status:in-progress" --color 1d76db --description "Claimed and being worked on" --force
gh label create "status:in-review"   --color 8250df --description "PR open, awaiting review" --force
gh label create "status:blocked"     --color b60205 --description "Cannot proceed; see latest comment" --force
gh label create "type:feature"       --color 0e8a16 --description "New behaviour or capability" --force
gh label create "type:bug"           --color d73a4a --description "Existing behaviour is wrong" --force
gh label create "type:game-design"   --color c5def5 --description "Rules, balance, modes, experience" --force
gh label create "type:refactor"      --color fbca04 --description "Structure without behaviour change" --force
gh label create "type:documentation" --color 0075ca --description "Docs, templates, agent instructions" --force
gh label create "priority:high"      --color b60205 --description "Do first" --force
gh label create "priority:medium"    --color fbca04 --description "Normal priority" --force
gh label create "priority:low"       --color cfd3d7 --description "When higher work is clear" --force
gh label create "needs-owner"        --color 5319e7 --description "Owner decision required" --force
```

## Lifecycle

```
backlog → ready → in-progress → in-review → merged → closed
                      ↘ blocked ↗
```

| Transition                  | Who / when                                                          |
| --------------------------- | ------------------------------------------------------------------- |
| `backlog` → `ready`         | Owner authorizes the task. Agents do not promote their own backlog. |
| `ready` → `in-progress`     | The session claiming it, with a short comment.                      |
| `in-progress` → `in-review` | A non-draft PR is open and linked with `Closes #<n>`.               |
| `in-review` → `in-progress` | Review returned FAIL, or CI failed for a real reason.               |
| any → `blocked`             | A real obstacle exists. The comment names it and the next decision. |
| `blocked` → previous        | The obstacle is resolved; return to the state that fits.            |
| `in-review` → `closed`      | The PR merged into `main`; GitHub closes the Issue.                 |

"Merged" is a pull request state, not a label. There is no `status:merged` or `status:done`.

An Issue closed after merge needs no `done` label. Remove a stale `status:` label if an Issue
stays open after merge.

## Selecting and claiming work

- Default: only open Issues with `status:ready`, highest priority first, then oldest.
- Never claim `status:blocked`, `needs-owner`, or an Issue already held by another session.
- Check assignees, comments, and open PRs before claiming. A label is not a lock. If two sessions
  claim at once, both stop and leave a comment; do not build a locking system.
- Work on one Issue at a time.

Small task: a plan in the session is enough. Complex task: post the plan as an Issue comment before
implementation.

## Analysis before code

Determine the expected output, the packages affected, the tests needed, whether a Game Designer is
required, and whether owner approval is required. If the Issue is simple, do not return it to the
owner with unnecessary questions. Block only when ambiguity affects product behaviour, security,
or an important design decision.

## Branch and worktree

- Branch from an up-to-date `main`; never write on `main`.
- Name: `issue/<n>-<short-slug>`, for example `issue/42-add-hokm`.
- Reuse an existing branch or PR for the Issue; never create a duplicate.
- Parallel sessions use separate Git worktrees. Do not delete or overwrite another session's
  worktree or uncommitted changes.

## Implementation and tests

- Change only what the Issue requires. No drive-by formatting, refactors, dependency additions, or
  architecture changes.
- Record an out-of-scope discovery in the Issue or PR; do not fix it silently.
- Add tests for the acceptance criteria. Run the narrow suites locally; let CI run the full gate.
- Never report a test as passed unless it ran. Never weaken a test to pass.

## Pull request

- Use `.github/pull_request_template.md`.
- Link with `Closes #<n>` only when the PR satisfies every acceptance criterion and targets `main`.
- Move the Issue to `status:in-review`.
- Keep the PR focused. If the scope must grow, return to the Issue and get agreement first.

## Review

Review is mandatory for every PR. Prefer a session independent of the implementer. The reviewer
receives the Issue, criteria, PR, diff, test results, handoff, design docs, and head SHA, and
records a verdict with `.agents/skills/code-review/SKILL.md`.

- FAIL: the implementer fixes the same branch and PR, then the same reviewer re-reviews.
- BLOCKED: a decision or dependency prevents judgement; use `needs-owner` if the owner must decide.
- Any new head commit invalidates the previous verdict.
- Same GitHub account: record the verdict as a review comment. Do not approve your own PR or
  fabricate an approval.
- If repository rules require a formal approval, do not merge until a valid one exists.

## Merge

Merge an ordinary task after a PASS and green required checks, without asking the owner again.
All of these must hold:

- The Issue was authorized for implementation.
- The PR is not a draft.
- Every acceptance criterion is satisfied.
- The Agent Review verdict is PASS.
- The review covers the current head commit.
- Required status checks are green for that commit.
- Any extra tests the change needed were run.
- Required formal reviews exist.
- No unresolved conflicts, security blocker, or bypassed branch rule.
- Owner approval exists for a sensitive change.

Prefer squash merge, pinned to the reviewed commit:

```sh
gh pr merge <PR> --squash --match-head-commit <REVIEWED_SHA> --delete-branch
```

Do not use `--admin`, disable checks, or change branch protection to force a merge. Use GitHub
auto-merge only when repository settings permit it and the final head is the reviewed one;
otherwise merge directly after checks finish.

After merge:

1. Confirm the PR is `MERGED` and the Issue is `CLOSED`.
2. Close the Issue manually only if the link did not close it.
3. Remove leftover `status:` labels from an Issue that remains open.
4. Delete the remote branch; remove the worktree if you created one.
5. Post a one-line final report with the merge commit.

## Repository settings this workflow assumes

The owner configures these once; agents do not change them.

- **Issues enabled.** If `gh issue` reports issues disabled, stop: the task system is unavailable,
  and a parallel tracker is not a workaround. The owner enables it in Settings → General.
- **Actions enabled and workflows registered.** This repository is a fork; GitHub disables
  workflows in forks until the owner opens the Actions tab and enables them. Until then no check
  runs, so a PR cannot be said to have passed CI. Do not merge on local results alone if the
  change needs a gate.
- **`main` protected.** Require a pull request before merging, block force pushes and deletion,
  and require the CI checks (`Web and engine gates`, `Browser gate`, `Friend room`,
  `Desktop shell gate`). Squash merge stays enabled.
- **Formal approvals.** This repository has one human account, so a required approval would block
  every agent PR unless the owner reviews each one. The default is no required approval; the
  Evaluator's review comment is the recorded review. If the owner turns on required approvals, do
  not merge until the owner approves the current head.
- **Auto-merge.** Optional. If enabled, it must not merge a commit newer than the reviewed one.
  Otherwise merge directly after checks finish.

Branch protection is never bypassed with `--admin`, and CI is never disabled to obtain a merge.

## Owner approval

An Issue created as ready by the owner authorizes its scope. Do not ask for approval at every
stage. These need an explicit owner decision unless already decided in the Issue:

- changing fundamental game rules or approved game design,
- fundamental architecture changes or the public engine contract,
- the multiplayer protocol or card-confidentiality model,
- authentication, secrets, permissions, or branch protection,
- release or deployment changes,
- removing features or data at scale,
- agent security and merge policy.

When one applies: explain why, add `needs-owner`, set `status:blocked`, and list the decision and
options in the Issue. Do not remove `needs-owner` until the owner answers. Do not treat silence as
approval.

## Blocking

A blocker is a real obstacle, not difficulty. Record it on the Issue with:

- what is blocked and why,
- what was tried and the evidence,
- the decision or dependency needed,
- the exact next action for whoever resumes.

Use `status:blocked` and, for an owner decision, `needs-owner`.

## Loop limits

- Two failed attempts at the same root cause: stop, re-analyse, document, then block if no new
  approach exists.
- Do not delete or weaken failing tests to end a loop.
- Distinguish infrastructure, CI, access, and tooling failures from implementation errors.
- Check a running CI pipeline a limited number of times. If it will not finish in the session,
  leave the PR open and hand off.
- Do not promise to keep watching after the session ends.

## Definition of Done

- Requirements implemented and acceptance criteria met.
- Scope respected.
- Relevant tests run and passing.
- Required CI green.
- A valid PASS for the merged head.
- Required approvals received.
- Required documentation updated.
- PR merged and Issue closed.
