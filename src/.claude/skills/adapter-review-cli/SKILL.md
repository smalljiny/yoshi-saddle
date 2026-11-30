---
version: 19
name: adapter-review-cli
description: Run one spec-review or plan-review round with the engine selected by `config.review.engine` (codex, antigravity, or claude), verify the result with `review-guard.js`, and publish only a verified report ("Run Review"); or build the engine's manual review command ("Manual Command"). The legacy Codex sections (Auto-Detect, Availability Gate, Path Validation, Invocation Pattern, Parsing the Decision) stay for callers that still name them. Loop control is owned by the calling command, not this skill.
origin: harness
---

# adapter-review-cli

## Entry Points

Follow only the sections that match the caller's instruction. Apply the first matching row.

| Caller instruction | Sections to follow |
|---|---|
| Names "Run Review" and gives a topic and a kind (`spec` or `plan`) | Language and messages → Run Review (which uses Engine Selection, Path Check, and Manual Command) |
| Names "Manual Command" and gives a topic and a kind | Language and messages → Manual Command |
| Names any legacy section (Availability Gate, Path Validation, Invocation Pattern, Parsing the Decision, Review File Location, Failure Handling) | Language and messages → the named legacy sections as written, in the order the caller names them. Do not read `config.review.engine` and do not run Engine Selection, Path Check, Manual Command, or Run Review. |
| Names no section | Language and messages → Auto-Detect Entry Point, which continues into the legacy sections as written. Do not read `config.review.engine` and do not run Engine Selection, Path Check, Manual Command, or Run Review. |

Every command in this skill runs from the repository root. A step that says "stop" ends this skill for the current round: run no later step, ask no question, and return `stopped` to the caller.

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/adapter-review-cli/templates/messages.<lang>.md` for the chosen language and `.claude/skills/adapter-review-cli/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

## Non-Goals

The following are explicitly **out of scope** for this skill:

- Using `codex-companion.mjs` or adversarial-review infrastructure
- Calling any Codex skill other than `spec-review` and `plan-review`
- Automatically editing spec or plan documents based on review output
- 스킬 내부 루프 금지 (loop control stays in the calling command)

---

## Engine Selection

Run Review and Manual Command both start here. Run `node .harness/scripts/dev-context.js read --field=config.review.engine` once and trim its stdout.

| Trimmed stdout | Engine |
|---|---|
| empty | `codex` |
| `codex`, `antigravity`, or `claude` | that value |
| any other value | Output {{msg:ENGINE_INVALID}} (`{value}`: the trimmed stdout) and stop. Run no Path Check, detection, snapshot, engine call, delegation, or manual command build. |

When the read command exits non-zero, output {{msg:COMMAND_FAILED}} (`{command}`: the command line; `{error}`: its stderr) and stop.

## Engine Table

| | codex | antigravity | claude |
|---|---|---|---|
| Gate (Run Review step R3) | `node .claude/scripts/review-engine/detect-and-cache.js --engine=codex`, then `config.codex.available` and `config.codex.authenticated` | same with `--engine=antigravity` and `config.antigravity.*` | none |
| Automatic call (step R6) | `codex exec -s workspace-write "$PROMPT" < /dev/null`, under `gtimeout`/`timeout` 120 when one exists | `agy -p "$PROMPT" --settings .harness/review/antigravity-settings.json --output-format json --print-timeout 120s < /dev/null` | Agent tool, `subagent_type: doc-reviewer` (steps C1–C4) |
| Manual command | `codex "<prompt>"` | `agy -p "<prompt>" --settings .harness/review/antigravity-settings.json` | none (Manual Command step 3 prints the claude manual-mode notice) |
| `--engine` value for verify and publish | `codex` | `antigravity` | `claude` (publish only; no verify) |
| Engine switch question on a `switchable` failure | yes | yes | no |

Prompt templates. Replace `<spec>`, `<plan>`, and `<pending>` with the values the steps name; keep every other character:

```text
spec-review 스킬로 <spec>를 리뷰해줘
plan-review 스킬로 <plan>를 리뷰해줘
보고서를 <pending>에 쓰고, 상태는 호출자가 기록한다.
```

