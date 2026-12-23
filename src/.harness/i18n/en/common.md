## INVALID_TOPIC_NAME

```text
Invalid topic name. Only letters, digits, hyphens, and underscores are allowed.
```

## COMMAND_FAILED

```text
Command failed: {command}
{error}
```

## TOPIC_DOC_COMMIT_PROBLEM

```text
  - {code}: {detail}
```

## TOPIC_DOC_COMMIT_NONE

```text
no new commit (already committed)
```

## TOPIC_DOC_PUSH_DONE

```text
pushed
```

## TOPIC_DOC_PUSH_UP_TO_DATE

```text
already on the remote
```

## TOPIC_DOC_FAST_FORWARDED

```text
Pulled {count} remote commit(s) and moved the local {base_branch} branch forward (fast-forward).
```

## TOPIC_DOC_FETCH_FAILED

```text
Could not fetch {base_branch} from the remote, so nothing was committed.
Check the network, the remote URL and your access to it, and that {base_branch} exists on the remote, then run {rerun_command} again.
```

## TOPIC_DOC_FAST_FORWARD_FAILED

```text
Could not bring {base_branch} to the remote commit, so the topic documents were not committed.
If the error above says local files would be overwritten, move or set aside only the files it lists (for example, git stash push -- <file>); do not set aside the topic documents with them. For any other error, fix its cause.
Then run {rerun_command} again. Committing the overlapping changes on {base_branch} makes the histories diverge, and the next run stops too.
```

## TOPIC_DOC_REMOTE_TOPIC_CHANGED

```text
The folder of topic {topic} changed on the remote {base_branch}, so nothing was committed.
Review the remote changes, bring the remote commits into your local {base_branch} yourself (for example, with a pull) while reconciling the topic documents, then run {rerun_command} again. Editing the files alone does not clear this stop.
```
