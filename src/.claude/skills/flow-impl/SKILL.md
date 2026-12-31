---
version: 12
name: flow-impl
description: Execute Stories from the implementation plan. Supports `--all` for sequential batch execution of all remaining Stories. Automatically invokes tdd-specialist and code-reviewer per Story. Stops after one Story by default; `--all` or `config.dev_impl.batch_mode=true` runs all remaining Stories sequentially.
origin: harness
user-invocable: true
---

# /flow-impl

Execute Stories from the implementation plan one at a time, or all at once in batch mode.

## Usage

```
/flow-impl               Auto-select the next incomplete Story
/flow-impl "Story 1"     Run by specific Story name
/flow-impl S2            Run by Story ID
/flow-impl --all         Run all remaining incomplete Stories sequentially (batch mode)
```

## Execution Flow

### 1. Read Context, Parse Flags, and Gate Check

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-impl/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-impl/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

**Answer-required check** (used by every question below that names it): run this check first and print the question only if it passes. Before printing the question (for a mixed block, before its first line), run this Bash command with the IDs listed for that question (and the IDs of messages you will read to fill its placeholders):

```bash
grep -hxE '## (<ID1>|<ID2>|...)' .claude/skills/flow-impl/templates/messages.<lang>.md .claude/skills/flow-impl/templates/messages.en.md
```

An ID that appears in neither file's output cannot be obtained. Check only the IDs you will actually display in the current branch, after computing the items to display. If any cannot be obtained, do not print the question or any part of its block: output `[missing catalog: <path>]` once when the `en` file is missing, otherwise `[missing message: <ID>]` for each missing ID, then stop without waiting for input. After that stop, do not perform the follow-up actions named for that question (no commits, plan or state updates, or later Stories after that point). Work already finished before the question stays as it is.

1. Parse invocation flags — determine batch mode once before any Story runs:
   - Check if `--all` is present in `$ARGUMENTS`
   - Read batch mode config:
     ```bash
     node .harness/scripts/dev-context.js read --field=config.dev_impl.batch_mode
     ```
   - Set `batch = true` if `--all` is present OR (`batch_mode == "true"` AND no explicit Story ID/name argument is given). An explicit Story argument (e.g. `S2`) always runs a single Story regardless of `batch_mode`. Carry this value through all subsequent steps.

   **`currentBatchRunning` lifecycle:**
   - (a) If `batch == true`, read `current_topic` and persist batch state (anticipates item 2):
     ```bash
     node .harness/scripts/dev-context.js read --field=current_topic
     node .harness/scripts/dev-context.js set-field --field=config.dev_impl.currentBatchRunning --value=true
     node .harness/scripts/dev-context.js set-field --field=config.dev_impl.currentBatchTopic --value=<current_topic>
     ```
   - (b) If `batch == false`, check for a stale batch state:
     - **명시적 Story 인자가 주어진 경우 stale 감지를 건너뛴다** (explicit-Story-wins). 이 호출이 Step 11에 도달하면 `currentBatchRunning`은 그때 초기화된다. 배치를 재개하려면 이후 `/flow-impl --all`을 사용한다.
     - 그 외에는 stale 감지를 수행한다:
     ```bash
     node .harness/scripts/dev-context.js read --field=config.dev_impl.currentBatchRunning
     ```
     - `"true"` (정확히 일치) → stale batch state detected. Also read `currentBatchTopic` and current active topic:
       ```bash
       node .harness/scripts/dev-context.js read --field=config.dev_impl.currentBatchTopic
       node .harness/scripts/dev-context.js read --field=current_topic
       ```
       - If `currentBatchTopic` ≠ `current_topic` → **topic mismatch**: silently reset both fields and continue as single-Story:
         ```bash
         node .harness/scripts/dev-context.js set-field --field=config.dev_impl.currentBatchRunning --value=false
         node .harness/scripts/dev-context.js set-field --field=config.dev_impl.currentBatchTopic --value=false
         ```
       - If topic matches (or `currentBatchTopic` is empty) → call `AskUserQuestion` with {{ask:BATCH_RESUME|RESUME|RESET}} (`{topic}` is `currentBatchTopic`, or `current_topic` when it is empty). Answer-required IDs: `BATCH_RESUME_Q`, `BATCH_RESUME_HEADER`, `BATCH_RESUME_RESUME_LABEL`, `BATCH_RESUME_RESUME_DESC`, `BATCH_RESUME_RESET_LABEL`, `BATCH_RESUME_RESET_DESC`. Apply the answer-required check; if it stops, do not reset or persist batch state and do not run any Story.
         - `RESUME` (Recommended): override `batch = true`, then execute (a) above
         - `RESET`: run both reset commands above; continue as single-Story
     - 그 외 모든 값(empty string, `"false"`, 기타) → not stale; continue as single-Story

2. Get the current topic from dev-context.json:
   ```bash
   node .harness/scripts/dev-context.js read --field=current_topic
   ```

