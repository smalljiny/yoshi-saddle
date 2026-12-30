## NO_TOPIC

```text
There is no topic to generate a reference document for.
```

## REENTRY_Q

```text
The topic is already in docs:generated state. Run again?
```

## REENTRY_HEADER

```text
Run again
```

## REENTRY_RERUN_LABEL

```text
Run again
```

## REENTRY_RERUN_DESC

```text
Update the reference documents and create a new commit.
```

## REENTRY_STOP_LABEL

```text
Stop
```

## REENTRY_STOP_DESC

```text
Change nothing.
```

## REVIEW_RECORD_REQUIRED

```text
The review completion record is not usable, so /flow-docs cannot start (condition {condition}: {reason}).
Recorded value: {report_path}
Run /flow-review again, then run /flow-docs. A topic whose review report was written before this check was added also needs only one more /flow-review run to record it.
```

## REVIEW_REASON_EMPTY

```text
no review report is recorded for this round
```

## REVIEW_REASON_FORMAT

```text
the path is not review-report-<YYMMDDHHmmss>.md in the topic's local folder
```

## REVIEW_REASON_MISSING

```text
the report file does not exist
```

## VERIFY_SKIP_Q

```text
⚠ /flow-verify has not passed. Continue?
```

## VERIFY_SKIP_HEADER

```text
Verification
```

## VERIFY_SKIP_STOP_LABEL

```text
Stop
```

## VERIFY_SKIP_STOP_DESC

```text
Run /flow-verify first, then run /flow-docs again.
```

## VERIFY_SKIP_CONTINUE_LABEL

```text
Continue
```

## VERIFY_SKIP_CONTINUE_DESC

```text
Write the documents without a passing verification.
```

## BASE_BRANCH_Q

```text
The git diff result against {base_branch} is empty. Which base branch should be compared? To use another branch, enter its name as the other answer.
```

## BASE_BRANCH_HEADER

```text
Base branch
```

## BASE_BRANCH_KEEP_LABEL

```text
Keep {base_branch}
```

## BASE_BRANCH_KEEP_DESC

```text
Continue with no changed files.
```

## BASE_BRANCH_STOP_LABEL

```text
Stop
```

## BASE_BRANCH_STOP_DESC

```text
Change nothing.
```

## NO_CHANGES_Q

```text
⚠ No changed files (sourceFilter: {source_filter}). Continue?
```

## NO_CHANGES_HEADER

```text
No changes
```

## NO_CHANGES_STOP_LABEL

```text
Stop
```

## NO_CHANGES_STOP_DESC

```text
Change nothing.
```

## NO_CHANGES_CONTINUE_LABEL

```text
Continue
```

## NO_CHANGES_CONTINUE_DESC

```text
Compare the spec with an empty change set.
```

## DISCREPANCY_TITLE

```text
Spec-implementation discrepancies:
```

## GOAL_CHANGE_MARK

```text
⚠ implementation goal change
```

## GOAL_CHANGE_STOP

```text
⚠ The spec change alters the implementation goals.
Stopping /flow-docs. Review again starting from /flow-plan or /flow-review.
```

## SPEC_APPLY_Q

```text
Apply the listed discrepancies to spec.md?
```

## SPEC_APPLY_HEADER

```text
Spec update
```

## SPEC_APPLY_APPLY_LABEL

```text
Apply
```

## SPEC_APPLY_APPLY_DESC

```text
Correct every listed item.
```

## SPEC_APPLY_SKIP_LABEL

```text
Skip
```

## SPEC_APPLY_SKIP_DESC

```text
Leave the spec as it is and continue.
```

## NO_DISCREPANCY

```text
No spec-implementation discrepancies.
```

## CANDIDATES_TITLE

```text
Update candidates:
```

## CANDIDATE_ITEM

```text
  {number}. {path} — {reason}
```

## CANDIDATE_NEW_ITEM

```text
  {number}. (new file needed) {name} — {reason}
```

## CANDIDATES_Q

```text
Proceed with the update candidates above? To change the list, enter `- 2` to remove, `+ docs/specs/qux.md` to add, or a whole new list as the other answer.
```

## CANDIDATES_HEADER

```text
Candidates
```

## CANDIDATES_PROCEED_LABEL

```text
Proceed
```

## CANDIDATES_PROCEED_DESC

```text
Update the documents in the list.
```

## CANDIDATES_STOP_LABEL

```text
Stop
```

## CANDIDATES_STOP_DESC

```text
Write no document.
```

## NEW_FILE_Q

```text
Save the new document as {suggested_name}.md? To use another name, enter it as the other answer.
```

## NEW_FILE_HEADER

```text
File name
```

## NEW_FILE_SAVE_LABEL

```text
Save with this name
```

## NEW_FILE_SAVE_DESC

```text
Create docs/specs/{suggested_name}.md.
```

## NEW_FILE_STOP_LABEL

```text
Stop
```

## NEW_FILE_STOP_DESC

```text
Write no document.
```

## FILE_EXISTS_Q

```text
docs/specs/{name}.md already exists. Overwrite it? To use another name, enter it as the other answer.
```

## FILE_EXISTS_HEADER

```text
File exists
```

## FILE_EXISTS_STOP_LABEL

```text
Stop
```

## FILE_EXISTS_STOP_DESC

```text
Keep the existing document and write nothing.
```

## FILE_EXISTS_OVERWRITE_LABEL

```text
Overwrite
```

## FILE_EXISTS_OVERWRITE_DESC

```text
Replace the existing document.
```

## REP_DOC_Q

```text
Which document should be recorded as the representative document (refDoc)?
```

## REP_DOC_HEADER

```text
Ref doc
```

## REP_DOC_SELECTED

```text
Representative document: docs/specs/{selected}.md
```

## DOCS_COMPLETE

```text
Done.
  Updated files:  {files}
  Representative: docs/specs/{representative_name}.md
  Status:         docs:generated

Next: create the PR with /flow-pr.
```

## BASE_NOT_CONFIGURED

```text
The base branch is not configured. Set config.git.baseBranch with /flow-setup git, then run this again.
```

## INVALID_TOPIC

```text
Invalid topic name: {topic}. Only letters, digits, hyphens, and underscores are allowed.
```

## SPEC_NOT_FOUND

```text
Spec not found ({spec}): it is not in the working tree, in the commit that deleted it, or in HEAD. Continuing without spec reconciliation.
```

## TOPIC_DOCS_DELETED

```text
Deleted the topic documents in the same commit: {topic_dir}
```
