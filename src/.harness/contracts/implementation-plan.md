# Contract: Implementation Plan Document

- **Producer**: Claude planner agent (invoked by `/flow-plan`)
- **Consumer**: the selected review engine running the `plan-review` skill (validates against spec), Claude `/flow-impl` (executes Stories)

## File Location

```
docs/topics/<topic>/implementation-plan.md
```

The plan lives in the tracked topic folder with `spec.md` and `spec-decisions.md`. Review reports and Story reports go to the topic's local folder (dev-context `localDir`, `docs/_local/topics/<topic>/`).

## Required Format

```markdown
# Implementation Plan: <topic name>

## Overview
[One paragraph summary of what this plan implements and why]

## Spec Reference
> Based on: `docs/topics/<topic>/spec.md`

## Story List

### [ ] Story 1: <title>
- **Type**: tdd | config | infra | refactor | prompt
- **Goal**: [What this Story achieves — one sentence]
- **Tasks**:
  - [ ] T1.1 — <imperative subject for first task>
    - <optional sub-bullet for implementer detail>
  - [ ] T1.2 — <imperative subject for second task>
- **Completion Criteria**:
  - [ ] Verifiable criterion 1
  - [ ] Verifiable criterion 2
- **Commit**: `<type>(<scope>): <subject>`
  ```
  [optional body line 1]
  [optional body line 2]
  ```

### [ ] Story 2: <title>
...
```

## Task Line Format

Each item in a Story's `**Tasks**:` list follows these rules.

- **Line format**: `- [ ] T<storyN>.<taskM> — <subject>`
  - Example: `- [ ] T1.1 — Update version field in component files`
- **First-line subject rule**: Write the first line as a one-line imperative subject. The subject must be usable unchanged as the `subject` field of the TaskCreate call `/flow-impl` makes when a Story starts.
- **Recommended length**: Keep the subject to 80 characters or fewer.
- **Sub-bullets, code blocks, tables**: Allowed as implementer detail. The Claude Task tool entry receives only the first-line subject; sub-bullets are not carried over. Lines inside a fenced code block are never read as Story headers, fields, Tasks, or Completion Criteria lines, even when they look like `- [ ] …`.

## Story Type Definitions

> **Story Type ≠ Commit Type.** Story Type allows only the 5 values below (`tdd|config|infra|refactor|prompt`).
> Conventional Commits types (`feat|fix|docs|refactor|test|chore|perf|ci`) are used only in the `**Commit**` field.
> `refactor` appears in both lists but means different things. This section defines the **Story Type** `refactor`.

| Type | When to Use | Triggers |
|------|-------------|----------|
| `tdd` | Add new behavior (RED-GREEN-REFACTOR) | New function, class, or API behavior |
| `config` | Change prompt, document, or configuration files (not executable code) | `.claude/`, `.agents/`, `.harness/`, `docs/`, README, spec relocation, adding/moving/merging skill/command/rule files. **Exception: improving LLM prompt content itself (agent, skill, command, or rule prompt text) is `prompt`; executable code under `scripts/` (`.js`/`.ts`/`.py`/`.sh`, etc.) follows "Executable Code Under `scripts/`" below** |
| `infra` | Scripts and tooling (not business logic) | CI workflows, deploy scripts, tooling under `scripts/` (see "Executable Code Under `scripts/`" below) |
| `refactor` | Restructure **executable code files (`.ts`/`.js`/`.py`, etc.)** (test coverage exists) | Code file restructuring. **markdown, yaml, and json changes are `config`** |
| `prompt` | Write or improve an LLM prompt + evaluate Eval Cases | Prompt content improvement that needs a PROPOSE→EVAL→REFINE cycle |

### Executable Code Under `scripts/`

A Story that changes executable code under `scripts/` is `tdd`, `refactor`, or `infra`. The planner picks the type by the kind of change, and `plan-review` checks the PASS condition of the stated type. This table is the only definition of these criteria.

| Change to executable code under `scripts/` | Type the planner picks | PASS condition in review |
|---|---|---|
| Adds new behavior or changes behavior | `tdd` | The Story's Tasks include writing tests |
| Restructures code and keeps its behavior | `refactor` | Tests for that code already exist |
| CI, deploy, or other tooling work | `infra` | No additional condition |

The review checks only the PASS condition of the type the Story states: condition not met → FAIL. Any other stated type for such a Story → FAIL. It does not judge which of the three types fits the change better.

## Tracked Change per Story

Every Story changes at least one file that git tracks. A Story without such a change cannot be committed, and `story-check.js verify` stops it with `no-change`.

