---
version: 14
name: flow-docs
description: Reconcile spec with implementation, update existing docs/specs/ files (or create new ones), carry still-valid decisions into them, and commit them together with the deletion of the topic's tracked documents. Run before /flow-pr.
origin: harness
user-invocable: true
---

# /flow-docs

Reconcile the topic spec with actual implementation, update existing `docs/specs/` files that were affected, carry still-valid decisions into them, and commit those changes together with the deletion of the topic's tracked folder `docs/topics/<topic>/` in a single commit. Run before `/flow-pr`.

## Usage

```
/flow-docs    Run for the current topic
```

Always operates on `current_topic`.

## Execution Flow

### 1. Read current topic and gate check

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-docs/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-docs/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

**Answer-required check** (used by every question below that names it): run this check first and print the question only if it passes. Before printing the question (for a mixed block, before its first line), run this Bash command with the IDs listed for that question (and the IDs of messages you will read to fill its placeholders):

```bash
grep -hxE '## (<ID1>|<ID2>|...)' .claude/skills/flow-docs/templates/messages.<lang>.md .claude/skills/flow-docs/templates/messages.en.md
```

An ID that appears in neither file's output cannot be obtained. Check only the IDs you will actually display in the current branch, after computing the items to display. If any cannot be obtained, do not print the question or any part of its block: output `[missing catalog: <path>]` once when the `en` file is missing, otherwise `[missing message: <ID>]` for each missing ID, then stop without waiting for input. After that stop, do not perform the follow-up actions named for that question (no file writes, state transitions, commits, or delegations after that point). Writes already finished before the question stay as they are.

```bash
node .harness/scripts/dev-context.js read --field=current_topic
```

If `current_topic` is empty, output {{msg:NO_TOPIC}} and stop. The topic name is used in a path and a shell word in Step 8: when it does not match `^[a-zA-Z0-9_-]+$`, output {{msg:INVALID_TOPIC}} (`{topic}` is the topic) and stop.

Read `phase` and `status`:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

Determine the entry mode based on `phase:status`:

| `phase:status` | Mode |
|---|---|
| `review:in-progress` | First-run, only after the **review completion check** below passes |
| `docs:generated` | Re-entry (re-run entire flow); the review completion check is not run |
| anything else | Stop |

