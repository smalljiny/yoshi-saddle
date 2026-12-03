## SPEC_NOT_CONFIRMED

```text
Worktree work starts after the spec is confirmed.
Current state: {phase}:{status}
Confirm the spec with /flow-spec first.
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
The topic is not archived yet, so the worktree was not removed:
  (a) the done archive is missing or has no files, or
  (b) the done archive exists but files remain in the worktree's backlog or active folder.
Removing the worktree would lose those artifacts.
Finish /flow-pr → /flow-done in the worktree session first,
or add --discard-unarchived to discard them.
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
  Docs sync-back: docs/_local/done/{topic}/ → main {sync_state}
  Unarchived files discarded: {discard_state}
  Originals: docs/_local/{backlog,active}/{topic} {originals}
  docs/specs and code: moved through the PR merge (branch merge state: {merge_state})
  Worktree removed: {wt}
  Branch feature/{topic}: {branch_state}
  main dev-context: topic removal {context_state}
```

## ORIGINALS_PURGED

```text
purged
```

## ORIGINALS_KEPT

```text
kept (--keep-original)
```

## SYNC_DONE

```text
done
```

## SYNC_SKIPPED

```text
skipped (no files in the done archive)
```

## ORIGINALS_ABSENT

```text
none to purge (no originals in main)
```

## ORIGINALS_UNTOUCHED

```text
untouched (no sync-back)
```

## DISCARD_NONE

```text
none
```

## DISCARD_COUNT

```text
{count} file(s) discarded (--discard-unarchived)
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