3. Read `phase` and `status`:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
   node .harness/scripts/dev-context.js read --topic=<topic> --field=status
   ```

4. Gate + transition: check `phase:status` against the table below. The table is exhaustive — any state not listed stops with the gate failure message.

   | `phase:status` | 동작 |
   |----------------|------|
   | `plan:confirmed` | `node .harness/scripts/dev-context.js update-state --topic=<topic> --phase=impl --status=in-progress` 호출 → 이어서 다음 단계로 진행 |
   | `impl:in-progress` | 그대로 다음 단계로 진행 (no-op) |
   | (그 외) | 아래 메시지를 출력하고 정지 |

   `(그 외)` 행의 게이트 실패 메시지: output {{msg:GATE_FAILED}}. `{phase}` and `{status}` are the values read above.

   **update-state 실패 처리**: `plan:confirmed` 행에서 `update-state` 호출이 비-zero exit이면 즉시 정지하고 {{msg:STATE_TRANSITION_FAILED}}를 출력한다. `currentBatchRunning`·`currentBatchTopic`은 정리하지 않는다 — Step 11 미도달로 stale 상태가 유지되어 다음 호출에서 재개 다이얼로그가 자연스럽게 발동한다.

5. Get the plan path, classify every Story, and determine which Story to run:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=plan
   node .harness/scripts/dev-context.js read --topic=<topic> --field=currentStory
   ```

   **Classify every Story** of the plan, in plan order, before selecting one. `<story_id>` is `S<N>` for `### [ ] Story N` / `### [x] Story N`, `<topic_dir>` is the topic's local folder for Story reports (`node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir`), `<tracked_dir>` is the directory part of the `plan` field (the tracked topic folder `docs/topics/<topic>`, which holds the plan), and the Done line is the Story block's `- **Done**:` line. When the `localDir` read exits non-zero or prints an empty line, the topic still uses the old folder layout: output {{msg:LOCAL_DIR_MISSING}} (`{topic}` is the topic) and stop before classifying. Then compare `<tracked_dir>` with the expected value `docs/topics/<topic>`: when they are not exactly equal (including an empty `plan` field or a plan path with no directory part), output {{msg:TRACKED_DIR_UNEXPECTED}} (`{tracked_dir}` is `<tracked_dir>`, or `-` when it is empty; `{expected}` is `docs/topics/<topic>`; `{topic}` is the topic) and stop before classifying. `<tracked_dir>` is passed to `story-check --tracked-dir` and to `git add` in Step 8, so any other folder is never used. The table is exhaustive:

   | Story header | Done line / records | Classification |
   |---|---|---|
   | `[x]` | `- **Done**: <sha>` and `git merge-base --is-ancestor <sha> HEAD` exits 0 | complete |
   | `[x]` | `- **Done**: <sha>` and `git merge-base --is-ancestor <sha> HEAD` exits non-zero | history mismatch — stop |
   | `[x]` | `- **Done**: skipped`, or no Done line | complete |
   | `[ ]` | recovery candidate (all four conditions below hold) | record confirmation question |
   | `[ ]` | anything else | incomplete |

   **Recovery candidate check** (only for `[ ]` Stories; check in the order 1 → 2–3 → 4 and classify the Story as incomplete at the first condition that fails):
   1. **Attempt records**: Read these five files under `<topic_dir>/story-reports/` with the Read tool: `<story_id>.precommit.json`, `<story_id>.baseline.json`, `<story_id>.json`, `<story_id>.verified.json`, `<story_id>.final.json`. Condition 1 holds only when (i) all five files exist, (ii) all five parse as JSON objects, (iii) each of the five has an `attempt` key whose value is a non-empty string (a missing key, `null`, an empty string, or a non-string value is invalid), and (iv) the five values are equal. A missing file, a parse failure, an invalid `attempt`, or differing values → not a candidate. When `attempt` is missing from all five records, the records do not "have equal values": not a candidate. When condition 1 fails, the Story is not a candidate even if conditions 2–4 would hold.
   2–3. **Commit check**: only when condition 1 holds, run
      ```bash
      node .harness/scripts/story-check.js postcommit --story=<story_id> --topic-dir=<topic_dir>
      ```
      It reads the records and writes nothing. Conditions 2–3 hold only on a valid `ok:true` (exit 0 and one JSON line with `ok: true`). An execution failure or `ok:false` (for example `commit-mismatch`) → not a candidate.
   4. **Commit subject**: `git log -1 --format=%s HEAD` equals the subject of the Story's `**Commit**` field (the first backtick-quoted value after `**Commit**:`, without the backticks, as Step 8 extracts it). A Story without a `**Commit**` field is not a candidate.

   **`story-reports/` is read-only in Step 1**: while classifying and checking candidates, handle files under `story-reports/` only with the Read tool and the read-only `postcommit` call above. Do not create, change, move, or delete them (no Write, Edit, `mv`, `rm`, or snapshot call). Files of an earlier attempt move to `attempts/` only in Step 4, after the user picks `RERUN` in the record confirmation question or an incomplete Story is selected to run.

   **Select the Story** from the classification:

   | Classification of the target | Explicit Story argument (not `--all`) | No argument |
   |---|---|---|
   | any Story in the plan is a history mismatch | the target's own row below applies | history mismatch stop for the first mismatched Story |
   | complete | output {{msg:STORY_ALREADY_COMPLETE}} and stop; do not run it again | skipped |
   | history mismatch | history mismatch stop | (covered by the first row) |
   | recovery candidate | record confirmation question | asked when it is the first Story that is not complete |
   | incomplete | run it (Step 2) | run the first Story that is not complete (Step 2) |

   In this table and the stop below, `{story_id}` is the Story ID and `{sha}` is the SHA from its Done line.

   **History mismatch stop**: output {{msg:HISTORY_MISMATCH}}. `batch == false`: stop. `batch == true`: set `batch_failed = true` with reason {{msg:BATCH_REASON_HISTORY_MISMATCH}} and go to Step 11 (terminal), so the batch state is reset.

   Without an argument, the target is the first Story in plan order whose classification is not complete. When no such Story exists: if this invocation already completed one or more Stories (batch), go to Step 11 (batch complete); otherwise reset the batch state with the two Step 11 reset commands, output {{msg:ALL_STORIES_COMPLETE}}, and stop.

   **`currentStory` drift**: without an argument, when `currentStory` is neither empty nor `null` and differs from the target chosen above, follow the plan document and output {{msg:CURRENT_STORY_DRIFT}} (`{current_story}`: the `currentStory` value; `{story_id}`: the chosen target).

   **Record confirmation question** — call `AskUserQuestion` with {{ask:RECORD_CONFIRM|RECORD|RERUN}} (`{story_id}`: the candidate Story; `{sha}`: `git rev-parse HEAD`). Answer-required IDs: `RECORD_CONFIRM_Q`, `RECORD_CONFIRM_HEADER`, `RECORD_CONFIRM_RECORD_LABEL`, `RECORD_CONFIRM_RECORD_DESC`, `RECORD_CONFIRM_RERUN_LABEL`, `RECORD_CONFIRM_RERUN_DESC`. Apply the answer-required check; if it stops, do not record anything and do not run any Story.
   - `RECORD` (Recommended): skip implementation, review, and commit (Steps 2–8). Run Step 9 with SHA = `git rev-parse HEAD`, Task checkboxes from `tasks` in `<story_id>.json`, criteria checkboxes from `criteria` in `<story_id>.final.json`, and the Done line placed by the Step 9 rule; then run Step 10. Single run: output the Step 11 single-Story briefing with {{msg:RECORDED_FROM_COMMIT}} (`{sha}`: the recorded SHA) in place of the work summary and test results lines, and stop. Batch: go to Step 10.5.
   - `RERUN`: run the Story from Step 2. Step 4's `snapshot` moves the earlier attempt's files to `story-reports/attempts/`.

### 2. Understand Story Details

Extract from the plan document:
- **Type**: tdd, config, infra, refactor, prompt
- **Goal**: What to achieve
- **Tasks**: Checklist of `- [ ] T<storyN>.<taskM> — <subject>` lines
- **Completion Criteria**: Validation criteria

### 3. **Pre-work briefing and approval**

**Batch mode (Story 2 onward)**: If `batch == true` AND this is not the first Story in the current invocation, skip the full briefing. Print a single line instead: {{msg:STORY_START}} (`{story_id}` is the Story ID, `{story_name}` is the Story name).
Then proceed to Step 4 immediately without waiting for approval.

**All other cases (first Story, or non-batch)**: before printing anything of the briefing, read the auto_start config:

```bash
node .harness/scripts/dev-context.js read --field=config.dev_impl.auto_start
```

The full briefing is this block, in this order:

1. A `---` line.
2. {{msg:BRIEFING_TITLE}} (`{story_id}`, `{story_name}`: the Story ID and name), then a blank line.
3. {{msg:BRIEFING_OVERVIEW}} (`{type}`: the Story Type; `{goal}`: what the Story achieves), then a blank line.
4. {{msg:BRIEFING_PLAN_TITLE}}, then the work steps in order as a numbered list (`1. …`), then a blank line.
5. {{msg:BRIEFING_FILES_TITLE}}, then one line per affected file: ``- `<path>` — <change description>``; for a new file put {{msg:BRIEFING_NEW_MARK}} before its purpose. Then a blank line.
6. {{msg:BRIEFING_CAVEATS_TITLE}}, then one `- ` line per potential issue.
7. A closing `---` line.

Write the step, change, and caveat texts in the conversation language.

Branch on the auto_start value:
- If the output equals the string `"true"`: print the full briefing, print {{msg:AUTO_START_NOTICE}} immediately after the briefing block (not merged into it), then proceed to Step 4 without waiting for approval.
- Otherwise (empty string, `"false"`, or any other value): do not start implementation without approval. The full briefing is the content. When Step 1 output {{msg:CURRENT_STORY_DRIFT}} in this run, repeat that message with the same values at the start of the content, before the briefing. The question is `AskUserQuestion` with {{ask:START|GO|STOP}} (`{story_id}`, `{story_name}`: the Story ID and name). Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process. Answer-required IDs: `START_Q`, `START_HEADER`, `START_GO_LABEL`, `START_GO_DESC`, `START_STOP_LABEL`, `START_STOP_DESC`. Apply the answer-required check before printing the briefing; if it stops, print none of the briefing and do not run Step 4 or any later step.
  - `GO`: proceed to Step 4
  - `STOP`: stop; the phase stays `impl:in-progress`
  - Other input: revise the work plan with it, then show the full briefing and ask again the same way

### 4. Start Task progress and record the baseline

