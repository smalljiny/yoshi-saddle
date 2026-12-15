---
version: 13
name: plan-review
description: >-
  Review an implementation plan against an 8-point quality gate. Resolves plan
  path from: (1) explicit argument, (2) dev-context.js read --field=plan, or
  (3) user prompt. Always reads spec separately via dev-context.js read
  --field=spec. Returns READY only when all 8 checks pass; READY WITH NOTE when
  non-blocking observations exist; otherwise NOT READY with concrete fixes
  required. In manual mode, on READY/READY WITH NOTE transitions topic to
  plan:confirmed and on NOT READY reverts to plan:ready. In caller-record mode
  (the prompt names a report path and says the caller records the state) it
  writes only the report to that path and changes no state.
---

# Plan Review

## Run mode

Decide the run mode once, before any other step, from the invoking prompt:

| Prompt contains | Mode |
|---|---|
| Both (a) a report file path to write to and (b) either of these fixed sentences, matched character for character (a trailing period on the Korean sentence is allowed): `상태는 호출자가 기록한다` or `The caller records the state.` | **caller-record** |
| Anything else (including a report path without (b), or (b) without a report path) | **manual** |

In **caller-record** mode, apply all of the following; every other step runs as written:

- Write the report to exactly the given path (for example a path ending in `.md.pending`). Use that path as given: do not compute a name, rename it, or create any other file.
- Skip every `dev-context.js` command except `read`: run no `update-state`, `set-field`, `force-state`, or any other writing subcommand. This covers the whole state table in step 4.
- Skip the mismatch handling question `REVIEW_TARGET_CONFIRM`. Instead, when the explicit plan path differs from `topics[current_topic].plan` (string comparison, including when `current_topic` or its `plan` is empty), state the mismatch with both paths and stop without reviewing or writing a report. The spec path comes from `current_topic`, so a review of another topic's plan would cite the wrong spec.
- Ask no question to the user. When the plan path is missing from the prompt, resolve it with Plan path resolution source 2; if that yields no path, state that the plan path is missing and stop without writing a report.

In **manual** mode, run every step as written, including "Report naming" and the step 4 state table.

Both modes use the same checks, decision rules, and report format, and both name the report by the reserved-name rule in "Report naming": in caller-record mode the caller has already applied it to the given path; in manual mode apply it yourself in step 4.

## Shell commands

This applies in both modes. Run each shell command this skill names as one shell call on its own, exactly as written with its placeholders filled in; a code block that lists several commands is several calls. Do not join commands with unquoted `&&`, `;`, `|`, `||`, or `$(…)`, and do not add any other command (such as `echo`, `ls`, or `cat`) before, after, or around it. Characters inside a quoted argument belong to that one command and are allowed: the answer-required check's quoted pattern `'## (<ID1>|<ID2>|...)'` contains `|` and still runs as one command, and a `\` line continuation inside one command keeps it one command. Run no shell command that this skill does not name; in particular, run no `ls`, `find`, `cat`, `head`, `echo`, `test`, or `pwd`. To read a file, use the file-reading tool; when you have no file-reading tool, run `grep -n '' <file>`, one call per file (each output line is `<line number>:<text>`). To list a directory or find files (for example the review reports in `<localDir>`), use the file-listing or file-search tool; when you have neither, run `grep -R -l --include='<pattern>' '' <dir>` (for example `--include='plan-review-*.md'`) and keep only paths directly in `<dir>` (an empty file is not listed). These two `grep` forms are commands this skill names.

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.agents/skills/plan-review/templates/messages.<lang>.md` for the chosen language and `.agents/skills/plan-review/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. Print every catalog message exactly as the catalog writes it, with only placeholders filled in: keep its lines, numbering, and order, and do not add `(Recommended)` or other labels. A general question-format rule (for example "lead with a recommended option") does not apply to these plain-text questions. For an answer-required ID, follow the answer-required check below.

**Answer-required check** (used by every question below that names it): run this check first and ask the question only if it passes. Before asking, run this shell command with the IDs listed for that question:

```bash
grep -hxE '## (<ID1>|<ID2>|...)' .agents/skills/plan-review/templates/messages.<lang>.md .agents/skills/plan-review/templates/messages.en.md
```

An ID that appears in neither file's output cannot be obtained. If any cannot be obtained, do not ask the question: output `[missing catalog: <path>]` once when the `en` file is missing, otherwise `[missing message: <ID>]` for each missing ID, then stop without waiting for input. After that stop, do not perform the follow-up actions named for that question (no review, no report writing, and no `dev-context.json` update). Work already finished before the question stays as it is.