**Review completion check** (`review:in-progress` only): the review step is complete only when this round's completion record is usable. Read the record and the local folder:

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=reviewReport
node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir
```

When either read exits non-zero, show its stderr and stop. When the `localDir` read exits 0 but prints an empty line, show `localDir is not set` and stop. When it prints a value other than exactly `docs/_local/topics/<topic>`, show `unexpected localDir: <value>` and stop: the record and the report must live in this topic's own local folder. In all these cases do not check the conditions below, do not write any state, field, or file, and do not run Step 2 or any later step. For `reviewReport`, an empty line with exit 0 means the record is empty. Check these three conditions in this order and stop at the first one that fails:

1. (value) the `reviewReport` value is not empty.
2. (format) the value is the `<localDir>` value followed by `/review-report-` and exactly 12 digits and `.md` — the value starts with `<localDir>/` and the rest matches `^review-report-[0-9]{12}\.md$`.
3. (file) `test -f "<value>"` exits 0.

When all three pass, go to Step 2. When one fails, output {{msg:REVIEW_RECORD_REQUIRED}} and stop. `{condition}` is the number of the first failing condition (`1`, `2`, or `3`); `{report_path}` is the `reviewReport` value, or `-` when it is empty; `{reason}` is {{msg:REVIEW_REASON_EMPTY}} for condition 1, {{msg:REVIEW_REASON_FORMAT}} for condition 2, and {{msg:REVIEW_REASON_MISSING}} for condition 3. Do not write any state, field, or file and do not run Step 2 or any later step. A topic whose review report was written before this check existed has an empty record and stops at condition 1; running `/flow-review` once more writes the record.

**Re-entry** (`docs:generated`): call `AskUserQuestion` with {{ask:REENTRY|RERUN|STOP}}. Answer-required IDs: `REENTRY_Q`, `REENTRY_HEADER`, `REENTRY_RERUN_LABEL`, `REENTRY_RERUN_DESC`, `REENTRY_STOP_LABEL`, `REENTRY_STOP_DESC`. Apply the answer-required check; if it stops, do not continue to Step 2 or any later step.
- `RERUN`: proceed (will create a new commit — amend is forbidden)
- `STOP`: stop

### 2. Check /flow-verify status

Look for evidence that `/flow-verify` has recently passed (e.g., a recent passing run in the session context).
If no passing verification is found, call `AskUserQuestion` with {{ask:VERIFY_SKIP|STOP|CONTINUE}}. Answer-required IDs: `VERIFY_SKIP_Q`, `VERIFY_SKIP_HEADER`, `VERIFY_SKIP_STOP_LABEL`, `VERIFY_SKIP_STOP_DESC`, `VERIFY_SKIP_CONTINUE_LABEL`, `VERIFY_SKIP_CONTINUE_DESC`. Apply the answer-required check; if it stops, do not continue to Step 3 or any later step.
- `STOP`: stop
- `CONTINUE`: continue

### 3. Collect changed files (git diff)

Resolve the base branch (the first resolution pins it to the topic) and read the pull remote:
```bash
node .harness/scripts/dev-context.js resolve-base --topic=<topic> --pin
node .harness/scripts/dev-context.js read --field=config.git.pullRemote
```

Handle the `resolve-base` result:
- Exit code 0: stdout (trailing newline removed) is the base branch; use it as `<baseBranch>`.
- Non-zero and stderr (trailing newline removed) is exactly `resolve-base: base branch not configured`: output {{msg:BASE_NOT_CONFIGURED}} and stop.
- Any other non-zero: show the stderr and stop.

Use `origin` when `pullRemote` is not set.

Read the source filter configuration:
```bash
node .harness/scripts/dev-context.js read --field=config.docs.sourceFilter
```
Parse the output as a line-by-line list of path prefixes: split by `\n`, filter out empty strings. Store as `sourceFilter`. If no non-empty lines remain, `sourceFilter` is an empty list (no filter).

> **Migration note**: If `config.docs.sourceFilter` has never been set (e.g., upgrading from a version without this feature), the result is an empty `sourceFilter` and all changed files are included. For harness repositories, run `/flow-init` once to auto-configure the correct filter.

**sourceFilter application rule** (used at both filter points below):
- If `sourceFilter` is empty: include all files (no filtering).
- If `sourceFilter` is non-empty: keep only files whose path starts with at least one of the listed prefixes.

Collect changed files from all three sources and deduplicate:

1. `git diff <pullRemote>/<baseBranch>...HEAD --name-only` — committed changes
2. `git diff --name-only` — unstaged working tree changes
3. `git diff --cached --name-only` — staged changes

**Topic-folder exclusion**: remove every path under `docs/topics/<topic>/` (the topic's own spec, plan, and decision record are inputs of this step, not changes to document).

Merge the three lists and remove duplicates. Apply the **topic-folder exclusion**, then the **sourceFilter application rule**.

**If all three sources are empty after the topic-folder exclusion**: call `AskUserQuestion` with {{ask:BASE_BRANCH|KEEP|STOP}}. `{base_branch}` is the `baseBranch` value used above. Answer-required IDs: `BASE_BRANCH_Q`, `BASE_BRANCH_HEADER`, `BASE_BRANCH_KEEP_LABEL`, `BASE_BRANCH_KEEP_DESC`, `BASE_BRANCH_STOP_LABEL`, `BASE_BRANCH_STOP_DESC`. Apply the answer-required check; if it stops, do not re-run the diff sources.
`KEEP`: keep `<baseBranch>` and proceed to Step 4 with an empty change set, without the question below. `STOP`: stop. Any other input is the branch name to compare with.
Validate the user-provided branch name with the branch name rule before using it: it matches `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$` (leading `-` is rejected to prevent option injection), does not contain `..`, and is not `null`, `true`, `false`, or an integer string. If invalid, re-prompt with the same question. Then verify the branch exists (`git rev-parse --quiet --verify <branch>`); if not found, show an error and stop. Then re-run the three diff sources with this branch as base and apply the **topic-folder exclusion**, then the **sourceFilter application rule**. From here on, `<baseBranch>` is this branch (the topic record is not changed).

**If no files found after filtering**:

- Call `AskUserQuestion` with {{ask:NO_CHANGES|STOP|CONTINUE}}. `{source_filter}` is the `sourceFilter` value joined with `, `, or `-` when it is empty (no filter applied). Answer-required IDs: `NO_CHANGES_Q`, `NO_CHANGES_HEADER`, `NO_CHANGES_STOP_LABEL`, `NO_CHANGES_STOP_DESC`, `NO_CHANGES_CONTINUE_LABEL`, `NO_CHANGES_CONTINUE_DESC`. Apply the answer-required check; if it stops, do not continue to Step 4.
- `STOP`: stop
- `CONTINUE`: proceed to Step 4 with an empty change set

### 4. Spec reconciliation

Read the spec from the first source that exists, and keep which source was used:

1. **Tracked file**: the path in the `spec` field (`node .harness/scripts/dev-context.js read --topic=<topic> --field=spec`, normally `docs/topics/<topic>/spec.md`). When the file exists, Read it.
2. **HEAD** (an earlier run deleted the folder but its commit failed, so the deletion is only staged): when `git cat-file -e 'HEAD:<spec>'` exits 0, with `<spec>` the `spec` field value written as one single-quoted shell word, use the output of `git show 'HEAD:<spec>'` as the spec, and read `spec-decisions.md` and the plan from `HEAD` the same way. Check `HEAD` before source 3: while `HEAD` still holds the spec, no deletion commit of this topic exists, and an older deletion commit of the same path belongs to an earlier topic with the same name.
3. **Pre-deletion commit** (re-entry after an earlier run deleted the folder): find the commit that deleted the spec and read the spec from its parent:
   ```bash
   git log -1 --format=%H --diff-filter=D -- '<spec>'
   ```
   When this prints a SHA `D`, run `git show 'D^:<spec>'` (with `D` replaced by that SHA) and use its output as the spec. Read `spec-decisions.md` and the plan from the same commit the same way when Step 6 needs them.
4. **None**: when sources 1–3 yield no spec — the `spec` field is empty (skip sources 2 and 3 then), or the file is absent and neither a `HEAD` copy nor a deletion commit is found, or `git show` exits non-zero. Output {{msg:SPEC_NOT_FOUND}} (`{spec}` is the `spec` field value, or `-` when it is empty), skip the reconciliation below, and continue to Step 5 without a spec.

Compare its contents against the collected changed files to identify discrepancies — things implemented but not described in the spec, or spec items that were not implemented.

**If discrepancies found**: first classify each discrepancy — decide which items would alter implementation goals (goal-change items). The discrepancy list is {{msg:DISCREPANCY_TITLE}}, then one line per discrepancy — two spaces, `- `, and a short description of the item in the conversation language; append two spaces and {{msg:GOAL_CHANGE_MARK}} to each goal-change item.

If any item is a goal-change item, output the list, then {{msg:GOAL_CHANGE_STOP}}, and stop immediately without showing the approval prompt.

If no goal-level changes exist, the list is the content and the question is `AskUserQuestion` with {{ask:SPEC_APPLY|APPLY|SKIP}}. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process. Answer-required IDs: `SPEC_APPLY_Q`, `SPEC_APPLY_HEADER`, `SPEC_APPLY_APPLY_LABEL`, `SPEC_APPLY_APPLY_DESC`, `SPEC_APPLY_SKIP_LABEL`, `SPEC_APPLY_SKIP_DESC`. Apply the answer-required check before printing the list; if it stops, print none of the list, do not write `spec.md` and do not continue to Step 5.
- `APPLY`: apply all listed discrepancies to `spec.md` and save. Note: corrections only (typos, missing details, wording) do not require re-running `specReview`, `planReview`, or `implementation-plan.md`. When the spec came from `HEAD` or the pre-deletion commit (source 2 or 3), the tracked spec no longer exists in the working tree: apply the discrepancies to the `docs/specs/` documents written in Step 6 instead, as part of their update. With source 1, the edited `spec.md` is deleted in Step 8 without being committed: its corrections reach the repository only through the `docs/specs/` update in Step 6, so carry them there.
- `SKIP`: skip spec update and proceed to Step 5

**If no discrepancies**: output {{msg:NO_DISCREPANCY}} and proceed to Step 5 automatically.

### 5. Identify docs/specs/ files to update

Analyze the collected changed files and the (updated) spec to infer which existing `docs/specs/` files need updating. Present candidates with brief reasoning as one block, in the order below. Items 1–2 are the content and item 3 is the question. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.

1. {{msg:CANDIDATES_TITLE}} (decoration part).
2. One line per candidate (target part), numbered from 1: {{msg:CANDIDATE_ITEM}} for an existing file, or {{msg:CANDIDATE_NEW_ITEM}} for a file that must be newly created. `{number}` is the candidate number, `{path}` is the existing `docs/specs/` path, `{name}` is the proposed new file name, and `{reason}` is a brief reason in the conversation language.
3. Call `AskUserQuestion` with {{ask:CANDIDATES|PROCEED|STOP}} (question part).

Answer-required IDs: `CANDIDATE_ITEM` (when an existing-file candidate is shown), `CANDIDATE_NEW_ITEM` (when a new-file candidate is shown), and `CANDIDATES_Q`, `CANDIDATES_HEADER`, `CANDIDATES_PROCEED_LABEL`, `CANDIDATES_PROCEED_DESC`, `CANDIDATES_STOP_LABEL`, `CANDIDATES_STOP_DESC`. Apply the answer-required check before printing the block, and include `CANDIDATES_TITLE` in the same `grep`: if any answer-required ID is absent from both catalog files, print only the diagnostics — none of the block, not even the decoration line or a question of your own — and do not run Step 6. `CANDIDATES_TITLE` is decoration: if it alone is absent, print `[missing message: CANDIDATES_TITLE]` as the first line of the block and print the rest normally.

Apply the answer:

- `PROCEED`: proceed with the proposed list
- `STOP`: stop without running Step 6
- Other input, by its first token: `- <number>` removes that candidate, `+ <path>` adds a file, and anything else is a new list that replaces the whole list. Then re-confirm by showing the block and the question again the same way.

**If zero existing-file candidates** (all content is new): use the same new-file flow as below.

**If new file creation is needed** (no existing file covers the content): for each new file, sequentially propose a filename: call `AskUserQuestion` with {{ask:NEW_FILE|SAVE|STOP}}. `{suggested_name}` is the proposed file name without `.md`. Answer-required IDs: `NEW_FILE_Q`, `NEW_FILE_HEADER`, `NEW_FILE_SAVE_LABEL`, `NEW_FILE_SAVE_DESC`, `NEW_FILE_STOP_LABEL`, `NEW_FILE_STOP_DESC`. Apply the answer-required check; if it stops, do not create the file and do not run Step 6.
- `SAVE`: use the proposed name
- `STOP`: stop without running Step 6
- Other input: use it as the file name

Append `.md` when the name does not end with it, then validate it against `^[a-zA-Z0-9_-]+\.md$` — if invalid, ask the same question again.
If `docs/specs/<name>.md` already exists, call `AskUserQuestion` with {{ask:FILE_EXISTS|STOP|OVERWRITE}}. `{name}` is the chosen file name without `.md`. Answer-required IDs: `FILE_EXISTS_Q`, `FILE_EXISTS_HEADER`, `FILE_EXISTS_STOP_LABEL`, `FILE_EXISTS_STOP_DESC`, `FILE_EXISTS_OVERWRITE_LABEL`, `FILE_EXISTS_OVERWRITE_DESC`. Apply the answer-required check; if it stops, do not overwrite or write any `docs/specs/` file and do not run Step 6.
- `STOP`: stop without running Step 6
- `OVERWRITE`: overwrite
- Other input: use it as the new name (re-validate)

### 6. Update each file

**Decisions carry-over — select** (before writing any file): from the spec's `## 4. Decisions` table and the `rejected` rows of `spec-decisions.md` (in the same folder as the spec, or read from the same commit as the spec in Step 4; skip it when absent), keep each decision that still describes the current implementation. Do not create decisions that are not in those two sources, and drop decisions that the implementation no longer follows. Map each kept row to a `Decision | Rationale` row: a spec row becomes `<Item>: <Decision>` | `<Rationale>`; a `rejected` row becomes `Not applied: <Fix>` | `<Detail>`, in the docs language and the present tense. Only select them here; Step 7 writes them after the representative document is chosen.

