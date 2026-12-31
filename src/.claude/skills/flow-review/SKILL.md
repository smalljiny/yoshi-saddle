---
version: 14
name: flow-review
description: Perform a final full code review. Runs code-reviewer and security-reviewer in parallel, then adversarial-review sequentially (opt-in). Records the review start commit and saves reviewer outputs per round, so an interrupted review resumes from the saved records.
origin: harness
user-invocable: true
---

# /flow-review

After all Stories are complete, perform a comprehensive review of the entire change scope.

A review runs in rounds. Each round has a start commit (`reviewStartSha` topic field) and a round folder that keeps the reviewer outputs and decisions. When a run stops midway, the next run resumes from these records without a state transition. The review is complete only when Step 9 has written the report file **and then** recorded its path in the `reviewReport` topic field.

## Round Records

These rules apply to every step below.

- **Round inputs**: `<localDir>`, `<pullRemote>`, and `<baseBranch>` are read once in Step 1 (Read the round inputs). Every later step (Step 3, Step 4, Step 7 companion `--base`, Step 8, Step 9 report path and header) uses those values and does not read them again.
- **Round folder**: `<localDir>/review-run/<reviewStartSha>/`. It holds `code-reviewer.md`, `security-reviewer.md`, the Step 6 re-review outputs `re-review-<n>-code-reviewer.md` and `re-review-<n>-security-reviewer.md`, `adversarial-review.md`, `adversarial-result.md`, `decisions.md`, `step6.done`, and `step7.done`. Outputs saved in a folder whose name differs from the current `reviewStartSha` are never used.
- **Start commit rule**: every path that writes `reviewStartSha` (the new round start in Step 3, the alternate start commit in Resume) first deletes the whole `review-run/` and confirms it is gone, in this order:
  ```bash
  rm -rf "<localDir>/review-run"
  test ! -e "<localDir>/review-run"
  ```
  When `rm` exits non-zero or `test` exits non-zero (the folder is still there), output {{msg:common:COMMAND_FAILED}} and stop without writing `reviewStartSha`. So a round folder is only ever created after its own start commit is recorded, and no output from an earlier round becomes input of a new round, even when the new start commit equals the old one.
- **Save rule**: write every file of the round folder (each reviewer output and re-review output, `adversarial-review.md`, `adversarial-result.md`, `decisions.md`, `step6.done`, `step7.done`) to `<name>.tmp` in the same folder first, then `mv "<name>.tmp" "<name>"`. To add a line to `decisions.md`, write the existing content plus the new line to `decisions.md.tmp`, then `mv`. When resuming, only files under their final name count as saved; delete leftover `*.tmp` files and redo the step that was writing them.
- **Step markers**: `step6.done` is written when Step 6 has handled the remaining CRITICAL·HIGH issues and finished its re-review. `step7.done` is written when Step 7 has finished its fix stage, or right after Step 7 recorded a skipped outcome.
- **Adversarial result file** `adversarial-result.md`: line 1 is `status: run` or `status: skipped`; line 2 is `reason: <skipReason>` (`reason: -` for `run`); for a companion that exited non-zero, the stdout excerpt follows on the next lines. For `run`, write `adversarial-review.md` (the companion output) first and `adversarial-result.md` after it.
- **wontfix record**: when the user states in this review that an issue will not be fixed and gives a reason, append `- <key> wontfix: <reason>` to `decisions.md` in the round folder right away (save rule). `<key>` is the issue key from `.harness/contracts/review-report.md` > Resolution Algorithm. Record only the user's words; do not ask for the reason and do not infer it.
- **Staging review fixes**: stage every review-fix commit by explicit path (`git add -- <path>` for each file changed for an issue), never with `git add -A`, `git add .`, or `git commit -a`. Never stage anything under the tracked topic folder `docs/topics/<topic>/`: the plan's progress marks there are not review fixes.
- **Command failures**: when a step says to stop with {{msg:common:COMMAND_FAILED}}, `{command}` is the command that failed and `{error}` is its stderr, or the stated condition when the command succeeded but the check failed (for example `review-run still exists`).
- **Answer-required check**: before each AskUserQuestion in this file, and before printing its content when it has one, confirm that its `_Q`, `_HEADER`, and every listed option's `_LABEL` and `_DESC` are available in the chosen language or `en`. When any is missing, print none of the content and do not call the question; print `[missing catalog: <path>]` or one `[missing message: <ID>]` per missing ID, and stop without any further write, state change, commit, or delegation.

