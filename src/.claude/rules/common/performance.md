---
version: 6
---

# Performance Optimization

## Model Selection Strategy

Choose the model by task complexity, not habit. Default to the cheapest model that can handle the task.

| Model | Characteristic | When to Use |
|-------|---------------|-------------|
| **Haiku** | Fastest and cheapest | Frequent lightweight tasks, simple code generation, worker agents in parallel execution |
| **Sonnet** | Balanced cost and capability | Main development, multi-agent orchestration, complex coding tasks |
| **Opus** | Deepest reasoning | Architectural decisions, ambiguous requirements, research and analysis |

### Harness Agent Model Rationale

| Agent | Model | Reason |
|-------|-------|--------|
| planner | opus | Ambiguous requirements need deep reasoning to avoid wrong plans |
| tdd-specialist | opus | Test design decisions have cascading impact; wrong tests waste time |
| code-reviewer | opus | Reviewing requires understanding intent, not just syntax |
| architect | opus | Architectural decisions are hard to reverse |
| security-reviewer | sonnet | Pattern matching against known vulnerabilities; Sonnet is sufficient |
| build-error-resolver | sonnet | Error diagnosis is structured; Sonnet handles it well |
| doc-updater | sonnet | Documentation writing does not require deep reasoning |
| refactor-cleaner | sonnet | Mechanical cleanup; Sonnet is sufficient |
| harness-optimizer | sonnet | File-existence checks and configuration proposals |
| doc-reviewer | opus | Judging a spec or plan against the review checklist needs the same depth as code review |

## Context Window Management

Avoid these tasks when context is above ~80% (last 20% of window):

- Large-scale refactoring across many files
- Feature implementation spanning multiple files
- Debugging complex multi-component interactions

Prefer these tasks when context is high:
- Single-file edits
- Independent utility creation
- Documentation updates
- Simple bug fixes

When approaching the limit mid-task, run `/compact` at a clean boundary
(e.g., after completing a Task, before starting the next one).
See `.claude/skills/wf-compact/SKILL.md` for safe compaction points.

## Thinking Depth

Current Opus and Sonnet models decide how much to think on each task. Control the depth with the session's effort level or the `effort` frontmatter field of an agent or skill, not with a thinking token budget or wording in the prompt.

## Build Troubleshooting

Fix incrementally and verify after each change. Invoke the **build-error-resolver** agent when a skill step calls for it or the errors span many files.
