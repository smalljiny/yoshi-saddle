## NO_TOPIC

```text
There is no topic to complete.
No topic is currently in progress.
```

## GATE_FAILED

```text
Cannot run completion.
Current state: {phase}:{status}
The topic must be in pr:created.

Workflow order:
  /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

## DONE_TITLE

```text
Done: {topic}
```

## DONE_CURRENT

```text
  Current topic: {next_topic}
```

## NONE_VALUE

```text
none
```

## NEXT_TOPIC_SWITCHED

```text
  Switched to the next topic: {next_topic}
  To continue: /flow-impl
```

## ALL_DONE

```text
  All topics are complete.
  To start new work: /flow-spec <topic>
```

## LOCAL_DIR_REMOVED

```text
Removed the local topic folder: {local_dir}/
```

## LOCAL_DIR_ABSENT

```text
The local topic folder is already gone: {local_dir}/
```

## LOCAL_DIR_UNEXPECTED

```text
The topic's local folder (localDir) is {local_dir}, not {expected}, so nothing was deleted and the topic was not removed.
If the topic still uses the old folder layout, move it with node .harness/scripts/dev-context.js migrate-layout, then run /flow-done again.
```

## TRACKED_DIR_LEFT

```text
Warning: the tracked topic folder {tracked_dir}/ is still there. /flow-done does not delete it; remove it in a commit after checking it.
```

## DONE_LOCAL_DIR

```text
  Local folder:  {local_dir}/
```