1. **Task progress (display only)**: parse every `- [ ] T<storyN>.<taskM> — <subject>` line of the current Story's `**Tasks**:` list (skip sub-bullets, code blocks, and tables). Call `TaskCreate(taskId=T<storyN>.<taskM>, subject=<subject>, activeForm=<derived>, status='pending')` for every Task in one batch, deriving `activeForm` with the rules in `.claude/skills/wf-task-tracking/SKILL.md`. When `TaskCreate` is not available or fails (including a duplicate ID on a retried Story), continue without a warning. Task tool entries only show progress; Task completion comes from the completion report (Step 9).
2. **Baseline**: run

   ```bash
   node .harness/scripts/story-check.js snapshot --story=<story_id> --topic-dir=<topic_dir> --tracked-dir=<tracked_dir>
   ```

   `<story_id>` is `S<N>` for the plan heading `### [ ] Story N`. `<topic_dir>` is the topic's local folder `localDir` and `<tracked_dir>` is the directory part of the `plan` field, both from Step 1. `--tracked-dir` records the tracked topic folder in the baseline, so later checks leave out the plan's progress marks there (the later subcommands read it from the baseline). Keep the `attempt` value from the output for Step 5. `snapshot` moves the files of an earlier attempt of the same Story to `story-reports/attempts/`.

**Step check rule** — applies to every `story-check.js` call in Steps 4, 5.5, 6.5, and 7 (b): run the call in its own Bash invocation from the repository root, and judge it in the main session. The call succeeds only when it exits 0 and its stdout is one JSON line whose `ok` is `true`. A non-zero exit or stdout that does not parse as JSON is an execution failure. Valid JSON with `ok:false` is a check failure. Both are failures: go to the next step only on a valid `ok:true`. On a failure, output {{msg:CHECK_FAILED_TITLE}}, then one {{msg:CHECK_PROBLEM}} line per item in `problems` for a check failure, or {{msg:CHECK_RUN_FAILED}} for an execution failure, then apply the matching row of the Stop Rules table below. `{story_id}` is the Story ID, `{step}` is the step and subcommand (for example `Step 5.5 verify`), `{code}` and `{detail}` are the fields of one problem, `{subcommand}` is the story-check.js subcommand, `{exit_code}` is the exit code, and `{output}` is the `error` field of the stdout JSON when present, otherwise the last line of stderr (or of stdout when stderr is empty). Wherever a batch reason has `{codes}`, it is the problem codes of the failed call joined with `, `, or {{msg:CODES_EXECUTION_FAILURE}} for an execution failure or a Step 8 call without a marker.

### 5. Delegate implementation by Story Type

**Report path**: `<topic_dir>/story-reports/<story_id>.json`.

**Language line for delegations** (applies to every agent delegation in Steps 5 and 6 — tdd-specialist, prompt-engineer, refactor-cleaner, code-reviewer): immediately before the delegation, run

```bash
node .harness/scripts/lang.js resolve --kind=conversation
node .harness/scripts/lang.js resolve --kind=docs
node .harness/scripts/lang.js resolve --kind=commit
```

