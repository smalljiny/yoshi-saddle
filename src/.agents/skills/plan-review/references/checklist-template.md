# Plan Review Checklist Template

Item names come from `.harness/contracts/plan-review.md`. Write each report line with the item name from that contract; this file defines only the item number and its evaluation criteria.

Use all 8 items. Evaluate the implementation plan against the corresponding spec.

Final decision rules:
- All PASS → **READY**
- Any FAIL → **NOT READY**
- All PASS but some NOTE observations → **READY WITH NOTE**

---

- [ ] Check 1
  Evidence: (verify every goal stated in the spec's Goals section is addressed by at least one Story.
  Check: for each spec goal, identify the Story(s) that implement it.
  Any spec goal with no corresponding Story → FAIL.
  Partial coverage with clear gaps → FAIL.
  Contradiction: any Story that contradicts what the spec states in its `## 3.` section or its Decisions table → FAIL, even when every goal is covered. Quote the contradicted spec sentence and name the Story number together in the evidence.
  A detail the plan decides where the spec states nothing is not a contradiction. When such a detail is worth reporting → NOTE.)

- [ ] Check 2
  Evidence: (verify the implementation plan does not include Stories that implement items
  listed in the spec's Non-goals section.
  Any Story implementing a spec Non-goal → FAIL.
  Stories that appear to approach a Non-goal boundary → NOTE.)

- [ ] Check 3
  Evidence: (verify each Story can be executed and committed independently.
  Check: does completing Story N require partially-complete state from Story M where M > N?
  Hidden shared state, build-breaking intermediate steps → FAIL.
  Documented sequential dependencies with clear rationale → acceptable.)

- [ ] Check 4
  Evidence: (verify every Story's Completion Criteria are objectively verifiable.
  Accepted forms: runnable command, observable file output, test pass/fail, explicit assertion.
  Vague criteria like "works correctly" or "looks good" → FAIL.
  Missing Completion Criteria section in any Story → FAIL.

  Shell command glob quoting (warning level, fold-in here):
  - A Completion Criteria or Task command that passes an unquoted glob to a tool (`--include=*.ts`, `--exclude=*.md`, `-name *.js`, `-g *.ts`) → warn. Under zsh it aborts with `no matches found` and the check passes silently.
  - A command that expects zero matches without stating the expected exit code → warn.

  Task line first-line subject validation (warning level, fold-in here):
  - Each Task line `- [ ] T<storyN>.<taskM> — <subject>` must have a non-empty subject → warn if missing.
  - Subject must be 80 characters or fewer → warn if exceeded.
  - Subject must be a single-line imperative phrase (TaskCreate-compatible) → warn if it wraps or contains markup.

  Preserve/verify obligations in Tasks ↔ Completion Criteria, mapped 1:1: for each Tasks item of the form `preserve X`, `do not break Y`, or `verify Z`, check that the same Story's Completion Criteria has a matching item. 1 missing item → NOTE; 2 or more → FAIL.)

- [ ] Check 5
  Evidence: (verify each Story's Type matches the file-path decision table below.
  Use decidable rules (file path, type enum match) only — do not use subjective judgments such as "behavioral change" as evaluation criteria.
  Executable code under `scripts/`: do not use the table below. Use "Executable Code Under `scripts/`" in the Story Type Definitions section of `.harness/contracts/implementation-plan.md`.
  CI workflows and build/deploy tooling outside `scripts/` are `infra`, whatever the extension.

| Type | Trigger (file path / extension) |
|------|---------------------------------|
| `tdd` | `.ts`/`.js`/`.py` source under test scope; Tasks include test authoring |
| `config` | `.md`/`.yml`/`.json`/`.toml` settings, prompts, rules, contracts |
| `infra` | CI workflows, build/deploy tooling, executable Bash/Node CLI |
| `refactor` | `.ts`/`.js`/`.py` restructuring with existing test coverage |
| `prompt` | Only when the Story explicitly has an Eval Case. A `.md` change without an Eval Case is `config`. |

  A Story Type value outside the enum `tdd|config|infra|refactor|prompt` (including Commit types such as `docs`, `feat`, `chore`) → FAIL.
  Mismatch between the stated type and its criteria (the table above, or the contract for executable code under `scripts/`) → FAIL.

  For `prompt` type Stories — additional validation ("Prompt Task Eval Schema" in `.harness/contracts/implementation-plan.md`):
  - Eval Case count < 2 → NOTE
  - Any Eval Case missing Input field → FAIL
  - `direct` Eval Case missing Expected field → FAIL
  - `rubric` Eval Case missing Criteria, Rubric, or Pass field → FAIL
  - `judge` Eval Case missing Expected, Judge Criteria, or Pass field → FAIL
  - Missing `Acceptance: N/M eval 통과` line → FAIL
  - N > M or N < 1 in Acceptance → FAIL)

- [ ] Check 6
  Evidence: (verify each Story fits within a single commit unit.
  Too large: Story spans multiple independent concerns that could be separate Stories → NOTE or FAIL.
  Too small: trivially simple steps bundled as a Story → NOTE.
  Size concerns that would make review or rollback impractical → FAIL.)

- [ ] Check 7
  Evidence: (verify the stated story execution order respects all dependency relationships.
  Check: does any Story depend on an artifact produced by a later Story?
  Does the plan's dependency annotation match the actual order?
  Out-of-order dependency → FAIL.
  Implicit dependency not documented in the plan → NOTE.)

- [ ] Check 8
  Evidence: (verify no Story implements functionality beyond the spec's stated scope.
  Check: for each Story, confirm it maps to a spec requirement.
  Stories without a corresponding spec requirement → FAIL.
  Convenience additions or "while we're at it" work → FAIL.)
