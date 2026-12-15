# Contract: Spec Review Report

- **Producer**: a review engine (Codex or Antigravity) running the `spec-review` skill (`.agents/skills/spec-review/SKILL.md`), or the Claude `doc-reviewer` agent (`.claude/agents/doc-reviewer.md`, report body only). In caller-record mode (the prompt names a report path and states that the caller records the state) the skill writes only the report to that path, and the review adapter validates it, publishes it, and records the state. In manual mode the skill writes the report and records the state itself.
- **Consumers**: Claude `/flow-spec` (reads Decision to confirm spec; classifies each Required Fix by its position `<k>` into the decision record; counts NOT READY reports for early warning from the header `- Decision:` field), Claude `/flow-plan` (gate check)

## File Naming

```
docs/_local/topics/<topic>/spec-review-<YYMMDDHHmmss>.md
```

The review directory is the topic's local folder (dev-context `localDir`, `docs/_local/topics/<topic>/`). It is gitignored; the spec itself lives in the tracked topic folder `docs/topics/<topic>/`.

The latest review file is determined by descending filename sort (most recent timestamp first).

Timestamp rule (both modes): the timestamp is the later of the current local time and the latest reserved timestamp + 1 second. Reserved names are every `spec-review-*` and `plan-review-*` file in the review directory (`.md`, `.md.pending`, `.md.rejected*`), plus the topic's `reviewBaseline`, `specReview`, and `planReview` values. In caller-record mode the caller fixes the name before the run and the skill writes to `<final name>.pending`; the adapter renames it to the final name when it publishes.

## Required Format

The review report written to disk must use this exact structure:

```markdown
# Spec Review Result

- Spec: <spec-path>
- Decision: READY | READY WITH NOTE | NOT READY

## Checklist
- [PASS|FAIL|NOTE] 1. Clarity of Intent - <evidence>
- [PASS|FAIL|NOTE] 2. Non-goals Defined - <evidence>
- [PASS|FAIL|NOTE] 3. Architecture Sufficient for Planning - <evidence>
- [PASS|FAIL|NOTE] 4. Decision Rationale Documented - <evidence>
- [PASS|FAIL|NOTE] 5. Open Questions Documented - <evidence>
- [PASS|FAIL|NOTE] 6. Internal Consistency - <evidence>
- [PASS|FAIL|NOTE] 7. Implementation Readiness - <evidence>
- [PASS|FAIL|NOTE] 8. Scope Appropriate - <evidence>

## Notes
- <non-blocking observations; may appear with any Decision>

## Required Fixes
- [B<n>] <fix>
```

### Optional Field: Engine

```markdown
- Engine: codex | antigravity | claude
```

A published report produced by the review adapter has this line directly after `- Decision:`. The adapter inserts it at publish time; the reviewer does not write it. Decision consumers do not read it. Reports written in manual mode have no `- Engine:` line.

## Decision Rules

| Condition | Decision |
|-----------|----------|
| All 8 checks PASS | **READY** |
| All PASS or NOTE, no FAIL | **READY WITH NOTE** |
| Any check FAIL | **NOT READY** |

Use `[NOTE]` for non-blocking observations.

## Blocking Criteria

A check is FAIL only when a finding meets one of these closed criteria:

| Code | Criterion |
|---|---|
| B1 | Two passages instruct different behavior or different output for the same situation |
| B2 | The implementer has to make a decision the spec does not contain in order to implement it or break it into tasks, and that decision is not in Open Questions either |
| B3 | The spec relies on a file, API, or external system that does not exist, and it is not listed as a prerequisite either |
| B4 | A required section or required content is missing, empty, duplicated, or unusable for judgment |
| B5 | The spec bundles several independently deployable units in a way that blocks planning |

A finding that meets none of B1–B5 is NOTE, not FAIL, and goes to Notes.

## Required Fixes Item Format

- New finding: `- [B<n>] <fix>`
- Re-raised finding (a rejected decision whose Anchor line no longer exists in the spec): `- [B<n>] (reopens R<k>-<m>) <fix>`

Include Required Fixes items only when Decision is NOT READY. Each Required Fixes item is one line starting with `- `. Every FAIL check has at least one Required Fixes item whose B code is mapped to that check's FAIL condition (the check-to-code mapping is defined in the spec-review skill checklist, `.agents/skills/spec-review/references/checklist-template.md`). In `R<k>-<m>`, `<k>` is the Round number and `<m>` the Required Fixes position — the same ID written as `R<n>-<k>` in `spec-decisions.md` (see `.harness/contracts/spec-decisions.md`).

## State Transition Responsibility

| Mode | Who records | State Transition | Field Update |
|------|-------------|------------------|--------------|
| Manual (no caller-record instruction) | spec-review skill, after writing the report | none (Claude `/flow-spec` handles `spec:confirmed` and the `spec:drafting` rollback) | `dev-context.js set-field --topic=<name> --field=specReview --value=<report-path>` |
| Caller-record (automatic review) | review adapter, at publish after validation | none (Claude `/flow-spec` handles `spec:confirmed` and the `spec:drafting` rollback) | `set-field --field=specReview --value=<final-path>`; the skill writes no state |