Judge each dimension separately: if a resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en` for that dimension. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt.

**Completion report lines**: every implementation delegation prompt (tdd-specialist, prompt-engineer, refactor-cleaner) carries, after the Language line, the Story ID, the `attempt` from Step 4, the report path, and this line:

```text
Load `.harness/contracts/completion-report.md` and follow its process.
```

**Type: `tdd`** → Invoke **tdd-specialist** agent:
- Write failing tests (RED)
- Confirm tests fail
- Minimal implementation (GREEN)
- Confirm tests pass
- Refactoring (REFACTOR)
- Check coverage
- Write the completion report

**Type: `prompt`** → Invoke **prompt-engineer** agent:
- Pass: Goal, Eval Cases (from Completion Criteria), Acceptance threshold, target file path, report path, `attempt`
- Agent runs PROPOSE→EVAL→REFINE cycle via `stack-prompt` skill (max 5 iterations)
- Agent reports outcome (success / stagnation / max iterations) and writes the completion report

**Type: `refactor`** → Invoke **refactor-cleaner** agent:
- Ensure test coverage exists before refactoring
- Apply incremental structural improvements
- Write the completion report

**Type: `config`** → Direct handling: change and validate configuration files.

**Type: `infra`** → Direct handling: change infrastructure and document.

For `config` and `infra` Stories, the main session is the implementer: after the last change, Load `.harness/contracts/completion-report.md` and follow its process, writing the report with the Write tool to the report path with the Step 4 `attempt`.

**Failure branches**:
- The implementer reports a failure and the report file exists → do not stop in Step 5. Go to Step 5.5, where `verify` returns `reported-failure` with the `failureReason`.
- The implementer reports a failure only as text and the report file does not exist → `batch == true`: set `batch_failed = true` with reason {{msg:BATCH_REASON_TEST_FAILURE}} and proceed to Step 11 (terminal). `batch == false`: surface the failure and stop.

### Stop Rules

Every failure below stops the Story before its completion is recorded. "Stop" means: show the failure, run no later step of this Story, and (single run) end without the terminal briefing's next-Story line; in batch mode set `batch_failed = true` with the reason shown and go to Step 11.

For every stop from the Step 5 row through the `precommit-failed`, `tracked-add-failed`, and `commit-failed` rows, also output {{msg:RERUN_CLEAN_TREE}} (`{story_id}`: the stopped Story): the Story's changes stay in the working tree (and staged after `tracked-add-failed` or `commit-failed`), and a rerun's Step 4 `snapshot` records them in the new baseline, so the rerun stops with `no-change` or `baseline-overlap` unless the user first reverts or sets those changes aside.

| Failure point | Single run | Batch (`batch_failed` reason) | Reaches `git commit` | Steps 9–10 |
|---|---|---|---|---|
| Step 1 `localDir` missing (old folder layout) | show {{msg:LOCAL_DIR_MISSING}}, stop | stop before any Story runs; Step 11 is not reached, so the batch state stays for the next run | not reached | not run |
| Step 1 `<tracked_dir>` is not `docs/topics/<topic>` | show {{msg:TRACKED_DIR_UNEXPECTED}}, stop | stop before any Story runs; Step 11 is not reached, so the batch state stays for the next run | not reached | not run |
| Step 1 history mismatch (a `[x]` Story whose Done SHA is not an ancestor of HEAD) | show {{msg:HISTORY_MISMATCH}}, stop | {{msg:BATCH_REASON_HISTORY_MISMATCH}} → Step 11 | not reached | not run |
| Step 4 `snapshot` execution failure or `ok:false` | show, stop | {{msg:BATCH_REASON_SNAPSHOT_FAILED}} → Step 11 | not reached | not run |
| Step 5 implementer failure reported only as text (no report file) | surface, stop | {{msg:BATCH_REASON_TEST_FAILURE}} → Step 11 | not reached | not run |
| Step 5.5 `verify` execution failure or `ok:false` | show codes, stop | {{msg:BATCH_REASON_REPORT_CHECK}} → Step 11 | not reached | not run |
| Step 6 code-reviewer blocking issue not resolved | show the issue, stop | {{msg:BATCH_REASON_REVIEW_ISSUE}} → Step 11 | not reached | not run |
| Step 6.5 `finalize` execution failure or `ok:false` | show codes, stop | {{msg:BATCH_REASON_REPORT_CHECK}} → Step 11 | not reached | not run |
| Step 6.5 ② retest command refused (metacharacter, `prompt` Story with `testRuns`, or `STOP` in the approval question) | show {{msg:RETEST_COMMAND_REFUSED}}, stop | {{msg:BATCH_REASON_RETEST_REFUSED}} → Step 11 | not reached | not run |
| Step 6.5 `record-retest` execution failure or `ok:false` | show codes, stop | {{msg:BATCH_REASON_RETEST}} → Step 11 | not reached | not run |
| Step 7 (b) `record-criteria` execution failure or `ok:false` | show, stop | {{msg:BATCH_REASON_CRITERIA}} → Step 11 | not reached | not run |
| Step 7 one or more stop-target criteria FAIL (`prompt`: Acceptance below N or a malformed Acceptance line; Eval lines within the Acceptance allowance excluded) | show, stop | {{msg:BATCH_REASON_CRITERIA}} → Step 11 | not reached | not run |
| Step 7 `prompt` Story without an Acceptance line (`evidence-not-available`) | show {{msg:ACCEPTANCE_LINE_MISSING}}, stop | {{msg:BATCH_REASON_CRITERIA}} → Step 11 | not reached | not run |
| Step 8 no-Commit-field answer other than `SKIP` | stop | {{msg:BATCH_REASON_NO_COMMIT_FIELD}} → Step 11 | not reached | not run |
| Step 8 commit answer `STOP` | stop | {{msg:BATCH_REASON_COMMIT_REFUSED}} → Step 11 | not reached | not run |
| Step 8 marker `STORY_COMMIT_STEP=precommit-failed` | show codes, stop | {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11 | not reached | not run |
| Step 8 marker `STORY_COMMIT_STEP=tracked-add-failed` | show {{msg:TRACKED_ADD_FAILED}}, stop | {{msg:BATCH_REASON_COMMIT_COMMAND}} → Step 11 | not reached | not run |
| Step 8 marker `STORY_COMMIT_STEP=commit-failed` | show {{msg:COMMIT_COMMAND_FAILED}}, stop | {{msg:BATCH_REASON_COMMIT_COMMAND}} → Step 11 | run, no commit created | not run |
| Step 8 marker `STORY_COMMIT_STEP=postcommit-failed` | show {{msg:COMMIT_MISMATCH_NOTICE}}, stop | {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11 | commit created, not reverted | not run |
| Step 8 call ends without a `STORY_COMMIT_STEP=` marker | show {{msg:COMMIT_MARKER_MISSING}}, stop | {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11 | unknown — show the output and HEAD | not run |

### 5.5. Verify the completion report

```bash
node .harness/scripts/story-check.js verify --story=<story_id> --topic-dir=<topic_dir> --plan=<plan>
```

Apply the step check rule. For `reported-failure`, `{detail}` is the implementer's `failureReason`, shown unchanged. On a failure: single run stops; batch sets `batch_failed = true` with reason {{msg:BATCH_REASON_REPORT_CHECK}} and goes to Step 11. Steps 6–10 are not reached. Go to Step 6 only on a valid `ok:true`.

### 6. **Automatically invoke code-reviewer agent** (immediately after verification)

Immediately review the Story code (Language line first, as in Step 5):
- Quality review
- Immediate feedback + fixes

**`tdd` type only — simplify follow-up**: right after code-reviewer, when the Story Type is `tdd`, call the external plugin skill `simplify` with the Skill tool.

- `simplify` runs only when it appears in the available skill list. In other environments skip this step.
- `simplify` reviews reuse, efficiency, and quality, and applies improvements immediately.
- `config`, `infra`, `refactor`, and `prompt` Stories do not run `simplify`. For `prompt`, the REFINE cycle owns quality improvement.

**`prompt` type — code-reviewer is comment-only**: code-reviewer runs after `prompt-engineer` reaches the Eval Acceptance. code-reviewer **does not edit the evaluated prompt file** — it reports observations only. When the prompt file needs a change, invoke `prompt-engineer` again so the change passes the eval gate.

**Batch failure condition**: If code-reviewer reports a blocking issue that cannot be resolved automatically:
- `batch == true`: set `batch_failed = true` with reason {{msg:BATCH_REASON_REVIEW_ISSUE}} and proceed to Step 11 (terminal)
- `batch == false`: surface the issue and stop

This branch reaches none of Step 6.5 (`finalize`), Step 7, Step 8 (commit), Step 9, or Step 10.

### 6.5. Fix the commit targets and retest

**① Finalize**:

```bash
node .harness/scripts/story-check.js finalize --story=<story_id> --topic-dir=<topic_dir>
```

Apply the step check rule. `ok:false` (for example `no-change`, `baseline-overlap`, `sensitive-path`) shows every problem code and `detail`; an execution failure shows the exit code and the stderr summary. On either failure: single run stops; batch sets `batch_failed = true` with reason {{msg:BATCH_REASON_REPORT_CHECK}} and goes to Step 11. Steps 7 and 8 are not reached. On a valid `ok:true`, keep `finalFiles` and `retestNeeded`.

When `retestNeeded` is `false`, skip ② and ③ and go to Step 7.

**② Rerun the report's tests** (only when `retestNeeded` is `true`): read `testRuns` from the report `<topic_dir>/story-reports/<story_id>.json`. The commands come from the implementer, so decide before running any of them:
- **Refuse** (run nothing) when the Story Type is `prompt` and `testRuns` is not empty, or when any `command` is blank or contains a control character (newline, carriage return, escape) or a shell metacharacter (`;`, `&`, `|`, `<`, `>`, a backtick, `$`, `(`, `)`, `\`), searched in the whole string including quoted parts. Step 5.5 `verify` already rejects such reports (`unsafe-test-command`, `prompt-test-run`), and ① `finalize` rechecks the command form when `retestNeeded` is `true` (`unsafe-test-command`); this check is the last line for a report edited after those calls. Output {{msg:RETEST_COMMAND_REFUSED}} (`{command}`: the first blank command or command with a control character or metacharacter; for a `prompt` Story or a `STOP` answer, all `testRuns` commands separated by ` ; `); single run stops; batch sets `batch_failed = true` with reason {{msg:BATCH_REASON_RETEST_REFUSED}} and goes to Step 11. Steps 7 and 8 are not reached.
- **Run without asking** when every `command` is exactly equal to a backtick literal on a top-level line of the current Story's `**Completion Criteria**:` list as read in Step 2, before the implementer ran, and that line presents the literal as the check to run (for example "`node --test …` passes" or "exits 0"). Literals on `**Tasks**:` lines, in sub-bullets, inside fenced code blocks, and literals a line names as something not to run, forbidden, or only as an example do not count; a literal added to the plan after Step 2 does not count. The user reviewed the plan's verification commands, so these commands are approved.
- **Ask** otherwise: call `AskUserQuestion` with {{ask:RETEST_APPROVE|RUN|STOP}} (`{story_id}`: the Story; `{commands}`: the `testRuns` commands in order, separated by ` ; `). Answer-required IDs: `RETEST_APPROVE_Q`, `RETEST_APPROVE_HEADER`, `RETEST_APPROVE_RUN_LABEL`, `RETEST_APPROVE_RUN_DESC`, `RETEST_APPROVE_STOP_LABEL`, `RETEST_APPROVE_STOP_DESC`. Apply the answer-required check; if it stops, run nothing and stop the Story. `RUN` (Recommended): run them. `STOP`: handle it as a refusal above. This question pauses batch mode too, because running implementer-written commands needs the user's approval.

When the commands may run, run every `command` in the listed order from the repository root, one Bash call per command, and build one result `{command, exitCode, summary}` per command: `command` unchanged, `exitCode` the integer exit code (a command ended by a signal or timeout gets a non-zero integer such as `128 + signal`), `summary` the last line of its output. A non-zero exit does not stop here; it goes into the results. When `testRuns` is empty, the result array is `[]`.

**③ Record the retest**: pass the result array on stdin with a quoted HEREDOC, written as JSON on a single line (a single-line body cannot contain a line equal to the delimiter):

```bash
node .harness/scripts/story-check.js record-retest --story=<story_id> --topic-dir=<topic_dir> <<'RETEST_JSON'
[{"command": "<command>", "exitCode": 0, "summary": "<last line>"}]
RETEST_JSON
```

Apply the step check rule. `ok:false` (`retest-failed`, `retest-side-effect`) shows every problem code and `detail`; an execution failure shows the exit code and the stderr summary. On either failure: single run stops; batch sets `batch_failed = true` with reason {{msg:BATCH_REASON_RETEST}} and goes to Step 11. Steps 7 and 8 are not reached.

### 7. Verify Completion Criteria

Step 7 does not edit the plan document. It has two separate stages: (a) judge every criterion read-only, then (b) record the judgments with one fixed call. Checkboxes are written later by the single Edit in Step 9.

**(a) Judgment stage** — check every top-level line of the current Story's `**Completion Criteria**:` list in plan order, including lines already marked `[x]`, and build one `{text, pass, evidence}` item per line. The array length equals the number of top-level lines (the same count `record-criteria` checks as `criteria-count`). Do not build items for lines that are not in the plan. Lines inside a fenced code block (opened by ```` ``` ```` or `~~~` and closed by the same character) are not top-level lines and are never counted, judged, or edited as criteria or Tasks; this matches `story-check.js`. `text` is a short summary of the criterion, `evidence` a one-line reason.

