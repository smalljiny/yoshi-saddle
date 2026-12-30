# Human-in-the-Loop (TypeScript)

Pause an agent before a sensitive tool runs, and continue after a person decides.

- Provider tools such as web search never pause: they run at the provider.
- List every sensitive tool in `interruptOn` by its exact `name`. A missing or misspelled name runs without approval.
- Never pass a client's object as `context`: an `interruptOn` field in it replaces yours and turns approval off.
- A checkpointer and a `thread_id` are required.
- Test that each sensitive tool pauses.

## Approve Tool Calls

```typescript
import { createAgent, humanInTheLoopMiddleware, tool, type Decision, type HITLRequest } from "langchain";
import { Command, MemorySaver } from "@langchain/langgraph";
import { z } from "zod";

const deleteFile = tool(async ({ path }) => `Deleted ${path}`, {
  name: "delete_file",
  description: "Delete a file",
  schema: z.object({ path: z.string() }),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [deleteFile],
  checkpointer: new MemorySaver(), // use a database checkpointer in production
  middleware: [
    humanInTheLoopMiddleware({
      interruptOn: { delete_file: { allowedDecisions: ["approve", "reject"] } },
    }),
  ],
});

// Replace with your review UI. Approve only after a person says yes.
const askHuman = async (name: string, args: Record<string, unknown>): Promise<Decision> => {
  console.log("Review:", name, args);
  return { type: "reject", message: "No reviewer is connected" };
};

const config = { configurable: { thread_id: "thread-1" } };
let result = await agent.invoke(
  { messages: [{ role: "user", content: "Delete a.txt" }] },
  config,
);

// The run can pause again after it resumes.
while (result.__interrupt__?.length) {
  const resume: Record<string, { decisions: Decision[] }> = {};
  // Parallel subagents can pause together, so answer every interrupt by its ID.
  for (const { id, value } of result.__interrupt__) {
    const decisions: Decision[] = [];
    for (const action of (value as HITLRequest).actionRequests) {
      decisions.push(await askHuman(action.name, action.args));
    }
    resume[id!] = { decisions }; // one decision per action, in the same order
  }
  result = await agent.invoke(new Command({ resume }), config);
}
console.log(result.messages.at(-1)?.text);
```

| Decision | Effect |
|---|---|
| `{ type: "approve" }` | Runs the tool as proposed |
| `{ type: "edit", editedAction: { name, args } }` | Runs it with a changed name or arguments |
| `{ type: "reject", message }` | Skips the tool and tells the model why |
| `{ type: "respond", message }` | Skips the tool and returns the message as a successful result. Use it for "ask the user" tools, never to deny |

- Do not resume with a plain `{ decisions }` when several interrupts are pending. It answers all of them, so one approval also approves actions that nobody saw.
- `interruptOn: { tool: true }` allows all four decisions.
- Before you resume, check on the server that this person may approve the action and owns the thread. Validate `editedAction`, or leave `edit` out.
- Add `when: (request) => boolean` to pause only for some arguments. It runs again on resume, so it must return the same result for the same call. If it returns `false` on resume, the tool runs even after a reject.
- `interruptMode: "per_call"` pauses once per tool call and is answered by interrupt ID, not with a `decisions` list. List it before retry and error-handling middleware, which could otherwise catch the pause.

## Pause Inside a Graph

```typescript
import {
  Command,
  END,
  interrupt,
  MemorySaver,
  START,
  StateGraph,
  StateSchema,
} from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({ action: z.string(), status: z.string().default("pending") });

const graph = new StateGraph(State)
  .addNode("review", async (state) => {
    // The node runs again from its first line on resume: put side effects after interrupt().
    const answer = interrupt({ action: state.action });
    return { status: answer?.approved === true ? "done" : "rejected" };
  })
  .addEdge(START, "review")
  .addEdge("review", END)
  .compile({ checkpointer: new MemorySaver() });

const config = { configurable: { thread_id: "thread-2" } };
await graph.invoke({ action: "delete a.txt" }, config);
const result = await graph.invoke(new Command({ resume: { approved: true } }), config);
console.log(result.status);
```

Do not catch the error that `interrupt()` throws; a `try`/`catch` around it stops the pause. The same applies to a `catch` in `wrapToolCall` (`tools.md`).
