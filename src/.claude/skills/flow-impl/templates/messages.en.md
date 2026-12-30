## BATCH_RESUME_Q

```text
A previous batch for `{topic}` did not finish. What should this invocation do?
```

## BATCH_RESUME_HEADER

```text
Batch state
```

## BATCH_RESUME_RESUME_LABEL

```text
Resume
```

## BATCH_RESUME_RESUME_DESC

```text
Continue the previous batch (`{topic}`)
```

## BATCH_RESUME_RESET_LABEL

```text
Reset
```

## BATCH_RESUME_RESET_DESC

```text
Clear the persisted batch state and run only a single Story in this invocation
```

## GATE_FAILED

```text
Cannot start implementation.
Current state: {phase}:{status}
The topic must be in plan:confirmed or impl:in-progress.
codex "run the plan-review skill"
```

## STATE_TRANSITION_FAILED

```text
Phase transition failed (update-state exited non-zero).
Check dev-context.json permissions or disk state, then try again.
```

## STORY_START

```text
--- Starting Story {story_id}: {story_name} ---
```

## BRIEFING_TITLE

```text
## Pre-work Briefing: {story_id} {story_name}
```

## BRIEFING_OVERVIEW

```text
### Story Overview
- Type: {type}
- Goal: {goal}
```

## BRIEFING_PLAN_TITLE

```text
### Work Plan
```

## BRIEFING_FILES_TITLE

```text
### Affected Files
```

## BRIEFING_NEW_MARK

```text
[NEW]
```

## BRIEFING_CAVEATS_TITLE

```text
### Caveats
```

## AUTO_START_NOTICE

```text
auto_start mode: starting implementation without approval. (config.dev_impl.auto_start=true)
```

## BATCH_REASON_TEST_FAILURE

```text
test failure
```

## BATCH_REASON_REVIEW_ISSUE

```text
blocking review issue
```

## BATCH_REASON_CRITERIA

```text
completion criteria not met
```

## BATCH_REASON_COMMIT_REFUSED

```text
commit refused by user
```

## BATCH_REASON_NO_COMMIT_FIELD

```text
user declined to skip commit (no **Commit** field)
```

## CRITERIA_TITLE

```text
## Completion Criteria check results
```

## CRITERION_PASS

```text
[PASS] {criterion} — {evidence}
```

## CRITERION_FAIL

```text
[FAIL] {criterion} — {evidence}
```

## START_Q

```text
Start implementing {story_id} {story_name} with the work plan above? To change the plan, enter the change as the other answer.
```

## START_HEADER

```text
Start
```

## START_GO_LABEL

```text
Start
```

## START_GO_DESC

```text
Implement this Story.
```

## START_STOP_LABEL

```text
Stop
```

## START_STOP_DESC

```text
Implement nothing now. Run /flow-impl again to resume.
```

## NO_COMMIT_Q

```text
{story_id} has no **Commit** field. Skip the commit?
```

## NO_COMMIT_HEADER

```text
No commit
```

## NO_COMMIT_SKIP_LABEL

```text
Skip the commit
```

## NO_COMMIT_SKIP_DESC

```text
Mark the Story done without a commit.
```

## NO_COMMIT_STOP_LABEL

```text
Stop
```

## NO_COMMIT_STOP_DESC

```text
Do not mark the Story done.
```

## AUTO_COMMIT_DONE

```text
auto_commit: {commit_message}
```

## COMMIT_CONFIRM_TITLE

```text
Commit message for this Story:
```

## COMMIT_CONFIRM_SUBJECT

```text
  {commit_subject}
```

## COMMIT_CONFIRM_BODY

```text
  {commit_body}
```

## COMMIT_CONFIRM_FILES

```text
Files to stage: {files}
```

## COMMIT_CONFIRM_Q

```text
Commit this Story now? {commit_subject}
```

## COMMIT_CONFIRM_HEADER

```text
Commit
```

## COMMIT_CONFIRM_COMMIT_LABEL

```text
Commit
```

## COMMIT_CONFIRM_COMMIT_DESC

```text
Commit the files shown above.
```

## COMMIT_CONFIRM_SKIP_LABEL

```text
Skip
```

## COMMIT_CONFIRM_SKIP_DESC

```text
Mark the Story done without a commit.
```

## COMMIT_CONFIRM_STOP_LABEL

```text
Stop
```

## COMMIT_CONFIRM_STOP_DESC

```text
Do not commit and do not mark the Story done.
```

## STORY_COMPLETE_TITLE

```text
## Story Complete: {story_id} {story_name}
```

## WORK_SUMMARY_TITLE

```text
### Work Summary
```

## TEST_RESULTS

```text
### Test Results
- Tests: PASS ({passed} passed)
- Coverage: {coverage}%
```

## NEXT_STORY

```text
### Next Story
- {next_story}
- Continue with /flow-impl.
```

## BATCH_COMPLETE_TITLE

```text
## Batch Complete
```

## BATCH_COMPLETE_COUNT

```text
Completed {count} Stories:
```

## BATCH_STORY_LINE

```text
  [x] Story {story_number}: {story_name}
```

## BATCH_COMPLETE_NEXT

```text
Next: /flow-review
```

## BATCH_STOPPED_TITLE

```text
## Batch Stopped at Story {story_id}: {story_name}
```

## BATCH_STOPPED_REASON

```text
Reason: {reason}
```

