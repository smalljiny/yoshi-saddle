---
version: 6
name: wf-compact
description: Use when approaching context limits or between workflow phases. Defines safe compaction points so /compact runs at logical boundaries, not arbitrary mid-task interruptions.
origin: harness
category: session-management
---

## When to Activate

- Session is running long and approaching context limits
- Transitioning between major workflow phases (`/flow-plan` → `/flow-impl`)
- After completing a Story, before starting the next
- When responses feel slower or less coherent (context pressure)
- After a failed approach — clear the dead-end reasoning before retrying

## Why Strategic Compaction

Auto-compaction triggers at arbitrary points — often mid-task:

```
BAD:  /flow-impl Story 1 → [auto-compact mid-edit] → loses variable names, file paths
GOOD: /flow-impl Story 1 → commit → [/compact] → /flow-impl Story 2
```

Strategic compaction at logical boundaries preserves context through phases.

## Compaction Decision Table

| Phase Transition | Compact? | Reason |
|-----------------|----------|--------|
| `/flow-spec` → `/flow-plan` | Yes | Spec is saved to file; the brainstorming context is bulky |
| `/flow-plan` → `/flow-impl` | Yes | Plan is saved to file; free up context for code |
| Story N → Story N+1 | Yes | Each Story is a clean boundary |
| `/flow-impl` → `/flow-review` | Maybe | Keep if review needs recent code context |
| `/flow-review` → `/flow-verify` | Yes | Review findings saved; clear before running gates |
| Mid-implementation | **No** | Losing variable names, file paths, partial state is costly |
| After a failed approach | Yes | Clear dead-end reasoning before retrying |

## What Survives Compaction

| Persists ✅ | Lost ❌ |
|------------|--------|
| CLAUDE.md instructions | Intermediate reasoning |
| Task list (`TaskCreate`/`TaskUpdate`) | Previously read file contents |
| Memory files (this project's auto-memory directory) | Tool call history |
| Git state (commits, branches) | Verbally stated preferences |
| Files on disk (`spec.md`, `implementation-plan.md`) | Multi-step conversation context |

**Before compacting**: save important context to `docs/_local/topics/<topic>/` or memory.

## Compacting with Intent

Add a focus message to guide the next phase:

```
/compact Focus on implementing Story 2: add JWT validation middleware
/compact Plan is approved. Next: implement T1 - database schema migration
```

## Best Practices

1. **Compact after planning** — Once `implementation-plan.md` is written, compact to start fresh
2. **Compact after debugging** — Clear error-resolution context before continuing
3. **Don't compact mid-implementation** — Preserve context for related changes
4. **Write before compacting** — Save important context to files first

## Token Optimization Tips

- Keep CLAUDE.md lean — it's loaded every session
- Skills load on demand; don't pre-load all of them
- Avoid reading large files repeatedly — read once, reference by name
- Duplicate rules between `~/.claude/rules/` and `.claude/rules/` waste tokens
