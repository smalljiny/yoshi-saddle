# Migrating to v1 (TypeScript)

Move old agents from `createReactAgent` (`@langchain/langgraph/prebuilt`) to `createAgent` (`langchain`). Node.js 22 or later is required.

## Check Approval First

`createReactAgent` ignores options it does not know, at run time and without an error. `middleware` and `interruptOn` are two of them: **the sensitive tool runs without approval**. Type checking catches these, but plain JavaScript and `as any` do not.

`createAgent` ignores the old options the same way: `interruptBefore`, `interruptAfter`, `interruptOn`, `prompt`, `preModelHook`, `postModelHook`, and `checkpointSaver` (use `checkpointer`). Renaming the function alone therefore removes approval, guardrails, and the system prompt.

- Pass approval to `createAgent` only as `humanInTheLoopMiddleware` in `middleware` (`human-in-the-loop.md`), and test that each sensitive tool pauses.
- While you still have `createReactAgent`, pause one tool by calling `interrupt()` inside it, before any side effect (`human-in-the-loop.md`). `interruptBefore: ["tools"]` pauses before every tool, and `invoke(null, config)` approves and continues.
- Finish paused threads with the old agent before you switch. With the new agent on the same thread, `invoke(null, config)` runs the waiting tool at once, even with approval middleware.

## Replace the Agent

```typescript
import { createAgent, createMiddleware, tool } from "langchain";
import { z } from "zod";

const search = tool(async ({ query }) => `Results for: ${query}`, {
  name: "search",
  description: "Search the web",
  schema: z.object({ query: z.string() }),
});

const logCalls = createMiddleware({
  name: "LogCalls",
  beforeModel: async (state) => {
    console.log("messages:", state.messages.length);
  },
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [search],
  systemPrompt: "Answer briefly.",
  middleware: [logCalls],
  contextSchema: z.object({ userId: z.string() }),
});
await agent.invoke(
  { messages: [{ role: "user", content: "Search for LangGraph" }] },
  { context: { userId: "user-1" } },
);
```

| `createReactAgent` | `createAgent` |
|---|---|
| `llm` | `model`: a `provider:model` string or a model without bound tools |
| `prompt` as text | `systemPrompt` |
| `prompt` as a function | `dynamicSystemPromptMiddleware` (`context.md`) |
| `preModelHook`, `postModelHook` | Middleware `beforeModel`, `afterModel` (`middleware.md`) |
| `llm` as a function | Middleware `wrapModelCall` with `request.model` |
| `ToolNode` with error handling | A `tools` array, and middleware `wrapToolCall` (`tools.md`) |
| `responseFormat` with a prompt | `responseFormat` with a schema only (`structured-output.md`) |
| `stateSchema` from `Annotation.Root` | `StateSchema` or a Zod object. An `Annotation` is accepted at run time, but its fields are dropped without an error |
| `config.configurable` for your values | `context` with `contextSchema`; `thread_id` stays in `configurable` |
| Stream node name `agent` | `model_request` |

## Other Changes

| Old | New |
|---|---|
| `LLMChain`, retrievers, indexing, and hub imports from `langchain` | The same names from `@langchain/classic` |
| `message.text()` | `message.text` |
| Provider-specific `message.content` blocks | `message.contentBlocks`, the same shape for every provider |
| `toLangGraphEventStream`, `toLangGraphEventStreamResponse` | `graph.stream(input, { encoding: "text/event-stream" })` |
| `createSupervisor` from `@langchain/langgraph-supervisor` | Subagents as tools (`multi-agent.md`) |
