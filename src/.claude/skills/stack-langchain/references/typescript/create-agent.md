# Agents (TypeScript)

`createAgent` from `langchain` is the standard way to build an agent.

```typescript
import { createAgent, tool } from "langchain";
import { z } from "zod";

const search = tool(async ({ query }) => `Results for: ${query}`, {
  name: "search",
  description: "Search the web",
  schema: z.object({ query: z.string().describe("Search query") }),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [search],
  systemPrompt: "You are a research assistant. Cite your sources.",
  name: "research_agent", // used in traces and when the agent is a subgraph
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "Search for LangChain" }],
});
console.log(result.messages.at(-1)?.text);
```

## Options

| Option | Purpose | Details |
|---|---|---|
| `model` | `provider:model` string or a model instance | `models.md` |
| `tools` | Functions the model can call | `tools.md` |
| `systemPrompt` | String or `SystemMessage` | |
| `responseFormat` | Schema of the final answer; result in `structuredResponse` | `structured-output.md` |
| `middleware` | Hooks around model and tool calls | `middleware.md` |
| `checkpointer` | Keeps each `thread_id` conversation | `memory.md` |
| `store` | Data shared across threads | `memory.md` |
| `stateSchema` | Extra state fields | below |
| `contextSchema` | Per-run values such as the user ID | below |

## State and Context

Use **state** for values that change during a conversation, and **context** for values the caller sets for one run.

```typescript
import { createAgent, tool, type ToolRuntime } from "langchain";
import { z } from "zod";

const stateSchema = z.object({ topic: z.string().default("general") });
const contextSchema = z.object({ userId: z.string() });

const whoAmI = tool(
  async (_input, runtime: ToolRuntime<typeof stateSchema, typeof contextSchema>) =>
    `user ${runtime.context.userId}, topic ${runtime.state.topic}`,
  { name: "who_am_i", description: "Describe the current user", schema: z.object({}) },
);

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [whoAmI],
  stateSchema,
  contextSchema,
});

const result = await agent.invoke(
  { messages: [{ role: "user", content: "Who am I?" }], topic: "billing" },
  { context: { userId: "user-123" } },
);
console.log(result.topic);
```

Take identity and permissions from `context`, never from tool arguments: the model writes the arguments.

## Limit the Loop

An agent that keeps calling tools stops with `GraphRecursionError` when it reaches `recursionLimit` (default: 25 steps). `modelCallLimitMiddleware` (`middleware.md`) can end the run with a limit notice instead of an error.

```typescript
import { createAgent } from "langchain";
import { GraphRecursionError } from "@langchain/langgraph";

const agent = createAgent({ model: "anthropic:claude-sonnet-5-6", tools: [] });

try {
  await agent.invoke(
    { messages: [{ role: "user", content: "Hello" }] },
    { recursionLimit: 20 },
  );
} catch (error) {
  if (error instanceof GraphRecursionError) {
    console.error("The agent did not finish within the step limit");
  } else {
    throw error;
  }
}
```

One model call and one round of tools are two steps, and middleware hooks add more.
