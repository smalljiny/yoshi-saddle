---
version: 11
name: flow-pr
description: Push the current branch and create a GitHub Pull Request. Publish-only — run after /flow-docs so the reference document is included.
origin: harness
user-invocable: true
disable-model-invocation: true
---

# /flow-pr

Push the current branch to the remote and create a GitHub Pull Request using the topic's spec and plan as context. This skill is **publish-only** — it performs no local file changes. All local work (including the reference document) must be committed before running this skill.

## Usage

```
/flow-pr    Push and open a PR for the current topic
```

Always operates on `current_topic`.

## Execution Flow

### 1. Read current topic and gate check

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-pr/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-pr/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

**Answer-required check** (used by every question below that names it): run this check first and ask the question only if it passes. Before asking, run this Bash command with the IDs listed for that question (and the IDs of messages you will read to fill its placeholders):

```bash
grep -hxE '## (<ID1>|<ID2>|...)' .claude/skills/flow-pr/templates/messages.<lang>.md .claude/skills/flow-pr/templates/messages.en.md
```

An ID that appears in neither file's output cannot be obtained. If any cannot be obtained, do not ask the question: output `[missing catalog: <path>]` once when the `en` file is missing, otherwise `[missing message: <ID>]` for each missing ID, then stop without waiting for input. After that stop, do not perform the follow-up actions named for that question (no push, `gh pr create`/`gh pr edit`, or state transition after that point). Work already finished before the question stays as it is.

```bash
node .harness/scripts/dev-context.js read --field=current_topic
```

If `current_topic` is empty, output {{msg:NO_TOPIC}} and stop.

Read `phase` and `status`:
```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

Determine the entry mode based on `phase:status`:

| `phase:status` | Mode |
|---|---|
| `docs:generated` | First-run (create PR) |
| `pr:created` | Re-entry (update PR via `gh pr edit`) |
| anything else | Stop |

**Re-entry** (pr:created): before proceeding, call `AskUserQuestion` with {{ask:REENTRY|UPDATE|STOP}}. Answer-required IDs: `REENTRY_Q`, `REENTRY_HEADER`, `REENTRY_UPDATE_LABEL`, `REENTRY_UPDATE_DESC`, `REENTRY_STOP_LABEL`, `REENTRY_STOP_DESC`. Apply the answer-required check; if it stops, do not continue to Step 2 or any later step.
- `STOP`: stop
- `UPDATE`: proceed to Step 3 in update mode

**Stop** (any other state): output {{msg:GATE_FAILED}} (`{phase}`, `{status}`: the values read above).

### 2. Gate: working tree clean and branch check

Check working tree:
```bash
git status --porcelain
```
If output is non-empty, output {{msg:DIRTY_TREE}} and stop. `{file_name}` is the name of a deleted file shown by `git status` when there is one; otherwise `<file>`.

Read branch name:
```bash
git rev-parse --abbrev-ref HEAD
```

Read `config.git.branchPattern` (default: `^(feature|fix|chore)/`):
```bash
node .harness/scripts/dev-context.js read --field=config.git.branchPattern
```

If the current branch does not match the pattern, call `AskUserQuestion` with {{ask:BRANCH_PATTERN|STOP|CONTINUE}} (`{branch}`: the current branch; `{pattern}`: the pattern). Answer-required IDs: `BRANCH_PATTERN_Q`, `BRANCH_PATTERN_HEADER`, `BRANCH_PATTERN_STOP_LABEL`, `BRANCH_PATTERN_STOP_DESC`, `BRANCH_PATTERN_CONTINUE_LABEL`, `BRANCH_PATTERN_CONTINUE_DESC`. Apply the answer-required check; if it stops, do not continue to Step 3 or any later step.
- `STOP`: stop
- `CONTINUE`: continue

### 3. Read config

```bash
node .harness/scripts/dev-context.js read --field=config.git.pushRemote
node .harness/scripts/dev-context.js read --field=config.git.pullRemote
node .harness/scripts/dev-context.js resolve-base --topic=<topic> --pin
```

Handle the `resolve-base` result (it decides the base branch from the topic record, then `config.git.baseBranch`, and pins the first decision to the topic):
- Exit code 0: stdout (trailing newline removed) is the base branch; use it as `<baseBranch>`.
- Non-zero and stderr (trailing newline removed) is exactly `resolve-base: base branch not configured`: output {{msg:BASE_NOT_CONFIGURED}} and stop.
- Any other non-zero: show the stderr and stop.

Defaults:
- `pushRemote`: `origin`
- `pullRemote`: `origin`

**Validate config-derived values before use**:
- Remote names (`pushRemote`, `pullRemote`): must match `^[a-zA-Z0-9_.-]+$` and must not start with `-`. Verify existence with `git remote get-url <remote>`; stop with an error if not found.
- Branch names (`baseBranch`): must match `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$` (leading `-` rejected). Verify with `git rev-parse --quiet --verify <branch>` before use in diff or PR creation commands. When this existence check fails, the error also says that the topic record takes precedence over config, so the user fixes it with `node .harness/scripts/dev-context.js set-field --topic=<topic> --field=baseBranch --value=<branch>`.
- If any validation fails, stop immediately and show the invalid value and expected format.

### 4. Draft PR title

**Topic document source** (used here for the plan and in Step 5 for the spec): `/flow-docs` deletes the topic's tracked folder `docs/topics/<topic>/` in its commit, so read a topic document `<p>` (the `plan` or `spec` field value, written as one single-quoted shell word) from the first source that exists:

1. **Working tree**: when the file `<p>` exists, Read it.
2. **Pre-deletion commit**: run
   ```bash
   git log -1 --format=%H --diff-filter=D -- '<p>'
   ```
   When it prints a SHA `D`, run `git show 'D^:<p>'` (with `D` replaced by that SHA) and use its output.
3. **None**: the field is empty, or no source yields the file, or `git show` exits non-zero. Step 4 then uses the pre-contract title rule below, and Step 5 leaves `## Related Issues` as the template defines it.

