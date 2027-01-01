# Contract: Plan Review Report

- **Producer**: a review engine (Codex or Antigravity) running the `plan-review` skill (`.agents/skills/plan-review/SKILL.md`), or the Claude `doc-reviewer` agent (`.claude/agents/doc-reviewer.md`, report body only). In caller-record mode (the prompt names a report path and states that the caller records the state) the skill writes only the report to that path, and the review adapter validates it, publishes it, and records the state. In manual mode the skill writes the report and records the state itself.
- **Consumer**: Claude `/flow-impl` (gate check — requires `plan:confirmed` state)

## File Naming

```
docs/_local/topics/<topic>/plan-review-<YYMMDDHHmmss>.md
```

The review directory is the topic's local folder (dev-context `localDir`, `docs/_local/topics/<topic>/`). It is gitignored; the plan itself lives in the tracked topic folder `docs/topics/<topic>/`.

The latest review file is determined by descending filename sort (most recent timestamp first).

Timestamp rule (both modes): the timestamp is the later of the current local time and the latest reserved timestamp + 1 second. Reserved names are every `spec-review-*` and `plan-review-*` file in the review directory (`.md`, `.md.pending`, `.md.rejected*`), plus the topic's `reviewBaseline`, `specReview`, and `planReview` values. In caller-record mode the caller fixes the name before the run and the skill writes to `<final name>.pending`; the adapter renames it to the final name when it publishes.

## Path Resolution Contract

The plan-review skill must resolve two paths before reviewing:

### Plan path (required)
1. Explicit path provided by user
2. `node .harness/scripts/dev-context.js read --topic=<current_topic> --field=plan`
3. Ask user if neither is available

### Target topic (required)

The skill decides the target topic `<topic>` once at the start. The spec path, the report folder, the reserved names, `planReview`, and the state transition all use it.

| Mode | Plan path | `<topic>` |
|---|---|---|
| Manual | Not given | `current_topic` |
| Manual | Given | The name of the folder that contains the plan. The `plan` registered for that topic must equal the given path |
| Caller-record | Given or not | `current_topic`. A given path that differs from its registered `plan` stops the review |

- Manual mode compares paths relative to the repository root and ignores a leading `./`. The `- Plan:` line of the report uses that relative path.
- When the topic is not registered or the paths differ, the skill reports the reason and stops. It asks no question and writes no report and no state. When the state file cannot be read, it shows that error and stops the same way.
- Manual mode reviews a plan only while the target topic is in `plan:reviewing`, whether or not a path was given. The skill checks the state twice: at the start, before reading the plan and the spec, and again immediately before writing the report. In any other state, or when the state cannot be read, it reports the reason and stops. It asks no question and writes no report, no `planReview`, and no state.
- Caller-record mode does not check the state. The review adapter does.

### Spec path (required — read separately from plan)
Always read via:
```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=spec
```

## Required Format

```markdown
# Plan Review Result

- Plan: <plan-path>
- Spec: <spec-path>
- Decision: READY | READY WITH NOTE | NOT READY

## Checklist
- [PASS|FAIL|NOTE] 1. Goal Coverage - <evidence>
- [PASS|FAIL|NOTE] 2. Non-goals Respected - <evidence>
- [PASS|FAIL|NOTE] 3. Story Independence - <evidence>
- [PASS|FAIL|NOTE] 4. Completion Criteria Verifiable - <evidence>
- [PASS|FAIL|NOTE] 5. Story Type Accuracy - <evidence>
- [PASS|FAIL|NOTE] 6. Story Size Appropriate - <evidence>
- [PASS|FAIL|NOTE] 7. Implementation Order Valid - <evidence>
- [PASS|FAIL|NOTE] 8. No Scope Creep - <evidence>

## Notes
- <non-blocking observations; may appear with any Decision>

## Required Fixes
- <only include when Decision is NOT READY>
```

### Optional Field: Engine

```markdown
- Engine: codex | antigravity | claude
```

A published report produced by the review adapter has this line directly after `- Decision:`. The adapter inserts it at publish time; the reviewer does not write it. Decision consumers do not read it. Reports written in manual mode have no `- Engine:` line.

## Checklist Definitions

| # | Item | Evaluation Criteria |
|---|------|---------------------|
| 1 | Goal Coverage | Every goal in the spec is addressed by at least one Story, and no Story contradicts the spec's `## 3.` section or Decisions (contradiction → FAIL, with the spec sentence and the Story number in the evidence). A detail the spec does not state is not a contradiction; report it as NOTE when worth reporting |
| 2 | Non-goals Respected | The plan does not implement items the spec marks out of scope |
| 3 | Story Independence | Each Story can be executed independently, and every Story satisfies "Tracked Change per Story" in `.harness/contracts/implementation-plan.md` |
| 4 | Completion Criteria Verifiable | Completion Criteria are verifiable conditions, and a check whose purpose is in the "Standard Checks" table of `.harness/contracts/implementation-plan.md` follows that section |
| 5 | Story Type Accuracy | Each Story's Type matches its Tasks |
| 6 | Story Size Appropriate | Each Story fits a single commit unit |
| 7 | Implementation Order Valid | Story execution order is consistent with dependencies |
| 8 | No Scope Creep | The plan adds no features beyond the spec's scope |

## Decision Rules

| Condition | Decision |
|-----------|----------|
| All 8 checks PASS | **READY** |
| All PASS or NOTE, no FAIL | **READY WITH NOTE** |
| Any check FAIL | **NOT READY** |

## State Transition Responsibility

| Mode | Decision | Who records | State Transition | Field Update |
|------|----------|-------------|-----------------|--------------|
| Manual (no caller-record instruction) | READY / READY WITH NOTE | plan-review skill, after writing the report | `update-state --topic=<topic> --phase=plan --status=confirmed` | `set-field --topic=<topic> --field=planReview --value=<path>` |
| Manual (no caller-record instruction) | NOT READY | plan-review skill, after writing the report | `update-state --topic=<topic> --phase=plan --status=ready` | `set-field --topic=<topic> --field=planReview --value=<path>` |
| Caller-record (automatic review) | READY / READY WITH NOTE | review adapter, at publish after validation (the skill writes no state) | `update-state --topic=<topic> --phase=plan --status=confirmed` | `set-field --topic=<topic> --field=planReview --value=<final-path>` |
| Caller-record (automatic review) | NOT READY | review adapter, at publish after validation (the skill writes no state) | `update-state --topic=<topic> --phase=plan --status=ready` | `set-field --topic=<topic> --field=planReview --value=<final-path>` |

The two manual rows apply only when the state check immediately before writing the report finds `plan:reviewing`. Otherwise the skill shows the decision and the current state, and records nothing.