- **Tracked path in a Task**: at least one Task of each Story creates, edits, or deletes a file that git tracks. Write that path in the Task subject or a sub-bullet.
- **Paths that do not count**: paths that `.gitignore` ignores, unless git already tracks the file (then write "already tracked" next to the path in the Task), and the topic folder `docs/topics/<topic>/` (`story-check` does not count it as a Story change).
- **Work without a tracked change**: do not make a separate Story for work that only syncs, smoke-checks, measures, or verifies. Add it as a Task of the last implementation Story that needs its result.
- **Recorded measurements**: a Story that records measurement results in a tracked document changes that document, so it can be a Story of its own.

## Standard Checks

When the purpose of a Completion Criterion is in this table, use its standard form. The comparison base is `HEAD` because the criteria are checked before the Story is committed.

`/flow-impl` does not run a criterion command that contains a token its Bash policy refuses, even inside quotes. The standard forms contain none of these tokens, and a command in a plan must still contain none after its values are filled in. The source of the token list is the Bash policy in `.claude/skills/flow-impl/SKILL.md` Step 7 (a). Put a path that contains spaces or glob characters in single quotes.

| Purpose | Standard form | Do not use |
|---|---|---|
| No deleted lines | `git diff --numstat HEAD -- <path>` prints one line and its second column is `0`. An edited line counts as one deleted line, so when the Story edits existing lines (for example `version`), state that number instead of `0` | Searching `git diff` output with a pattern for lines that start with `-` |
| Phrase absent from added lines | Existing file: `git diff --numstat -G'<phrase>' HEAD -- <path>` exits with 0 and prints nothing (an invalid pattern also prints nothing, but exits with 128), and the path check below prints one line. New file: `grep '<phrase>' <path>` exits with 1 | Searching the whole existing file, or filtering `git diff` output through a pipe |
| Phrase present in added lines | Existing file: the added lines of `git diff -U0 HEAD -- <path>` contain the phrase (read the output to judge). New file: `grep '<phrase>' <path>` exits with 0 | Searching the whole existing file, or filtering `git diff` output through a pipe |
| Only the listed files changed | The paths printed by `git status --porcelain --untracked-files=all -- ':(exclude)docs/topics/<topic>/'` equal the list. The excluded folder holds the progress marks of earlier Stories, which stay uncommitted. Git prints a path with non-ASCII characters quoted and escaped; compare the path it stands for | `git diff --name-only HEAD`, which omits untracked new files, or `git status` limited to some folders, which omits changes outside them |
| Small change scope | State the parts that must not change or the parts that must change | An upper limit on changed lines that the spec does not support |
| Field or key added or removed | While writing the plan, search the tests for the existing key names, and add updating every test that compares the whole key list to the Tasks of the same Story. When no such test exists, state that in the Story | Listing only the new tests |

- **Path check**: a wrong path also gives an empty result. When a criterion checks that a phrase is absent from an existing file, also state that `git diff --numstat HEAD -- <path>` prints one line for the same path. A new file does not need this check, because `grep` exits with 2 when the file does not exist.
- **Limit of `-G`**: it also prints a line when a line containing the phrase is deleted or moved. For a Story with such a change, state that the added lines of `git diff -U0 HEAD -- <path>` are read to judge.
- **Regular expression characters in the phrase**: `-G` reads the phrase as an extended regular expression, so an unescaped `foo(bar)` or `a+b` misses the added phrase and the check passes wrongly. `grep` reads it as a basic regular expression, so an unescaped `[ ]` misses the phrase in the same way. In both commands, wrap each special character in brackets, for example `foo[(]bar[)]`, `a[+]b`, and `[[] []]` for `[ ]`. Wrap a `-` at the start of the phrase too, for example `[-]-quiet`, because `grep` reads it as an option and can miss the phrase.
- **Phrases that cannot go in a command**: do not put a phrase in a command when it contains a token from the Bash policy, `^` or `\` (brackets do not escape them reliably), or `'` (it ends the quoting of the phrase). State that the output of `git diff -U0 HEAD -- <path>` (for a new file, the file content) is read to judge.
- **Whole-file search**: it is the right check when the goal is to remove every occurrence of a phrase from the repository.
- **Other purposes**: write a check whose purpose is not in the table in any verifiable form.

## Prompt Task Eval Schema

Completion Criteria format for `prompt` type Stories. A contract shared by planner, plan-review, and prompt-engineer.

### Strategy Selection

| Strategy | When to Apply | Required Fields |
|---|---|---|
| `direct` | Exact text or structure match | Input, Expected |
| `rubric` | Subjective quality (tone, conciseness, adherence) | Input, Criteria, Rubric, Pass |
| `judge` | Complex reasoning or correctness (separate Claude-as-judge evaluation) | Input, Expected, Pass, Judge Criteria |

> When no strategy tag (`[direct]`, `[rubric]`, `[judge]`) is present, interpret the Eval Case as `direct`.
> Recommended: a 1-5 integer scale for Rubric. Indent continuation fields of a multi-line Eval Case with 4 spaces.