Read the plan path, then read the plan with the topic document source:
```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=plan
```

From the plan's Story blocks, extract all `**Commit**:` values. Parse `type` and `scope` from each. Find the most frequent `type` and `scope`.

Draft the PR title from the English template below. Keep the `<type>(<scope>):` prefix and write the description in the commit language: run `node .harness/scripts/lang.js resolve --kind=commit` (if it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`).
```
<most-frequent-type>(<most-frequent-scope>): <topic-name-as-description>
```

If no Commit fields are found in the plan (pre-contract plans), or the topic document source found no plan, use:
```
feat(<topic>): <topic-name-as-description>
```

To confirm the draft, call `AskUserQuestion` with {{ask:TITLE|USE|STOP}} (`{draft_title}`: the drafted title). Answer-required IDs: `TITLE_Q`, `TITLE_HEADER`, `TITLE_USE_LABEL`, `TITLE_USE_DESC`, `TITLE_STOP_LABEL`, `TITLE_STOP_DESC`. Apply the answer-required check; if it stops, do not draft the body, push the branch, run `gh pr create`/`gh pr edit`, or change state.
- `USE`: use draft
- `STOP`: stop without drafting the body, pushing, or creating a PR
- Other input: use the entered title

Validate the confirmed title against Conventional Commits format:
`^(feat|fix|docs|refactor|test|chore|perf|ci)(\([a-z0-9_,.-]+\))?: .{1,72}$`
If invalid, ask the same question again: the content is a warning that names the entered title and the format it does not match, and the question is the same `TITLE` question. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process.

### 5. Draft PR body

Load `.harness/templates/pr-body.md` and substitute placeholders. Section titles stay as the template defines them; write any free text you add to the body in the docs language (`node .harness/scripts/lang.js resolve --kind=docs`; if it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`):

| Placeholder | Value |
|---|---|
| `{{topic}}` | current topic name |
| `{{reference_doc}}` | read from `topics[topic].refDoc` in dev-context.json (set by `/flow-docs` on save). If absent, fall back to `git log --diff-filter=AM -- docs/specs/ -1 --name-only` and validate the result matches `^docs/specs/[a-zA-Z0-9_-]+\.md$` before use. |
| `{{branch}}` | current branch |
| `{{base_branch}}` | resolved `baseBranch` |

**Related Issues.** Read the spec (`node .harness/scripts/dev-context.js read --topic=<topic> --field=spec`) with the topic document source of Step 4. When it has a line matching `^\*\*Issue\*\*: #([0-9]+)( \(partial\))?`, replace the comment line under `## Related Issues` with `Closes #<number>`, or with `Refs #<number>` when the second group matched (` (partial)`) (a sub-topic split from the issue: closing the issue is left to the user once every sub-topic is merged). Otherwise leave the section as the template defines it.

