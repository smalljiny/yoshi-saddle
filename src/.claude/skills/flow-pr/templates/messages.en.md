## NO_TOPIC

```text
There is no topic to create a PR for.
```

## REENTRY_Q

```text
A PR has already been created (pr:created). Update the PR title and body?
```

## REENTRY_HEADER

```text
Update PR
```

## REENTRY_UPDATE_LABEL

```text
Update
```

## REENTRY_UPDATE_DESC

```text
Rewrite the title and body of the existing PR.
```

## REENTRY_STOP_LABEL

```text
Stop
```

## REENTRY_STOP_DESC

```text
Leave the PR as it is.
```

## GATE_FAILED

```text
Cannot run /flow-pr.
Current state: {phase}:{status}
The topic must be in docs:generated.
Run /flow-docs first.
```

## DIRTY_TREE

```text
⚠ There are uncommitted changes.
Check git status, commit every change, then run again.

If deleted files are unstaged:
  1. List the deleted files with git status
  2. Stage the deletion with git rm <path>  or  git add -u
  3. git commit -m "chore: remove {file_name}"
  4. Run /flow-pr again

(Deletions of uncommitted files that existed before the session are handled the same way.)
```

## BRANCH_PATTERN_Q

```text
⚠ The current branch '{branch}' does not match the allowed pattern '{pattern}'. Continue?
```

## BRANCH_PATTERN_HEADER

```text
Branch name
```

## BRANCH_PATTERN_STOP_LABEL

```text
Stop
```

## BRANCH_PATTERN_STOP_DESC

```text
Create no PR. Fix the branch name first.
```

## BRANCH_PATTERN_CONTINUE_LABEL

```text
Continue
```

## BRANCH_PATTERN_CONTINUE_DESC

```text
Create the PR from this branch.
```

## TITLE_Q

```text
Use this PR title? {draft_title} — to change it, enter a new title as the other answer.
```

## TITLE_HEADER

```text
PR title
```

## TITLE_USE_LABEL

```text
Use this title
```

## TITLE_USE_DESC

```text
{draft_title}
```

## TITLE_STOP_LABEL

```text
Stop
```

## TITLE_STOP_DESC

```text
Do not create or change a PR.
```

## BODY_DRAFT

```text
PR body draft:
---
{body}
---
```

## BODY_Q

```text
Use the PR body draft shown above? To add content, enter it as the other answer.
```

## BODY_HEADER

```text
PR body
```

## BODY_USE_LABEL

```text
Use this body
```

## BODY_USE_DESC

```text
Create or update the PR with the draft.
```

## BODY_EDIT_LABEL

```text
Edit it directly
```

## BODY_EDIT_DESC

```text
Edit the draft before continuing.
```

## BODY_STOP_LABEL

```text
Stop
```

## BODY_STOP_DESC

```text
Do not create or change a PR.
```

## PR_CREATED

```text
The PR has been created: {pr_url}
```

## PR_DONE

```text
Done.
  PR:     {pr_url}
  Status: pr:created

Next: when the PR is merged, run /flow-done to delete the local topic folder and remove the topic.
If the PR needs changes, run /flow-pr again (return to docs:generated, then push again).
```

## BASE_NOT_CONFIGURED

```text
The base branch is not configured. Set config.git.baseBranch with /flow-setup git, then run this again.
```
