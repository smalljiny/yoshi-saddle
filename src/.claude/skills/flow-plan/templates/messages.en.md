## TOPIC_NOT_IN_BACKLOG

```text
'{topic}' has no confirmed spec to plan (the topic is not registered or docs/topics/{topic}/spec.md is missing).
Write its spec first with /flow-spec {topic}.
```

## NO_BACKLOG_TOPIC

```text
There is no topic with a confirmed spec to plan. Run /flow-spec <topic> first.
```

## BACKLOG_LIST_TITLE

```text
Topics with a confirmed spec:
```

## BACKLOG_LIST_ITEM

```text
  {number}. {topic}
```

## TOPIC_SELECT_Q

```text
Which topic should be planned? For a listed topic that is not among the options, enter its number as the other answer.
```

## TOPIC_SELECT_HEADER

```text
Topic
```

## GATE_FAILED

```text
Cannot create the plan.
Current state: {phase}:{status}
The topic must be in spec:confirmed.
Run /flow-spec {topic} first and pass the spec review.
```

## TOPIC_SWITCH_Q

```text
The current topic is {current_topic}. Switch to {topic}?
```

## TOPIC_SWITCH_HEADER

```text
Switch topic
```

## TOPIC_SWITCH_SWITCH_LABEL

```text
Switch
```

## TOPIC_SWITCH_SWITCH_DESC

```text
Make {topic} the current topic and write its plan.
```

## TOPIC_SWITCH_KEEP_LABEL

```text
Do not switch
```

## TOPIC_SWITCH_KEEP_DESC

```text
Keep {current_topic} and stop.
```

## SWITCH_DECLINED

```text
plan-review resolves the spec from current_topic.
To run plan-review for {topic}, switch current_topic first:
  /flow-topic switch {topic}
Then run /flow-plan again.
```

## PLAN_WRITTEN

```text
The implementation plan has been written: docs/topics/{topic}/implementation-plan.md

Run the plan-review:
  {manual_command}

When the review is done and a plan-review-*.md file exists, run /flow-plan again.
```

## PLAN_WRITTEN_NO_COMMAND

```text
The implementation plan has been written: docs/topics/{topic}/implementation-plan.md
```

## AUTO_REVIEW_MAX

```text
Auto-review Stopped at attempt 3. Maximum attempts reached.
Continue manually:
  {manual_command}
```

## AUTO_REVIEW_MAX_NO_COMMAND

```text
Auto-review Stopped at attempt 3. Maximum attempts reached.
A new review round is open. Run /flow-plan again to review it.
```

## PLAN_CONFIRMED_READY

```text
You can start `/flow-impl`.
```

## PLAN_REENTRY_MISMATCH

```text
The topic state and the selected plan-review report do not match, so the plan flow stopped.
  State: {state}
  Report: {report}
Check the topic state and the planReview field, then run /flow-plan again.
```

## REPORT_NO_DECISION

```text
Cannot read a decision from the selected review report: {report}
Check the report's `- Decision:` line, then run /flow-plan again.
```

## REPORT_NONE

```text
(none)
```

## LOCAL_DIR_MISSING

```text
Topic {topic} has no local folder (localDir); it still uses the old folder layout.
Move it to the new layout with node .harness/scripts/dev-context.js migrate-layout, then run /flow-plan {topic} again.
```

## PLAN_COMMITTED

```text
The implementation plan is committed to the base branch: {sha} ({push_state})
```

## PLAN_COMMIT_FAILED

```text
The plan for {topic} is confirmed, but implementation-plan.md is not yet committed and pushed to the base branch.
The state stays confirmed. Fix the problem below, then run /flow-plan {topic} again to resume from the step left undone.
```

## PLAN_COMMIT_BRANCH_MISMATCH

```text
Topic documents are committed from a checkout of the base branch {base_branch}, and this checkout is on another branch.
Run /flow-plan {topic} again in the checkout that has {base_branch} checked out (usually the main checkout), or check out {base_branch} here when no other worktree holds it.
```

## PLAN_COMMIT_PUSH_REJECTED

```text
The remote base branch is ahead of this checkout. Nothing was rebased.
Update {base_branch} yourself (for example, pull with rebase), then run /flow-plan {topic} again to push.
```

## SPEC_NOT_COMMITTED

```text
The spec for {topic} is confirmed but not yet committed and pushed to the base branch, so planning stopped.
The state is unchanged. Fix the problem below, then run /flow-plan {topic} again.
```