## Overview

Run a strict pre-implementation verification pass for one implementation plan.
Evaluate all 8 mandatory checks against the corresponding spec and produce a review report.

## Required Inputs

### Plan path resolution (priority order)

Resolve the plan path using the first matching source:

1. **Explicit argument** — user provides the path directly. User invocation example (do not run):
   ```
   codex "plan-review 스킬로 docs/topics/<topic>/implementation-plan.md를 리뷰해줘"
   ```

2. **Auto-resolution** — read from dev-context.json:
   ```bash
   node .harness/scripts/dev-context.js read --field=current_topic
   # then:
   node .harness/scripts/dev-context.js read --topic=<current_topic> --field=plan
   ```

3. **User prompt** — neither applies; ask the user for the plan path before proceeding.

**Mismatch handling** (manual mode only): If an explicit plan path was provided and it differs from
`topics[current_topic].plan`, ask the user before proceeding with {{msg:REVIEW_TARGET_CONFIRM}} as a plain-text question (`{explicit_path}`: the explicit plan path; `{registered_path}`: `topics[current_topic].plan`). Answer-required ID: `REVIEW_TARGET_CONFIRM`. Apply the answer-required check; if it stops, do not review the plan, write a report, or update `dev-context.json`.
Use the user's selection.

### Spec path resolution (always separate from plan)

Always read the spec path independently:
```bash
node .harness/scripts/dev-context.js read --topic=<current_topic> --field=spec
```

Do not infer the spec path from the plan path or directory.

### Derived values

- Report folder `<localDir>` → the output of `node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir`, with `<topic>` as in "Report naming" (`docs/_local/topics/<topic>` for a topic registered by `/flow-spec`). Review reports go there, not next to the plan in the tracked folder `docs/topics/<topic>/`. Manual mode only: when the command exits non-zero or prints an empty line, output {{msg:REVIEW_NO_LOCAL_DIR}} (`{topic}` is `<topic>`) and stop without writing a report.
- Review report path → caller-record mode: the path given in the prompt. Manual mode: `<localDir>/plan-review-<yymmddhhmmss>.md`, where `<yymmddhhmmss>` comes from "Report naming" (e.g. `plan-review-260415143022.md`)

### Report naming

Reserved-name rule: the new report's timestamp is the later of the current time and "the latest reserved timestamp + 1 second". Reserved names are every `spec-review-*` and `plan-review-*` file in the review directory (any extension: `.md`, `.md.pending`, `.md.rejected`, `.md.rejected.<n>`), plus the topic's `reviewBaseline`, `specReview`, and `planReview` values. A pointer whose file no longer exists still counts.

In manual mode, apply the rule immediately before writing the report in step 4. Use only these commands: `date`, `grep`, and `node .harness/scripts/dev-context.js read`. `<dir>` is `<localDir>`. `<topic>` is the topic whose state step 4 updates (`current_topic`).

1. Current time:
   ```bash
   date +%y%m%d%H%M%S
   ```
2. Review directory names. Run:
   ```bash
   grep -R -c --include='spec-review-*' --include='plan-review-*' '' <dir>
   ```
   `-R` follows symlinks. Read both stdout and stderr, and use them even when the exit code is non-zero:
   - stdout has one `<dir>/<name>:<count>` line per readable file.
   - stderr has one `grep: <dir>/<name>: <error>` line per file grep cannot read (an unreadable file). Some grep builds print nothing for a broken symlink.
   - From both streams, keep only paths of the form `<dir>/<name>` where `<name>` contains no `/` (files directly in `<dir>`; drop paths inside subdirectories). Collect each `<name>`. No such path means no files.
   - Limitation: a subdirectory of `<dir>` whose own name looks like a report is not collected, and a broken symlink is not collected when grep prints nothing for it. The automatic path does not depend on this step: `review-guard.js` names reports itself.
3. Pointer values. Read `current_topic`; when it is empty, skip the three reads below. An empty output line means the field has no value.
   ```bash
   node .harness/scripts/dev-context.js read --field=current_topic
   node .harness/scripts/dev-context.js read --topic=<topic> --field=reviewBaseline
   node .harness/scripts/dev-context.js read --topic=<topic> --field=specReview
   node .harness/scripts/dev-context.js read --topic=<topic> --field=planReview
   ```
