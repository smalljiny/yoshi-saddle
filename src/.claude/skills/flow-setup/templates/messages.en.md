## USAGE_SUBCOMMAND

```text
Supported subcommand: git
Usage: /flow-setup git
```

## NO_ORIGIN

```text
There is no origin remote. Add it first with git remote add origin <url>.
```

## FORK_DETECTED

```text
Remote detection: fork pattern (upstream reachable)
  pushRemote  = origin   (push feature branches to the fork)
  pullRemote  = upstream (PR diffs are based on the original repo — if this heuristic is wrong, change it in Step 8)
```

## UPSTREAM_UNREACHABLE

```text
⚠ The upstream remote exists but cannot be reached. Falling back to the non-fork pattern.
  Check the cause, then run /flow-setup git again.
```

## SINGLE_REMOTE

```text
Remote detection: single remote pattern
  pushRemote  = origin
  pullRemote  = origin
```

## BASE_CHECK_FAILED

```text
  ⚠ Could not verify {pull_remote}/{base_branch}. Leaving baseBranch unset. Enter it in Step 8.
```

## UNSET_VALUE

```text
(unset)
```

## CURRENT_TITLE

```text
Saved config.git values:
```

## CURRENT_VALUES

```text
  pushRemote   : {push_remote}
  pullRemote   : {pull_remote}
  baseBranch   : {base_branch}
  branchPattern: {branch_pattern}
```

## OVERWRITE_Q

```text
config.git already has the values shown above. Continue to new values?
```

## OVERWRITE_HEADER

```text
Overwrite
```

## OVERWRITE_CONTINUE_LABEL

```text
Continue
```

## OVERWRITE_CONTINUE_DESC

```text
Review the detected values before anything is saved.
```

## OVERWRITE_STOP_LABEL

```text
Stop
```

## OVERWRITE_STOP_DESC

```text
Keep the saved values.
```

## DETECTED_VALUES

```text
Detected git settings:
  pushRemote   : {push_remote}
  pullRemote   : {pull_remote}
  baseBranch   : {base_branch}
  branchPattern: {branch_pattern}
```

## DETECTED_Q

```text
Save the detected git settings shown above? To edit one, enter field=value (for example baseBranch=develop) as the other answer.
```

## DETECTED_HEADER

```text
Git settings
```

## DETECTED_SAVE_LABEL

```text
Save
```

## DETECTED_SAVE_DESC

```text
Save all four values to config.git. baseBranch must be set first.
```

## DETECTED_STOP_LABEL

```text
Stop
```

## DETECTED_STOP_DESC

```text
Save nothing.
```

## UNKNOWN_FIELD

```text
Unknown field. Allowed fields: pushRemote, pullRemote, baseBranch, branchPattern
```

## SAVED

```text
Saved:
  pushRemote   : {push_remote}
  pullRemote   : {pull_remote}
  baseBranch   : {base_branch}
  branchPattern: {branch_pattern}

/flow-pr, /flow-docs, and /flow-review now use these values.
```

## BASE_REQUIRED

```text
baseBranch is not set. Enter it as baseBranch=<branch>.
```