Write document bodies in the docs language: run `node .harness/scripts/lang.js resolve --kind=docs` once before the first file; if it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`. Section titles stay in English as written in the template below.

For each file in the approved list, apply the following heuristic in order:

**Partial update** (apply when ALL of the following hold):
- Affected headings are 1–2 or fewer
- The existing document's section structure (heading hierarchy) is preserved
- Changes are confined to specific sections

**Full rewrite** (apply when ANY of the following holds):
- The target heading cannot be found in the existing document — switch to full rewrite immediately, **no fuzzy matching**
- Half or more of the document's headings are affected
- The section structure itself must change

Full rewrite format (present tense, no migration guides, change history, Open Questions, or Before/After comparisons):

```markdown
# <System Subject Name>

> <One-line summary>

## Overview
[What the system is and what role it plays]

## Structure / Schema
[Current directory structure, data formats, etc.]

## Behavior
[How commands, skills, and rules work]

## Constraints
[Current constraints]

## Decisions
[Optional: still-valid decisions carried over from the topic, as a Decision | Rationale table]
```

For full rewrites where the scope is large, invoke the `doc-updater` agent (reads the spec, the plan, and the changed files you list) to produce the initial draft instead of drafting directly. When the spec came from source 2 or 3 of Step 4, the spec and plan files are not in the working tree, and `doc-updater` has no shell to run `git show`. Before the delegation, read `localDir` (`node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir`); when it is not exactly `docs/_local/topics/<topic>`, do not delegate and draft the rewrite directly. Otherwise write the two documents there with the revision `<rev>` Step 4 used (`HEAD` for source 2, `D^` for source 3) and the `spec`/`plan` field values as single-quoted shell words:

```bash
mkdir -p 'docs/_local/topics/<topic>'
git show '<rev>:<spec>' > 'docs/_local/topics/<topic>/flow-docs-spec.md'
git show '<rev>:<plan>' > 'docs/_local/topics/<topic>/flow-docs-plan.md'
```

When any of these commands exits non-zero, remove both copies (`rm -f -- 'docs/_local/topics/<topic>/flow-docs-spec.md' 'docs/_local/topics/<topic>/flow-docs-plan.md'`, so no empty file the redirection created is left), do not delegate, and draft the rewrite directly. Otherwise put `Spec file: docs/_local/topics/<topic>/flow-docs-spec.md` as the third line and `Plan file: docs/_local/topics/<topic>/flow-docs-plan.md` as the fourth line of the delegation prompt. `/flow-done` deletes these files with the local folder. Immediately before the delegation, run:

```bash
node .harness/scripts/lang.js resolve --kind=conversation
node .harness/scripts/lang.js resolve --kind=docs
node .harness/scripts/lang.js resolve --kind=commit
```

Judge each dimension separately: if a resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en` for that dimension. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt. Put `Base branch: <baseBranch>` as the second line, where `<baseBranch>` is the base the Step 3 diff actually used (the `resolve-base` output, or the branch entered at the `BASE_BRANCH` question). Add a `Changed files:` line after these lines (and after the `Spec file:`·`Plan file:` lines when present) with the Step 3 paths separated by spaces.

