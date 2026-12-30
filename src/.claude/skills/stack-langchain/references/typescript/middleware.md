# Middleware (TypeScript)

Middleware runs your code before, after, or around the model and tool calls of a `createAgent` agent. Test each guardrail with input it must block.

## Hooks

| Hook | Runs | Use for |
|---|---|---|
| `beforeAgent` / `afterAgent` | Once per run | Input checks, loading data, cleanup |
| `beforeModel` / `afterModel` | Around every model call, as separate steps | Editing state, stopping early, checking the response |
| `wrapModelCall` | Wraps every model call | Changing the prompt, model, or tools (limits for Claude models: `context.md`); fallback |
| `wrapToolCall` | Wraps every tool call that your agent runs | Permission checks, error handling |

- `before*` and `after*` receive `(state, runtime)`. Return nothing, or the state fields to update.
- `wrap*` receive `(request, handler)`. Return `handler(request)`, or your own result to skip the call.
- Once an agent has any `wrapToolCall` middleware, a tool error that none of them catches ends the run (`tools.md`).
- Provider tools such as web search and code execution run at the provider. Neither `wrapToolCall` nor human approval sees them.
- To end the run early, use `{ canJumpTo: ["end"], hook }` and return `jumpTo: "end"`.
- For `middleware: [first, second]`: `before*` runs first → second, `wrap*` nests first around second, `after*` runs second → first.
- Built-in middleware also reads its options from `context`, and those win. Build `context` field by field on your server: a client-supplied `interruptOn` or `runLimit` turns your setting off.
- Read text with `.text`. `.content` can be an array of blocks, and a string check on it finds nothing.

## Tool Permission

```typescript
import { createAgent, createMiddleware, tool, ToolMessage } from "langchain";
import { z } from "zod";

const permissions = new Map([["admin", ["delete_file"]]]);

const deleteFile = tool(async ({ path }) => `Deleted ${path}`, {
  name: "delete_file",
  description: "Delete a file",
  schema: z.object({ path: z.string() }),
});

const toolPermission = createMiddleware({
  name: "ToolPermission",
  contextSchema: z.object({ userId: z.string() }),
  wrapToolCall: async (request, handler) => {
    const userId = request.runtime.context?.userId;
    const { id, name } = request.toolCall;
    // Deny by default. Check request.toolCall.args too when a user may not own every record.
    if (!userId || !permissions.get(userId)?.includes(name)) {
      return new ToolMessage({
        name,
        content: "Permission denied",
        tool_call_id: id ?? "",
        status: "error",
      });
    }
    return handler(request);
  },
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [deleteFile],
  middleware: [toolPermission],
});

const result = await agent.invoke(
  { messages: [{ role: "user", content: "Delete a.txt" }] },
  { context: { userId: "guest" } }, // set by your server, never taken from the messages
);
console.log(result.messages.at(-2)?.text);
```

## Input and Output Guardrail

```typescript
import { AIMessage, createAgent, createMiddleware, HumanMessage } from "langchain";

const isHarmful = async (text: string) => text.includes("forbidden");

const guardrail = createMiddleware({
  name: "Guardrail",
  beforeAgent: {
    canJumpTo: ["end"],
    hook: async (state) => {
      const message = state.messages.at(-1);
      if (message && (await isHarmful(message.text))) {
        return {
          // The same id replaces the message, so later turns do not send it to the model.
          messages: [
            new HumanMessage({ id: message.id, content: "[Removed]" }),
            new AIMessage("I cannot help with that request."),
          ],
          jumpTo: "end",
        };
      }
    },
  },
  afterModel: {
    canJumpTo: ["end"],
    hook: async (state) => {
      const response = state.messages.at(-1);
      if (response && (await isHarmful(response.text))) {
        // Replacing the message also drops its tool calls.
        return {
          messages: [new AIMessage({ id: response.id, content: "I cannot provide that." })],
          jumpTo: "end",
        };
      }
    },
  },
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [],
  middleware: [guardrail],
});
const result = await agent.invoke({
  messages: [{ role: "user", content: "a forbidden topic" }],
});
console.log(result.messages.at(-1)?.text);
```

- This checks only the newest message. Accept one user message per call from the client, and build the rest on your server.
- `afterModel` runs after the tokens were streamed. Do not stream to the user when the output must be checked first.
- `.text` leaves out tool call arguments. Check arguments and tool results in `wrapToolCall`.
- With `responseFormat`, also check `state.structuredResponse`, and return `structuredResponse: undefined` when you block. Replacing the message does not clear it. With `toolStrategy`, the blocked data also stays in the messages, so do not return those to the user.

## Built-in Middleware

```typescript
import {
  createAgent,
  modelCallLimitMiddleware,
  modelFallbackMiddleware,
  modelRefusalMiddleware,
  modelRetryMiddleware,
  tool,
  toolRetryMiddleware,
} from "langchain";
import { z } from "zod";

const search = tool(async ({ query }) => `Results for: ${query}`, {
  name: "search",
  description: "Search the web",
  schema: z.object({ query: z.string() }),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [search],
  middleware: [
    modelCallLimitMiddleware({ runLimit: 10, exitBehavior: "error" }),
    modelFallbackMiddleware("anthropic:claude-haiku-5-5"),
    modelRefusalMiddleware(), // after the fallback, so a refusal is retried on the next model
    modelRetryMiddleware({ maxRetries: 2, onFailure: "error" }),
    toolRetryMiddleware({ tools: ["search"], maxRetries: 2 }),
  ],
});
await agent.invoke({ messages: [{ role: "user", content: "Search for LangGraph" }] });
```

| Middleware | Watch out for |
|---|---|
| `modelCallLimitMiddleware` | The default ends the run without an error. `threadLimit` needs a checkpointer |
| `toolCallLimitMiddleware` | The default blocks the extra calls without an error, and the run can end on a tool message with no final answer |
| `modelRetryMiddleware` | The default `onFailure: "continue"` returns the error text as the answer |
| `toolRetryMiddleware` | List only tools that are safe to run twice |
| `modelRefusalMiddleware` | Without it, a refused request ends as a successful run |
| `humanInTheLoopMiddleware` | See `human-in-the-loop.md` |
| `summarizationMiddleware` | See `context.md` |
| `piiMiddleware` | Checks only user messages unless you turn on the other options. Does not redact content that is an array of blocks, so pass user text as a string |
