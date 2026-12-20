# Handoff protocol

A handoff transfers work between profiles or sessions. It lives on the Issue or PR as a comment —
never in a new directory, database, or committed progress file.

## When a handoff is required

- Transferring work to another profile (designer → engineer, engineer → reviewer, reviewer →
  engineer).
- Ending a session before the task is done.
- Stopping on a blocker.
- Delivering the implementation for review.
- Returning a PR for corrections.

Do not write a separate handoff for a small step completed in the same session.

## Where

- Work state and next action: a comment on the Issue.
- Review delivery or return: a comment on the PR, with the Issue linked.

Write the body to a temporary file outside the repository, post it with `--body-file`, then delete
the file. Do not commit handoff notes.

## Template

```markdown
## Handoff

Issue: #42
PR: #58 (if available)

From: Software Engineer
To: Evaluator

Branch: issue/42-add-hokm
Commit: <full SHA>

## Completed

What actually changed, with file references.

## Remaining

What still needs doing, or "Nothing".

## Validation

Commands run and their real results.

## Blockers

Known blockers or unresolved decisions, or "None".

## Next Action

The exact next action expected from the receiver.
```

## Rules

- Use the full commit SHA, not "latest".
- State validation exactly: command and result. Do not copy a claim you did not verify.
- Keep it short. Link the Issue, PR, or design doc instead of repeating it.
- Name the next action so the receiver does not have to infer it.
- A blocker handoff also sets `status:blocked` and, for an owner decision, `needs-owner`.

## Receiving a handoff

Before continuing:

1. Read the Issue, the handoff, and any later comments.
2. Check the Issue status, the PR state, and the head commit on the remote.
3. Fetch the branch and inspect the actual diff and test output.
4. Continue only if the repository state matches the handoff. If it does not, trust the
   repository and record the difference in a comment.

A handoff is context, not proof. It never replaces checking the branch, the commit, or CI.