Check each criterion by the method its text states:
- File existence (`test -f`, `ls`)
- File content (`grep`, `rg`, Read tool)
- Command results (only commands the Criterion names)

**Bash policy for (a)** (read-only commands only):

- **Allowed commands** (Bash calls only for read-only commands that change no file, environment, or network state):
  - File checks: `test -f`, `test -d`, `ls`
  - Text search: `grep`, `rg`, `head`, `tail`, `cat`, `wc`
  - Git read-only: `git diff`, `git log`, `git show`, `git status`, `git branch`
  - Read-only commands the Criterion states as a backtick literal (for example `node --test`, `bash -n`, `tsc --noEmit`). Before the call, check the whole command string, including quoted parts, for these tokens and refuse the Bash call when any is present: `-delete`, `-exec`, `-execdir`, `-ok`, `>`, `>>`, `<`, `rm`, `mv`, `cp`, `chmod`, `chown`, `|` (external command pipe), `;`, `&`, a backtick, `$(`, `=(`, `<(`, or a newline (each of the last group chains or substitutes another command).
- **Test results are quoted, not rerun**: do not rerun build or test commands in (a). Quote `retestRuns` from `<topic_dir>/story-reports/<story_id>.final.json` when Step 6.5 retested, otherwise the report's `testRuns` (`exitCode` and `summary`).
- **Forbidden**: file or environment changes, package installs, network calls, and commands containing a mutating token above. Judge such Criteria with the Read tool and the quoted `retestRuns`/`testRuns` instead of running them.
- **No evidence**: when the Read tool, the quoted test results, and the allowed commands cannot decide a Criterion, mark it FAIL with `evidence-not-available` in `evidence`.

**`prompt` Story lines** — follow the Acceptance Calculation Rules of `.harness/contracts/implementation-plan.md` (N = number of Evals that must pass, default N = M; an Eval passes when its Pass condition is met) and reuse prompt-engineer's reported results. Sort the top-level lines into three kinds:
- **Eval Case line** (starts with `Eval <n>`): record prompt-engineer's Pass result for that Eval as `pass` unchanged. A failed Eval is `pass:false` with the reported result (score or output summary) in `evidence`.
- **Acceptance line** (`Acceptance: N/M eval 통과`): `pass:true` when the number of `pass:true` Eval Case lines is N or more, otherwise `pass:false`. `evidence` is "<passed>/M, N required". **Malformed** — the line exists but N/M cannot be read (for example N or M is not a number): record `pass:false` for that line with `evidence-not-available` (reason: Acceptance N/M unreadable). The array length stays the number of top-level lines.
- **Other lines**: judge them like any other Criterion with the Bash policy above.

**Missing Acceptance line** (no top-level line of a `prompt` Story starts with `Acceptance:`): build no item for the missing line, so `criteria` holds only the real top-level lines and `criteria-count` does not fire. Record with (b), then stop as a separate `evidence-not-available` failure (no Acceptance line): output {{msg:ACCEPTANCE_LINE_MISSING}}; single run stops; batch sets `batch_failed = true` with reason {{msg:BATCH_REASON_CRITERIA}} and goes to Step 11. Steps 8, 9, and 10 are not reached, even when every Eval Case line passes.

**Stop targets**: the rule "stop when any criterion FAILs" applies only to stop-target criteria. In a `prompt` Story, Eval Case lines are not stop targets; their results count only through the Acceptance line, so an Eval failure within the Acceptance allowance (for example one FAIL under 2/3) does not stop Step 7. The Acceptance line (including a malformed one recorded as `pass:false`) and other lines are stop targets. A missing Acceptance line is a separate Story-level stop condition, not an array item. In every other Story Type, every top-level line is a stop target.

Examples (`prompt` Story):
- **Allowed partial pass**: `Acceptance: 2/3 eval 통과` and only Eval 2 FAILs → `criteria` = `[Eval 1 pass:true, Eval 2 pass:false, Eval 3 pass:true, Acceptance pass:true (2/3, 2 required)]` (4 items) → (b) records it → Step 8 → Step 9 marks the Story header, Eval 1, Eval 3, and Acceptance `[x]` and leaves Eval 2 `[ ]`.
- **Acceptance not met**: the same plan with Eval 1 and Eval 2 FAIL (1/3) → Acceptance `pass:false` → (b) records `criteria` (4 items, Acceptance `pass:false`) → single run stops; batch `batch_failed` with {{msg:BATCH_REASON_CRITERIA}} → Step 11. Step 8 (commit), Step 9, and Step 10 are not reached.
- **Missing Acceptance line**: the top-level lines are only Eval 1, Eval 2, and Eval 3, and all three PASS → `criteria` has 3 items (all `pass:true`) → (b) records it with `ok:true` → stop with `evidence-not-available` (no Acceptance line); batch {{msg:BATCH_REASON_CRITERIA}} → Step 11. Steps 8, 9, and 10 are not reached.
- **Malformed Acceptance line**: the top-level lines are Eval 1–3 and an Acceptance line whose N/M cannot be read (for example `Acceptance: x/3 eval 통과`) → `criteria` has 4 items; the 4th (Acceptance) is `pass:false` with `evidence-not-available` → (b) records it → stop as a stop-target FAIL; batch {{msg:BATCH_REASON_CRITERIA}} → Step 11. Steps 8, 9, and 10 are not reached.

Unlike the earlier rule that marked every Eval Case `[x]` once Acceptance passed, an Eval that failed within the allowance stays `[ ]`, so the plan's checkboxes match the `criteria` in `final.json`.

**(b) Recording stage** — after (a) has judged every criterion, run this fixed call once with the judgment array on stdin, written as JSON on a single line:

```bash
node .harness/scripts/story-check.js record-criteria --story=<story_id> --topic-dir=<topic_dir> --plan=<plan> <<'CRITERIA_JSON'
[{"text": "<criterion summary>", "pass": true, "evidence": "<one line>"}]
CRITERIA_JSON
```

Run (b) even when a stop-target criterion FAILs or the Acceptance line is missing, so the judgments are recorded. This call is the recording step of the flow, not a Criterion check command: the Bash policy of (a) does not apply to it, and it is the only Bash call in Step 7 that writes a file.

**Stop rules for Step 7**: apply the step check rule to (b). An execution failure or `ok:false` (for example `criteria-count`) → single run stops; batch `batch_failed` with {{msg:BATCH_REASON_CRITERIA}} → Step 11. When (b) is a valid `ok:true` but a stop-target criterion FAILs (in a `prompt` Story: Acceptance not met or a malformed Acceptance line) or the `prompt` Story has no Acceptance line → single run stops; batch `batch_failed` with {{msg:BATCH_REASON_CRITERIA}} → Step 11. None of these reach Step 8. When every stop-target criterion passes and the Acceptance line is present, go to Step 8 (even with Eval failures inside the Acceptance allowance).