### Decision reconciliation

Run this when a fix stage starts from saved outputs: when Resume enters Step 6 (target outputs `code-reviewer.md`, `security-reviewer.md`, and every saved `re-review-<n>-*.md`), and when Step 7 enters its fix stage with `adversarial-result.md` at `status: run` (target output `adversarial-review.md`).

1. Check uncommitted changes outside the tracked topic folder:
   ```bash
   git status --short -- . ':(exclude)docs/topics/<topic>'
   ```
   The tracked topic folder `docs/topics/<topic>/` is left out because the plan's last progress marks in `implementation-plan.md` stay uncommitted during the review by design (they are removed with the folder by `/flow-docs`); they are never a review fix. When the command exits non-zero, stop with {{msg:common:COMMAND_FAILED}}. When it prints anything, the content is {{msg:UNCOMMITTED_CHANGES}} (`{changes}` is that output), and the question is this AskUserQuestion (the first option FIX is the recommended one). Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.

   {{ask:UNCOMMITTED_FIX|FIX|UNRELATED}}

   - FIX: the listed changes are work on the remaining issues. Finish them and include them in the review-fix commit.
   - UNRELATED: do not stage the listed paths, so they stay out of every review-fix commit. Continue with the remaining issues.
2. List the issues of the target outputs with their keys. Run `git log <reviewStartSha>..HEAD --format='%h%n%B'`; when it exits non-zero, stop with {{msg:common:COMMAND_FAILED}}. Drop every issue for which a commit body has a line starting with `- <key>`. Read `decisions.md` in the round folder (when it exists) and drop every issue that has a `- <key> wontfix:` line.
3. Handle only the issues left after step 2, with the fix rules of the step.

## Execution Flow

### 1. Gate Check

Read `phase` and `status`:

```bash
node .harness/scripts/dev-context.js read --field=current_topic
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-review/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-review/templates/messages.en.md` and `.harness/i18n/<lang>/common.md` for the chosen language and `.harness/i18n/en/common.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check in Round Records.

If `phase:status` is neither `impl:in-progress` nor `review:in-progress`, output {{msg:GATE_FAILED}} (`{phase}`, `{status}`: the values read above) and stop immediately.

Do not warn and continue — stop entirely.

#### Read the round inputs

For `impl:in-progress` and `review:in-progress`, read these three inputs before any other check, folder deletion or creation, or state write. Every row of the gate table below passes here, including a Resume that goes straight to Step 8.

1. `localDir`:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir
   ```
   When it exits non-zero or prints an empty line, output {{msg:common:COMMAND_FAILED}} (`{command}` is that read command, `{error}` is its stderr or `localDir is not set`) and stop. When it prints a value other than exactly `docs/_local/topics/<topic>`, output {{msg:common:COMMAND_FAILED}} (`{command}` is that read command, `{error}` is `localDir is not docs/_local/topics/<topic>: <value>`) and stop. In both cases do not delete or create `review-run/` and do not write any state.
2. `pullRemote`:
   ```bash
   node .harness/scripts/dev-context.js read --field=config.git.pullRemote
   ```
   When it exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}` is that read command, `{error}` is its stderr) and stop. An empty line with exit 0 means `origin`.
3. `baseBranch`: read it without pinning, for every row (the first run pins it later, right before Step 3 action 1):
   ```bash
   node .harness/scripts/dev-context.js resolve-base --topic=<topic>
   ```
   Handle the `resolve-base` result:
   - Exit code 0: stdout (trailing newline removed) is the base branch; use it as `<baseBranch>`.
   - Non-zero and stderr (trailing newline removed) is exactly `resolve-base: base branch not configured`: output {{msg:BASE_NOT_CONFIGURED}} and stop.
   - Any other non-zero: show the stderr and stop.

#### Gate table

For `review:in-progress`, read the completion record:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=reviewReport
```

