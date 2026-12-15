## SPEC_REVIEW_TARGET

```text
The reviewed spec path ({reviewed_path}) differs from the path registered for the current topic ({current_topic}): {registered_path}.
Confirm which topic should get the specReview update:
  1. {current_topic} (ignore the registered path)
  2. Do not update
```

## REVIEW_NO_LOCAL_DIR

```text
Topic {topic} has no local folder (localDir), so the spec review report was not written.
Move the topic to the new layout with node .harness/scripts/dev-context.js migrate-layout, then run the spec review again.
```
