# Persistence and Resume (TypeScript)

A checkpointer saves the state of a thread after every step. It gives you conversation memory, approval pauses, and resume after a failure.

| Need | Use |
|---|---|
| State of one conversation or job | Checkpointer + `thread_id` |
| Data shared across threads, such as user preferences | Store (`memory.md`) |

## Resume After a Failure

```typescript
import { END, MemorySaver, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({ order: z.string(), receipt: z.string().default("") });
let gatewayUp = false;

const graph = new StateGraph(State)
  .addNode("validate", async (state) => ({ order: state.order.trim() }))
  .addNode("charge", async (state) => {
    if (!gatewayUp) throw new Error("gateway unavailable");
    return { receipt: `receipt for ${state.order}` };
  })
  .addEdge(START, "validate")
  .addEdge("validate", "charge")
  .addEdge("charge", END)
  .compile({ checkpointer: new MemorySaver() });

const config = { configurable: { thread_id: "order-1" } };
try {
  await graph.invoke({ order: " A1 " }, config);
} catch {
  const { next } = await graph.getState(config);
  console.log("stopped before", next); // [ "charge" ]
}

gatewayUp = true;
const result = await graph.invoke(null, config); // null resumes
console.log(result.receipt);
```

- Nodes that finished before the failure do not run again. The failed node, and any parallel node that was still running, run again from the first line, so make their side effects idempotent.
- New input instead of a resume runs from `START` again, on top of the saved state.
- `getState(config).next` is empty when the run is complete.
- To resume from an `interrupt()`, pass `new Command({ resume })` instead (`human-in-the-loop.md`).

## Production Checkpointer

```typescript
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

const checkpointer = PostgresSaver.fromConnString(process.env.DATABASE_URL!);
await checkpointer.setup(); // creates and migrates the tables; run it at deploy time
```

- In a script or a deploy job, call `await checkpointer.end()` when done, or the open pool keeps the process running.
- `MemorySaver` loses everything on restart. Use it in tests only.
- `invoke(input, { ...config, durability: "sync" })` saves each step before the next starts. The default, `"async"`, can lose the most recent steps in a crash. `"exit"` saves only when the run ends, fails, or pauses, so a crash loses the whole run.
- Checkpoints grow with every step. Delete finished threads with `checkpointer.deleteThread(threadId)`.
- Anyone who can choose a `thread_id` can read that thread. Check on the server that it belongs to the caller.

## Inspect and Edit a Thread

```typescript
import { END, MemorySaver, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const graph = new StateGraph(new StateSchema({ count: z.number().default(0) }))
  .addNode("first", async (state) => ({ count: state.count + 1 }))
  .addNode("second", async (state) => ({ count: state.count * 10 }))
  .addEdge(START, "first")
  .addEdge("first", "second")
  .addEdge("second", END)
  .compile({ checkpointer: new MemorySaver() });

const config = { configurable: { thread_id: "t1" } };
await graph.invoke({ count: 1 }, config);

for await (const snapshot of graph.getStateHistory(config)) { // newest first
  if (snapshot.next[0] === "second") {
    // Creates a new checkpoint; the old one stays.
    const fork = await graph.updateState(snapshot.config, { count: 5 });
    console.log((await graph.invoke(null, fork)).count); // 50
    break;
  }
}
```

Running from an old checkpoint calls the later nodes again, with their model calls and side effects. `updateState` goes through reducers, so a list field is appended to.
