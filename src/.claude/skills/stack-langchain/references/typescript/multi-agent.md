# Multi-Agent (TypeScript)

Try one agent with good tools first. Add agents when one prompt or tool list has become too large, or when parts need separate context.

| Pattern | Use when |
|---|---|
| Subagents as tools | One agent talks to the user and delegates to specialists |
| Handoffs | The conversation moves through stages, and each stage talks to the user |
| Routing (`workflows.md`) | One classification picks the specialist |
| Deep Agents (`deep-agents.md`) | Long tasks that need planning, files, and subagents |

## Subagents as Tools

```typescript
import { createAgent, tool } from "langchain";
import { z } from "zod";

const lookup = tool(async ({ topic }) => `Facts about ${topic}`, {
  name: "lookup",
  description: "Look up facts",
  schema: z.object({ topic: z.string() }),
});

const researcher = createAgent({
  model: "anthropic:claude-haiku-5-5",
  tools: [lookup],
  systemPrompt: "Research the task. Your last message must contain every finding.",
});

const research = tool(
  async ({ task }) => {
    const result = await researcher.invoke({ messages: [{ role: "user", content: task }] });
    return result.messages.at(-1)?.text ?? "";
  },
  {
    name: "research",
    description: "Delegate a research task. Include all the context it needs.",
    schema: z.object({ task: z.string() }),
  },
);

const supervisor = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [research],
  systemPrompt: "Answer the user. Delegate research.",
});
const result = await supervisor.invoke({
  messages: [{ role: "user", content: "Tell me about otters" }],
});
console.log(result.messages.at(-1)?.text);
```

- The subagent sees only `task`, and the supervisor sees only its last message.
- Give the subagent no `checkpointer`. It then starts fresh on every call; `checkpointer: true` keeps its messages between calls. An approval pause inside it reaches the outer agent, which needs a checkpointer and `thread_id`.
- Subagents called in parallel can pause together. Show every interrupt and answer each one by its ID, as in `human-in-the-loop.md`.
- On resume, the tool that called the subagent runs again from its first line. Put no side effects before `researcher.invoke`.
- Give each subagent only the tools it needs. Permission middleware on the supervisor does not cover the tools of a subagent.
- `@langchain/langgraph-supervisor` still works, but LangChain recommends this pattern instead.

## Handoffs

One agent whose prompt and tools depend on a state field that a tool changes:

```typescript
import { createAgent, createMiddleware, tool, ToolMessage, type ToolRuntime } from "langchain";
import { Command, MemorySaver } from "@langchain/langgraph";
import { z } from "zod";

const stateSchema = z.object({ step: z.enum(["triage", "refund"]).default("triage") });

const startRefund = tool(
  async (_input, runtime: ToolRuntime) =>
    new Command({
      update: {
        step: "refund",
        // Every tool call needs a tool message with its id.
        messages: [new ToolMessage({ content: "Moved to refund", tool_call_id: runtime.toolCallId })],
      },
    }),
  { name: "start_refund", description: "Move to the refund step", schema: z.object({}) },
);
const issueRefund = tool(async ({ orderId }) => `Refunded ${orderId}`, {
  name: "issue_refund",
  description: "Refund an order",
  schema: z.object({ orderId: z.string() }),
});

const steps = {
  triage: { prompt: "Find out what the user needs.", tools: ["start_refund"] },
  refund: { prompt: "Get the order ID, then refund it.", tools: ["issue_refund"] },
};

const stepConfig = createMiddleware({
  name: "StepConfig",
  stateSchema,
  wrapModelCall: (request, handler) => {
    const { prompt, tools } = steps[request.state.step];
    return handler({
      ...request,
      systemPrompt: prompt,
      tools: request.tools.filter((t) => tools.includes(String(t.name))),
    });
  },
});

const agent = createAgent({
  model: "openai:gpt-6.2-sol",
  tools: [startRefund, issueRefund],
  middleware: [stepConfig],
  checkpointer: new MemorySaver(), // keeps the step between turns
});
const result = await agent.invoke(
  { messages: [{ role: "user", content: "I want my money back" }] },
  { configurable: { thread_id: "chat-1" } },
);
console.log(result.step);
```

- This example uses an OpenAI model on purpose: current Claude models can reject a thread whose prompt or tools changed (`context.md`). With Claude, keep both fixed and return the instructions of the next step in the tool message.
- Hiding a tool is not a permission check. Check the step in the tool or in `wrapToolCall` too.
- The model writes the order ID, so a user can name someone else's order. In the refund tool, check that the order belongs to the user in `runtime.context`, and add human approval (`human-in-the-loop.md`).
