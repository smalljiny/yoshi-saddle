---
version: 30
name: adapter-review-cli
description: Run one spec-review or plan-review round with the engine selected by `config.review.engine` (codex, antigravity, or claude), verify the result with `review-guard.js`, and publish only a verified report ("Run Review"); or build the engine's manual review command ("Manual Command"). Callers name one of these two sections with a topic and a kind. Loop control is owned by the calling command, not this skill.
origin: harness
---

# adapter-review-cli

## Entry Points

Every caller names exactly one of the two sections below and gives a topic and a kind (`spec` or `plan`). Follow only the matching row.

| Caller instruction | Sections to follow |
|---|---|
| Names "Run Review" with a topic and a kind | Language and messages → Run Review (which uses Engine Selection, Path Check, and Manual Command) |
| Names "Manual Command" with a topic and a kind | Language and messages → Manual Command |

When the caller names neither section, or gives no topic or kind, do the "Language and messages" step, output {{msg:ENTRY_INVALID}}, run no other command, and return `stopped`.

Every command in this skill runs from the repository root. A step that says "stop" ends this skill for the current round: run no later step, ask no question, and return `stopped` to the caller.

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/adapter-review-cli/templates/messages.<lang>.md` for the chosen language and `.claude/skills/adapter-review-cli/templates/messages.en.md` and `.harness/i18n/<lang>/common.md` for the chosen language and `.harness/i18n/en/common.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. The only answer-required IDs in this skill belong to the engine switch question; for them, follow the answer-required check written with that question in R10.

## Non-Goals

The following are explicitly **out of scope** for this skill:

- Using `codex-companion.mjs` or adversarial-review infrastructure
- Calling any review skill other than `spec-review` and `plan-review`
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

