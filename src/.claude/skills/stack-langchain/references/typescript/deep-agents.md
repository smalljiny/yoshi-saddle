# Deep Agents (TypeScript)

`createDeepAgent` is `createAgent` with file tools, subagents, and context summarizing already set up. Use it for long tasks. For a chat with a few tools, use `createAgent`.

```bash
npm install deepagents langchain @langchain/langgraph @langchain/core
```

```typescript
import { createDeepAgent } from "deepagents";

const agent = createDeepAgent({
  model: "anthropic:claude-sonnet-5-6",
  systemPrompt: "You write short research notes.",
  subagents: [
    {
      name: "fact-checker",
      description: "Checks the claims in a file",
      systemPrompt: "Check each claim and list the wrong ones.",
      tools: [], // your tools; the file tools are always added
    },
  ],
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "Write a note about otters to /note.md" }],
});
console.log(result.messages.at(-1)?.text, Object.keys(result.files ?? {}));
```

Built-in tools: `ls`, `read_file`, `write_file`, `edit_file`, `delete`, `glob`, `grep`, `task` (starts a subagent), and `execute` (shell commands, only with a backend that can run them). For a to-do list, add `todoListMiddleware()` from `langchain` to `middleware`.

## Where Files Live

Pass an instance as `backend`. The function form `(config) => new StateBackend(config)` is deprecated.

| Backend | Files are kept | Use for |
|---|---|---|
| `StateBackend` (default) | In the thread's state; lost after each run without a `checkpointer` and `thread_id` | Scratch files; works on a server |
| `StoreBackend` | In a store, across threads | Memory; set `namespace` per user |
| `FilesystemBackend` | On your disk | Local tools only; set `virtualMode: true` |
| `LocalShellBackend` | On your disk, and adds `execute` | Local development only |
| A sandbox | In an isolated machine, and adds `execute` | Running commands in production |
| `CompositeBackend` | Routed by path prefix | Mixing the above |

```typescript
import { CompositeBackend, createDeepAgent, StateBackend, StoreBackend } from "deepagents";
import { InMemoryStore } from "@langchain/langgraph";

const agent = createDeepAgent({
  model: "anthropic:claude-sonnet-5-6",
  systemPrompt: "Save lasting facts about the user to /memories/notes.md.",
  memory: ["/memories/notes.md"], // loaded into the prompt on every run
  store: new InMemoryStore(), // use a database store in production
  backend: new CompositeBackend(new StateBackend(), {
    "/memories/": new StoreBackend({
      namespace: ({ config }) => {
        const userId = config?.configurable?.userId;
        if (typeof userId !== "string") throw new Error("userId is missing");
        return ["users", userId];
      },
    }),
  }),
});
await agent.invoke(
  { messages: [{ role: "user", content: "Remember that I like tea" }] },
  { configurable: { userId: "user-1" } }, // set by your server after sign-in
);
```

- Tell the model the path, as `systemPrompt` does here. A file it writes anywhere else stays in the thread.
- The namespace function gets `state` and `config`, not `context`. Always set `namespace`: without it, all users share one. Do not wrap the ID in `String()`, which turns a missing ID into the shared name "undefined".
- Use an ID such as a UUID. An email address fails, because a namespace label cannot contain a period.

`virtualMode: true` keeps the file tools inside `rootDir`; the default does not. It never limits `execute`, which can reach the whole machine.

## Approve Commands and Writes

```typescript
import { createDeepAgent, LocalShellBackend } from "deepagents";
import { Command, MemorySaver } from "@langchain/langgraph";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const agent = createDeepAgent({
  model: "anthropic:claude-sonnet-5-6",
  backend: new LocalShellBackend({
    rootDir: mkdtempSync(join(tmpdir(), "agent-")),
    virtualMode: true,
    env: { PATH: "/usr/bin:/bin" }, // do not pass your secrets
  }),
  checkpointer: new MemorySaver(),
  interruptOn: {
    execute: { allowedDecisions: ["approve", "reject"] },
    write_file: { allowedDecisions: ["approve", "reject"] },
    edit_file: { allowedDecisions: ["approve", "reject"] },
    delete: { allowedDecisions: ["approve", "reject"] },
  },
});

const config = { configurable: { thread_id: "task-1" } };
const paused = await agent.invoke(
  { messages: [{ role: "user", content: "Execute ls in the shell" }] },
  config,
);
console.log(JSON.stringify(paused.__interrupt__?.[0]?.value));

// One decision per action. Ask a person before you approve.
const result = await agent.invoke(
  new Command({ resume: { decisions: [{ type: "reject", message: "Not now" }] } }),
  config,
);
console.log(result.messages.at(-1)?.text);
```

- Use the exact tool names above. A missing or misspelled name runs without approval. The shell tool is `execute`, not `bash` or `shell`.
- Set approval with `interruptOn`, not with `humanInTheLoopMiddleware` in `middleware`. Subagents, including the built-in general-purpose one, get your tools but not your `middleware`, so an approval or permission check placed there is skipped when the agent delegates with `task`. Put a permission check inside the tool.
- Subagents given as objects like the one above inherit `interruptOn` and `permissions`, and so does the built-in general-purpose subagent. A subagent that sets its own `interruptOn` or `permissions` replaces the parent's completely: repeat every rule it still needs. One passed as a compiled `runnable` inherits neither: set both inside it.
- Subagents that run in parallel can pause together. Answer every interrupt by its ID with the review loop in `human-in-the-loop.md`.

## Limit File Access

```typescript
import { createDeepAgent } from "deepagents";

const agent = createDeepAgent({
  model: "anthropic:claude-sonnet-5-6",
  permissions: [
    {
      operations: ["read", "write"],
      paths: ["/workspace/**/.env", "/workspace/**/.env.*"], // in every folder
      mode: "deny",
    },
    { operations: ["read", "write"], paths: ["/workspace", "/workspace/**"], mode: "allow" },
    { operations: ["read", "write"], paths: ["/**"], mode: "deny" },
  ],
});
await agent.invoke({ messages: [{ role: "user", content: "Read /workspace/a.md" }] });
```

- The first matching rule wins, and a path that matches no rule is allowed, so end with a deny rule.
- `mode` is only `"allow"` or `"deny"`. Any other value allows the call; use `interruptOn` for approval.
- The rules cover only the built-in file tools, not your own tools.
- Tell the agent to pass a path inside `/workspace` to `glob` and `grep`. Without a path they search from `/`, which is denied here.
- With `FilesystemBackend` on a disk that ignores case (the macOS default), a deny rule for `.env` stops `.ENV` only when a file named `.env` exists. It does not stop reading a file saved as `.Env`, or creating `.ENV` where there is no `.env`. Keep secrets outside `rootDir`.
- With a backend that has `execute`, `permissions` is refused with an error: use `interruptOn` or a sandbox there. The exception is a `CompositeBackend` where every rule path is under a route.
