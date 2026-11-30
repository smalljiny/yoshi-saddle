# Contract: Spec Review Report

- **Producer**: Codex `spec-review` skill (`.agents/skills/spec-review/SKILL.md`)
- **Consumers**: Claude `/flow-spec` (reads Decision to confirm spec; classifies each Required Fix by its position `<k>` into the decision record; counts NOT READY reports for early warning from the header `- Decision:` field), Claude `/flow-plan` (gate check)

## File Naming

```
docs/_local/backlog/<topic>/spec-review-<YYMMDDHHmmss>.md
docs/_local/active/<topic>/spec-review-<YYMMDDHHmmss>.md
```

The latest review file is determined by descending filename sort (most recent timestamp first).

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

After writing the report, the Codex spec-review skill must update dev-context.json:

- `READY` / `READY WITH NOTE` → no state transition (Claude `/flow-spec` handles `spec:confirmed`)
- `NOT READY` → no state transition (Claude `/flow-spec` handles `spec:drafting` rollback)
- Always: `dev-context.js set-field --topic=<name> --field=specReview --value=<report-path>`