4. For every name collected in items 2 and 3, take its file name part (the text after the last `/`). Keep it only when it matches `^(spec|plan)-review-([0-9]{12})\.md(\.pending|\.rejected.*)?$` and its 12 digits `yymmddhhmmss` form a valid local date-time (month 01–12, day within that month, hour 00–23, minute and second 00–59). Skip every other value. `<latest>` is the largest 12-digit value kept.
5. Timestamp: when there is no `<latest>`, or the current time is greater than `<latest>`, use the current time. Otherwise use `<latest>` plus 1 second in local calendar time, carrying into minutes, hours, days, months, and years (`261130125959` → `261130130000`, `261130235959` → `261201000000`).
6. Report path: `<dir>/plan-review-<timestamp>.md`.

## Review Workflow

### 1. Load context

- Determine plan path (see Required Inputs above)
- Determine spec path (always via `dev-context.js read --field=spec`)
- Read both documents in full
- Read `.harness/rules/git-workflow.md` for commit convention rules (type allowlist, scope warning level)
- Read `.harness/commit-scopes.md` for project-specific scope list. Parse scope values using regex `^\|\s*([a-z0-9_-]+)\s*\|` on each line, excluding rows where the captured value is `scope` (header) or matches `^-+$` (separator)

### 2. Evaluate the 8 mandatory checks

Read `.harness/contracts/implementation-plan.md` and follow its format exactly.
Use that contract as the expected structure of the plan under review (Story fields, Type, Tasks, Commit). Do not rewrite the plan.

Apply the checklist in `references/checklist-template.md`.

**Commit 섹션 검증** (warning level, not a separate check — apply within check 4 "Completion Criteria Verifiable"):

For each Story block that contains a `**Commit**:` field (plans written after `pr-driven-commit-workflow` Task 4):
- `type` must be one of: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci` → warn if not
- `scope` should match an entry in `.harness/commit-scopes.md` (free-form is acceptable) → warn if not in list
- `subject` must be 72 characters or fewer → warn if exceeded
- Each Story's commit should reflect only that Story's output → flag if the message appears to cover multiple Stories

**If a Story has no `**Commit**` field**: skip Commit validation for that Story (backward-compatible). Do not fail the plan for missing Commit fields.

**Task 라인 first-line subject 검증** (warning level, fold-in within check 4 "Completion Criteria Verifiable"):

For each Story's `**Tasks**:` list, validate every `- [ ] T<storyN>.<taskM> — <subject>` line:
- Subject must be non-empty → warn if missing
- Subject must be 80 characters or fewer → warn if exceeded
- Subject must be a single-line imperative phrase (TaskCreate-compatible) → warn if line wraps or contains markup

This check produces warnings; it does not add a 9th checklist item — Checklist remains 8 fixed lines.

### 3. Produce decision

| Condition | Decision |
|-----------|----------|
| All 8 checks PASS | **READY** |
| All PASS or NOTE, no FAIL | **READY WITH NOTE** |
| Any check FAIL | **NOT READY** |

### 4. Persist review artifacts

- Read `.harness/contracts/plan-review.md` and follow its format exactly.
- Caller-record mode: write the review report to the path given in the prompt. Skip the state table below; run no `update-state` and no `set-field`.
- Manual mode: compute the report path with "Report naming", then write the review report to it.
- Update dev-context.json state (manual mode only):

| Decision | State Transition | Field Update |
|----------|-----------------|--------------|
| READY / READY WITH NOTE | `node .harness/scripts/dev-context.js update-state --topic=<name> --phase=plan --status=confirmed` | `set-field --field=planReview --value=<path>` |
| NOT READY | `node .harness/scripts/dev-context.js update-state --topic=<name> --phase=plan --status=ready` | `set-field --field=planReview --value=<path>` |

In manual mode, always write `planReview` regardless of decision. Run the field update first and the state transition second: `node .harness/scripts/dev-context.js set-field --topic=<name> --field=planReview --value=<path>`, then the row's `update-state`. When the `set-field` exits non-zero, do not run `update-state`; the state stays `plan:reviewing`.

## Output Format

See `.harness/contracts/plan-review.md` for the canonical report format.

## Resources

- `references/checklist-template.md`: 8-check template with per-check evaluation instructions.
- `.harness/contracts/plan-review.md`: Canonical format contract for this report.
- `.harness/contracts/implementation-plan.md`: Expected structure of the plan under review.
- `.harness/rules/git-workflow.md` (Read): Commit convention rules (type allowlist, review-fix policy).
- `.harness/rules/` (Read): Shared project rules for context.
- `.harness/commit-scopes.md` (Read): Project-specific scope list for Commit field validation.
- `docs/_local/dev-context.json`: Context source.
