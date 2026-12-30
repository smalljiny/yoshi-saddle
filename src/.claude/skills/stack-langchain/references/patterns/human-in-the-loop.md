# Human-in-the-Loop

Human approval, modification, or rejection for sensitive operations.

- Use `humanInTheLoopMiddleware` with `createAgent`. Do not pass `interruptOn` to `createReactAgent`: it ignores the option without an error, and tools run without approval.
- List every sensitive tool in `interruptOn` by its exact `name`. A tool that is missing or misspelled runs without approval.
- Test that each sensitive tool pauses before you rely on the approval step.

## Basic Setup

```typescript
import { createAgent, humanInTheLoopMiddleware } from "langchain";
import { MemorySaver } from "@langchain/langgraph";

const agent = createAgent({
  model: "claude-sonnet-5-6",
  tools: [readTool, writeTool, deleteTool],
  checkpointer: new MemorySaver(), // Required: a run cannot pause without one
  middleware: [
    humanInTheLoopMiddleware({
      interruptOn: {
        read_file: false, // No approval needed
        write_file: { allowedDecisions: ["approve", "reject"] },
        delete_file: true, // All decisions allowed
      },
    }),
  ],
});
```

## Decision Types

| Decision | Description |
|----------|-------------|
| `{ type: "approve" }` | Execute as proposed |
| `{ type: "edit", editedAction: { name, args } }` | Execute with a changed tool name or arguments |
| `{ type: "reject", message }` | Skip execution and send the message to the model |
| `{ type: "respond", message }` | Skip execution and return the message as the tool result |

## Handling Interrupts

One response can request several tool calls. Return exactly one decision per entry in `actionRequests`, in the same order. The run can pause again after it resumes, so loop until no interrupt is left.

```typescript
import { Command } from "@langchain/langgraph";
import type { Decision, HITLRequest } from "langchain";

const config = { configurable: { thread_id: "thread-1" } };

let result = await agent.invoke(
  { messages: [{ role: "user", content: "Delete temp files" }] },
  config,
);

while (result.__interrupt__?.length) {
  const { actionRequests } = result.__interrupt__[0].value as HITLRequest;

  const decisions: Decision[] = [];
  for (const action of actionRequests) {
    decisions.push(await askHuman(action.name, action.args));
  }

  result = await agent.invoke(new Command({ resume: { decisions } }), config);
}
```

Before you resume, check on the server that the person may approve this action and that the thread belongs to them. An `edit` decision can change both the tool name and the arguments, so validate `editedAction` too, or leave `edit` out of `allowedDecisions`.

## Using interrupt() Function

For your own graph, call `interrupt()` in a node and resume with `Command`. The graph needs a checkpointer.

```typescript
import {
  Annotation,
  Command,
  interrupt,
  MemorySaver,
  START,
  StateGraph,
} from "@langchain/langgraph";

const State = Annotation.Root({
  pendingAction: Annotation<string>(),
  status: Annotation<string>(),
});

async function sensitiveNode(state: typeof State.State) {
  const approval = interrupt({
    action: state.pendingAction,
    reason: "This action requires approval",
  });

  if (approval?.approved === true) {
    await performAction(state.pendingAction);
    return { status: "done" };
  }
  return { status: "rejected" };
}

const graph = new StateGraph(State)
  .addNode("sensitive", sensitiveNode)
  .addEdge(START, "sensitive")
  .compile({ checkpointer: new MemorySaver() });

const graphConfig = { configurable: { thread_id: "thread-2" } };
await graph.invoke({ pendingAction: "delete temp files" }, graphConfig);

// Resume
await graph.invoke(new Command({ resume: { approved: true } }), graphConfig);
```

On resume, the node runs again from its first line. Put side effects after `interrupt()`.

## Streaming with Interrupts

```typescript
const stream = await agent.stream(
  { messages: [{ role: "user", content: "Delete temp files" }] },
  {
    configurable: { thread_id: "thread-3" },
    streamMode: ["updates", "messages"],
  },
);

for await (const [mode, chunk] of stream) {
  if (mode === "updates" && "__interrupt__" in chunk) {
    console.log("Interrupt:", chunk.__interrupt__);
    // Handle in UI
  }
}
```

## Pausing createReactAgent

`createReactAgent` supports only `interruptBefore` and `interruptAfter`, which pause before or after a node and not for a selected tool. They return an empty `__interrupt__` array, so read the pending calls from the state. Resume with `null`.

```typescript
import { type AIMessage, ToolMessage } from "@langchain/core/messages";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

const reactAgent = createReactAgent({
  llm: model,
  tools: [deleteTool],
  checkpointer: new MemorySaver(),
  interruptBefore: ["tools"], // Pauses before every tool call
});

const reactConfig = { configurable: { thread_id: "thread-4" } };
await reactAgent.invoke(
  { messages: [{ role: "user", content: "Delete temp files" }] },
  reactConfig,
);

const { next, values } = await reactAgent.getState(reactConfig);
if (next.includes("tools")) {
  const toolCalls = (values.messages.at(-1) as AIMessage).tool_calls ?? [];

  if (!(await approveAll(toolCalls))) {
    // Answer every pending call. A tool call without a result causes a 400 on the next turn.
    const rejections = toolCalls.map(
      ({ id, name }) =>
        new ToolMessage({ content: "Rejected", tool_call_id: id ?? "", name, status: "error" }),
    );
    await reactAgent.updateState(reactConfig, { messages: rejections }, "tools");
  }
  // Runs the approved tool calls, or lets the model answer after the rejection.
  await reactAgent.invoke(null, reactConfig);
}
```

## Production Setup

```typescript
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

const checkpointer = PostgresSaver.fromConnString(connectionString);
await checkpointer.setup(); // Creates the tables. Needed the first time
```
