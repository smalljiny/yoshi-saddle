# Middleware

Middleware runs your code before, after, or around the model and tool calls of an agent.

- Create agents with `createAgent` and middleware with `createMiddleware`, both from `langchain`.
- Do not pass `middleware` to `createReactAgent` from `@langchain/langgraph/prebuilt`. It ignores the option without an error, so guardrails and permission checks never run.
- Check each guardrail with a test that sends input it must block.

## Hooks

| Hook | Runs | Use for |
|------|------|---------|
| `beforeAgent` | Once, when a run starts | Input guardrails, loading data |
| `beforeModel` | Before every model call | Editing state, stopping early |
| `wrapModelCall` | Around every model call | Changing the request, timing, fallback |
| `wrapToolCall` | Around every tool call | Permission checks, error handling |
| `afterModel` | After every model call | Checking or replacing the response |
| `afterAgent` | Once, when a run ends | Cleanup, final logging |

- `before*` and `after*` hooks receive `(state, runtime)`. Return nothing to continue, or an object with the state fields to update.
- `wrap*` hooks receive `(request, handler)`. Call `handler(request)` to continue and return its result, or return your own result to skip the call.
- To end the run from a `before*` or `after*` hook, use the `{ canJumpTo: ["end"], hook }` form and return `jumpTo: "end"`.
- Read message text with `.text`. `.content` can be an array of blocks, and string checks on an array silently find nothing.

## Basic Middleware

```typescript
import { createAgent, createMiddleware } from "langchain";

const loggingMiddleware = createMiddleware({
  name: "Logging",
  beforeModel: (state) => {
    console.log("Messages:", state.messages.length);
  },
  afterModel: (state) => {
    console.log("Output:", state.messages.at(-1)?.text);
  },
});

const agent = createAgent({
  model: "claude-sonnet-5-6",
  tools: [searchTool],
  middleware: [loggingMiddleware],
});
```

## Built-in Middleware

Import all of these from `langchain`.

### Call Limits

```typescript
import { createAgent, modelCallLimitMiddleware, toolCallLimitMiddleware } from "langchain";

const agent = createAgent({
  model: "claude-sonnet-5-6",
  tools: [searchTool],
  middleware: [
    modelCallLimitMiddleware({ runLimit: 10, exitBehavior: "error" }),
    toolCallLimitMiddleware({ toolName: "search", runLimit: 5, exitBehavior: "error" }),
  ],
});
```

These cap the number of calls per run (`runLimit`) or per conversation (`threadLimit`, which needs a checkpointer). They do not limit requests per minute.

Set `exitBehavior: "error"` on both. With the default for the model limit (`"end"`), the run returns normally with a limit notice as the last message. With the default for the tool limit (`"continue"`), the run also returns normally when every tool call in a response is blocked: the last message is a tool error, and the model does not get another turn to answer.

Every `before*` and `after*` hook also counts as a step toward the agent's `recursionLimit` (25 by default), which can stop the run before a call limit does. Raise it when you invoke the agent:

```typescript
await agent.invoke(
  { messages: [{ role: "user", content: "Search for LangGraph" }] },
  { recursionLimit: 100 },
);
```

### Retries

```typescript
import { createAgent, modelRetryMiddleware, toolRetryMiddleware } from "langchain";

const agent = createAgent({
  model: "claude-sonnet-5-6",
  tools: [searchTool],
  middleware: [
    modelRetryMiddleware({ maxRetries: 3, onFailure: "error" }),
    toolRetryMiddleware({ tools: ["search"], maxRetries: 2 }),
  ],
});
```

- The default `onFailure: "continue"` returns the error text as a normal message. Use `"error"` for model calls so that a failed call does not look like an answer.
- List only tools that are safe to run twice in `toolRetryMiddleware`.

### Refusals

```typescript
import { createAgent, modelRefusalMiddleware } from "langchain";

const agent = createAgent({
  model: "claude-sonnet-5-6",
  tools: [searchTool],
  middleware: [modelRefusalMiddleware()],
});
```

A refused request returns a successful response, so without this middleware the run ends as if it succeeded. With it, the run throws an error. To retry a refusal on another model, list `modelFallbackMiddleware` before `modelRefusalMiddleware`; in the reverse order the fallback never sees the refusal.

### Other Built-ins