When it exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}` is that read command, `{error}` is its stderr) and stop. An empty line with exit 0 means the record is empty.

The record is valid when both checks pass, in this order: (format) the value is the `<localDir>` value followed by `/review-report-` and exactly 12 digits and `.md` — the value starts with `<localDir>/` and the rest matches `^review-report-[0-9]{12}\.md$`; (file) `test -f "<value>"` exits 0.

Apply the first matching row:

| `phase:status` | `reviewReport` | Action |
|---|---|---|
| `impl:in-progress` | — | Step 2, then Step 3 (new round start, first run) |
| `review:in-progress` | empty | **Resume** (below). No state transition |
| `review:in-progress` | set, format and file checks pass | **Completed round** (below) |
| `review:in-progress` | set, format or file check fails | **Invalid record** (below), then **Resume** |
| (other) | — | Covered above: {{msg:GATE_FAILED}} and stop |

**Completed round**: before printing anything, check whether a commit was made after the report. `<report time>` is the 12 digits in the recorded file name (`review-report-<YYMMDDHHmmss>.md`, local time, set in Step 9). Read the committer date of HEAD in the same form and local time:

```bash
git log -1 --format=%cd --date=format-local:%y%m%d%H%M%S HEAD
```

When it exits non-zero, output {{msg:REPORT_RECORDED}} (`{report_path}` is the `reviewReport` value), then {{msg:common:COMMAND_FAILED}} (`{command}` is that command, `{error}` is its stderr), and stop. Compare its output (trailing newline removed) with `<report time>` as 12-character strings. A commit made locally after the report gives HEAD a later committer date, so this check catches it. A commit created elsewhere before the report and brought in later (pull, merge, another worktree) keeps its earlier committer date and is not detected; the check only sets the recommended option, and the user still chooses.

In both cases below, `{report_path}` is the `reviewReport` value.

- Output greater than `<report time>` (commits after the report): the content is {{msg:REPORT_RECORDED}}, then {{msg:REPORT_STALE}}. RUN is the recommended option: list RUN first with ` (Recommended)` after its label, then KEEP.
- Otherwise: the content is {{msg:REPORT_RECORDED}}. KEEP is the recommended option: list KEEP first with ` (Recommended)` after its label, then RUN.

The question is this AskUserQuestion, in the option order chosen above. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.

{{ask:RE_REVIEW|KEEP|RUN}}

- KEEP: output {{msg:NEXT_VERIFY}} and stop.
- RUN: run Step 3 actions 1–3 (no state transition; Step 2 and Step 3 actions 0 and 4 are not run), then go to Step 4.

**Invalid record**: output {{msg:REPORT_RECORD_INVALID}}. `{report_path}` is the `reviewReport` value; `{reason}` is {{msg:REPORT_REASON_FORMAT}} when the format check fails, otherwise (the file check fails) {{msg:REPORT_REASON_MISSING}}. Then clear the record:

```bash
node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewReport --value=null
```

When it exits non-zero, stop with {{msg:common:COMMAND_FAILED}}. Otherwise go to **Resume**.

#### Resume

No state transition. Use `<baseBranch>` and `<pullRemote>` from the round inputs. Read the start commit:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=reviewStartSha
```

When the read exits non-zero, stop with {{msg:common:COMMAND_FAILED}}.

`dev-context.js read` prints a stored value without checking it, so check a non-empty value before it reaches any path or command: it matches `^[0-9a-f]{40}$`, and `git cat-file -e '<reviewStartSha>^{commit}'` exits 0 (run the second check only after the first passes). When either check fails, output {{msg:common:COMMAND_FAILED}} (`{command}` is the read command or the `git cat-file` command, `{error}` is `invalid reviewStartSha: <value>` or its stderr) and stop. Do not delete, create, or read anything under `review-run/` and do not write any state. To start over, clear the record with `node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewStartSha --value=null` and run again; the empty-record path below then sets an alternate start commit.