### Eval Case Format Examples

**`direct` strategy** (default — the strategy tag may be omitted):
```markdown
- [ ] Eval 1: Input: "<scenario>" → Expected: "<expected output text or pattern>"
```

**`rubric` strategy:**
```markdown
- [ ] Eval 2 [rubric]: Input: "<scenario>"
    Criteria: "<evaluation criteria>"
    Rubric: "1=<description of a poor result>, 5=<description of a good result>"
    Pass: score >= N
```

**`judge` strategy:**
```markdown
- [ ] Eval 3 [judge]: Input: "<scenario>"
    Expected: "<expected behavior description (comparison baseline)>"
    Judge Criteria: "<items the judge evaluates (e.g. instruction adherence, factual accuracy)>"
    Pass: judge verdict == ACCEPT
```

### Acceptance Calculation Rules

```markdown
- [ ] Acceptance: N/M eval 통과
```

- The Acceptance line is **required** in every `prompt` Story. Write it even when N=M.
- M = total number of Eval Cases; N = number required to pass (default N = M)
- When N ≠ M, state it explicitly (e.g. `Acceptance: 2/3 eval 통과`)
- An Eval counts as passed when its Pass condition is met

### Full `prompt` Type Example

```markdown
### [ ] Story N: <improve prompt file>
- **Type**: prompt
- **Goal**: ...
- **Tasks**:
  - [ ] TN.1 — <imperative subject>
- **Completion Criteria**:
  - [ ] Eval 1: Input: "..." → Expected: "..."
  - [ ] Eval 2 [rubric]: Input: "..."
      Criteria: "..."
      Rubric: "1=..., 5=..."
      Pass: score >= 4
  - [ ] Acceptance: 2/2 eval 통과   ← required (write it even when N=M)
- **Commit**: `feat(agent): ...`
```

## Completion Marker

When a Story is complete, its checkbox is updated:
```
### [ ] Story N  →  ### [x] Story N
```

In the same edit, `/flow-impl` adds a Done line to the Story block that records the Story's commit:

```
- **Done**: <full sha>
```

- `<full sha>` is the full commit SHA of the Story commit (`git rev-parse HEAD` output). When the user skips the commit for the Story, the line is `- **Done**: skipped`.
- **Position**: the line directly above the `- **Commit**:` line. When the Story block has no `**Commit**` field (plans written before that contract), the line goes directly after the last line of the Story block, before the next `### ` or `## ` heading (or at the end of the file when no heading follows).
- **Compatibility**: a `[x]` Story with no `**Done**` line (plans written before this rule) counts as complete.
- `plan-review` does not check the `**Done**` line.

**Progress-mark commit rule**: the plan is a tracked file, but the completion Edit (header `[x]`, Done line, checkboxes) happens after the Story's commit step (or after it was skipped), so it cannot be part of that commit. The Edit stays in the working tree, and the next Story commit stages every changed path under the tracked topic folder and carries it. The last Story's marks are never committed: the commit that deletes the tracked topic folder removes the plan together with them (`git rm -f`), so the plan read from the commit before the deletion shows the last Story unmarked. `story-check` excludes the tracked topic folder from its change judgment (baseline, report comparison, `finalFiles`) and `postcommit` allows its paths in the Story commit, so these leftover marks never count as Story changes.

## Commit Section

Each Story includes a `**Commit**` field describing the commit to create when the Story is complete.

**Format:**
```
- **Commit**: `<type>(<scope>): <subject>`
```

Optional multi-line body (indented under the backtick line):
```
- **Commit**: `feat(command): add /flow-docs command`
  ```
  Separates reference doc generation from /flow-done.
  Entry gate: review:in-progress. Completion: docs:generated.
  ```
```

**Validation** (performed by `plan-review`, warning level only — not blocking):
- `type` must be one of: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`
- `scope` should match an entry in `.harness/commit-scopes.md` (free-form also accepted)
- `subject` must be 72 characters or fewer
- Scope parser regex: `^\|\s*([a-z0-9_-]+)\s*\|` (first column of the Markdown table, excluding `scope` header and separator rows)

**Missing field**: `plan-review` skips Commit validation when the field is absent — it is treated as a warning, not a failure.

## Key Constraints

- Each Story must be independently executable and committable
- Completion Criteria must be verifiable (runnable command, observable output, or checkable file)
- Story ordering must respect dependency relationships
- Stories must not implement anything outside the spec scope
- `**Commit**` field is expected (not enforced); `plan-review` validates it at warning level only
- Each Story must change at least one file that git tracks (see "Tracked Change per Story")
- A Completion Criterion whose purpose is in the "Standard Checks" table must use its standard form
