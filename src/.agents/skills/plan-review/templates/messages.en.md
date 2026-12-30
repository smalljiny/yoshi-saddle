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
