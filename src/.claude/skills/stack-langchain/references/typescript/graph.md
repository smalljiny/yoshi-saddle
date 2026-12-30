# Graphs (TypeScript)

Use a LangGraph graph when your code, not the model, decides the order of the steps.

```typescript
import {
  END,
  type GraphNode,
  MessagesValue,
  ReducedValue,
  START,
  StateGraph,
  StateSchema,
} from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({
  messages: MessagesValue, // appends, and replaces a message that has the same id
  topic: z.string(), // no reducer: the last write wins
  notes: new ReducedValue(z.array(z.string()).default(() => []), {
    reducer: (current: string[], update: string[]) => current.concat(update),
  }),
});

const research: GraphNode<typeof State> = async (state) => ({ notes: [`fact about ${state.topic}`] });
const write: GraphNode<typeof State> = async (state) => ({
  messages: [{ role: "ai", content: state.notes.join("; ") }],
});

const graph = new StateGraph(State)
  .addNode("research", research)
  .addNode("write", write)
  .addEdge(START, "research")
  .addConditionalEdges("research", (state) => (state.notes.length < 2 ? "research" : "write"), [
    "research",
    "write",
  ])
  .addEdge("write", END)
  .compile();

const result = await graph.invoke({ topic: "otters" });
console.log(result.messages.at(-1)?.text);
```

- A node returns only the fields it changes. Do not mutate `state`.
- A field without a value is `undefined`, with no error even when its schema requires it. Pass it in the input or give it a `default`.
- Two parallel nodes that write the same field in one step need a reducer on it; without one the run fails with `InvalidUpdateError`.
- An empty array does not clear a field that appends. Return `new Overwrite([])`.
- Use names for nodes that differ from the state fields.
- A loop needs an exit condition in the state. `recursionLimit` (default 25 steps) only stops a runaway graph with an error.

## Update and Route in One Step

```typescript
import { Command, END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({ text: z.string(), label: z.string().default("") });

const graph = new StateGraph(State)
  .addNode(
    "classify",
    async (state) => {
      const label = state.text.includes("refund") ? "billing" : "general";
      return new Command({ update: { label }, goto: label });
    },
    { ends: ["billing", "general"] }, // required: lists where goto can lead
  )
  .addNode("billing", async () => ({ text: "Sent to billing" }))
  .addNode("general", async () => ({ text: "Sent to support" }))
  .addEdge(START, "classify")
  .addEdge("billing", END)
  .addEdge("general", END)
  .compile();

console.log((await graph.invoke({ text: "I want a refund" })).text);
```

`goto` adds to the static edges of a node and does not replace them, so do not also give that node an `addEdge`.

## Fan Out over a List

```typescript
import { END, ReducedValue, Send, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({
  items: z.array(z.string()),
  results: new ReducedValue(z.array(z.string()).default(() => []), {
    reducer: (current: string[], update: string[]) => current.concat(update),
  }),
});

const graph = new StateGraph(State)
  // The node receives the Send payload, not the graph state.
  .addNode("process", async (input: { item: string }) => ({ results: [input.item.toUpperCase()] }))
  .addConditionalEdges(START, (state) => state.items.map((item) => new Send("process", { item })), [
    "process",
  ])
  .addEdge("process", END)
  .compile();

const result = await graph.invoke({ items: ["a", "b", "c"] }, { maxConcurrency: 2 });
console.log(result.results);
```

## Retries, Timeouts, and Failures

```typescript
import { Command, END, type NodeError, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

const State = new StateSchema({ status: z.string().default("new") });

const graph = new StateGraph(State)
  .addNode(
    "charge",
    async (): Promise<{ status: string }> => {
      throw new Error("gateway unavailable");
    },
    {
      retryPolicy: { maxAttempts: 2, initialInterval: 100 },
      timeout: 30_000, // milliseconds per attempt
      errorHandler: (_state: unknown, error: NodeError) => // after the last attempt
        new Command({ update: { status: `failed: ${error.error.message}` }, goto: "notify" }),
    },
  )
  .addNode("notify", async () => ({}))
  .addEdge(START, "charge")
  .addEdge("notify", END)
  .compile();

console.log((await graph.invoke({})).status);
```

- The default policy also retries programming errors such as `TypeError`, but not errors with an HTTP status of 400 to 407 or 409. Set `retryOn` to choose.
- The `goto` of an `errorHandler` works without `ends`.
- A timeout does not stop the node's code: the old attempt keeps running while the retry starts. Pass `runtime.signal` (`runtime` is the node's second argument) to `fetch` and SDK calls.
- A retry runs the whole node again. Give payments, emails, and other external writes an idempotency key. Derive it from saved state, such as the order ID: a random key made inside the node changes on every attempt.
