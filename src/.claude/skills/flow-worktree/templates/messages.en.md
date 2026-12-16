## PLAN_NOT_CONFIRMED

```text
Worktree work starts after the plan is confirmed.
Current state: {phase}:{status}
Confirm the plan with /flow-plan first.
```

## DOCS_NOT_COMMITTED

```text
The topic documents of {topic} are not committed to the base branch, or the commit check could not run, so the worktree was not created.
Fix the cause shown in the log above (uncommitted documents, documents that differ from the commit in the main working tree, or a check that could not run), then run /flow-worktree {topic} again.
If the topic is at plan confirmation, running /flow-plan {topic} again in the main hub finishes the confirmation commit.
```

## SAME_SURFACE

```text
The target surface is the current session. Choose another surface or omit --surface.
```

## READY

```text
Worktree ready: {wt}
  Branch: feature/{topic} (base {branch})
  Session started: {target}

Run this topic's /flow-impl, /flow-review, and the rest only in that worktree session.
Running them in the main hub breaks dev-context isolation.

When finished: /flow-worktree teardown {topic}
```

## TARGET_WORKSPACE_IN_GROUP

```text
{workspace} (new workspace in group {group} [{group_ref}])
```

## TARGET_WORKSPACE_UNGROUPED

```text
{workspace} (new workspace; the calling workspace is not in a group)
```

## TEARDOWN_WORKSPACE_HINT

```text
To close the session workspace at teardown as well: /flow-worktree teardown {topic} --workspace {workspace}
```

## READY_MANUAL

```text
Worktree ready: {wt}
cmux is not available, so open the session yourself. In the target terminal:
  cd {wt} && claude
```

## WT_MISSING

```text
No worktree: {wt} (already removed, or the topic name is wrong)
```

## NOT_DONE_YET

```text
The topic is not removed from the worktree yet, so the worktree was not removed.
Removing it now would lose the local topic files, listed below if there are any (tracked topic docs stay in the branch commits).
Finish /flow-pr → /flow-done in the worktree session first,
or add --discard-unfinished to discard the local topic files.
```

## NOT_MERGED_WARN

```text
Warning: feature/{topic} is not merged into {base} yet.
The worktree is removed but the branch is kept (docs/specs and code exist only on the branch).
After the PR is merged, delete it separately with git branch -d feature/{topic}.
```

## TEARDOWN_DONE

```text
teardown complete: {topic}
  Topic: {topic_state}
  Local topic files discarded: {discard_state}
  Topic docs, docs/specs and code: moved through the PR merge (branch merge state: {merge_state})
  Worktree removed: {wt}
  Session: {session_state}
  Branch feature/{topic}: {branch_state}
  main dev-context: topic removal {context_state}
```

## SESSION_CLOSED

```text
{session} closed
```

## SESSION_ALREADY_CLOSED

```text
{session} already closed
```

## SESSION_NOT_SPECIFIED

```text
not specified (no --workspace or --surface)
```

## SESSION_NOT_CLOSED

```text
{session} not closed ({reason})
```

## CLOSE_REASON_INVALID_REF

```text
the ref is not in the form workspace:<N> or surface:<N>
```

## CLOSE_REASON_CALLER

```text
it is the session running this teardown
```

## CLOSE_REASON_CLAUDE_BUSY

```text
Claude Code is working or waiting for input in it
```

## CLOSE_REASON_BLOCKED

```text
it is still open after the close command; a running process refused the close
```

## CLOSE_REASON_LAST_SURFACE

```text
it is the last surface of {workspace}; use --workspace {workspace} instead
```

## CLOSE_REASON_UNDECIDABLE

```text
the cmux state could not be read ({detail})
```

## SESSION_CLOSE_STOPPED

```text
The worktree is in use, and session {session} was not closed: {reason}
Teardown stopped; the worktree was not removed.
```

## RERUN_STILL_IN_USE

```text
The worktree is still in use after the session was closed or found already closed. Teardown stopped without closing anything else or running again.
Processes still using the worktree:
```

## RECHECK_UNDECIDABLE

```text
Could not confirm that no process uses the worktree before removal: {reason}
No session was closed. Fix the cause, then run the same teardown again.
```

## RERUN_RECHECK_UNDECIDABLE

```text
Session: {session_state}
On the rerun, could not confirm that no process uses the worktree before removal: {reason}
No other session was closed. Fix the cause, then run the same teardown again.
```

## IN_USE_NO_SESSION

```text
The worktree is in use. No session was given with --workspace or --surface, so no session was closed.
Processes using the worktree:
```

## TTY_MATCH

```text
  pid {pid} ({command}): workspace {workspace} "{name}", surface {surface}
```

## TTY_OUTSIDE

```text
  pid {pid} ({command}): outside cmux
```

## TTY_PROCESS

```text
  pid {pid} ({command})
```

## TTY_RERUN_HINT

```text
To close that session before removal: /flow-worktree teardown {topic} --workspace {workspace}{options}
```

## TTY_CALLER_WORKSPACE

```text
{workspace} is the workspace running this teardown, so no --workspace rerun is suggested for it. End those processes or move them out of the worktree, then run the same teardown again, or run the teardown from another session.
```

## CHANGE_NONE

```text
main and the worktree were not changed.
```

## CHANGE_UNCONFIRMED

```text
Changes are not confirmed: the worktree removal failed and may have removed part of the worktree. Check any script output above and whether the worktree folder still exists.
```

## DISCARD_NONE

```text
none
```

## DISCARD_COUNT

```text
{count} file(s) discarded (--discard-unfinished)
```

## MERGE_MERGED

```text
merged
```

## MERGE_NOT_MERGED

```text
not merged
```

## BRANCH_DELETED

```text
deleted
```

## BRANCH_KEPT

```text
kept
```

## CONTEXT_REMOVED

```text
done
```

## CONTEXT_NOT_APPLICABLE

```text
not applicable
```

## CONTEXT_KEPT_DISCARDED

```text
kept (topic discarded before /flow-done)
```

## CONTEXT_SKIPPED_NO_RESULT

```text
not done (no valid teardown result line)
```

## CONTEXT_FAILED

```text
failed (see the error above)
```

## HUB_LOCAL_DIR_REMOVED

```text
Removed the main hub local topic folder: {local_dir}/
```

## HUB_LOCAL_DIR_UNEXPECTED

```text
The main hub topic's local folder (localDir) is {local_dir}, not {expected}, so no local folder was deleted.
Check the folder and remove it by hand if it is no longer needed.
```

## DISCARDED_TOPIC_KEPT

```text
Topic {topic} was discarded before /flow-done, so the main hub topic and its local folder docs/_local/topics/{topic}/ were kept.
The tracked documents docs/topics/{topic}/ may remain on the base branch {base} (when the folder is already gone, retire changes nothing).
To clean up, in the main hub with {base} checked out run node .harness/scripts/topic-docs.js retire --topic={topic} with the commit message on stdin (it commits the folder deletion and pushes it),
then node .harness/scripts/dev-context.js remove-topic --topic={topic}, then delete docs/_local/topics/{topic}/.
To continue the topic later instead, leave the main hub topic, its local folder, and docs/topics/{topic}/ as they are.
```

## BASE_NOT_CONFIGURED

```text
The base branch is not configured. Set config.git.baseBranch with /flow-setup git, then run this again.
```

## TOPIC_REMOVED

```text
removed by /flow-done
```

## TOPIC_DISCARDED

```text
discarded before /flow-done (--discard-unfinished)
```

## INSTALL_WARNINGS

```text
Dependencies were not installed in the worktree. Install them as the lines below describe before running tests:
```