### 7. Select representative document and record refDoc

After all files are updated or created, select the representative document for `refDoc`:

- **1 file updated/created**: select it automatically without prompting.
- **2 or more files**: count every file written or created in Step 6; when the count is 2 or more, always ask — do not pick the document yourself, even when one file looks like the obvious choice. Call `AskUserQuestion` with {{ask:REP_DOC|*}}, one option per updated/created file. Each option's label is the file path and its description is the same file path. The first option carries the ` (Recommended)` marker — assign it to a newly created file if one exists, otherwise to the file with the largest diff size; the other options follow. Answer-required IDs: `REP_DOC_Q`, `REP_DOC_HEADER`. Apply the answer-required check; if it stops, do not record `refDoc`, do not write the decisions, do not commit, and do not change state. Files already written in Step 6 stay as they are.

Record the selected path:
```bash
node .harness/scripts/dev-context.js set-field \
  --topic=<topic> --field=refDoc \
  --value=docs/specs/<selected>.md
```

**Decisions carry-over — write**: write the decisions selected in Step 6 into the selected document's `## Decisions` section as a `Decision | Rationale` table. When the section exists, merge them into it without duplicating rows; otherwise add the section at the end of the document. When no decision was selected, do not add the section.

Output {{msg:REP_DOC_SELECTED}}. `{selected}` is the selected file name without `.md`.