**`reviewStartSha` is empty** (a topic whose review started before this field existed, or a topic whose record `dev-context.js` cleared on a transition): no saved output is used. Set an alternate start commit, in this order, and stop with {{msg:common:COMMAND_FAILED}} when any command fails:

1. `git merge-base <pullRemote>/<baseBranch> HEAD` — its stdout is the alternate start commit.
2. Delete `review-run/` and confirm it is gone (Round Records > Start commit rule). Do not record the start commit unless the deletion is confirmed.
3. `node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewStartSha --value=<alternate start commit>`.
4. Output {{msg:RESUME_NOTICE}} (`{start_sha}` is the recorded value) and go to Step 4. Step 5 invokes both reviewers, because the round folder is new.

**`reviewStartSha` is set** (and passed the checks above): output {{msg:RESUME_NOTICE}} (`{start_sha}` is that value). When the round folder `<localDir>/review-run/<reviewStartSha>/` exists, delete its leftover temporary files:

```bash
find "<localDir>/review-run/<reviewStartSha>" -maxdepth 1 -type f -name '*.tmp' -delete
```

When `find` exits non-zero, stop with {{msg:common:COMMAND_FAILED}}. Then pick the resume point from the saved reviewer outputs:

| Saved reviewer outputs | Resume point |
|---|---|
| `code-reviewer.md` and `security-reviewer.md` both exist | Skip Step 4 and Step 5 and use the saved outputs. Continue with the step-marker table below |
| either is missing | Step 4, then Step 5 invokes only the reviewers whose output is not saved |

| Step markers | Action |
|---|---|
| no `step6.done` | Step 6 in resume mode: run Decision reconciliation on `code-reviewer.md`, `security-reviewer.md`, and every saved `re-review-<n>-*.md`, handle the remaining issues, and then run the re-review even when no issue remained after reconciliation (no record tells a run interrupted right after a fix commit apart from one that finished its re-review). Then write `step6.done` and go to Step 7 |
| `step6.done`, no `step7.done` | Skip Step 6; go to Step 7 |
| both | Go to Step 8 |

### 2. Check all Stories are complete

Read `currentStory` and the plan file:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=currentStory
node .harness/scripts/dev-context.js read --topic=<topic> --field=plan
```

Block if any condition is true:
- `currentStory` is not null (a Story is still in progress)
- The plan file contains any unchecked `[ ]` Story header line (`### [ ] Story N`)
- The plan file contains any unchecked `[ ]` nested Task line (`- [ ] T<storyN>.<taskM>`)

게이트 검증 명령:
```bash
grep -nE "^### \[ \]|^- \[ \] T" <plan>
```

`<plan>` is the `plan` value read above (the tracked plan `docs/topics/<topic>/implementation-plan.md`).

위 grep이 1건 이상 hit하면 {{msg:IMPL_UNFINISHED}}를 출력하고 차단한다. `{unchecked_ids}`는 미완료 Story·Task ID 목록(`, `로 연결)이다.

### 3. Start a new round

Run these actions in order, before any reviewer is invoked. Go to the next action only when the current one succeeded; on a failure, stop with {{msg:common:COMMAND_FAILED}}.

0. First run only (`impl:in-progress`), immediately before action 1: pin the base branch to the topic.
   ```bash
   node .harness/scripts/dev-context.js resolve-base --topic=<topic> --pin
   ```
   When it exits non-zero, or its stdout (trailing newline removed) differs from the `<baseBranch>` read in Step 1, stop with {{msg:common:COMMAND_FAILED}} (`{error}` is its stderr, or `base branch changed: <Step 1 value> -> <pinned value>`). Later steps keep using the `<baseBranch>` read in Step 1 and do not read it again. A re-review skips this action.
1. Delete `review-run/` and confirm it is gone (Round Records > Start commit rule):
   ```bash
   rm -rf "<localDir>/review-run"
   test ! -e "<localDir>/review-run"
   ```
   When either command exits non-zero, stop without writing the start commit.
2. Record the start commit: run `git rev-parse HEAD`, then
   ```bash
   node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewStartSha --value=<HEAD sha>
   ```
   When either command exits non-zero, stop.
