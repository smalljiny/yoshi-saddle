## STATE_NOT_SUPPORTED

```text
adapter-review-cli cannot run in the current state ({phase}:{status}).
spec-review: switch to spec:reviewing in /flow-spec, then run it.
plan-review: switch to plan:reviewing in /flow-plan, then run it.
```

## CODEX_UNAVAILABLE

```text
Codex not available or not authenticated — adapter-review-cli cannot proceed.
```

## MANUAL_FALLBACK

```text
# Interactive Codex session (manual review, not automated)
codex "run the spec-review skill on {spec_path}"
# or
codex "run the plan-review skill"
```

## ENGINE_INVALID

```text
config.review.engine has an unsupported value: {value}
Allowed values: codex, antigravity, claude (empty means codex). The review did not run.
```

## COMMAND_FAILED

```text
Command failed: {command}
{error}
```

## REVIEW_PATH_INVALID

```text
The registered {field} path cannot be reviewed: {path}
Reason: {reason}
Fix the topic's {field} path in dev-context.json, then run the review again. No review files or state were changed.
```

## PATH_REASON_NOT_FILE

```text
the file does not exist or is not a regular file
```

## PATH_REASON_NOT_READABLE

```text
the file is not readable
```

## CLAUDE_MANUAL_MODE

```text
The claude review engine runs only inside this session, so there is no manual review command.
Turn on auto review and run the step again:
node .harness/scripts/dev-context.js set-field --field=config.{kind}.auto_review --value=true
```

## REVIEW_MANUAL_COMMAND

```text
Manual review command: {manual_command}
```

## GATE_UNAVAILABLE_REASON

```text
{engine} is not available or not authenticated (config.{engine}.available={available}, config.{engine}.authenticated={authenticated})
```

## REVIEW_FAILED_TAMPER

```text
The {engine} review was not published: suspected tampering.
```

## REVIEW_FAILED_SWITCHABLE

```text
The {engine} review was not published.
```

## REVIEW_FAILED_OTHER

```text
The {engine} review was not published.
```

## REVIEW_FAILED_STATE_KEPT

```text
- The topic state stays at its pre-run review state.
```

## REVIEW_LEFTOVER_RENAMED

```text
- Set aside a leftover file from an earlier run: {from} -> {to}
```

## REVIEW_FAILED_REASON

```text
- Reason: {reason}
```

## REVIEW_FAILED_RENAMED

```text
- Renamed: {from} -> {to}
```

## REVIEW_FAILED_RESTORED

```text
- Restored to pre-run values: {fields}
```

## REVIEW_FAILED_UNRESTORED_FIELDS

```text
- Other changed topic fields (not restored): {fields}
```

## REVIEW_FAILED_OUTSIDE

```text
- Changed outside the target topic: {path}
```

## CODE_HASH_CHANGED_REASON

```text
review guard or settings files changed during the review: {files}
```

## DOC_REVIEWER_NO_RESPONSE

```text
doc-reviewer returned no response
```

## DOC_REVIEWER_FIRST_LINE

```text
- doc-reviewer response, first line: {line}
```

## PUBLISH_FAILED

```text
The {engine} review was not published (publish stage {stage} failed).
```

## PUBLISH_COLLISION

```text
The {engine} review was not published: suspected tampering. The final report name already existed before publishing: {collision}
```

## PUBLISH_COLLISION_POINTER_RESTORED

```text
- The review pointer was restored to its pre-run value. The colliding file was kept as is.
```

## PUBLISH_COLLISION_POINTER_KEPT

```text
- The review pointer could not be restored. The colliding file was set aside: {collision_renamed}
```

## PUBLISH_STATE_PENDING

```text
The review report was published, but the state transition did not finish.
Report: {report} (Decision: {decision})
Run /flow-plan {topic} again to finish the transition.
```

## REVIEW_PUBLISHED

```text
Review published: {report} (Decision: {decision}, Engine: {engine})
```

## RECOVER_REQUIRED

```text
The topic state could not be restored. Do not run any /flow-* step for this topic until dev-context.json is checked and restored.
Pre-run values: {phase}:{status}, specReview={spec_review}, planReview={plan_review}
Record directory: {record}
After fixing the state file (and any changed harness files), run:
{recover_command}
```

## REJECT_RENAME_FAILED

```text
Some review files could not be renamed: {error}
Fix the file permissions in the review directory, then run the review again. The next run sets the leftover files aside.
```

## ENGINE_SWITCH_Q

```text
The {engine} review stopped before publishing. Review this round with Claude (doc-reviewer) instead? The configured engine does not change.
```

## ENGINE_SWITCH_HEADER

```text
Engine
```

## ENGINE_SWITCH_STOP_LABEL

```text
Stop
```

## ENGINE_SWITCH_STOP_DESC

```text
Stop here and run the manual review command shown above.
```

## ENGINE_SWITCH_CLAUDE_LABEL

```text
Review with Claude
```

## ENGINE_SWITCH_CLAUDE_DESC

```text
Review this round only with the read-only Claude reviewer and publish the verified report.
```