### 8. Commit

Stage all updated and newly created `docs/specs/` files, then delete the topic's tracked folder in the same commit. The topic documents are no longer valid once the final spec reflects them, so the spec, the plan (with the last Story's progress marks), and the decision record go away together.

```bash
git add docs/specs/<file1>.md docs/specs/<file2>.md ...
```

When the folder `docs/topics/<topic>` exists, remove it (the `-f` also removes tracked files that have uncommitted changes, such as the last Story's progress marks):

```bash
git rm -r -q -f --ignore-unmatch -- 'docs/topics/<topic>'
rm -rf -- 'docs/topics/<topic>'
```

The second command removes files that git does not track and that are left in the folder. When the folder does not exist (a re-entry after the deletion commit), skip both commands. `<topic>` passed the Step 1 name check, so it holds no quote or shell metacharacter. Record whether the folder was deleted for the completion message.

Determine commit message from these English templates:
- **First-run** (`review:in-progress`): `docs: add <representative-name> reference`
- **Re-entry** (`docs:generated`): `docs: update <representative-name> reference`

Run `node .harness/scripts/lang.js resolve --kind=commit`; if it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`. Keep the `docs:` prefix, and write the description after it in that language with the template's meaning.

**amend is forbidden** — always create a new commit. Use HEREDOC to avoid shell metacharacter injection:

```bash
git commit -m "$(cat <<'COMMIT_MSG'
docs: add <representative-name> reference
COMMIT_MSG
)"
```

**Failure behavior**: If `git add`, `git rm`, `rm`, or `git commit` fails, do not transition state. Show the error and stop. The skill is re-entrant safe — run `/flow-docs` again after resolving the issue.

### 9. Update state

```bash
node .harness/scripts/dev-context.js update-state \
  --topic=<topic> --phase=docs --status=generated
