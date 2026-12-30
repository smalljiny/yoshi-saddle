---
version: 6
---
# Agent Coordination Rules

## Available Agents

Located in `.claude/agents/`:

| Agent | Role | When to Activate |
|-------|------|-----------------|
| planner | Implementation planning | Complex feature requests, refactoring |
| tdd-specialist | Test-driven development | New features, bug fixes |
| code-reviewer | Code quality review | Immediately after writing code |
| security-reviewer | Security vulnerability analysis | Before commits, sensitive code changes |
| architect | System design | Architecture decisions, design reviews |
| build-error-resolver | Build error resolution | Build/type errors |
| doc-updater | Documentation sync | After implementation is complete |
| refactor-cleaner | Dead code cleanup | Code maintenance |
| doc-reviewer | Read-only spec/plan review (returns the report body only) | Delegated by the review adapter when the review engine is `claude` or the user picks Claude for one round |

## Agent Selection

Run **code-reviewer** immediately after writing or modifying code, without a user request.

When you delegate under the rules in the next section, pick the agent by task:

- Complex feature requests → **planner**
- New features or bug fixes → **tdd-specialist**
- Architecture decisions → **architect**
- Build/type errors → **build-error-resolver**

## Delegating to Subagents

A delegation that a skill step names (for example in `/flow-plan`, `/flow-impl`, `/flow-review`) runs as that step says. The rules below cover every other case.

Subagents multiply cost and time: each one re-establishes context, re-explores, and reports back, and you then re-read its report. Delegate rarely and only when the payoff clearly exceeds that overhead.

- Use subagents for large tasks that are genuinely independent and parallelizable, such as wide multi-file investigations.
- Do not use subagents for work you could finish yourself in a handful of tool calls: a few file reads, a handful of edits, a simple search.
- Do not use multiple subagents on a single small task. If one subagent can complete the task, use one.
- Brief the subagent precisely the first time. Do not redo its work or re-derive its findings once it reports back.
- If you launch multiple agents for independent work, send them in a single message with multiple tool uses so they run concurrently.

## Language Line on Delegation

Every caller that delegates to an agent in `.claude/agents/` — a skill, a command, a Codex skill, or the main session acting on a user request — passes the language decision in the delegation prompt. Agents never run `lang.js` themselves.

**Caller (immediately before each delegation)**:

1. Run all three resolves:
   ```bash
   node .harness/scripts/lang.js resolve --kind=conversation
   node .harness/scripts/lang.js resolve --kind=docs
   node .harness/scripts/lang.js resolve --kind=commit
   ```
   Delegations issued in the same step (for example, parallel reviewers) share one set of resolves.
2. Judge each dimension separately: if a resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en` for that dimension only.
3. Put this as the first line of the delegation prompt:
   ```text
   Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>
   ```
   Content that another skill adds to the prompt (for example, dependency-analysis findings for the planner) goes after this line.

**Agent (at the start of its task)**:

- `conversation` → language of the agent's catalog messages (`.harness/i18n/<lang>/agents/<agent>.md`; see `component-boundaries.md` > Message Catalogs).
- `docs` → language of document bodies the agent writes (structure follows the contract).
- `commit` → language of commit messages the agent proposes.
- If the prompt has no `Language:` line, use `en` for all three dimensions. If a dimension's value is not exactly `ko` or `en`, use `en` for that dimension. Do not infer the language from CLAUDE.md, AGENTS.md, or settings files.

## Tool Usage Discipline

### Read-before-Edit

The Edit tool requires the target file to have been Read earlier in this conversation. Read each file once before its first Edit. Read it again only when something other than your own Edit or Write may have changed it.

### Parallel Edit Pattern

When editing multiple files in the same step:

```
# GOOD: Read all files first, then Edit in a separate block
Step 1 — Read block:  Read(file-a), Read(file-b), Read(file-c)  [parallel]
Step 2 — Edit block:  Edit(file-a), Edit(file-b), Edit(file-c)  [parallel]

# BAD: Read and Edit mixed in one block
Read(file-a) + Edit(file-a) in the same tool-call block
→ Edit may execute before its Read result is available
```

### Bash Edits

When delegating file edits to Bash (e.g., `sed`, `awk`), the Read-before-Edit rule does not
apply technically, but read the file first anyway to verify the content before modifying it.

### Stated Invocation Form

커맨드·스킬·문서의 명세에 적힌 CLI 호출 형태(`<cmd> <subcmd> --flag=val`)는 명세대로 사용한다. 인자를 생략해 dump나 도움말 동작을 추측하지 않는다.

근거:
- 하네스 CLI는 의도적으로 인자 단위 조회만 허용한다. 예: `dev-context.js read`는 `--field`가 필수이고, 인자 없는 호출은 사용법을 stderr로 출력하며 비제로 종료한다.
- 명세에 적힌 호출은 설계 의도를 반영한 계약이다. 자체 단축은 계약을 깨고, 후속 호출자(다음 LLM 또는 사용자)에게 잘못된 휴리스틱을 학습시킨다.

호출 형태가 불확실하면 명세 본문을 다시 읽는다. `--help`를 문서로 명시한 CLI에 한해 인자 없는 호출을 사용한다.