Output {{msg:CRITERIA_TITLE}}, then one line per criterion: {{msg:CRITERION_PASS}} for `pass:true` or {{msg:CRITERION_FAIL}} for `pass:false`. `{criterion}` is the item's `text` and `{evidence}` its `evidence`, both in the conversation language.

### 8. Execute Commit

Read the `auto_commit` config:

```bash
node .harness/scripts/dev-context.js read --field=config.dev_impl.auto_commit
```

**Find the Commit message** from the current Story's plan block:
- Look for the `- **Commit**:` line in the Story section of the plan document
- Extract the subject line (first backtick-quoted value after `**Commit**:`)
- Include the body lines (indented code block under the subject) when present

**If no `**Commit**` field exists** in this Story (pre-contract plan or omitted): call `AskUserQuestion` with {{ask:NO_COMMIT|SKIP|STOP}}. `{story_id}` is the Story ID. Answer-required IDs: `NO_COMMIT_Q`, `NO_COMMIT_HEADER`, `NO_COMMIT_SKIP_LABEL`, `NO_COMMIT_SKIP_DESC`, `NO_COMMIT_STOP_LABEL`, `NO_COMMIT_STOP_DESC`. Apply the answer-required check; if it stops, do not commit, do not decide to skip, and do not run Step 9 or any later step.
- `SKIP`: do not run `precommit` or a commit; go to Step 9 and record `- **Done**: skipped`
- Any other response:
  - `batch == true`: set `batch_failed = true` with reason {{msg:BATCH_REASON_NO_COMMIT_FIELD}} and proceed to Step 11 (terminal)
  - `batch == false`: stop

**Commit targets**: the files to stage and commit are exactly `finalFiles` from `<topic_dir>/story-reports/<story_id>.final.json`. Changed sensitive files (`.env*`, `*.pem`, `*.key`, `credentials.json`) already stopped the Story as `sensitive-path` in Step 5.5 (`verify`) or Step 6.5 (`finalize`), whatever `auto_commit` is; there is no branch that drops paths from `finalFiles`.

**If `auto_commit` is false/empty (default)**: show the planned message and prompt as one block, in the order below. Items 1–3 are the content and item 4 is the question. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.

1. {{msg:COMMIT_CONFIRM_TITLE}} (decoration part).
2. {{msg:COMMIT_CONFIRM_SUBJECT}} (`{commit_subject}`: the commit subject), then {{msg:COMMIT_CONFIRM_BODY}} once per body line when the **Commit** field has a body (`{commit_body}`: that body line). Then a blank line.
3. {{msg:COMMIT_CONFIRM_FILES}} (`{files}`: the `finalFiles` paths separated by spaces), then {{msg:COMMIT_CONFIRM_TRACKED}} (`{tracked_dir}`: `<tracked_dir>`), then a blank line.
4. Call `AskUserQuestion` with {{ask:COMMIT_CONFIRM|COMMIT|SKIP|STOP}} (question part; `{commit_subject}`: the commit subject).

Answer-required IDs: `COMMIT_CONFIRM_SUBJECT`, `COMMIT_CONFIRM_BODY` (only when a body line is shown), `COMMIT_CONFIRM_FILES`, `COMMIT_CONFIRM_TRACKED`, `COMMIT_CONFIRM_Q`, `COMMIT_CONFIRM_HEADER`, `COMMIT_CONFIRM_COMMIT_LABEL`, `COMMIT_CONFIRM_COMMIT_DESC`, `COMMIT_CONFIRM_SKIP_LABEL`, `COMMIT_CONFIRM_SKIP_DESC`, `COMMIT_CONFIRM_STOP_LABEL`, `COMMIT_CONFIRM_STOP_DESC`. Apply the answer-required check before printing the block: if any answer-required ID is absent from both catalog files, print only the diagnostics — none of the block, not even the title line or a question of your own — and do not commit, do not mark the Story complete (Step 9), and do not start the next Story. `COMMIT_CONFIRM_TITLE` is decoration: if it alone is absent, print `[missing message: COMMIT_CONFIRM_TITLE]` as the first line and print the rest normally.

- `COMMIT`: run the commit call below
- `STOP`, or any other input:
  - `batch == true`: set `batch_failed = true` with reason {{msg:BATCH_REASON_COMMIT_REFUSED}} and proceed to Step 11 (terminal)
  - `batch == false`: stop
- `SKIP`: no `precommit` and no commit; go to Step 9 and record `- **Done**: skipped` (not a failure)

**If `auto_commit = "true"`**: run the commit call below without asking, then print {{msg:AUTO_COMMIT_DONE}} (`{commit_message}` is the commit subject) after it ends with `STORY_COMMIT_STEP=done`.

**Commit call** — after approval (or with `auto_commit = "true"`), run `precommit`, the staging of the tracked topic folder, the literal-path commit, and `postcommit` in order inside **one Bash call**. Do not split the four stages into separate Bash calls. The shell inside the call judges each stage; a failed stage prints its marker line and exits non-zero:

```bash
PRE_OUT=$(node .harness/scripts/story-check.js precommit --story=<story_id> --topic-dir=<topic_dir>)
PRE_EXIT=$?
printf '%s\n' "$PRE_OUT"
if [ "$PRE_EXIT" -ne 0 ] || ! printf '%s' "$PRE_OUT" | node -e 'let s="";process.stdin.on("data",d=>{s+=d}).on("end",()=>{try{process.exit(JSON.parse(s).ok===true?0:1)}catch{process.exit(1)}})'; then
  echo 'STORY_COMMIT_STEP=precommit-failed'
  exit 1
fi
set -- '<path1>' '<path2>'
TRACKED_OUT=$(git --literal-pathspecs status --porcelain=v1 --untracked-files=all -- '<tracked_dir>')
TRACKED_EXIT=$?
if [ "$TRACKED_EXIT" -ne 0 ]; then
  echo 'STORY_COMMIT_STEP=tracked-add-failed'
  exit 4
fi
if [ -n "$TRACKED_OUT" ]; then
  if ! git --literal-pathspecs add -- '<tracked_dir>'; then
    echo 'STORY_COMMIT_STEP=tracked-add-failed'
    exit 4
  fi
  set -- "$@" '<tracked_dir>'
fi
if ! git --literal-pathspecs commit -F - -- "$@" <<'COMMIT_MSG'
<subject>

<body>
COMMIT_MSG
then
  echo 'STORY_COMMIT_STEP=commit-failed'
  exit 2
fi
POST_OUT=$(node .harness/scripts/story-check.js postcommit --story=<story_id> --topic-dir=<topic_dir>)
POST_EXIT=$?
printf '%s\n' "$POST_OUT"
if [ "$POST_EXIT" -ne 0 ] || ! printf '%s' "$POST_OUT" | node -e 'let s="";process.stdin.on("data",d=>{s+=d}).on("end",()=>{try{process.exit(JSON.parse(s).ok===true?0:1)}catch{process.exit(1)}})'; then
  echo 'STORY_COMMIT_STEP=postcommit-failed'
  exit 3
fi
echo 'STORY_COMMIT_STEP=done'
```

