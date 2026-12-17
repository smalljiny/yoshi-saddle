## GATE_FAILED

```text
Cannot run /flow-review.
Current state: {phase}:{status}
The topic must be in impl:in-progress.
```

## IMPL_UNFINISHED

```text
Cannot run /flow-review.
Implementation is not finished.
Unfinished items remain: {unchecked_ids}
Finish every Story and nested Task with /flow-impl first.
```

## REVIEW_COMPLETE

```text
Review complete

CRITICAL: {critical}
HIGH: {high}
MEDIUM: {medium}
LOW: {low}

adversarial-review: {adversarial}
Report: {report_path}

Next: pass the verification gate with /flow-verify
```

## ADVERSARIAL_RUN

```text
run
```

## ADVERSARIAL_SKIPPED

```text
skipped ({skip_reason})
```

## BASE_NOT_CONFIGURED

```text
The base branch is not configured. Set config.git.baseBranch with /flow-setup git, then run this again.
```

## REPORT_RECORDED

```text
The review for this topic is already complete.
Report: {report_path}
```

## REPORT_STALE

```text
Commits were made after this report, so they have not been reviewed: {report_path}
```

## RE_REVIEW_Q

```text
Run the review again?
```

## RE_REVIEW_HEADER

```text
Re-review
```

## RE_REVIEW_KEEP_LABEL

```text
Keep the report
```

## RE_REVIEW_KEEP_DESC

```text
Do not review again. Go on to the next step, /flow-verify.
```

## RE_REVIEW_RUN_LABEL

```text
Review again
```

## RE_REVIEW_RUN_DESC

```text
Start a new review round from the current HEAD.
```

## NEXT_VERIFY

```text
Keeping the existing review report.
Next: pass the verification gate with /flow-verify
```

## REPORT_RECORD_INVALID

```text
The recorded review report cannot be used: {reason}
Recorded value: {report_path}
Clearing the record and resuming the review.
```

## REPORT_REASON_FORMAT

```text
the path is not review-report-<YYMMDDHHmmss>.md in the topic's local folder
```

## REPORT_REASON_MISSING

```text
the report file does not exist
```

## RESUME_NOTICE

```text
Resuming the review round that started at {start_sha}.
```

## UNCOMMITTED_CHANGES

```text
The working tree has uncommitted changes:
{changes}
```

## UNCOMMITTED_FIX_Q

```text
Are these changes fixes for the remaining review issues?
```

## UNCOMMITTED_FIX_HEADER

```text
Changes
```

## UNCOMMITTED_FIX_FIX_LABEL

```text
Yes, review fixes
```

## UNCOMMITTED_FIX_FIX_DESC

```text
Finish them and include them in the review-fix commit.
```

## UNCOMMITTED_FIX_UNRELATED_LABEL

```text
No, unrelated
```

## UNCOMMITTED_FIX_UNRELATED_DESC

```text
Leave them unstaged and out of the review-fix commit.
```