The content is {{msg:BODY_DRAFT}} (target part; `{body}`: the drafted body), and the question is `AskUserQuestion` with {{ask:BODY|USE|EDIT|STOP}} (question part). Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process. Answer-required IDs: `BODY_DRAFT`, `BODY_Q`, `BODY_HEADER`, `BODY_USE_LABEL`, `BODY_USE_DESC`, `BODY_EDIT_LABEL`, `BODY_EDIT_DESC`, `BODY_STOP_LABEL`, `BODY_STOP_DESC`. Apply the answer-required check before printing the body; if it stops, do not print the body, push the branch, run `gh pr create`/`gh pr edit`, or change state.
- `USE`: use draft
- `STOP`: stop without pushing or creating a PR
- `EDIT`: open the draft in the user's editor or present a structured edit prompt, then show the edited body and ask the same question again the same way
- Other input: when it asks to stop or hold off, handle it as `STOP`. Otherwise append the input as additional context to the body, then show the updated body and ask the same question again the same way

Run Step 6 and Step 7 only after the user chooses `USE` for the body shown last.

### 6. Push branch (first-run only)

**Skip this step entirely in re-entry (`pr:created`) mode.** In re-entry mode, jump directly to Step 7 to update the PR title/body via `gh pr edit`. Any new local commits must be published by returning to `docs:generated` state first:
```bash
node .harness/scripts/dev-context.js update-state --topic=<topic> --phase=docs --status=generated
```
Then re-run `/flow-docs` and `/flow-pr` in sequence.

**First-run only** (`docs:generated` mode):
```bash
git push -u <pushRemote> <branch>
```

**Failure handling**:
- If push fails due to authentication: show `gh auth status` output and stop. Do not transition state.
- If push fails for other reasons: show the error, suggest `git pull --rebase` if behind, and stop. Do not transition state.

### 7. Create or update PR

To extract `<pullRemote-owner>/<repo>`: run `git remote get-url <pullRemote>` and parse the GitHub path from the URL (supports HTTPS and SSH formats). Validate the extracted path against `^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$`.

**First run** (`docs:generated` mode) — use HEREDOC to avoid shell metacharacter injection:
```bash
gh pr create \
  --repo <pullRemote-owner>/<repo> \
  --base <baseBranch> \
  --title "<confirmed-title>" \
  --body "$(cat <<'PR_BODY'
<confirmed-body>
PR_BODY
)"
```

**Re-entry** (`pr:created` mode):
```bash
gh pr edit \
  --title "<confirmed-title>" \
  --body "$(cat <<'PR_BODY'
<confirmed-body>
PR_BODY
)"
```

**Never interpolate the title or body directly into a shell argument string.** Always use HEREDOC for `--body`. For `--title`, ensure the value is stripped of shell metacharacters (`"`, `$`, backticks) before use.

**Failure handling**:
- If `gh pr create` or `gh pr edit` fails:
  - If the error suggests authentication: run `gh auth status` and display the output.
  - Show the full error message.
  - Do not transition state. Stop.
  - Suggest: `gh auth login` if not authenticated.
- If PR already exists (conflict on create): detect and switch to `gh pr edit` automatically.

**Success**: output {{msg:PR_CREATED}} (`{pr_url}`: the PR URL).

### 8. Update state

```bash
node .harness/scripts/dev-context.js update-state \
  --topic=<topic> --phase=pr --status=created
```

Output {{msg:PR_DONE}} (`{pr_url}`: the PR URL).

## Key Principles

- **Gate: docs:generated** — requires reference document to be committed before PR is created
- **Publish-only** — no local file changes; all commits must be done before this skill
- **Working tree must be clean** — stops if uncommitted changes are detected
- **Branch pattern check** — warns if branch name does not match `config.git.branchPattern`
- **Re-entry safe** — `pr:created` state triggers `gh pr edit` mode
- **Failure does not change state** — push or PR failures leave the topic at `docs:generated`
- **auth failure guidance** — `gh auth status` / `gh auth login` suggested on authentication errors

## Next Steps

After `/flow-pr` completes (`pr:created`):

- **PR 제목·body만 수정**: `/flow-pr` 재실행 — `pr:created` 상태에서 자동으로 re-entry(update) 모드로 진입해 `gh pr edit`을 실행한다.
- **참조 문서도 수정 필요**: `pr:created → docs:generated`로 상태를 복귀시킨 뒤 `/flow-docs`와 `/flow-pr`을 순서대로 실행한다.
  ```bash
  node .harness/scripts/dev-context.js update-state \
    --topic=<topic> --phase=docs --status=generated
  ```
  그 다음 `/flow-docs` (참조 문서 재생성 + commit) → `/flow-pr` (재push + PR 업데이트).
- **병합 후**: `/flow-done`으로 로컬 토픽 폴더를 삭제하고 토픽을 제거한다(아카이브 없음).