3. Clear the completion record:
   ```bash
   node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewReport --value=null
   ```
   When it exits non-zero, stop.
4. First run only (`impl:in-progress`):
   ```bash
   node .harness/scripts/dev-context.js update-state \
     --topic=<topic> --phase=review --status=in-progress
   ```
   When it exits non-zero, stop. A re-review skips this action (the topic is already `review:in-progress`).

Then go to Step 4.

Where a stop or interruption leads:
- First run, stopped before action 4: the topic is still `impl:in-progress`, so the next run starts again from Step 2 and action 0.
- Re-review, stopped at action 1 or 2: `reviewReport` still points at the earlier report, so the next run asks the re-review question again. The earlier round folder is either deleted or, when deletion failed, never used, because no new start commit was written.
- Stopped after action 3: the next run takes **Resume** with the start commit written in action 2.

### 4. Identify Change Scope

Use `<pullRemote>` and `<baseBranch>` from the round inputs:

```bash
git diff <pullRemote>/<baseBranch>...HEAD
git log <pullRemote>/<baseBranch>...HEAD --oneline
```

### 5. **Run code-reviewer + security-reviewer in parallel**

Create the round folder first:

```bash
mkdir -p "<localDir>/review-run/<reviewStartSha>"
```

When it exits non-zero, stop with {{msg:common:COMMAND_FAILED}}. Invoke every reviewer whose output (`code-reviewer.md`, `security-reviewer.md`) is not saved in the round folder; on a fresh round that is both. As soon as a reviewer returns, write its raw output to `<reviewer>.md.tmp` in the round folder and `mv` it to `<reviewer>.md` (Round Records > Save rule).

Invoke the reviewers selected above simultaneously, each with the Language line first. Those delegations share one set of resolves. Immediately before the delegation, run

```bash
node .harness/scripts/lang.js resolve --kind=conversation
node .harness/scripts/lang.js resolve --kind=docs
node .harness/scripts/lang.js resolve --kind=commit
```