When the read command exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}`: the command line; `{error}`: its stderr) and stop.

## Engine Table

| | codex | antigravity | claude |
|---|---|---|---|
| Gate (Run Review step R3) | `node .claude/scripts/review-engine/detect-and-cache.js --engine=codex`, then `config.codex.available` and `config.codex.authenticated` | same with `--engine=antigravity` and `config.antigravity.*` | none |
| Automatic call (step R6) | `codex exec -s workspace-write "$PROMPT" < /dev/null`, under `gtimeout`/`timeout` 300 when one exists | `agy -p "$PROMPT" --settings .harness/review/antigravity-settings.json --output-format json --print-timeout 600s < /dev/null` | Agent tool, `subagent_type: doc-reviewer` (steps C1–C4) |
| Manual command | `codex "<prompt>"` | `agy -p "<prompt>" --settings .harness/review/antigravity-settings.json` | none (Manual Command step 3 prints the claude manual-mode notice) |
| `--engine` value for verify and publish | `codex` | `antigravity` | `claude` (publish only; no verify) |
| Engine switch question on a `switchable` failure | yes | yes | no |

Prompt templates. Replace `<spec>`, `<plan>`, and `<pending>` with the values the steps name; keep every other character:

```text
spec-review 스킬로 <spec>를 리뷰해줘
plan-review 스킬로 <plan>를 리뷰해줘
보고서를 <pending>에 쓰고, 상태는 호출자가 기록한다.
셸 명령은 스킬이 지정한 명령만 한 번에 하나씩 실행하고 &&·;·|·||·$(…)로 잇거나 다른 명령을 덧붙이지 않으며, 파일 목록 확인과 읽기는 파일 도구로 하되 파일 도구가 없으면 스킬의 grep 명령을 쓰고 ls·cat은 쓰지 않는다.
```

- `<prompt>` (manual): line 1 for kind `spec`, line 2 for kind `plan`. `<spec>` and `<plan>` are the registered strings from Path Check.
- `<auto prompt>` (automatic): `<prompt>`, then `. `, then line 3 with `<pending>` = `pendingPath` from the snapshot, then ` `, then line 4. Line 3 carries the fixed sentence that puts the review skill in caller-record mode; keep it character for character. Line 4 tells the engine to run only the skill's shell commands, each alone, and to list and read files with file tools, or with the skill's `grep` forms when it has none; keep it character for character.

## Path Check

Run Review and Manual Command run this right after Engine Selection. Fields to check, in this order: kind `spec` → `spec`; kind `plan` → `plan`, then `spec`.

For each field `<f>`, run these commands in order and stop at the first failing one:

| # | Command | Passes when | `{reason}` on failure |
|---|---|---|---|
| 1 | `node .harness/scripts/dev-context.js read --topic=<topic> --field=<f>` | exit 0 (its trimmed stdout is the registered string) | — (non-zero: output {{msg:common:COMMAND_FAILED}} with `{command}`: this command line and `{error}`: its stderr, then stop) |
| 2 | `node .harness/scripts/validate-path.js --topic=<topic> --field=<f>` | exit 0 (its stdout is the canonical absolute path) | first stderr line of the command |
| 3 | `test -f "<canonical path>"` | exit 0 | {{msg:PATH_REASON_NOT_FILE}} |
| 4 | `test -r "<canonical path>"` | exit 0 | {{msg:PATH_REASON_NOT_READABLE}} |

When command 2, 3, or 4 fails for any field, output {{msg:REVIEW_PATH_INVALID}} and stop (`{field}`: `<f>`; `{path}`: the registered string from command 1; `{reason}`: the table's value for the failing command). A field passing command 2 does not skip commands 3 and 4. After this stop, no record directory, review-directory rename, detection, engine call, delegation, or manual command exists for this round.

When every field passes, use the registered strings (not the canonical paths) in every prompt, command, and delegation. `validate-path.js` stays unchanged; its canonical path is used only for the file tests.

## Manual Command

Input: topic, kind (`spec` or `plan`), and optionally `notice=skip`. Result returned to the caller, one of:

- `command` with the command string, which the calling flow puts in `{manual_command}`;
- `none` (engine `claude`; without `notice=skip` this section has already output the claude manual-mode notice in step 3, with `notice=skip` it output nothing);
- `stopped` (Engine Selection or Path Check stopped and output its message).

This section prints no command string itself; the caller shows it in its own message.

1. Engine Selection.
2. Path Check.
3. Build the command from the Engine Table "Manual command" row with `<prompt>` for the kind:
   - `codex`, `antigravity`: return `command` with the command string.
   - `claude` without `notice=skip`: output {{msg:CLAUDE_MANUAL_MODE}} (`{kind}`: the kind) and return `none`.
   - `claude` with `notice=skip`: output nothing and return `none`.

Run Review builds its manual command (step R10) from step 3 with the engine and registered strings it already checked; it does not repeat steps 1–2.

## Run Review

Input: topic and kind (`spec` or `plan`). The topic is `*:reviewing` when the caller hands it over; this section never changes `config.review.engine`.
Result returned to the caller: `published` with `{report, decision, engine}` (the caller uses `report` as the decision source; a round the user switched to Claude also returns `published` when it publishes), or `stopped`. Before returning `stopped`, this section has already output the reason (the R10 failure report, the "Publish results" exit-2 notice, or the message of the step that stopped), so the caller adds no message of its own.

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
| 0 | `ok:true` | Output {{msg:REVIEW_PUBLISHED}}, then the leftover lines and the outside lines (below). Return `published` with `report`, `decision`, `engine` from the JSON. |
| 2 | `ok:false`, `published:true`, `stage:4` | Do not run `reject`; the report and pointer stay. Output {{msg:PUBLISH_STATE_PENDING}}, then the leftover lines and the outside lines, and stop. |
| 1 | `stage:3`, `class:"tamper"` | Collision report (step R10, publish collision) and stop. |
| 1 | `stage` 0–3, `class:"other"` | Publish failure report (step R10) and stop. |
| 1 | no `stage` field | Output {{msg:common:COMMAND_FAILED}} and stop. |

Placeholder values: `{report}`, `{decision}`, `{engine}` are the JSON `report`, `decision`, `engine`; `{topic}` is the topic; `{command}` is the publish command line; `{error}` is the JSON `error`.

Leftover lines: {{msg:REVIEW_LEFTOVER_RENAMED}} once per entry of the SNAPSHOT `renamed` list, the files from an earlier interrupted run that snapshot set aside (`{from}`, `{to}`: the entry's `from` and `to`). Print nothing when the list is empty. R10 prints the same lines.

Outside lines: when this round ran `verify` (R8), {{msg:REVIEW_FAILED_OUTSIDE}} once per item in the verify JSON `changedOutsideTopic` (`{path}`: the item, unchanged). Print nothing when the list is empty or the round had no `verify` (engine `claude`). A published round still shows these items: verify reports these changes without failing the round, because it cannot tell who made them, so the user checks them. An item is one of:

- a `dev-context.json` value outside the target topic
- a repository file outside the protected paths, as a repository-relative path
- an allowed git config key of another branch, as `.git/config: <key>`
- a commit range added on top of the recorded HEAD, as `HEAD: <old>..<new>`
- `(+<n> more)`, the number of repository items (files, config keys, and commit range) left out after the first 20; print it like any other item

### R1–R2

Run Engine Selection, then Path Check. Keep the engine and the registered strings for the later steps.

### R3 Gate (codex and antigravity)

1. Run `node .claude/scripts/review-engine/detect-and-cache.js --engine=<engine>`. Its exit code does not decide the gate; the cache does.
2. Run `node .harness/scripts/dev-context.js read --field=config.<engine>.available` and `node .harness/scripts/dev-context.js read --field=config.<engine>.authenticated`.
3. When both trimmed outputs are exactly `true`, continue to R4. Otherwise this is a `switchable` failure before the engine call: no snapshot exists and the state stays as it is. Go to R10 with the reason {{msg:GATE_UNAVAILABLE_REASON}} (`{engine}`: the engine; `{available}` and `{authenticated}`: the two trimmed outputs, or `(empty)` when empty).

### R4 Snapshot

Run `node .harness/scripts/review-guard.js snapshot --topic=<topic> --kind=<kind>`. Keep its stdout line verbatim as SNAPSHOT; later steps pass it unchanged and read these fields from it: `record`, `recordHash`, `reviewDir`, `finalPath`, `pendingPath`, `beforeList`, `workContextPath`, `pre` (`phase`, `status`, `specReview`, `planReview`). Values kept in this session are the trusted values; do not re-read them from the record directory.

When `snapshot` exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}`: the snapshot command; `{error}`: the JSON `error`) and stop.