- ① `precommit` goes on to the tracked-folder staging only when its exit status is 0 **and** its JSON has `ok === true` (the JSON goes to `node -e` on stdin only, never interpolated into code). Otherwise the call prints `STORY_COMMIT_STEP=precommit-failed` and `git commit` does not run.
- Tracked-folder staging: the plan's progress marks that Step 9 wrote after the previous Story's commit live in `<tracked_dir>`, which `story-check` leaves out of `finalFiles`. When `git status` lists any changed or untracked path under `<tracked_dir>`, the call stages the folder with `git add` and appends `'<tracked_dir>'` to the commit pathspec (`set -- "$@" …`), so those marks ride on this Story's commit; when nothing changed there, the pathspec stays `finalFiles` only. Only emptiness of the `status` output is tested, so it is read without `-z`. A failed `status` or `add` prints `STORY_COMMIT_STEP=tracked-add-failed` and `git commit` does not run.
- ② The commit message comes from the plan's `**Commit**` field and reaches `git commit -F -` on stdin through a quoted HEREDOC. Choose the delimiter before writing the call: use `COMMIT_MSG` when no line of the subject or body, compared after removing leading and trailing whitespace, equals `COMMIT_MSG`; otherwise append `_1`, `_2`, … and take the first name that equals no such line, and use it on both the `<<'…'` line and the closing line (a message line equal to the delimiter would end the HEREDOC early and run the following lines as shell commands); never interpolate it into a shell argument or wrap the HEREDOC in `$(...)` (bash 3.2 fails to parse an unmatched `'` or `(` there). Write each `finalFiles` path as its own single-quoted shell word on the `set --` line, and `<tracked_dir>` as a single-quoted word in the three places it appears, writing a `'` inside a path as `'\''`. When the Story has no body, leave out the blank line and `<body>`. A non-zero exit (for example a pre-commit hook rejection) prints `STORY_COMMIT_STEP=commit-failed`, and `postcommit` does not run.
- ③ `postcommit` is judged like ①. Failure prints `STORY_COMMIT_STEP=postcommit-failed`; success prints `STORY_COMMIT_STEP=done` and exits 0.
- Use only syntax shared by bash and zsh (`VAR=$(cmd)` then `$?`, `[ ]`, `if`).

**Marker handling** in the main session — every failure branch skips Steps 9 and 10. In this step, `{codes}` in {{msg:BATCH_REASON_COMMIT_CHECK}} is the problem codes from the `precommit` or `postcommit` JSON joined with `, `, or {{msg:CODES_EXECUTION_FAILURE}} for an execution failure or a missing marker. Problems and execution failures are shown with {{msg:CHECK_FAILED_TITLE}} and {{msg:CHECK_PROBLEM}} / {{msg:CHECK_RUN_FAILED}} as in the step check rule (`{step}` is `Step 8 precommit` or `Step 8 postcommit`).
- `precommit-failed`: `git commit` was not reached. Show the problem codes and `detail` (`attempt-mismatch`, `retest-incomplete`, `criteria-missing`, `changed-after-check`), or the exit code and stderr summary for an execution failure. Single run stops; batch `batch_failed` with {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11.
- `tracked-add-failed`: `git commit` was not reached. Show {{msg:TRACKED_ADD_FAILED}} (`{tracked_dir}`: `<tracked_dir>`; `{output}`: the last line of the git output). Do not reset or retry; the `finalFiles` that `precommit` staged stay staged. Single run stops; batch `batch_failed` with {{msg:BATCH_REASON_COMMIT_COMMAND}} → Step 11.
- `commit-failed`: show {{msg:COMMIT_COMMAND_FAILED}} (`{output}`: the last line of the git output). Do not amend, reset, or retry. The `finalFiles` that `precommit` staged stay staged (a merge in progress also ends here, because a path-limited commit is refused during a merge). Single run stops; batch `batch_failed` with {{msg:BATCH_REASON_COMMIT_COMMAND}} → Step 11.
- `postcommit-failed`: do not record completion and do not revert the commit (amend and reset are forbidden). Show {{msg:COMMIT_MISMATCH_NOTICE}} (`{sha}`: the `sha` from the postcommit JSON or `git rev-parse HEAD`; `{paths}`: the `detail` values of the `commit-mismatch` problems, or the exit code and stderr summary for an execution failure). Single run stops; batch `batch_failed` with {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11.
- No `STORY_COMMIT_STEP=` marker (the call ended before printing one): treat it as a failure. Show the whole call output and {{msg:COMMIT_MARKER_MISSING}} (`{head}`: the output of `git log -1 --format=%H`), and leave the judgment of whether the commit exists to the user (the next run's Step 1 classifies it). Single run stops; batch `batch_failed` with {{msg:BATCH_REASON_COMMIT_CHECK}} → Step 11.
- `done`: go to Step 9 with the `sha` from the postcommit JSON.

**amend is forbidden** — always create a new commit. Review-fix commits from `/flow-review` are separate commits too (see `.harness/rules/git-workflow.md`).

**Batch failure conditions summary** — each row of the Stop Rules table stops the batch loop:
1. Step 1: history mismatch (Done SHA not an ancestor of HEAD), and Step 4: baseline recording failed (`snapshot`)
2. Step 5: implementer failure reported only as text
3. Step 5.5 and 6.5: report check failed (`verify`, `finalize`)
4. Step 6: code-reviewer blocking issue not resolved ({{msg:BATCH_REASON_REVIEW_ISSUE}})
5. Step 6.5: retest command refused, or retest failed (`record-retest`)
6. Step 7: criteria recording failed (`record-criteria`), a stop-target criterion FAILs (`prompt`: Acceptance not met or malformed), or a `prompt` Story has no Acceptance line
7. Step 8: skipping the commit declined (no Commit field) or commit refused (`STOP`)
8. Step 8: commit check failed (`precommit-failed`, `postcommit-failed`, no marker) or commit command failed (`tracked-add-failed`, `commit-failed`)

### 9. Record completion in the plan (one Edit)

This Edit changes the plan in `<tracked_dir>` after the commit (the Done line holds this commit's SHA, so it cannot be in the same commit). The next Story's Step 8 commit carries it; the last Story's marks are removed with the tracked folder by the document deletion commit.

Make **one** Edit call on the plan document whose `old_string` is the whole current Story block, and put all four changes in it:

1. Story header: `### [ ] Story N` → `### [x] Story N`.
2. Done line: `- **Done**: <full sha>` (the `sha` from Step 8), or `- **Done**: skipped` when the commit was skipped. Insert it as a new line directly above the `- **Commit**:` line. When the Story block has no `**Commit**` field, insert it directly after the last line of the Story block (before the next `### ` or `## ` heading, or at the end of the file).
3. Task checkboxes: every Task line whose ID has `done: true` in the report's `tasks` → `- [x]`.
4. Completion Criteria checkboxes: item i of `criteria` in `final.json` maps to the i-th top-level line of `**Completion Criteria**:` (Step 7 (a) builds the items in plan order and `record-criteria` checks the count). Change only lines with `pass: true` to `[x]`; leave `pass: false` lines `[ ]` — including `prompt` Eval Case lines that failed within the Acceptance allowance (the header still becomes `[x]`, because reaching Step 9 means every stop-target criterion passed). For a multi-line Eval Case, change only the checkbox of its top-level `- [ ]` line. Skip checkbox-looking lines inside fenced code blocks when counting, as in Step 7 (a).

Do not split these changes across several Edit calls.

Right after the Edit, call `TaskUpdate(taskId=T<storyN>.<taskM>, status='completed')` for this Story's Tasks. Ignore any failure (tool not available, permission denied) without a warning and continue to Step 10.

### 10. Update dev-context.json

Compute `currentStory` from the plan document: the first Story whose header is still `### [ ] Story N`, as `S<N>`, or `null` when none remains.

```bash
node .harness/scripts/dev-context.js set-field \
  --topic=<topic> --field=currentStory --value=<next-story-id>
```

Use `null` when all Stories are complete:
```bash
node .harness/scripts/dev-context.js set-field \
  --topic=<topic> --field=currentStory --value=null
```

### 10.5. Batch Loop Decision

Evaluate after Step 10 (sub-step 0 owns the full skip/recover/proceed logic):

0. Recover persisted batch state (session memory loss guard):
   - If the invocation included an **explicit Story argument** (e.g. `/flow-impl S2`), skip this step entirely (explicit-Story-wins overrides persisted batch state — do not loop).
   - Otherwise, read the persisted fields:
     ```bash
     node .harness/scripts/dev-context.js read --field=config.dev_impl.currentBatchRunning
     node .harness/scripts/dev-context.js read --field=config.dev_impl.currentBatchTopic
     ```
   - If `currentBatchRunning == "true"` AND `currentBatchTopic` matches the active topic (or `currentBatchTopic` is empty), recover `batch = true` (세션 메모리 소실 보완).
   - If `currentBatchRunning == "true"` AND `currentBatchTopic` ≠ active topic, do not recover — topic mismatch; `batch` remains unchanged.
   - Then proceed only if `batch == true`.

1. Read `currentStory` written by Step 10 — this must equal the first remaining `[ ]` Story in `implementation-plan.md`. If they disagree (plan edited mid-batch), use the plan file as the authoritative source and log a warning.
2. If a next Story exists → classify the plan again as in Step 1 item 5 (no argument), then start that Story from Step 2 (or ask the record confirmation question for a recovery candidate)
3. If no more incomplete Stories remain → proceed to Step 11 (terminal: batch complete)

### 11. **Output Story completion briefing and stop**

**Per-Story briefing (non-terminal: batch mid-run)**

Reached only when the Batch Loop Decision (Step 10.5) jumps back to Step 2. Not printed separately — the loop continues directly.

**Terminal briefing (single-Story mode, batch complete, or batch stopped)**

단일/배치 모드 무관하게 터미널 브리핑 직전 batch 상태 필드를 초기화한다. reset 명령 실패 시에는 오류를 표시하고 터미널 브리핑을 중단한다:

```bash
node .harness/scripts/dev-context.js set-field \
  --field=config.dev_impl.currentBatchRunning --value=false
node .harness/scripts/dev-context.js set-field \
  --field=config.dev_impl.currentBatchTopic --value=false
```

Each terminal briefing starts and ends with a `---` line. Write free-text items in the conversation language.

*Single-Story mode (non-batch)*:
1. {{msg:STORY_COMPLETE_TITLE}} (`{story_id}`, `{story_name}`: the completed Story), then a blank line.
2. {{msg:WORK_SUMMARY_TITLE}}, then one `- ` line per implementation/change detail and one listing the created/modified files, then a blank line.
3. {{msg:TEST_RESULTS}} (`{passed}`: the number of passed tests; `{coverage}`: the coverage percentage), then a blank line.
4. {{msg:NEXT_STORY}} (`{next_story}`: the next incomplete Story ID and name).

*Batch complete (all Stories finished)*:
1. {{msg:BATCH_COMPLETE_TITLE}}, then a blank line.
2. {{msg:BATCH_COMPLETE_COUNT}} (`{count}`: the number of Stories completed in this invocation).
3. {{msg:BATCH_STORY_LINE}} once per completed Story, in order (`{story_number}`, `{story_name}`), then a blank line.
4. {{msg:BATCH_COMPLETE_NEXT}}.

*Batch stopped (failure)*:
1. {{msg:BATCH_STOPPED_TITLE}} (`{story_id}`, `{story_name}`: the Story where the batch stopped), then a blank line.
2. {{msg:BATCH_STOPPED_REASON}} (`{reason}`: the `batch_failed` reason message set in the step that failed), then a blank line.
3. If Stories completed before stopping: {{msg:BATCH_STOPPED_DONE}}, then {{msg:BATCH_STORY_LINE}} once per completed Story, then a blank line.
4. {{msg:BATCH_STOPPED_RESUME}}.

**Stop immediately after outputting the terminal briefing. Do not automatically start the next Story.**

## Key Principles

- **One Story at a time (default)** — only one Story per invocation unless `--all` or `config.dev_impl.batch_mode=true` is set; in batch mode all remaining Stories run sequentially
- **Baseline at Story start** — Step 4 shows Task progress with a best-effort `TaskCreate` batch (failures ignored) and records the working-tree baseline with the `snapshot` subcommand; its `attempt` goes to the implementer with the report path
- **Completion comes from the report** — the implementer (or the main session for `config`/`infra`) writes the completion report under `.harness/contracts/completion-report.md`; Step 5.5 `verify` checks it against the plan and the working tree, and the Story continues only on a valid `ok:true`
- **Retest after review changes** — Step 6.5 `finalize` fixes the commit targets; when files changed after `verify`, the report's `testRuns` commands are rerun and recorded with `record-retest`
- **Step 7 judges and records only** — (a) judges every top-level criterion read-only and (b) records the array with one `record-criteria` call, the only write in Step 7; checkboxes are updated by the single Edit in Step 9. A `prompt` Story stops on its Acceptance line, not on individual Eval lines
- **Read-only judgment in Step 7 (a)** — (a) follows the read-only Bash policy and quotes `retestRuns` (when retested) or the report's `testRuns` instead of rerunning tests
- **Batch stops on failure** — every row of the Stop Rules table (Step 4 baseline, Step 5 text-only failure, Step 5.5/6.5 report checks, Step 6 review issue, Step 6.5 retest, Step 7 criteria, Step 8 commit field/refusal/commit checks) stops before completion is recorded and halts the batch; `currentBatchRunning` is reset on every terminal exit (Step 11)
- **Batch persistence** — `currentBatchRunning`·`currentBatchTopic` 필드로 비정상 종료된 배치를 topic-scoped로 감지·재개한다; 토픽 불일치 시 silently reset, Step 11 모든 terminal exit 시 초기화. Step 1 게이트 실패 등 Step 11 미도달 시에는 stale 상태가 유지되어 다음 호출에서 재개 다이얼로그를 트리거한다.
- **Pre-work briefing for first Story only in batch mode** — Story 2 onward shows a single "Starting Story" line; full briefing and approval gate apply only to the first Story (subject to `auto_start`)
- **Prior approval required** (unless `config.dev_impl.auto_start=true`) — do not start the first Story without approving the work plan
- **Gate + transition** — Step 1에서 `phase:status` 상태 테이블로 게이트 검사와 `plan:confirmed → impl:in-progress` 전환을 한 단계에 처리; `update-state` 비-zero exit 시 즉시 정지하고 `currentBatchRunning`·`currentBatchTopic`은 정리하지 않는다
- **Approval rejection no rollback** — 사용자가 briefing 승인을 거절(`STOP`)해도 phase는 `impl:in-progress`로 유지된다. 게이트가 두 상태 모두 통과시키므로 다음 호출이 자연스럽게 재개된다.
- **TDD enforced** — `tdd` type must write tests first
- **Immediate review** — automatically invoke code-reviewer immediately after implementation
- **simplify after code-review (tdd only)** — `tdd` 타입은 code-reviewer 직후 `simplify` 스킬을 추가 실행; `config`·`infra`·`refactor`·`prompt` 타입은 제외 (`prompt`는 REFINE 사이클이 담당)
- **Commit from plan** — commit message comes from the Story's `**Commit**` field; never invent a message
- **Checked commit with SHA record** — Step 8 runs `precommit`, the staging of changed paths under the tracked topic folder (the previous Story's progress marks), a literal-path commit of `finalFiles` plus that folder when it changed, and `postcommit` in one Bash call; Step 9 records the Story header, the `- **Done**:` line with the full SHA (or `skipped`), the done Task checkboxes, and the passed criteria checkboxes in one Edit
- **auto_commit default is false** — user sees and approves each commit unless `config.dev_impl.auto_commit=true`
- **batch + auto_start + auto_commit = fully unattended** — enabling all three removes every human gate after Story 1 approval, except the Step 6.5 retest approval question for commands that are not verification literals on the Story's Completion Criteria lines; use only in trusted environments
- **Explicit Story overrides batch_mode** — `/flow-impl S2` always runs a single Story regardless of `config.dev_impl.batch_mode`; `--all` always activates batch mode
- **amend forbidden** — always create a new commit; review-fix commits are separate

## Next Steps

After all Stories complete (single-Story or batch): final full review with `/flow-review`