Judge each dimension separately: if a resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en` for that dimension only. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt.

**code-reviewer** examines:
- Code quality across the entire change scope
- Architecture consistency
- Test coverage
- Performance considerations
- CLAUDE.md rule compliance (cross-file) — especially AskUserQuestion enforcement

**security-reviewer** examines:
- Security vulnerabilities
- Secret exposure
- Missing input validation
- Authentication/authorization issues

### 6. Consolidate and Fix Issues

Work from the saved outputs `code-reviewer.md` and `security-reviewer.md` (plus any saved `re-review-<n>-*.md`) in the round folder. When Resume entered this step (no `step6.done`), run Decision reconciliation first and run the re-review even when no issue remains (Resume > step-marker table).

**이슈 분류** (critical > high > medium > low 심각도 순):
- **CRITICAL**: Requires immediate fix. Cannot proceed before fixing.
- **HIGH**: Requires prompt fix.
- **MEDIUM**: Plan a fix.
- **LOW**: Informational — note but do not block. Suggest fixes without requiring resolution.

**수정 및 재리뷰**: Fix CRITICAL and HIGH issues, then re-review.

**What the re-review is**: invoke code-reviewer and security-reviewer again, in parallel, with the same Language line rule and the same examination lists as Step 5, on the change scope of Step 4 (`<pullRemote>/<baseBranch>...HEAD`, which now includes the review-fix commits). Ask each to confirm the CRITICAL·HIGH fixes and to report any issue that remains or is new, in the same format. In each reviewer's delegation prompt, give the paths of its earlier outputs in the round folder: `<reviewer>.md` and every `re-review-<n>-<reviewer>.md` already saved for that reviewer. Tell the reviewer to report an issue already listed in one of those outputs with its location text copied exactly from the earliest output that lists it (for an issue without a location, the first 60 characters of its issue text copied exactly from that output), even when fix commits moved the lines, so the issue key stays the same; give a current location only for an issue not listed in those outputs. Before invoking the two reviewers, compute `<n>` once: 1 plus the highest `<n>` of any `re-review-<n>-*.md` already saved in the round folder (1 when none). Both reviewers of this re-review use that same `<n>`. Save each output as soon as it returns to `re-review-<n>-<reviewer>.md` in the round folder (save rule). Do not overwrite `code-reviewer.md` or `security-reviewer.md`. CRITICAL·HIGH issues the re-review reports are handled with the same fix rule as the original issues. Step 8 reads the re-review outputs too.

**Commit 규칙** — 모든 수정은 별도 commit으로 분리한다. plan의 `**Commit**` 필드를 amend하거나 덮어쓰지 않는다.

- **amend 금지**: 기존 Story commit을 수정하지 않는다.
- **권장 commit 메시지 패턴** (강제 아님, 영어 템플릿): `node .harness/scripts/lang.js resolve --kind=commit`으로 정한 언어로 `fix:`·`refactor:` 접두사 뒤 설명을 쓴다 (실패하면 `en`).
  ```
  fix: review feedback
  refactor: address review comments
  ```
- 여러 이슈를 수정한 경우 하나의 review-fix commit으로 묶거나 이슈별로 분리 가능.
- List every issue a review-fix commit fixes in its message body, one `- <key> <free text>` line per issue. The key is the language-independent issue key defined in `.harness/contracts/review-report.md` > Resolution Algorithm (reviewer and location as the reviewer wrote them). Step 8 marks an issue `fixed` only from these lines. When a fix arrives as a squash-merged pull request, its commit message carries the same lines.
- `wontfix` comes only from the user's own statement in this review that an issue will not be fixed, with a reason. Record it in `decisions.md` right away (Round Records > wontfix record). Do not ask for it and do not infer it.
- 참조: `.harness/rules/git-workflow.md` — "Review-fix Commit" 섹션

When the fixes and the re-review are done, write `step6.done` in the round folder (save rule) and go to Step 7.

### 7. Adversarial Review (conditional, sequential)

CRITICAL·HIGH 수정이 완료된 후 실행한다 (정제된 상태를 대상으로 해야 adversarial 피드백이 유효).

**Saved result first** — before reading any setting, check `adversarial-result.md` in the round folder:

| `adversarial-result.md` | Action |
|---|---|
| absent | Delete a leftover `adversarial-review.md` (`rm -f`; when it exits non-zero, stop with {{msg:common:COMMAND_FAILED}}), then evaluate the activation conditions below from the start |
| `status: run` | Do not read the settings, evaluate the conditions, or call the companion. Enter the fix stage with the saved `adversarial-review.md` |
| `status: skipped` | Do not read the settings, evaluate the conditions, or call the companion. Write `step7.done` and go to Step 8; Step 9 takes the recorded reason |

**Recording the outcome** — every outcome below that sets `adversarialStatus="skipped"` (conditions 1–3, invalid baseBranch, companion not found, companion exited non-zero) first writes `adversarial-result.md` (`status: skipped`, `reason: <skipReason>`, and for a non-zero companion exit the stdout excerpt after it), then `step7.done`, then goes to Step 8. Both files follow the save rule.

**활성화 조건** — 아래 순서로 평가하고 첫 매치만 적용 (미정의/빈값은 false로 취급):

```bash
node .harness/scripts/dev-context.js read --field=config.review.adversarial_enabled
node .harness/scripts/dev-context.js read --field=config.codex.available
node .harness/scripts/dev-context.js read --field=config.codex.authenticated
```

1. `adversarial_enabled`이 false이거나 미정의 → `skipReason="disabled"` (조용히 skip, 경고 없음)
2. `codex.available`이 false이거나 미정의 → `skipReason="codex unavailable"` (경고 출력)
3. `codex.authenticated`이 false이거나 미정의 → `skipReason="codex not authenticated"` (경고 출력)
4. 모두 true → 아래 실행 흐름 진행

활성화 방법 (기본값 false, 명시적 opt-in 필요):
```bash
node .harness/scripts/dev-context.js set-field \
  --field=config.review.adversarial_enabled --value=true