| Middleware | Purpose |
|------------|---------|
| `humanInTheLoopMiddleware` | Pause for approval before selected tools |
| `summarizationMiddleware` | Summarize long conversations. Read the warning in `../advanced/context-engineering.md` first |
| `modelFallbackMiddleware` | Try another model when a call fails |
| `piiMiddleware` | Redact or block personal data in string content |

`piiMiddleware` converts `content` to a string before it searches. When `content` is an array of blocks, it finds nothing and reports no error. This affects user messages with images or text blocks, tool results that return blocks, and every response from models that always think, such as Claude Opus 5.6 and Claude Sonnet 5.6. For those, use custom hooks that read `.text`.

## Custom Middleware Examples

### Guardrails

```typescript
import { AIMessage, createMiddleware, HumanMessage } from "langchain";

const guardrailsMiddleware = createMiddleware({
  name: "Guardrails",
  beforeAgent: {
    canJumpTo: ["end"],
    hook: async (state) => {
      // Check every user message: one call can add several.
      const blocked: HumanMessage[] = [];
      for (const message of state.messages) {
        if (HumanMessage.isInstance(message) && (await isHarmful(message.text))) {
          blocked.push(new HumanMessage({ id: message.id, content: "[Removed by guardrail]" }));
        }
      }
      if (blocked.length > 0) {
        // The same id replaces the message, so the next turn does not send it to the model.
        return {
          messages: [...blocked, new AIMessage("I cannot help with that request.")],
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
        // The same id replaces the message. Its tool calls are dropped too.
        return {
          messages: [
            new AIMessage({ id: response.id, content: "I cannot provide that information." }),
          ],
          jumpTo: "end",
        };
      }
    },
  },
});
```

- `afterModel` runs when the response is complete. With `streamMode: "messages"`, the user has already received the tokens, so do not stream tokens to users when the output must be checked first.
- `.text` does not include tool call arguments, images, or files. Check tool call arguments in `wrapToolCall`.
- This example does not check tool results, which can carry injected instructions. Check them in `wrapToolCall`, on the value that `handler(request)` returns.
- Build the `messages` input on your server and accept only user text from the client. This example checks user messages only, so a client that can send other roles bypasses it.
- When the guardrail replaces a message from an earlier turn, for example after a policy change, start a new thread. Changing older messages can cause a 400 (see `../advanced/context-engineering.md`).
- With a checkpointer, earlier checkpoints still contain the original message.

### Tool Permission

```typescript
import { createMiddleware, ToolMessage } from "langchain";
import { z } from "zod";

const permissionMiddleware = createMiddleware({
  name: "ToolPermission",
  contextSchema: z.object({ userId: z.string() }),
  wrapToolCall: async (request, handler) => {
    // contextSchema sets the type only. Values are not validated here, so check them.
    const userId = request.runtime.context?.userId;
    const { name, args } = request.toolCall;
    // Check the arguments too: a user allowed to call a tool may not own the record it names.
    const validUser = typeof userId === "string" && userId.trim() !== "";
    if (!validUser || !(await checkPermission(userId, name, args))) {
      return new ToolMessage({
        name,
        content: "Permission denied",
        tool_call_id: request.toolCall.id ?? "",
        status: "error",
      });
    }
    return handler(request);
  },
});
```

Take the user from `context`, which your server sets, and not from the messages:

```typescript
await agent.invoke(
  { messages: [{ role: "user", content: "Search for LangGraph" }] },
  { context: { userId: "user-1" } },
);
```

### Metrics Collection

```typescript
import { createMiddleware } from "langchain";

const metricsMiddleware = createMiddleware({
  name: "Metrics",
  wrapModelCall: async (request, handler) => {
    const startTime = Date.now();
    try {
      return await handler(request);
    } finally {
      recordMetric("model_latency", Date.now() - startTime);
    }
  },
});
```

## Execution Order

For `middleware: [first, second]`:

| Hooks | Order |
|-------|-------|
| `beforeAgent`, `beforeModel` | first → second |
| `wrapModelCall`, `wrapToolCall` | first wraps second |
| `afterModel`, `afterAgent` | second → first |

Because `afterModel` runs in reverse, a logger listed after the guardrails logs a response before the guardrails replace it. Listed first, its `afterModel` never sees the blocked response, because `jumpTo: "end"` skips the remaining `afterModel` hooks, but its `beforeAgent` hook sees unchecked input.
