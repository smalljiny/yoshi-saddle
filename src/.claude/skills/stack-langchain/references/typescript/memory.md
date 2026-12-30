# Memory (TypeScript)

| Memory | Scope | Needs |
|---|---|---|
| Short-term: messages and state | One thread | `checkpointer` and `thread_id` |
| Long-term: saved facts | Shared across threads | `store` and a namespace per user |

## Remember a Conversation

```typescript
import { createAgent } from "langchain";
import { MemorySaver } from "@langchain/langgraph";

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [],
  checkpointer: new MemorySaver(), // tests only; see persistence.md for production
});

const config = { configurable: { thread_id: "conversation-1" } };
await agent.invoke({ messages: [{ role: "user", content: "My name is Kim." }] }, config);
const result = await agent.invoke(
  { messages: [{ role: "user", content: "What is my name?" }] }, // send only the new message
  config,
);
console.log(result.messages.length); // 4
```

Without `thread_id` a run with a checkpointer fails; without a checkpointer it forgets everything. For long conversations, see `context.md`.

## Remember Facts Across Conversations

```typescript
import { createAgent, tool, type ToolRuntime } from "langchain";
import { InMemoryStore } from "@langchain/langgraph";
import { z } from "zod";

const contextSchema = z.object({ userId: z.string() });
type Runtime = ToolRuntime<unknown, z.infer<typeof contextSchema>>;
const store = new InMemoryStore(); // tests only

// The namespace comes from the run context, so the model cannot pick another user.
const namespace = (runtime: Runtime) => ["users", runtime.context.userId, "facts"];

const saveFact = tool(
  async ({ key, fact }, runtime: Runtime) => {
    await store.put(namespace(runtime), key, { fact });
    return "Saved";
  },
  {
    name: "save_fact",
    description: "Save a lasting fact about the user",
    schema: z.object({ key: z.string(), fact: z.string() }),
  },
);

const readFacts = tool(
  async (_input, runtime: Runtime) => {
    const items = await store.search(namespace(runtime), { limit: 20 });
    return items.map((item) => item.value.fact).join("\n") || "Nothing saved";
  },
  { name: "read_facts", description: "Read saved facts about the user", schema: z.object({}) },
);

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [saveFact, readFacts],
  contextSchema,
  store,
});
await agent.invoke(
  { messages: [{ role: "user", content: "Remember that I like tea" }] },
  { context: { userId: "user-1" } }, // set by your server after sign-in
);
```

- The tools use the `store` variable because the type of `runtime.store` has no `put` or `search`.
- `search` matches a namespace prefix: `["users"]` returns the data of every user. Always pass the user's full namespace.
- A namespace label cannot be empty or contain `.` or `:`, and `PostgresStore` also rejects `_`, `%`, and `\`. Use an ID such as a UUID, not an email address.
- `put` replaces the whole value of a key.
- `search` returns 10 items unless you set `limit`.
- To search by meaning, create the store with `index: { embeddings, dims }` and pass `query`. Without an index, `InMemoryStore` ignores `query`, and `PostgresStore` does a plain text search.
- Saved text goes back into later prompts. Let users see and delete (`store.delete(namespace, key)`) what is saved, and do not save secrets.

## Production Store

```typescript
import { PostgresStore } from "@langchain/langgraph-checkpoint-postgres/store";

const store = PostgresStore.fromConnString(process.env.DATABASE_URL!);
await store.setup(); // creates and migrates the tables; run it at deploy time
```

In a script or a deploy job, call `await store.stop()` when done, or the open pool keeps the process running.