```

**조건 충족 시**:

companion 경로를 `/codex:setup` one-liner 패턴으로 해결한다:

```bash
COMPANION_PATH=$(node -e "
const {existsSync,readdirSync}=require('fs');
const {join,resolve,sep}=require('path');
const {homedir}=require('os');
const base=join(homedir(),'.claude/plugins/cache/openai-codex/codex');
if(!existsSync(base)){process.exit(1);}
const vs=readdirSync(base,{withFileTypes:true})
  .filter(d=>d.isDirectory()&&/^\d+\.\d+\.\d+$/.test(d.name))
  .map(d=>d.name)
  .sort((a,b)=>{const pa=a.split('.').map(Number),pb=b.split('.').map(Number);for(let i=0;i<3;i++){if((pb[i]??0)!==(pa[i]??0))return(pb[i]??0)-(pa[i]??0);}return 0;});
if(!vs.length){process.exit(1);}
const p=join(base,vs[0],'scripts/codex-companion.mjs');
if(!resolve(p).startsWith(resolve(base)+sep)||!existsSync(p)){process.exit(1);}
process.stdout.write(p);
")
```

`<baseBranch>` is the round input read in Step 1 (the `resolve-base` output).

**baseBranch 형식 검증** (`flow-pr` Step 3과 동일 규약 — option injection·path traversal 차단):
- 정규식 `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$` 매칭 필수
- leading `-` 거부 (`-base` 같은 옵션 주입 차단)
- `..` 시퀀스 거부 (경로 탐색 차단)
- 검증 실패 시 경고 출력 + `adversarialStatus="skipped"`, `skipReason="invalid baseBranch"` → `adversarial-result.md`와 `step7.done`을 쓴 뒤 Step 8로 진행 (companion 호출 안 함, Recording the outcome)

companion 경로 해결 실패 시 (`COMPANION_PATH`가 빈 문자열):
- 경고 출력, `adversarialStatus="skipped"`, `skipReason="companion not found"` → `adversarial-result.md`와 `step7.done`을 쓴 뒤 Step 8로 진행 (Recording the outcome)

```bash
ADVERSARIAL_OUTPUT=$(node "$COMPANION_PATH" adversarial-review --wait --base "<baseBranch>")
```

- 성공(exit 0): `adversarialStatus="run"`, `ADVERSARIAL_OUTPUT`을 `## Adversarial Review` 원문으로 보관 (Step 9에서 사용)
- 비-0 exit: 경고 출력, `adversarialStatus="skipped"`, `skipReason="companion exited non-zero"` (stdout 일부를 말미에 첨부)

On exit 0, write `ADVERSARIAL_OUTPUT` to `adversarial-review.md` first, then `adversarial-result.md` with `status: run` and `reason: -` (save rule for both). On a non-zero exit, do not write `adversarial-review.md`; record the skipped outcome as above.

`adversarialStatus="run"`인 경우 Step 6과 동일한 규칙으로 CRITICAL·HIGH 이슈를 review-fix commit으로 반영하고 `step7.done`을 쓴 뒤 Step 8로 진행한다. severity가 명시되지 않은 설계 challenge는 보고서 `## Adversarial Review` 원문 섹션에만 반영하고 `## Resolution` 표에서 제외한다.

The fix stage for `status: run` (fresh or resumed) works from the saved `adversarial-review.md` and starts with Decision reconciliation on it. When the fix stage is done, write `step7.done` and go to Step 8.

### 8. Compute Resolution

review-fix commit 완료 후 실행한다.

Build the issue list (with severity and summary) from the saved outputs in the round folder: `code-reviewer.md`, `security-reviewer.md`, every `re-review-<n>-code-reviewer.md` and `re-review-<n>-security-reviewer.md` in ascending `<n>`, and `adversarial-review.md` when `adversarial-result.md` says `status: run`. An issue whose key appears in more than one output is listed once, with the severity from the first output in that order. A re-review output belongs to the same reviewer as its name (`code-reviewer` or `security-reviewer`). Issues fixed before an interruption stay in the saved outputs, so they appear in the Resolution table with their severity. The commit range starts at the recorded start commit:

```bash
git log <reviewStartSha>..HEAD --format='%h%n%B'
```

When it exits non-zero, stop with {{msg:common:COMMAND_FAILED}} without writing the report.

Read `wontfix` decisions and their reasons from the `- <key> wontfix: <reason>` lines of `decisions.md` in the round folder.

Decide each issue with the Resolution Algorithm in `.harness/contracts/review-report.md`: `fixed` with the short SHA of a commit whose body has a `- <key>` line for the issue, `wontfix` with the user's reason when the user decided not to fix it, otherwise `deferred`. Severity does not decide the status, and an issue without a listing commit is never `fixed`.

각 이슈를 다음 형식으로 정리한다:
- `issueSummary`: 원문의 한 줄 요약, 80자 이내
- `severity`: CRITICAL | HIGH | MEDIUM | LOW
- `reviewer`: code-reviewer | security-reviewer | adversarial-review
- `status`: fixed | wontfix | deferred
- `evidence`: short SHA (`fixed`) | the user's reason (`wontfix`) | `—` (`deferred`)

severity가 명시되지 않은 adversarial-review 이슈(설계 challenge 등)는 `## Resolution` 표에서 제외하고 `## Adversarial Review` 원문 섹션에 보존한다.

### 9. Write review-report file

파일 경로:
```
<localDir>/review-report-<YYMMDDHHmmss>.md
```

`<YYMMDDHHmmss>` is the output of `date +%y%m%d%H%M%S` (local time), run once when the report is written; the Completed round check compares it with local committer dates. `<localDir>` is the round input read in Step 1. Create the folder with `mkdir -p "<localDir>"` before writing; when it exits non-zero, stop with {{msg:common:COMMAND_FAILED}}.

Read `.harness/contracts/review-report.md` and follow its format exactly.
Write the free-text parts the main agent composes (the `## Resolution` issue summaries) in the docs language: run `node .harness/scripts/lang.js resolve --kind=docs` (if it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`). Section titles, field keys, and table columns stay as the contract defines them; reviewer outputs are copied as they are.

보고서의 각 섹션은 다음 값으로 채운다:
- 헤더 필드: `topic`은 현재 토픽, `timestamp`는 파일명의 `<YYMMDDHHmmss>`와 같은 값, `baseBranch`는 Step 1에서 읽은 `<baseBranch>`
- `## Reviewers` 표: 각 리뷰어의 `status`와 `skipReason` (`adversarial-review` takes `status` and `reason` from lines 1–2 of `adversarial-result.md`)
- `## Code Review`·`## Security Review`: the saved `code-reviewer.md`·`security-reviewer.md` as they are, each followed by that reviewer's `re-review-<n>-<reviewer>.md` outputs in ascending `<n>`, each preceded by a line `Re-review <n>:`
- `## Adversarial Review`: the saved `adversarial-review.md` when `adversarial-result.md` says `status: run`; otherwise `skipped: <reason>` with the reason from `adversarial-result.md`, followed by lines 3 onward of `adversarial-result.md` (the stdout excerpt of a companion that exited non-zero) when there are any
- `## Resolution` 표: Step 8에서 정리한 각 이슈의 `issueSummary`·`severity`·`reviewer`·`status`·`evidence`

When writing the report file fails, stop with {{msg:common:COMMAND_FAILED}}. Only **after** the file is written, record it:

```bash
node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewReport --value=<localDir>/review-report-<YYMMDDHHmmss>.md
```

When this `set-field` exits non-zero, output {{msg:common:COMMAND_FAILED}} and stop without Step 10. The report file stays without a record, and the next run takes **Resume** and writes a new report from the saved round records. Do not delete `review-run/` in this step or later; `/flow-done` removes it with the local topic folder.

### 10. Completion Report

Run this step only when Step 9 both wrote the report file and recorded `reviewReport`.

Output {{msg:REVIEW_COMPLETE}}. `{critical}`, `{high}`, `{medium}`, `{low}` are the remaining issue counts by severity; `{adversarial}` is {{msg:ADVERSARIAL_RUN}} or {{msg:ADVERSARIAL_SKIPPED}} (`{skip_reason}`: the reason in `adversarial-result.md`); `{report_path}` is the path of the report file written in Step 9.

## Next Steps

After passing review: `/flow-verify`
