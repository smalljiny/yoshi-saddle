# Tools (TypeScript)

```typescript
import { tool } from "langchain";
import { z } from "zod";

const searchOrders = tool(
  async ({ status, limit }) => JSON.stringify([{ id: "A1", status, limit }]),
  {
    name: "search_orders", // letters, digits, and underscores work with every provider
    description: "Search the current user's orders by status",
    schema: z.object({
      status: z.enum(["open", "shipped"]).describe("Order status"),
      limit: z.number().int().max(50).default(10).describe("Maximum number of orders"),
    }),
  },
);

console.log(await searchOrders.invoke({ status: "open" }));
```

- The model sees only the name, the description, and the schema. Say when to use the tool in the description.
- Arguments are validated against the schema before the function runs.
- Return a string or a JSON-serializable value.

## Runtime Access

The second parameter gives `state`, `context`, `writer`, and `toolCallId`. It is not part of the schema the model sees. Use a store through your own variable: the type of `runtime.store` has no `get` or `put`.

```typescript
import { createAgent, tool, type ToolRuntime } from "langchain";
import { InMemoryStore } from "@langchain/langgraph";
import { z } from "zod";

const store = new InMemoryStore();
const contextSchema = z.object({ userId: z.string() });

const savePreference = tool(
  async ({ theme }, runtime: ToolRuntime<undefined, typeof contextSchema>) => {
    await store.put(["preferences"], runtime.context.userId, { theme });
    runtime.writer?.(`saved theme ${theme}`); // visible with streamMode "custom"
    return "Saved.";
  },
  {
    name: "save_preference",
    description: "Save the user's theme",
    schema: z.object({ theme: z.string() }),
  },
);

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [savePreference],
  contextSchema,
});
await agent.invoke(
  { messages: [{ role: "user", content: "Save the dark theme" }] },
  { context: { userId: "user-123" } },
);
console.log(await store.get(["preferences"], "user-123"));
```

## Update State from a Tool

Return a `Command`. Include a `ToolMessage` with the current tool call ID, because every tool call needs a matching result in the history.

```typescript
import { createAgent, tool, ToolMessage, type ToolRuntime } from "langchain";
import { Command } from "@langchain/langgraph";
import { z } from "zod";

const setLanguage = tool(
  async ({ language }, runtime: ToolRuntime) =>
    new Command({
      update: {
        language,
        messages: [
          new ToolMessage({ content: `Language set to ${language}.`, tool_call_id: runtime.toolCallId }),
        ],
      },
    }),
  {
    name: "set_language",
    description: "Set the response language",
    schema: z.object({ language: z.string() }),
  },
);

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [setLanguage],
  stateSchema: z.object({ language: z.string().default("en") }),
});
const result = await agent.invoke({ messages: [{ role: "user", content: "Set the language" }] });
console.log(result.language);
```

A field that parallel tool calls can update at the same time needs a reducer (`graph.md`).

## Errors

Without middleware, an error thrown inside a tool goes back to the model as a tool message with the raw error text. With any `wrapToolCall` middleware, even one that only logs, an error that it does not catch ends the run. Handle errors in one place:

```typescript
import { createAgent, createMiddleware, tool, ToolInvocationError, ToolMessage } from "langchain";
import { GraphBubbleUp } from "@langchain/langgraph";
import { z } from "zod";

const flaky = tool(
  async (): Promise<string> => {
    throw new Error("service unavailable");
  },
  { name: "flaky", description: "Always fails", schema: z.object({}) },
);

const toolErrors = createMiddleware({
  name: "ToolErrors",
  wrapToolCall: async (request, handler) => {
    try {
      return await handler(request);
    } catch (error) {
      if (error instanceof GraphBubbleUp) throw error; // interrupts must pass through
      if (error instanceof ToolInvocationError) throw error; // wrong arguments: the agent tells the model what to fix
      console.error(error); // keep the detail in your logs, not in the prompt
      return new ToolMessage({
        content: "The tool failed. Try again later or continue without it.",
        tool_call_id: request.toolCall.id!,
        status: "error",
      });
    }
  },
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [flaky],
  middleware: [toolErrors],
});
const result = await agent.invoke({ messages: [{ role: "user", content: "Run flaky" }] });
console.log(result.messages.at(-2)?.text);
```

For retries use `toolRetryMiddleware` (`middleware.md`).

## Skip the Final Model Call

`returnDirect: true` ends the run with the tool's output. When the model calls several tools at once, only the last call decides, so the model may never see the results of the others. Use it only for tools that are called alone.

## Without an Agent

`model.bindTools([...])` returns the model's tool calls and does not run them. You run them and send back the results.

```typescript
import { initChatModel, tool } from "langchain";
import { z } from "zod";

const add = tool(async ({ a, b }) => String(a + b), {
  name: "add",
  description: "Add two numbers",
  schema: z.object({ a: z.number(), b: z.number() }),
});

const model = await initChatModel("anthropic:claude-sonnet-5-6");
const reply = await model.bindTools([add]).invoke("Add 2 and 3");
for (const call of reply.tool_calls ?? []) {
  const result = await add.invoke({ ...call, type: "tool_call" }); // a ToolMessage
  console.log(result.content);
}
```

A `ChatOpenAI` instance with a GPT-6 model needs `useResponsesApi: true` for tools (`models.md`).
