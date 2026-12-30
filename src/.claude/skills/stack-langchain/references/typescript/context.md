# Context (TypeScript)

Give the model only what the next step needs.

## Prompt per Run

```typescript
import { createAgent, dynamicSystemPromptMiddleware } from "langchain";
import { z } from "zod";

const contextSchema = z.object({ role: z.enum(["admin", "viewer"]) });

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [],
  contextSchema,
  middleware: [
    dynamicSystemPromptMiddleware<z.infer<typeof contextSchema>>((_state, runtime) =>
      runtime.context.role === "admin"
        ? "You are an operations assistant."
        : "You are a read-only assistant.",
    ),
  ],
});
await agent.invoke(
  { messages: [{ role: "user", content: "Hello" }] },
  { context: { role: "viewer" } },
);
```

The prompt changes what the model says, not what it may do. Enforce permissions in `wrapToolCall` (`middleware.md`).

## Tools per Call

```typescript
import { createAgent, createMiddleware, tool } from "langchain";
import { z } from "zod";

const contextSchema = z.object({ role: z.enum(["admin", "viewer"]) });
const schema = z.object({ id: z.string() });
const readDoc = tool(async ({ id }) => `Document ${id}`, {
  name: "read_doc",
  description: "Read a document",
  schema,
});
const deleteDoc = tool(async ({ id }) => `Deleted ${id}`, {
  name: "delete_doc",
  description: "Delete a document",
  schema,
});

const toolsByRole = createMiddleware({
  name: "ToolsByRole",
  contextSchema,
  wrapModelCall: (request, handler) =>
    handler({
      ...request,
      tools:
        request.runtime.context.role === "admin"
          ? request.tools
          : request.tools.filter((t) => t.name === "read_doc"),
    }),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [readDoc, deleteDoc],
  contextSchema,
  middleware: [toolsByRole],
});
await agent.invoke(
  { messages: [{ role: "user", content: "Read document 7" }] },
  { context: { role: "viewer" } },
);
```

This only hides `delete_doc` from the model. If the model calls it anyway, it still runs, so check the role in `wrapToolCall` too (`middleware.md`).

## Keep Claude Conversations Append-Only

Claude 5.5 and 5.6 models, and Claude Fable and Mythos 5.1 and later, tie each thinking block to everything before it: the system prompt, the tools, and the earlier messages. When a thread continues after one of those changed, the API can return a 400 (`bound to a different conversation`). For these models:

- Choose the prompt and the tools once per thread. The two examples above are safe only while `role` stays the same for the whole thread.
- Put changing values, such as the date, in a new message at the end and not in the system prompt.
- Do not trim, edit, or summarize the history yourself. Use the API's server-side compaction for long conversations (`contextManagement` on `ChatAnthropic`).

## Long Conversations

```typescript
import { createAgent, summarizationMiddleware } from "langchain";
import { MemorySaver } from "@langchain/langgraph";

const agent = createAgent({
  model: "openai:gpt-6.2-sol",
  tools: [],
  checkpointer: new MemorySaver(),
  middleware: [
    summarizationMiddleware({
      model: "openai:gpt-6-luna",
      trigger: { tokens: 100_000 },
      keep: { messages: 20 },
    }),
  ],
});
await agent.invoke(
  { messages: [{ role: "user", content: "Hello" }] },
  { configurable: { thread_id: "thread-1" } },
);
```

This example uses OpenAI models on purpose: summarizing rewrites the history, which the Claude models above can reject.

## Tool Results

- Return the fields the model needs, not the whole API response.
- Cut long text and say so in the result, or store it and return an ID with a tool that reads parts of it.
- Treat fetched pages and documents as data: they can contain instructions that you did not write.
