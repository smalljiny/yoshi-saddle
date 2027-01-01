## REVIEW_TOPIC_NOT_REGISTERED

```text
Topic {topic} is not registered in dev-context.json, so the plan was not reviewed. (given path: `{explicit_path}`)
No report or state was written. Check the path, or run the review in the checkout where the topic is registered.
```

## REVIEW_PLAN_PATH_MISMATCH

```text
The given plan path is not the plan registered for topic {topic}, so the plan was not reviewed. (given path: `{explicit_path}`, registered path: `{registered_path}`)
No report or state was written. Check the path and the plan registered for the topic, then run the review again.
```

## REVIEW_NO_LOCAL_DIR

```text
Topic {topic} has no local folder (localDir), so the plan review report was not written.
Move the topic to the new layout with node .harness/scripts/dev-context.js migrate-layout, then run the plan review again.
```

## REVIEW_STATE_CONFIRMED

```text
Topic {topic} is in plan:confirmed: the plan is already confirmed, so it was not reviewed.
No report or state was written.
To review it again, run these two commands in order. Run the second one only after the first one succeeds.
node .harness/scripts/dev-context.js set-field --topic={topic} --field=reviewBaseline --value={baseline}
node .harness/scripts/dev-context.js force-state --topic={topic} --phase=plan --status=reviewing
If you skip the first command, an earlier READY report can be selected again and the plan can be confirmed without a new review.
Do not run them when the topic is already being implemented in a worktree. Each checkout keeps its own state, so the topic can still show plan:confirmed here.
```

## REVIEW_STATE_READY

```text
Topic {topic} is in plan:ready: no review round is open, so the plan was not reviewed.
No report or state was written.
Open a review round with /flow-plan {topic}.
```

## REVIEW_STATE_STARTED

```text
Topic {topic} is in {state}: implementation has started, so the plan cannot be reviewed again.
No report or state was written.
```

## REVIEW_STATE_OTHER

```text
Topic {topic} is in {state}: a plan cannot be reviewed in this state.
No report or state was written.
Continue with /flow-plan {topic}.
```

## REVIEW_RESULT_NOT_RECORDED

```text
The decision for topic {topic} is {decision}, but it was not recorded: during the review the state stopped being plan:reviewing or could not be read. (current state: {state})
The report, planReview, and the state were not written.
```
