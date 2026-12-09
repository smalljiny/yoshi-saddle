## BACKLOG_MULTIPLE

```text
There are several topics in the backlog. Specify a topic: /flow-spec <topic>
```

## ISSUE_TOPICS_MULTIPLE

```text
Several topics started from issue #{issue}: {topics}
Choose one and run /flow-spec <topic>.
```

## ISSUE_READ_FAILED

```text
Cannot read issue #{issue}: {error}
Check `gh auth status` and the issue number, or pass a descriptive topic name: /flow-spec <topic>
```

## TOPIC_NAME_Q

```text
Choose a topic name for issue #{issue} ({title}). It is used for the branch, worktree, and document folders.
```

## TOPIC_NAME_HEADER

```text
Topic name
```

## TOPIC_NAME_REJECTED

```text
Stopped: no valid topic name for issue #{issue}. A name is English kebab-case with 2 to 5 words and is not already used. Run /flow-spec <topic> with a name, or /flow-spec {issue} again.
```

## TOPIC_REQUIRED

```text
Specify a topic: /flow-spec <topic>
```

## SPEC_ALREADY_CONFIRMED

```text
The spec is already confirmed.
```

## RESEARCH_NO_ADAPTER

```text
No search-adapter skill is installed, so research is skipped.
```

## RESEARCH_ASK_Q

```text
Run web research on this topic before writing the spec?
```

## RESEARCH_ASK_HEADER

```text
Research
```

## RESEARCH_ASK_YES_LABEL

```text
Yes, run research
```

## RESEARCH_ASK_YES_DESC

```text
Run web research before brainstorming
```

## RESEARCH_ASK_NO_LABEL

```text
No, start brainstorming
```

## RESEARCH_ASK_NO_DESC

```text
Skip research and go straight to brainstorming
```

## RESEARCH_QUERY_Q

```text
Run research with this query? {query}
```

## RESEARCH_QUERY_HEADER

```text
Query
```

## RESEARCH_QUERY_USE_LABEL

```text
Use the proposed query
```

## RESEARCH_QUERY_USE_DESC

```text
Proceed with the generated query
```

## RESEARCH_QUERY_CANCEL_LABEL

```text
Cancel research
```

## RESEARCH_QUERY_CANCEL_DESC

```text
Continue to brainstorming without research
```

## RESEARCH_NO_FILE

```text
There is no research result file, so the work continues without research context.
```

## DRAFT_WRITTEN

```text
The spec draft has been written: docs/_local/backlog/{topic}/spec.md

Run the review:
  {manual_command}

When the review is done and a spec-review-*.md file exists, run /flow-spec again.
```

## DRAFT_WRITTEN_NO_COMMAND

```text
The spec draft has been written: docs/_local/backlog/{topic}/spec.md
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
A new review round is open. Run /flow-spec again to review it.
```

## SPEC_CONFIRMED

```text
The spec is confirmed.
  Spec: docs/_local/backlog/{topic}/spec.md
  Review: docs/_local/backlog/{topic}/spec-review-{timestamp}.md
```

## SPLIT_TITLE

```text
# Split Analysis
```

## SPLIT_RECOMMENDATION_LINE

```text
{recommendation} — {reason}
```

## SPLIT_SINGLE

```text
Proceed as a single topic
```

## SPLIT_RECOMMENDED

```text
Split recommended
```

## SUBTOPICS_TITLE

```text
Proposed sub-topics:
```

## SUBTOPIC_ITEM

```text
  {number}. {sub_topic}: {scope}
```

## SPLIT_APPROVE_Q

```text
Approve?
```

## NEXT_PLAN

```text
Next: create the implementation plan with /flow-plan or /flow-plan {topic}.
```

## EARLY_WARNING_TITLE

```text
Early warning: the spec review loop is not converging.
```

## EARLY_WARNING_COUNT

```text
- NOT READY reviews: {count} (more than 3)
```

## EARLY_WARNING_LINES

```text
- Spec lines: {current} (more than 1.5 times the baseline of {baseline})
```

## EARLY_WARNING_Q

```text
How should this NOT READY review be handled?
```

## EARLY_WARNING_HEADER

```text
Warning
```

## EARLY_WARNING_REWORK_LABEL

```text
Rework the spec
```

## EARLY_WARNING_REWORK_DESC

```text
Stop without applying the fixes, check how the spec is written, and rewrite it (state becomes spec:drafting)
```

## EARLY_WARNING_CONTINUE_LABEL

```text
Continue
```

## EARLY_WARNING_CONTINUE_DESC

```text
Classify, record, and apply this review's Required Fixes as usual
```

## EARLY_WARNING_STOP_LABEL

```text
Stop
```

## EARLY_WARNING_STOP_DESC

```text
Stop without applying the fixes; the state stays spec:reviewing and the next run asks again
```

## REJECT_FIX_Q

```text
Reject Required Fix {fix_id}?
  Fix: {fix}
  Reason: {reason}
```

## REJECT_FIX_HEADER

```text
Reject fix
```

## REJECT_FIX_REJECT_LABEL

```text
Reject
```

## REJECT_FIX_REJECT_DESC

```text
Record it as rejected with the reason and leave the targeted spec line unchanged
```

## REJECT_FIX_ACCEPT_LABEL

```text
Accept
```

## REJECT_FIX_ACCEPT_DESC

```text
Record it as accepted and apply the fix to the spec
```

## REWORK_STOPPED

```text
Stopped without applying the review. Rewrite the spec, then run /flow-spec again; a Reset is recorded before the next review request.
```

## REVIEW_STOPPED

```text
Stopped without applying the review for {topic}. The state stays spec:reviewing; run /flow-spec again to answer the early warning again.
```

## DECISIONS_INCOMPLETE

```text
The decision record for {topic} is incomplete. Missing: {missing}
Fix spec-decisions.md in the topic folder directly (add the missing decision rows or Anchor blocks), then run /flow-spec again.
```

## REPORT_NO_DECISION

```text
Cannot read a decision from the selected review report: {report}
Check the report's `- Decision:` line, then run /flow-spec again.
```