## BATCH_STOPPED_DONE

```text
Completed before stopping:
```

## BATCH_STOPPED_RESUME

```text
Resume after fixing the issue:
  /flow-impl          Resume from the failed Story
  /flow-impl --all    Re-run batch from the failed Story
```

## BATCH_REASON_SNAPSHOT_FAILED

```text
baseline recording failed
```

## BATCH_REASON_REPORT_CHECK

```text
completion report check failed ({codes})
```

## BATCH_REASON_RETEST

```text
retest failed ({codes})
```

## BATCH_REASON_COMMIT_CHECK

```text
commit check failed ({codes})
```

## BATCH_REASON_COMMIT_COMMAND

```text
commit command failed
```

## CODES_EXECUTION_FAILURE

```text
execution failure
```

## CHECK_FAILED_TITLE

```text
Story {story_id} check failed: {step}
```

## CHECK_PROBLEM

```text
  - {code}: {detail}
```

## CHECK_RUN_FAILED

```text
  story-check.js {subcommand} did not run correctly (exit {exit_code}): {output}
```

## ACCEPTANCE_LINE_MISSING

```text
evidence-not-available: the prompt Story has no Acceptance line. Add an `Acceptance: N/M eval 통과` line to its Completion Criteria and run again.
```

## COMMIT_COMMAND_FAILED

```text
git commit failed: {output}
No commit was created. The Story files staged for the commit stay staged; check them with git status.
```

## COMMIT_MISMATCH_NOTICE

```text
The commit {sha} does not match the checked files, so completion was not recorded. The commit was not reverted.
Mismatched: {paths}
```

## COMMIT_MARKER_MISSING

```text
The commit call ended without a result marker. Current HEAD: {head}
Check whether the commit was created; the next run classifies it.
```

## RECORD_CONFIRM_Q

```text
Story {story_id} looks committed already (HEAD {sha}) but its completion was not recorded in the plan. Record it as complete?
```

## RECORD_CONFIRM_HEADER

```text
Record
```

## RECORD_CONFIRM_RECORD_LABEL

```text
Record completion
```

## RECORD_CONFIRM_RECORD_DESC

```text
Mark the Story complete with the HEAD commit, without implementing it again.
```

## RECORD_CONFIRM_RERUN_LABEL

```text
Run again
```

## RECORD_CONFIRM_RERUN_DESC

```text
Run the Story again from the start. Earlier attempt records move to story-reports/attempts/.
```

## STORY_ALREADY_COMPLETE

```text
Story {story_id} is already complete. It will not run again.
```

## HISTORY_MISMATCH

```text
Story {story_id} is marked complete, but its commit {sha} is not an ancestor of HEAD. Check the branch history and the plan document, then run again.
```

## CURRENT_STORY_DRIFT

```text
Warning: currentStory is {current_story}, but the plan document says the next Story is {story_id}. Following the plan document.
```

## BATCH_REASON_HISTORY_MISMATCH

```text
completed Story commit is not an ancestor of HEAD
```

## ALL_STORIES_COMPLETE

```text
All Stories in the plan are complete. Next: /flow-review
```

## RECORDED_FROM_COMMIT

```text
Recorded completion from the existing commit {sha} without running the Story again.
```

## RETEST_COMMAND_REFUSED

```text
Retest not run: {command}
The commands are blank or contain a control character or shell metacharacter, belong to a prompt Story, or were not approved. Record plain test commands (preferably the verification commands the plan's Completion Criteria name) in the report testRuns, then run again.
```

## BATCH_REASON_RETEST_REFUSED

```text
retest command refused
```

## RERUN_CLEAN_TREE

```text
Before running Story {story_id} again, revert or set aside its working-tree changes (and unstage them). Otherwise the new baseline includes them and the rerun stops with no-change or baseline-overlap.
```

## RETEST_APPROVE_Q

```text
Files changed after the completion report check, so Story {story_id} must rerun the report's test commands. Some or all of them are not verification commands named in the plan's Completion Criteria. Run them? {commands}
```

## RETEST_APPROVE_HEADER

```text
Retest
```

## RETEST_APPROVE_RUN_LABEL

```text
Run
```

## RETEST_APPROVE_RUN_DESC

```text
Run the commands from the repository root and record the results.
```

## RETEST_APPROVE_STOP_LABEL

```text
Stop
```

## RETEST_APPROVE_STOP_DESC

```text
Do not run them. The Story stops before the commit.
```

## LOCAL_DIR_MISSING

```text
Topic {topic} has no local folder (localDir); it still uses the old folder layout.
Move it to the new layout with node .harness/scripts/dev-context.js migrate-layout, then run /flow-impl again.
```

## TRACKED_DIR_UNEXPECTED

```text
The tracked topic folder (the folder of the plan field) is {tracked_dir}, not {expected}, so no Story was run.
Check the topic's plan field with node .harness/scripts/dev-context.js read --topic={topic} --field=plan; if the topic still uses the old folder layout, move it with node .harness/scripts/dev-context.js migrate-layout, then run /flow-impl again.
```

## COMMIT_CONFIRM_TRACKED

```text
Also committed when changed: {tracked_dir} (plan progress marks)
```

## TRACKED_ADD_FAILED

```text
Could not stage the changes in the tracked topic folder {tracked_dir}; nothing was committed.
{output}
Check git status for that folder, then run /flow-impl again.
```
