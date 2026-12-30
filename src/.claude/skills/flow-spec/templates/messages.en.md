## BACKLOG_MULTIPLE

```text
There are several topics in the spec phase. Specify a topic: /flow-spec <topic>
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
{reason} Run web research on this topic before writing the spec?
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
Run web research before comparing approaches
```

## RESEARCH_ASK_NO_LABEL

```text
No, continue without research
```

## RESEARCH_ASK_NO_DESC

```text
Skip research and go on to comparing approaches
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
Go on to comparing approaches without research
```

## RESEARCH_NO_FILE

```text
The research report could not be created. If research content remains in the conversation, the work continues using only its facts.
```

## DRAFT_WRITTEN

```text
The spec draft has been written: docs/topics/{topic}/spec.md

Run the review:
  {manual_command}

When the review is done and a spec-review-*.md file exists, run /flow-spec again.
```

## DRAFT_WRITTEN_NO_COMMAND

```text
The spec draft has been written: docs/topics/{topic}/spec.md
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
  Spec: docs/topics/{topic}/spec.md
  Review: docs/_local/topics/{topic}/spec-review-{timestamp}.md
  Base branch commit: {sha} ({push_state})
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
Split analysis result: {recommendation}. Approve it? To change the split or the sub-topics, enter the change as the other answer.
```

## SPLIT_APPROVE_HEADER

```text
Split
```

## SPLIT_APPROVE_APPROVE_LABEL

```text
Approve
```

## SPLIT_APPROVE_APPROVE_DESC

```text
Follow the recommendation above.
```

## SPLIT_APPROVE_DECLINE_LABEL

```text
Do not split
```

## SPLIT_APPROVE_DECLINE_DESC

```text
Continue with the spec as a single topic.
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

## SPEC_COMMIT_FAILED

```text
The spec for {topic} is confirmed, but its documents are not yet committed and pushed to the base branch.
The state stays confirmed. Fix the problem below, then run /flow-spec {topic} again to resume from the step left undone.
```

## SPEC_COMMIT_BRANCH_MISMATCH

```text
Topic documents are committed from a checkout of the base branch {base_branch}, and this checkout is on another branch.
Run /flow-spec {topic} again in the checkout that has {base_branch} checked out (usually the main checkout), or check out {base_branch} here when no other worktree holds it.
```

## SPEC_COMMIT_PUSH_REJECTED

```text
The remote base branch is ahead of this checkout. Nothing was rebased.
Update {base_branch} yourself (for example, pull with rebase), then run /flow-spec {topic} again to push.
```

## SPLIT_PARENT_RETIRED

```text
Removed the parent spec folder docs/topics/{topic}/ from the base branch: {sha}
```

## SPLIT_RETIRE_FAILED

```text
The parent spec folder docs/topics/{topic}/ was not removed from the base branch.
The topic stays registered. Fix the problem below, then run /flow-spec {topic} again; it resumes the removal.
```

## SPLIT_PARENT_UNTRACKED_LEFT

```text
  Untracked file left in the removed folder (delete it yourself if no longer needed): {path}
```

## SPEC_FILE_MISSING

```text
The confirmed spec docs/topics/{topic}/spec.md is missing from the working tree but is still committed on HEAD.
It is not treated as a retired split parent, and nothing was committed or removed.
Restore it with git restore --staged --worktree -- 'docs/topics/{topic}', then run /flow-spec {topic} again.
```

## SPEC_NOT_TRACKED_LAYOUT

```text
The spec of {topic} is not in the tracked topic folder (spec field: {spec}).
Run node .harness/scripts/dev-context.js migrate-layout first, then run /flow-spec {topic} again.
```

## STATE_UNKNOWN

```text
{topic} is in a state /flow-spec does not handle: {phase}:{status}. Nothing was changed.
Check the topic state, then run /flow-spec {topic} again.
```

## PHASE_NOT_SPEC

```text
{topic} is no longer in the spec phase (current state: {phase}:{status}). Nothing was changed.
Next command: {command}
```

## SPLIT_CONFLICT_REGISTERED

```text
  {sub_topic} is already a registered topic.
```

## SPLIT_CONFLICT_FOREIGN

```text
  {sub_topic} is registered but was not created by this split (splitFrom: {split_from}).
```

## SPLIT_CONFLICT_HISTORY

```text
  {sub_topic} was used by an earlier topic whose spec is in the git history.
```

## SPLIT_CONFLICT_PATH

```text
  {path} already exists and was not created by this split.
```

## SPLIT_APPROVAL_NOT_RECORDED

```text
The split of {topic} was not recorded because of the name conflicts above. Nothing was written.
Free the names or remove the folders, then run /flow-spec {topic} again; the split check asks again.
```

## SPLIT_RESUME_CONFLICT

```text
The split of {topic} stopped because of the conflicts above. Nothing was registered or removed.
Resolve them, then run /flow-spec {topic} again. To drop the split instead, clear the split record:
  node .harness/scripts/dev-context.js set-field --topic={topic} --field=splitTopics --value=null
```

## SPLIT_PLAN_SCOPE_MISSING

```text
The split of {topic} stopped: {path} has no scope line for {sub_topics}. Nothing was registered or removed.
Restore the lines (- <name>: <scope>), then run /flow-spec {topic} again. To drop the split instead, clear the split record:
  node .harness/scripts/dev-context.js set-field --topic={topic} --field=splitTopics --value=null
```

## SPLIT_SUBTOPICS_REMAINING

```text
The split of {topic} is waiting for these sub-topic drafts: {sub_topics}
Run /flow-spec {topic} again to continue the split.
```

## SPLIT_PARENT_STAGED

```text
Staged changes remain under docs/topics/{topic}/, so nothing was removed:
{paths}
Unstage them (for example, git restore --staged -- 'docs/topics/{topic}'), then run /flow-spec {topic} again.
```

## SPLIT_PARENT_DELETE_FAILED

```text
  Not removed: {path} ({error})
```

## SPLIT_PARENT_DELETE_STOPPED

```text
The parent {topic} stays registered with its split record. Fix the problem above, then run /flow-spec {topic} again to finish the cleanup.
```

## SPLIT_PARENT_REMOVED_UNCOMMITTED

```text
Removed the uncommitted parent {topic}: docs/topics/{topic}/, {local_dir}, and its registration. No commit was made.
Continue each sub-topic with /flow-spec <sub-topic>.
```