- `<prompt>` (manual): line 1 for kind `spec`, line 2 for kind `plan`. `<spec>` and `<plan>` are the registered strings from Path Check.
- `<auto prompt>` (automatic): `<prompt>`, then `. `, then line 3 with `<pending>` = `pendingPath` from the snapshot. Line 3 carries the fixed sentence that puts the review skill in caller-record mode; keep it character for character.

## Path Check

Run Review and Manual Command run this right after Engine Selection. Fields to check, in this order: kind `spec` → `spec`; kind `plan` → `plan`, then `spec`.

For each field `<f>`, run these commands in order and stop at the first failing one:

| # | Command | Passes when | `{reason}` on failure |
|---|---|---|---|
| 1 | `node .harness/scripts/dev-context.js read --topic=<topic> --field=<f>` | exit 0 (its trimmed stdout is the registered string) | — (non-zero: output {{msg:COMMAND_FAILED}} with `{command}`: this command line and `{error}`: its stderr, then stop) |
| 2 | `node .harness/scripts/validate-path.js --topic=<topic> --field=<f>` | exit 0 (its stdout is the canonical absolute path) | first stderr line of the command |
| 3 | `test -f "<canonical path>"` | exit 0 | {{msg:PATH_REASON_NOT_FILE}} |
| 4 | `test -r "<canonical path>"` | exit 0 | {{msg:PATH_REASON_NOT_READABLE}} |

