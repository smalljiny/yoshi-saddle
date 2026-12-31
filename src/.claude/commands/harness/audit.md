---
version: 7
description: Run a deterministic harness health audit and return a prioritized scorecard.
category: harness-management
---

# /harness:audit

Scores the harness across 7 categories and lists the top actions to improve it.

## Usage

```
/harness:audit [scope] [--format text|json]
```

- `scope`: `repo` (default) · `hooks` · `skills` · `commands` · `agents`
- `--format`: `text` (default) · `json` for automation

## Execution

Always run the script directly — do not invent scores manually:

```bash
node .claude/scripts/harness-audit.js [scope] [--format text|json]
```

## Categories (0–10 each, 76 pts total)

| # | Category | What it checks |
|---|----------|---------------|
| 1 | Tool Coverage | agents, skills, hook scripts, settings.json hooks, no `${CLAUDE_TOOL_*}` hook arguments, referenced hook scripts exist |
| 2 | Context Efficiency | CLAUDE.md, performance rules, wf-compact |
| 3 | Quality Gates | verify/review/checkpoint skills, testing rules |
| 4 | Memory Persistence | session-start hook, session-logger, sessions/ dir |
| 5 | Eval Coverage | wf-tdd skill, wf-verification skill, /learn |
| 6 | Security Guardrails | security-reviewer agent, security rules, hook guards |
| 7 | Cost Efficiency | performance rules, async session-logger hook, hook timeouts within 1–600 s, wf-compact |

## Output

Return:
1. Overall score and percentage
2. Per-category scores
3. Failing checks with file paths
4. Top 3 actions (highest points first)

## After the audit

Before the first user-facing message of this section, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.harness/i18n/<lang>/commands/harness/audit.md` for the chosen language and `.harness/i18n/en/commands/harness/audit.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

If the score is below 80%:
- Invoke the **harness-optimizer** agent with `Mode: propose` on the line after the Language line. Immediately before each delegation, run `node .harness/scripts/lang.js resolve --kind=conversation`, `--kind=docs`, and `--kind=commit`; for each dimension, if the resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en`. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt.
- The full proposal, including its change text, is the content, and the question is `AskUserQuestion` with {{ask:APPLY_FIX|APPLY|STOP}}. Load `.claude/skills/wf-show-then-ask/SKILL.md` and follow its process. `{file}` is the proposed file and `{reason}` the one-line reason from the proposal. Answer-required IDs: `APPLY_FIX_Q`, `APPLY_FIX_HEADER`, `APPLY_FIX_APPLY_LABEL`, `APPLY_FIX_APPLY_DESC`, `APPLY_FIX_STOP_LABEL`, `APPLY_FIX_STOP_DESC`. Check them before printing the proposal. When any is in neither catalog, print none of the proposal, print the diagnostics of the Failure Policy, and stop without delegating again.
- `APPLY`: invoke **harness-optimizer** again with `Mode: apply` and the approved proposal copied verbatim, including its change text, in the prompt. It applies the change, re-runs the audit, and reports the score change
- `STOP`: change nothing
- Other input: invoke it again with `Mode: propose` and the input, then show the new proposal and ask again the same way

## Example

```
Harness Audit (repo): 59/76  [78%]

  ✅ Tool Coverage          10/10
  ⚠️  Context Efficiency     5/10
  ✅ Quality Gates          8/10
  ...

Top Actions:
  1. [Cost Efficiency] Add .claude/rules/common/performance.md
  2. [Context Efficiency] Add .claude/skills/wf-compact/SKILL.md
  3. [Cost Efficiency] Mark session-logger hook as async
```
