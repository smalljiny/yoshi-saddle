# Subgraphs (TypeScript)

A compiled graph can run inside another graph. Agents from `createAgent` are graphs too.

## Shared State: Add It as a Node

```typescript
import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const Shared = new StateSchema({ text: z.string() });

const clean = new StateGraph(Shared)
  .addNode("trim", async (state) => ({ text: state.text.trim() }))
  .addEdge(START, "trim")
  .addEdge("trim", END)
  .compile();

const graph = new StateGraph(Shared)
  .addNode("clean", clean)
  .addNode("shout", async (state) => ({ text: state.text.toUpperCase() }))
  .addEdge(START, "clean")
  .addEdge("clean", "shout")
  .addEdge("shout", END)
  .compile();

console.log((await graph.invoke({ text: "  hi " })).text);
```

A subgraph that shares an appending field returns the whole list, and the parent appends it again. `MessagesValue` avoids duplicates by message ID; for your own list reducers, use different state as below.

## Different State: Call It in a Node

```typescript
import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const summarize = new StateGraph(
  new StateSchema({ document: z.string(), summary: z.string().default("") }),
)
  .addNode("shorten", async (state) => ({ summary: state.document.slice(0, 5) }))
  .addEdge(START, "shorten")
  .addEdge("shorten", END)
  .compile();

const graph = new StateGraph(new StateSchema({ input: z.string(), output: z.string().default("") }))
  .addNode("run_summary", async (state) => {
    const { summary } = await summarize.invoke({ document: state.input });
    return { output: summary };
  })
  .addEdge(START, "run_summary")
  .addEdge("run_summary", END)
  .compile();

console.log((await graph.invoke({ input: "Hello world" })).output);
```

## Go to a Parent Node

A node inside a subgraph can send the run to a node of the parent graph:

```typescript
import { Command, END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const Draft = new StateSchema({ text: z.string() });

const review = new StateGraph(Draft)
  .addNode(
    "check",
    // Without graph: Command.PARENT, goto looks for the node inside this subgraph.
    async (state) =>
      new Command({ goto: "publish", update: { text: state.text.trim() }, graph: Command.PARENT }),
  )
  .addEdge(START, "check")
  .compile();

const graph = new StateGraph(Draft)
  .addNode("review", review, { ends: ["publish"] })
  .addNode("publish", async (state) => ({ text: `Published: ${state.text}` }))
  .addEdge(START, "review")
  .addEdge("publish", END)
  .compile();

console.log((await graph.invoke({ text: " hi " })).text);
```

## What a Subgraph Remembers

Set the checkpointer on the parent only. The subgraph's `compile({ checkpointer })` value decides what it keeps:

| Value | Behavior |
|---|---|
| not set | Starts fresh on every call. `interrupt()` and resume work through the parent. Use this by default |
| `true` | Keeps its state across runs of the calling node on the same thread. Call it once per node run: several calls in one node are matched by call order, and parallel calls overwrite each other |
| `false` | Never saved. Do not use `interrupt()` in it: the answer is lost without an error |

After an `interrupt()` inside a subgraph that a node calls, that parent node runs again from its first line.

To see the steps inside a subgraph, stream with `subgraphs: true` (`streaming.md`).