```

Output {{msg:DOCS_COMPLETE}}. `{files}` is the updated and created `docs/specs/` paths joined with `, `, and `{representative_name}` is the representative file name without `.md`. When Step 8 deleted the topic folder, then output {{msg:TOPIC_DOCS_DELETED}} (`{topic_dir}` is `docs/topics/<topic>`).

## Key Principles

- **Gate: review:in-progress + completion record** — the first run proceeds only when the topic is `review:in-progress`, its `reviewReport` value is not empty, the value is `<localDir>/review-report-<12 digits>.md`, and that report file exists (Step 1 review completion check); re-entry from `docs:generated` keeps its confirmation question and skips this check
- **Spec reconciliation first** — update `spec.md` before touching `docs/specs/`, so the corrected spec drives the document update; on re-entry after the deletion, read the spec from the pre-deletion commit and apply corrections to the `docs/specs/` documents
- **Decisions carry over** — still-valid decisions from the spec and the rejected rows of the decision record move into the reference document's `## Decisions` section; no new decisions are made here
- **Existing files first** — update existing `docs/specs/` files before creating new ones; create new files only when no existing file covers the content
- **Partial update preferred** — use section-level edits when 1–2 headings are affected and structure is preserved; full rewrite otherwise
- **No fuzzy matching** — if a target heading is not found exactly, switch to full rewrite immediately
- **Single commit with deletion** — all `docs/specs/` changes and the deletion of `docs/topics/<topic>/` go into one commit; a folder that is already gone is skipped
- **Goal-change aborts** — if spec reconciliation would alter implementation goals, stop immediately and redirect to `/flow-plan` or `/flow-review`
- **refDoc is a single path** — always one representative document; `/flow-pr` contract requires a single path
- **amend forbidden** — re-entry creates a new commit, never amends
- **Failure is safe** — state does not transition on error; re-run after fixing
- **diff base from resolve-base** — uses the Step 3 `resolve-base` output as the base branch (no default; stops when unset) and `config.git.pullRemote` (default `origin`)
- **sourceFilter from config** — file filter is externalized to `config.docs.sourceFilter`; unset or empty array means no filter (full diff used); both are treated identically

## Next Steps

After `/flow-docs` completes (`docs:generated`): run `/flow-pr` to push and open the PR.