For claude, continue at C1.

### R5 Code hashes (codex and antigravity)

Run this command and keep its stdout verbatim as CODE_HASHES:

```bash
shasum -a 256 .harness/scripts/review-guard.js .harness/scripts/review-guard-lib.js .harness/scripts/review-guard-git.js .harness/scripts/dev-context.js .harness/scripts/validate-path.js .harness/scripts/spec-anchor-check.js .harness/review/antigravity-settings.json
```

When it exits non-zero, run the reject command (R9) and go to R10 as class `other` with the reason set to its stderr.

### R6 Engine call (codex and antigravity)

Build `<auto prompt>` (Engine Table) with the registered strings and `pendingPath`, and write it literally between the quoted heredoc markers. Run the block for the engine in one Bash call with `timeout: 360000` for codex and `timeout: 600000` (the Bash tool maximum) for antigravity; the call prints `log_dir=` first and the `exit=` line last.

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
  DEV_CONTEXT_PATH="<workContextPath>" "$TIMEOUT_BIN" 300 codex exec -s workspace-write "$PROMPT" < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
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
DEV_CONTEXT_PATH="<workContextPath>" agy -p "$PROMPT" --settings .harness/review/antigravity-settings.json --output-format json --print-timeout 600s < /dev/null > "$LOG_DIR/stdout" 2> "$LOG_DIR/stderr"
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
| 0, `ok:true` | R9 publish; keep `changedOutsideTopic` (`dev-context.json` values, repository files, git config keys, commit range, `(+<n> more)`) for the outside lines |
| 0, `ok:false` | R9 reject; the failure class is the JSON `class`; reasons are `reasons`; changes reported without failing the round are `changedOutsideTopic`, with the same items as the row above |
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
| 1, no `unrecoverable` | Output {{msg:common:COMMAND_FAILED}} (`{command}`: the reject command; `{error}`: the JSON `error`) and stop |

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

Before printing anything, decide whether to ask the switch question. Ask it only when all of these hold: the class is `switchable`, the engine of this round is `codex` or `antigravity`, and item 9 below has no recovery line to print (the result JSON shows this before the report is printed; an R3 gate failure has no result JSON and no recovery line).

When all hold, confirm that the IDs `ENGINE_SWITCH_Q`, `ENGINE_SWITCH_HEADER`, `ENGINE_SWITCH_STOP_LABEL`, `ENGINE_SWITCH_STOP_DESC`, `ENGINE_SWITCH_CLAUDE_LABEL`, and `ENGINE_SWITCH_CLAUDE_DESC` resolve in the chosen language or `en`. Then apply the matching row:

| Case | Action |
|---|---|
| A condition does not hold | Output the failure report and stop |
| All conditions hold, an ID does not resolve | Output the failure report, then the diagnostics of the Failure Policy (answer-required), and stop without asking |
| All conditions hold, every ID resolves | The whole failure report is the content and the switch question below is the question. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process. |

The failure report is these lines in this order, each on its own line; skip a line whose list is empty:

1. Header by class (Failure classes table). `{engine}` is the engine of this round. For a publish failure use {{msg:PUBLISH_FAILED}} (`{stage}`: the JSON `stage`); for a publish collision use {{msg:PUBLISH_COLLISION}} (`{collision}`: the JSON `collision`).
2. {{msg:REVIEW_FAILED_REASON}} once per reason (`{reason}`: one reason string).
3. Claude round with a publish stage 0 failure: {{msg:DOC_REVIEWER_FIRST_LINE}} (`{line}`: the first line of the doc-reviewer response, which shows `QUESTION_BRANCH` or `INPUT_UNREADABLE` when the agent stopped).
4. {{msg:REVIEW_FAILED_RENAMED}} once per renamed file (`{from}`, `{to}`: the `from` and `to` of a `renamed` entry, or the R7 names). Then the leftover lines (Publish results) when R4 ran.
5. Publish collision only: {{msg:PUBLISH_COLLISION_POINTER_RESTORED}} when `pointerRestored` is true; otherwise {{msg:PUBLISH_COLLISION_POINTER_KEPT}} (`{collision_renamed}`: `collisionRenamed`, or `collisionRenameError` when `collisionRenamed` is null).
6. {{msg:REVIEW_FAILED_RESTORED}} when `restored` is non-empty (`{fields}`: the `restored` names joined with `, `).
7. {{msg:REVIEW_FAILED_UNRESTORED_FIELDS}} when `otherChangedFields` is non-empty (`{fields}`: the names joined with `, `).
8. {{msg:REVIEW_FAILED_OUTSIDE}} once per item in `changedOutsideTopic` (`{path}`: the item, unchanged).
9. Recovery lines (only when the result has `unrecoverable:true`, or after R7):
   - When `renameError` is present: {{msg:REJECT_RENAME_FAILED}} (`{error}`: `renameError`). The next snapshot renames the leftover files.
   - When `stateRestored` is false, or after R7: {{msg:RECOVER_REQUIRED}}. Placeholder values: `{recover_command}` is `recoverCommand` from the JSON (after R7: the command built in R7 step 3); `{phase}`, `{status}`, `{spec_review}`, `{plan_review}` are `pre.phase`, `pre.status`, `pre.specReview`, `pre.planReview` from the JSON (after R7: from SNAPSHOT), with an empty value shown as `(empty)`; `{record}` is `record` from the JSON (after R7: from SNAPSHOT).
10. When item 9 printed no line: {{msg:REVIEW_FAILED_STATE_KEPT}}.
11. When the configured engine (Engine Selection) is `codex` or `antigravity`: {{msg:REVIEW_MANUAL_COMMAND}} (`{manual_command}`: the Manual Command step 3 string for that engine).

Switch question: {{ask:ENGINE_SWITCH|STOP|CLAUDE}} (`{engine}`: the engine of this round). STOP is the recommended option; put it first and append ` (Recommended)` to its label. Ending the turn to show the report is not a "stop" of this skill: do not return `stopped` while the question is open. Keep this round's values (topic, kind, registered strings), and use them in the CLAUDE row.

| Answer | Next |
|---|---|
| STOP | Stop. The topic stays `*:reviewing`, so the manual command shown above continues from the same state. |
| CLAUDE | Run R4 (a new snapshot, which also renames leftovers), then C1–C4 and R9 publish, for this round only. Do not change `config.review.engine`. |

---

## Prerequisites

- `gtimeout` (GNU `timeout` for macOS, from `brew install coreutils`) or `timeout` limits the codex call in R6 to 300 seconds. Without either, the codex call has no time limit of its own and the Bash call timeout in R6 applies.
- Do not add `-a always` to the codex call: it approves every action and disables the `workspace-write` sandbox.
