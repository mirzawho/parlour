---
name: github
description: Use for every GitHub step in Parlour — finding and claiming an Issue, creating a branch, committing, opening or updating a PR, recording a handoff or review, checking CI, and merging. Load it when work starts, hands off, or ends.
---

# GitHub

GitHub is the task system. This skill covers the commands; `.agents/protocols/workflow.md` owns
the states, labels, and merge conditions.

## When to use

Any time you read or change task state: picking work, claiming, branching, committing, opening a
PR, handing off, reviewing, checking CI, merging, or verifying closure.

## Inputs

- Issue number, PR number, or "the next task".
- The repository remote `origin` and the authenticated `gh` account.
- A clean understanding of the Issue and its acceptance criteria.

## Ground rules

- Combine related commands in one shell call where they are independent.
- Never invent a task, PR, label, or approval.
- Never write to `main`, force-push a shared branch, or use `--admin`.
- Put handoff and review bodies in a temporary file outside the repository, then delete it.
- If `gh` reports that Issues are disabled or access is missing, stop and tell the owner. Do not
  work around it with a parallel task system.

## Steps

### 1. Read the Issue

```sh
gh issue view 42 --comments \
  --json number,title,body,state,labels,assignees,comments,createdAt
```

Read the acceptance criteria and every comment. Check `status:blocked` and `needs-owner`.

### 2. Pick the next task

```sh
gh issue list --state open --label status:ready --limit 50 \
  --json number,title,labels,createdAt
```

Choose the highest priority (`priority:high`, then `medium`, then `low`), then the oldest. Skim
the linked PRs and comments before claiming:

```sh
gh pr list --state open --search "42 in:body" --json number,title,headRefName
```

If another session is already working on it, stop.

### 3. Claim

```sh
gh issue edit 42 --add-label status:in-progress --remove-label status:ready
gh issue comment 42 --body "Starting work. Branch: issue/42-add-hokm."
```

A label is coordination, not a distributed lock. If two sessions claim at once, stop and leave a
comment.

### 4. Branch or worktree

```sh
git fetch origin main
git switch -c issue/42-add-hokm origin/main
```

For parallel sessions, use a worktree instead:

```sh
git worktree add ../parlour-42 -b issue/42-add-hokm origin/main
```

If the branch already exists, continue on it. Do not create a duplicate. Do not touch another
session's worktree or uncommitted changes.

### 5. Commit

```sh
git add packages/game-blitz/src/rules.ts packages/game-blitz/src/rules.test.ts
git commit -m "fix(blitz): reject a knock with no live opponent" \
  -m "Closes #42"
```

Use Conventional Commit style, matching `git log`. Stage explicit paths. Check `git diff --cached`
for secrets and unrelated files before committing.

### 6. Open the PR

Write the body to a temp file using the sections in `.github/pull_request_template.md`:

```sh
body="${TMPDIR:-/tmp}/parlour-pr-42.md"
gh pr create --base main --head issue/42-add-hokm \
  --title "fix(blitz): reject a knock with no live opponent" \
  --body-file "$body"
gh issue edit 42 --add-label status:in-review --remove-label status:in-progress
rm -f "$body"
```

Use `Closes #42` only when the PR satisfies every acceptance criterion and targets `main`.

### 7. Handoff

```sh
gh issue comment 42 --body-file "${TMPDIR:-/tmp}/handoff-42.md"
```

Or comment on the PR when the handoff is about the review. Use the template in
`.agents/protocols/handoff.md`.

### 8. Review a PR

```sh
gh pr view 58 --json number,title,body,headRefOid,baseRefName,isDraft,files
gh pr diff 58
gh pr checks 58
git fetch origin pull/58/head
git diff --stat main...FETCH_HEAD
```

Record the reviewed full SHA. Post the review as a comment when the implementer and reviewer share
an account:

```sh
gh pr review 58 --comment --body-file "${TMPDIR:-/tmp}/review-58.md"
```

On FAIL, the implementer moves the Issue back before pushing fixes:

```sh
gh issue edit 42 --add-label status:in-progress --remove-label status:in-review
```

Never use `--approve` for a PR you authored, and never fabricate a second identity.

### 9. Check CI

```sh
gh pr checks 58
gh pr view 58 --json statusCheckRollup,mergeable,mergeStateStatus
```

`gh pr checks 58 --watch` at most twice per session. If checks are still running when the session
must end, leave the PR open and hand off.

### 10. Merge

Only after every condition in `.agents/protocols/workflow.md` is met:

```sh
gh pr merge 58 --squash --match-head-commit <REVIEWED_FULL_SHA> --delete-branch
```

If the branch is checked out in a worktree and `--delete-branch` refuses, merge without it and
delete the remote branch after removing the worktree.

### 11. Verify closure

```sh
gh pr view 58 --json state,mergedAt,mergeCommit,headRefOid
gh issue view 42 --json state,closedAt,labels
```

If the Issue did not close automatically, close it now with a comment naming the merge commit.
Remove any leftover `status:` label from an Issue that stays open.

## Limits

- Do not create Issues or PRs without the owner's request or a specifically authorized split.
- Do not post repeated status comments that add no information.
- Do not merge on an outdated review, a draft PR, a failing check, or a missing required review.
- Do not close an Issue merely because implementation finished.

## Output

- The intended GitHub state change, applied.
- A short comment on the Issue or PR when state changed.
- The exact numbers, SHAs, and check results stated back to the owner.

## Verification

- `gh issue view` shows exactly one `status:` label and the expected state.
- `gh pr view` shows the reviewed SHA as the head and every required check green.
- After merge, `gh pr view` reports `MERGED` and `gh issue view` reports `CLOSED`.