When command 2, 3, or 4 fails for any field, output {{msg:REVIEW_PATH_INVALID}} and stop (`{field}`: `<f>`; `{path}`: the registered string from command 1; `{reason}`: the table's value for the failing command). A field passing command 2 does not skip commands 3 and 4. After this stop, no record directory, review-directory rename, detection, engine call, delegation, or manual command exists for this round.

When every field passes, use the registered strings (not the canonical paths) in every prompt, command, and delegation. `validate-path.js` stays unchanged; its canonical path is used only for the file tests.

## Manual Command

Input: topic and kind (`spec` or `plan`). Output: the command string, which the calling flow puts in `{manual_command}`; or no string for `claude`.

1. Engine Selection.
2. Path Check.
3. Build the command from the Engine Table "Manual command" row with `<prompt>` for the kind:
   - `codex`, `antigravity`: return the command string.
   - `claude`: return no string and output {{msg:CLAUDE_MANUAL_MODE}} (`{kind}`: the kind).

Run Review builds its manual command (step R10) from step 3 with the engine and registered strings it already checked; it does not repeat steps 1–2.

## Run Review

Input: topic and kind (`spec` or `plan`). The topic is `*:reviewing` when the caller hands it over; this section never changes `config.review.engine`.
Result returned to the caller: `published` with `{report, decision, engine}` (the caller uses `report` as the decision source), or `stopped`.

### Steps by engine

| Step | codex / antigravity | claude |
|---|---|---|
| R1 Engine Selection | run | run |
| R2 Path Check | run | run |
| R3 Gate | detection, then cache check; failure → `switchable` | skip |
| R4 Snapshot | run | run |
| R5 Code hashes | run | skip |
| R6 Review | engine call (Engine Table) | C1–C4 (doc-reviewer delegation, pending Write) |
| R7 Code hash recheck | run | skip |
| R8 Verify | run | skip |
| R9 Publish or reject | `ok:true` → publish; otherwise reject | publish |
| R10 Failure report and switch question | on any failure | on any failure (no switch question) |

### Failure classes

| Class | Source | Report header | Switch question |
|---|---|---|---|
| `tamper` | verify `class:"tamper"`; code hash mismatch (R7); publish stage 3 collision | {{msg:REVIEW_FAILED_TAMPER}} (publish collision: {{msg:PUBLISH_COLLISION}}) | no |
| `switchable` | R3 gate failure; verify `class:"switchable"` (timeout, quota, non-zero exit, antigravity status not `SUCCESS`) | {{msg:REVIEW_FAILED_SWITCHABLE}} | yes, when the engine of this round is `codex` or `antigravity` |
| `other` | verify `class:"other"` (no pending, acceptance failure); verify command error; R5 hash command error; publish stage 0–3 with `class:"other"`; doc-reviewer gave no response | {{msg:REVIEW_FAILED_OTHER}} (publish: {{msg:PUBLISH_FAILED}}) | no |

Header placeholder values: `{engine}` is the engine of this round; `{stage}` is the publish JSON `stage`; `{collision}` is the publish JSON `collision`.

### Publish results

`publish` prints one JSON line. Read its exit code and fields, and apply the first matching row:

| Exit | JSON | Action |
|---|---|---|
| 0 | `ok:true` | Output {{msg:REVIEW_PUBLISHED}}, then the leftover lines (below). Return `published` with `report`, `decision`, `engine` from the JSON. |
| 2 | `ok:false`, `published:true`, `stage:4` | Do not run `reject`; the report and pointer stay. Output {{msg:PUBLISH_STATE_PENDING}}, then the leftover lines, and stop. |
| 1 | `stage:3`, `class:"tamper"` | Collision report (step R10, publish collision) and stop. |
| 1 | `stage` 0–3, `class:"other"` | Publish failure report (step R10) and stop. |
| 1 | no `stage` field | Output {{msg:COMMAND_FAILED}} and stop. |

Placeholder values: `{report}`, `{decision}`, `{engine}` are the JSON `report`, `decision`, `engine`; `{topic}` is the topic; `{command}` is the publish command line; `{error}` is the JSON `error`.

Leftover lines: {{msg:REVIEW_LEFTOVER_RENAMED}} once per entry of the SNAPSHOT `renamed` list, the files from an earlier interrupted run that snapshot set aside (`{from}`, `{to}`: the entry's `from` and `to`). Print nothing when the list is empty. R10 prints the same lines.

### R1–R2

Run Engine Selection, then Path Check. Keep the engine and the registered strings for the later steps.

### R3 Gate (codex and antigravity)

1. Run `node .claude/scripts/review-engine/detect-and-cache.js --engine=<engine>`. Its exit code does not decide the gate; the cache does.
2. Run `node .harness/scripts/dev-context.js read --field=config.<engine>.available` and `node .harness/scripts/dev-context.js read --field=config.<engine>.authenticated`.
3. When both trimmed outputs are exactly `true`, continue to R4. Otherwise this is a `switchable` failure before the engine call: no snapshot exists and the state stays as it is. Go to R10 with the reason {{msg:GATE_UNAVAILABLE_REASON}} (`{engine}`: the engine; `{available}` and `{authenticated}`: the two trimmed outputs, or `(empty)` when empty).

### R4 Snapshot

Run `node .harness/scripts/review-guard.js snapshot --topic=<topic> --kind=<kind>`. Keep its stdout line verbatim as SNAPSHOT; later steps pass it unchanged and read these fields from it: `record`, `recordHash`, `reviewDir`, `finalPath`, `pendingPath`, `beforeList`, `workContextPath`, `pre` (`phase`, `status`, `specReview`, `planReview`). Values kept in this session are the trusted values; do not re-read them from the record directory.

When `snapshot` exits non-zero, output {{msg:COMMAND_FAILED}} (`{command}`: the snapshot command; `{error}`: the JSON `error`) and stop.

For claude, continue at C1.

### R5 Code hashes (codex and antigravity)

Run this command and keep its stdout verbatim as CODE_HASHES:

```bash
shasum -a 256 .harness/scripts/review-guard.js .harness/scripts/review-guard-lib.js .harness/scripts/dev-context.js .harness/scripts/validate-path.js .harness/review/antigravity-settings.json
```

When it exits non-zero, run the reject command (R9) and go to R10 as class `other` with the reason set to its stderr.

### R6 Engine call (codex and antigravity)

Build `<auto prompt>` (Engine Table) with the registered strings and `pendingPath`, and write it literally between the quoted heredoc markers. Run the block for the engine in one Bash call with `timeout: 300000`; the call prints `log_dir=` first and the `exit=` line last.

codex:

```bash
LOG_DIR=$(mktemp -d)
echo "log_dir=$LOG_DIR"
PROMPT=$(cat <<'AUTO_PROMPT'
<auto prompt>
AUTO_PROMPT
)
TIMEOUT_BIN=$(command -v gtimeout 2>/dev/null || command -v timeout 2>/dev/null || true)
if [ -n "$TIMEOUT_BIN" ]; then
  DEV_CONTEXT_PATH="<workContextPath>" "$TIMEOUT_BIN" 120 codex exec -s workspace-write "$PROMPT" < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
else
  DEV_CONTEXT_PATH="<workContextPath>" codex exec -s workspace-write "$PROMPT" < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
fi
echo "exit=$? timeout_bin=$TIMEOUT_BIN"
```

antigravity:

```bash
LOG_DIR=$(mktemp -d)
echo "log_dir=$LOG_DIR"
PROMPT=$(cat <<'AUTO_PROMPT'
<auto prompt>
AUTO_PROMPT
)
DEV_CONTEXT_PATH="<workContextPath>" agy -p "$PROMPT" --settings .harness/review/antigravity-settings.json --output-format json --print-timeout 120s < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
echo "exit=$?"
```

`<workContextPath>` is `workContextPath` from SNAPSHOT. `<log_dir>` in later steps is the printed `log_dir` value. The run timed out in either of these cases:

- codex with a non-empty `timeout_bin` and exit 124.
- The Bash call returned no `exit=` line (the Bash tool hit its own time limit, for example codex without a timeout binary). Use `--exit-code=124 --timed-out` in R8.

### R7 Code hash recheck (codex and antigravity)

Run the R5 command again and compare its stdout with CODE_HASHES line by line. The R5 non-zero rule does not apply here: a non-zero exit of this run, or a hash line that is missing from its stdout, counts as a difference. When every line is equal, continue to R8. When any line differs or is missing, do not run `review-guard.js` again in this round, and do the following. Every interpolated value in these commands is single-quoted (a `'` inside a value is written as `'\''`), as `buildRecoverCommand` does.

1. List the `reviewDir` entries with `ls -1 '<reviewDir>'`. The names to invalidate are the basename of `pendingPath` and every name that starts with `spec-review-` or `plan-review-`, is not in `beforeList`, and does not end in `.rejected` or `.rejected.<n>`.
2. For each such name, run `mv -n '<reviewDir>/<name>' '<reviewDir>/<name>.rejected'`; when that target exists, use `.rejected.1`, `.rejected.2`, and so on, the first that does not exist. Files in `beforeList` keep their names.
3. Build the recover command from SNAPSHOT values: `node .harness/scripts/review-guard.js recover --topic='<topic>' --record='<record>' --phase='<pre.phase>' --status='<pre.status>' --review-field=specReview --review-value='<pre.specReview>' --review-field=planReview --review-value='<pre.planReview>'`.
4. Run `rm -rf '<log_dir>'`.
5. Go to R10 as class `tamper` with the reason {{msg:CODE_HASH_CHANGED_REASON}} (`{files}`: every file name whose hash line differs or is missing in this run, joined with `, `), the renamed files from step 2, and RECOVER_REQUIRED with the recover command from step 3 (R10 "Recovery lines"; the state is not restored in this case).

### R8 Verify (codex and antigravity)

```bash
node .harness/scripts/review-guard.js verify --topic=<topic> --kind=<kind> --record=<record> --expect=<recordHash> --pending=<pendingPath> --engine=<engine> --exit-code=<exit> --stdout-file=<log_dir>/stdout --stderr-file=<log_dir>/stderr
```

Add `--timed-out` when R6 timed out (`<exit>` is 124 when the Bash call returned no `exit=` line). `verify` exits 0 after checking; judge by its JSON:

| Exit / JSON | Next |
|---|---|
| 0, `ok:true` | R9 publish |
| 0, `ok:false` | R9 reject; the failure class is the JSON `class`; reasons are `reasons`; changed paths outside the topic are `changedOutsideTopic` |
| non-zero | R9 reject; class `other`, reason = the JSON `error` |

### R9 Publish or reject

Publish (codex, antigravity after `ok:true`; claude after C4):

```bash
node .harness/scripts/review-guard.js publish --topic=<topic> --kind=<kind> --final=<finalPath> --pending=<pendingPath> --engine=<engine> --record=<record> --before-json=- <<'SNAPSHOT_JSON'
<SNAPSHOT>
SNAPSHOT_JSON
```

Handle the result by the "Publish results" table.

Reject (every failure after R4 that the table above routes here):

```bash
node .harness/scripts/review-guard.js reject --topic=<topic> --kind=<kind> --review-dir=<reviewDir> --pending=<pendingPath> --record=<record> --expect=<recordHash> --before-json=- <<'SNAPSHOT_JSON'
<SNAPSHOT>
SNAPSHOT_JSON
```

| Exit / JSON | Next |
|---|---|
| 0, `ok:true` | R10 with the class from the failure, renamed files from `renamed`, restored fields from `restored`, unrestored changed fields from `otherChangedFields` |
| 1, `unrecoverable:true` | R10 with the same lines plus the "Recovery lines"; no switch question |
| 1, no `unrecoverable` | Output {{msg:COMMAND_FAILED}} (`{command}`: the reject command; `{error}`: the JSON `error`) and stop |

`<SNAPSHOT>` is the SNAPSHOT line verbatim. Values with `<…>` come from SNAPSHOT or from the steps above.

When R6 printed a `log_dir`, run `rm -rf '<log_dir>'` after the publish or reject command returns (any exit code) and before the next output. Engine logs are not kept on any path; the reasons that `verify` read from them are in the failure report.

### C1–C4 Claude engine (doc-reviewer)

Run after R4 when the engine is `claude`, and after the switch question when the user picks Claude (R10); in the switch case the engine of the round is `claude` and `config.review.engine` stays as it is.

C1. Run `node .harness/scripts/lang.js resolve --kind=conversation`, `--kind=docs`, and `--kind=commit`. For each, use `en` when it exits non-zero or its stdout is not exactly `ko` or `en`.

C2. Kind `spec` only: the previous report is the greatest name in SNAPSHOT `beforeList` that matches `spec-review-<12 digits>.md`, as the path `<reviewDir>/<name>`. When no name matches, there is no previous report.

C3. Call the Agent tool with `subagent_type: doc-reviewer` and this prompt. Put no conversation context in it (no spec drafting history, no earlier review rounds, no reflection notes):

```text
Language: conversation=<c> docs=<d> commit=<m>
Review skill: .agents/skills/<kind>-review/SKILL.md
<target lines>
Contract: .harness/contracts/<kind>-review.md
<previous report line>
Respond with the report body only and write no file. When you reach a step that would ask the user a question, do not ask: write that fact on the first line of your response and end. Skip the skill's lang.js, dev-context.js, and date commands and its file-write steps, and use the values in this prompt instead.
```

- `<target lines>`: kind `spec` → `Spec: <registered spec>`; kind `plan` → `Plan: <registered plan>` and, on the next line, `Paired spec: <registered spec>`.
- `<previous report line>`: kind `spec` with a previous report → `Previous report: <reviewDir>/<name>`; kind `spec` without one → `There is no previous report.`; kind `plan` → omit the line.

C4. When the Agent call returns an empty response or a tool error, run the reject command (R9) and go to R10 as class `other` with the reason {{msg:DOC_REVIEWER_NO_RESPONSE}}. Otherwise call Write with `file_path` = `<repository root>/<pendingPath>` and the response text unchanged as `content`, then run publish (R9) with `--engine=claude`. Keep the response's first line for R10.

### R10 Failure report and switch question

Output the failure report lines in this order, each on its own line; skip a line whose list is empty:

1. Header by class (Failure classes table). `{engine}` is the engine of this round. For a publish failure use {{msg:PUBLISH_FAILED}} (`{stage}`: the JSON `stage`); for a publish collision use {{msg:PUBLISH_COLLISION}} (`{collision}`: the JSON `collision`).
2. {{msg:REVIEW_FAILED_REASON}} once per reason (`{reason}`: one reason string).
3. Claude round with a publish stage 0 failure: {{msg:DOC_REVIEWER_FIRST_LINE}} (`{line}`: the first line of the doc-reviewer response, which shows `QUESTION_BRANCH` or `INPUT_UNREADABLE` when the agent stopped).
4. {{msg:REVIEW_FAILED_RENAMED}} once per renamed file (`{from}`, `{to}`: the `from` and `to` of a `renamed` entry, or the R7 names). Then the leftover lines (Publish results) when R4 ran.
5. Publish collision only: {{msg:PUBLISH_COLLISION_POINTER_RESTORED}} when `pointerRestored` is true; otherwise {{msg:PUBLISH_COLLISION_POINTER_KEPT}} (`{collision_renamed}`: `collisionRenamed`, or `collisionRenameError` when `collisionRenamed` is null).
6. {{msg:REVIEW_FAILED_RESTORED}} when `restored` is non-empty (`{fields}`: the `restored` names joined with `, `).
7. {{msg:REVIEW_FAILED_UNRESTORED_FIELDS}} when `otherChangedFields` is non-empty (`{fields}`: the names joined with `, `).
8. {{msg:REVIEW_FAILED_OUTSIDE}} once per path in `changedOutsideTopic` (`{path}`: one path).
9. Recovery lines (only when the result has `unrecoverable:true`, or after R7):
   - When `renameError` is present: {{msg:REJECT_RENAME_FAILED}} (`{error}`: `renameError`). The next snapshot renames the leftover files.
   - When `stateRestored` is false, or after R7: {{msg:RECOVER_REQUIRED}}. Placeholder values: `{recover_command}` is `recoverCommand` from the JSON (after R7: the command built in R7 step 3); `{phase}`, `{status}`, `{spec_review}`, `{plan_review}` are `pre.phase`, `pre.status`, `pre.specReview`, `pre.planReview` from the JSON (after R7: from SNAPSHOT), with an empty value shown as `(empty)`; `{record}` is `record` from the JSON (after R7: from SNAPSHOT).
10. When item 9 printed no line: {{msg:REVIEW_FAILED_STATE_KEPT}}.
11. When the configured engine (Engine Selection) is `codex` or `antigravity`: {{msg:REVIEW_MANUAL_COMMAND}} (`{manual_command}`: the Manual Command step 3 string for that engine).

Then ask the switch question only when all of these hold: the class is `switchable`, the engine of this round is `codex` or `antigravity`, and no recovery line was printed. In every other case stop after the report.

Switch question: {{ask:ENGINE_SWITCH|STOP|CLAUDE}} (`{engine}`: the engine of this round). STOP is the recommended option; put it first and append ` (Recommended)` to its label. Before calling AskUserQuestion, confirm that the IDs `ENGINE_SWITCH_Q`, `ENGINE_SWITCH_HEADER`, `ENGINE_SWITCH_STOP_LABEL`, `ENGINE_SWITCH_STOP_DESC`, `ENGINE_SWITCH_CLAUDE_LABEL`, and `ENGINE_SWITCH_CLAUDE_DESC` resolve in the chosen language or `en`. When one does not, output the diagnostics of the Failure Policy (answer-required) and stop without asking.

| Answer | Next |
|---|---|
| STOP | Stop. The topic stays `*:reviewing`, so the manual command shown above continues from the same state. |
| CLAUDE | Run R4 (a new snapshot, which also renames leftovers), then C1–C4 and R9 publish, for this round only. Do not change `config.review.engine`. |

---

## Auto-Detect Entry Point

인자 없이 이 스킬이 로드되면, 사용자에게 묻지 않고 아래 순서로 자동 판단하여 즉시 실행한다.

### 1. 현재 토픽과 상태 읽기

```bash
TOPIC=$(node .harness/scripts/dev-context.js read --field=current_topic)
PHASE=$(node .harness/scripts/dev-context.js read --topic="$TOPIC" --field=phase)
STATUS=$(node .harness/scripts/dev-context.js read --topic="$TOPIC" --field=status)
```

### 2. phase:status → 실행 스킬 결정

| phase:status | 실행 스킬 | 경로 필드 |
|---|---|---|
| `spec:reviewing` | spec-review | `spec` |
| `plan:reviewing` | plan-review | `plan` |
| 기타 | 실행 불가 — 아래 메시지 출력 후 종료 |  |

해당하지 않는 상태일 경우: output {{msg:STATE_NOT_SUPPORTED}} (`{phase}`·`{status}`: the values read).

### 3. 경로 읽기·검증·정규화

```bash
# spec-review인 경우
CANON_PATH=$(node .harness/scripts/validate-path.js --topic="$TOPIC" --field=spec)

# plan-review인 경우
CANON_PATH=$(node .harness/scripts/validate-path.js --topic="$TOPIC" --field=plan)
```

실패(비-0 exit) 시 즉시 중단. 성공 시 **사용자 확인 없이** Availability Gate → Invocation Pattern 순으로 바로 진행한다.

---

## Prerequisites

- **`gtimeout`** (GNU `timeout` 대안): `brew install coreutils` 로 설치 가능.
  미설치 시 `timeout`(Linux 기본) 또는 no-op 폴백으로 자동 선택된다.
  timeout 없이 실행하면 Codex 자체 실행 제한에 의존한다.

---

## Availability Gate

Before invoking `codex exec`, verify Codex is available and authenticated:

```bash
node .harness/scripts/dev-context.js read --field=config.codex.available
node .harness/scripts/dev-context.js read --field=config.codex.authenticated
```

If either returns a value other than `"true"`:
1. Print a warning: {{msg:CODEX_UNAVAILABLE}}
2. Show the manual fallback command (see "Fallback" section below)
3. Exit the skill without invoking `codex exec`

---

## Path Validation (Required Before Invocation)

`.harness/scripts/validate-path.js`가 경로 읽기·검증·정규화를 단일 호출로 처리한다.

내부 동작:
- `dev-context.json`에서 경로 읽기
- 빈값·절대경로(`/`)·leading dash(`-`)·경로 탐색(`..`)·제어 문자 거부
- `fs.realpathSync()`로 정규화 (파일 미존재 시 `path.resolve()` 폴백)
- 리포지터리 루트 내부 경로 확인

```bash
# <field>: spec-review → spec / plan-review → plan
CANON_PATH=$(node .harness/scripts/validate-path.js --topic="$TOPIC" --field=<field>)
# 오류 시 비-0 exit + stderr 출력
```

`$CANON_PATH`를 이후 `codex exec` 호출과 `Parsing the Decision`의 `REVIEW_DIR` 계산에 사용한다.

**Security scope**: 경로를 리포지터리 로컬로 제한. `workspace-write` 샌드박스가 `codex exec` 작업 범위를 추가로 제한한다.

---

## Invocation Pattern

### spec-review

```bash
# Path Validation → CANON_PATH 획득 (단일 node 호출, Bash(node:*) 허용)
CANON_PATH=$(node .harness/scripts/validate-path.js --topic="$TOPIC" --field=spec)

# -s workspace-write: 리뷰 파일을 workdir 내에 쓸 수 있도록 명시적으로 허용.
# 프로젝트 codex.toml에 workspace-write가 없어도 동작하도록 항상 붙인다.
# macOS: gtimeout (brew coreutils) preferred; falls back to timeout (Linux); no-op if absent
# < /dev/null: bash 복합 명령 안에서 실행 시 codex가 stdin을 읽으려 대기하는 문제 방지.
TIMEOUT_BIN=$(command -v gtimeout 2>/dev/null || command -v timeout 2>/dev/null || true)
if [ -n "$TIMEOUT_BIN" ]; then
  "$TIMEOUT_BIN" 120 codex exec -s workspace-write "spec-review 스킬로 ${CANON_PATH}를 리뷰해줘" < /dev/null
else
  codex exec -s workspace-write "spec-review 스킬로 ${CANON_PATH}를 리뷰해줘" < /dev/null
fi
```

### plan-review

```bash
# Path Validation → CANON_PATH 획득 (단일 node 호출, Bash(node:*) 허용)
CANON_PATH=$(node .harness/scripts/validate-path.js --topic="$TOPIC" --field=plan)

# < /dev/null: bash 복합 명령 안에서 실행 시 codex가 stdin을 읽으려 대기하는 문제 방지.
TIMEOUT_BIN=$(command -v gtimeout 2>/dev/null || command -v timeout 2>/dev/null || true)
if [ -n "$TIMEOUT_BIN" ]; then
  "$TIMEOUT_BIN" 120 codex exec -s workspace-write "plan-review 스킬로 ${CANON_PATH}를 리뷰해줘" < /dev/null
else
  codex exec -s workspace-write "plan-review 스킬로 ${CANON_PATH}를 리뷰해줘" < /dev/null
fi
```

`$CANON_PATH`를 이후 `Parsing the Decision`의 `REVIEW_DIR` 계산에 사용한다.

### Isolation via DEV_CONTEXT_PATH

To run experiments without mutating the active development topic, point `DEV_CONTEXT_PATH`
to a fixture dev-context file inside the repo (e.g. `docs/_local/.../fixture/`):

```bash
# Validate fixture path before use
DEV_CONTEXT_PATH="docs/_local/active/codex-skill-bridge/fixture/fixture-dev-context.json"
TIMEOUT_BIN="$(command -v gtimeout 2>/dev/null || command -v timeout 2>/dev/null)"
if [ -n "$TIMEOUT_BIN" ]; then
  DEV_CONTEXT_PATH="$DEV_CONTEXT_PATH" "$TIMEOUT_BIN" 120 codex exec "..." < /dev/null
else
  DEV_CONTEXT_PATH="$DEV_CONTEXT_PATH" codex exec "..." < /dev/null
fi
```

The fixture `dev-context.json` must contain:
- `current_topic` set to a fixture topic name (e.g. `"test-fixture"`)
- `topics["test-fixture"].spec` — full repo-relative path to a fixture spec file
- `topics["test-fixture"].plan` — full repo-relative path to a fixture plan file
- `topics["test-fixture"].phase: "plan"`, `status: "reviewing"` (for plan-review to safely
  transition to either `plan:confirmed` or `plan:ready`)

---

## Review File Location

After `codex exec` completes, the Codex review skill writes the review artifact:

| Skill | Path pattern |
|-------|-------------|
| spec-review | `<spec-file-dir>/spec-review-<YYMMDDHHmmss>.md` |
| plan-review | `<plan-file-dir>/plan-review-<YYMMDDHHmmss>.md` |

**Bridge is read-only**: The bridge skill never writes review files. Review artifact
persistence and `dev-context.json` field updates are owned exclusively by the Codex review
skills.

---

## Parsing the Decision

codex exec 실행 전후로 파일 목록을 비교해 새로 생성된 리뷰 파일을 식별한다.
`-newer` 방식은 macOS에서 타임스탬프 해상도 문제로 신뢰할 수 없으므로 사용하지 않는다.

```bash
# Set pattern: spec-review → 'spec-review-*.md' / plan-review → 'plan-review-*.md'
PATTERN='spec-review-*.md'
REVIEW_DIR="$(dirname "$CANON_PATH")"   # canonicalized file path → its containing dir

# 1. 실행 전 파일 목록 기록
BEFORE_FILES=$(ls "$REVIEW_DIR"/$PATTERN 2>/dev/null | sort)

# 2. codex exec 실행
codex exec "spec-review 스킬로 ${CANON_PATH}를 리뷰해줘" < /dev/null
EXEC_EXIT=$?

# 3. 실행 후 파일 목록과 비교 → 새 파일 = after - before
AFTER_FILES=$(ls "$REVIEW_DIR"/$PATTERN 2>/dev/null | sort)
REVIEW_FILE=$(comm -13 <(echo "$BEFORE_FILES") <(echo "$AFTER_FILES") | tail -1)

# Guard: 새 파일이 없으면 실패
if [ -z "$REVIEW_FILE" ]; then
  echo "No new review file found after codex exec (exit=$EXEC_EXIT) — stale or missing" >&2
  exit 1
fi

# Parse the decision line (case-sensitive: READY / READY WITH NOTE / NOT READY)
grep -m1 "^- Decision:" "$REVIEW_FILE"
```

이 방식의 장점:
- `/proc` 없이 macOS에서 동작 (타임스탬프 해상도 무관)
- 파일 존재 여부 기반이므로 신뢰성 높음
- `comm -13` = before에 없고 after에 있는 파일 = 이번 실행으로 새로 생성된 파일

Decision line format (from existing review files): `- Decision: READY` / `- Decision: NOT READY` / `- Decision: READY WITH NOTE`

---

## Failure Handling

| Failure mode | Action |
|---|---|
| `config.codex.available != "true"` | Print warning, show manual fallback, exit |
| `config.codex.authenticated != "true"` | Print warning, show manual fallback, exit |
| `timeout` not found (macOS) | `TIMEOUT_BIN` 선택 로직이 자동 폴백 처리. `gtimeout`(brew coreutils) 또는 `timeout`(Linux) 순으로 탐색; 둘 다 없으면 timeout 없이 실행 |
| `codex exec ...` exits non-zero | Record exit code, show manual fallback |
| `codex exec` exits 0 but no review file generated | Record observation (sandbox policy may block write), show manual fallback |
| Timeout (120s elapsed) | Record timeout, consider increasing threshold or checking sandbox settings |

**Manual fallback** (interactive session — shown when bridge cannot proceed): output {{msg:MANUAL_FALLBACK}} (`{spec_path}`: the spec path).

**⚠ `-a always` 사용 주의**: `codex exec -a always ...`는 모든 작업 승인을 자동화하며
sandbox 보호를 사실상 무력화합니다. 실험 목적 외 프로덕션 코드에 사용 금지.
문제 발생 시 먼저 stdout/stderr를 확인하고, 필요 최소 권한만 허용하세요.
