# Persistence

Saving and restoring graph state.

## Checkpointer Basics

```typescript
import { MemorySaver } from "@langchain/langgraph";

const checkpointer = new MemorySaver();
const graph = workflow.compile({ checkpointer });

// State automatically saved after each step
const result = await graph.invoke(input, {
  configurable: { thread_id: "thread-1" },
});
```

## Production Checkpointers

### PostgreSQL

```typescript
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

const checkpointer = PostgresSaver.fromConnString(
  "postgresql://user:pass@localhost:5432/db"
);
await checkpointer.setup(); // Creates the tables. Needed the first time

const graph = workflow.compile({ checkpointer });
```

### SQLite

```typescript
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";

const checkpointer = SqliteSaver.fromConnString("./checkpoints.db");
```

## Checkpoint Operations

### Get State

```typescript
const state = await graph.getState({
  configurable: { thread_id: "thread-1" },
});

console.log(state.values);  // Current state
console.log(state.next);    // Next node(s) to execute
```

### Get History

```typescript
const history = graph.getStateHistory({
  configurable: { thread_id: "thread-1" },
});

for await (const snapshot of history) {
  console.log(snapshot.config.configurable?.checkpoint_id);
  console.log(snapshot.values);
}
```

### Update State

```typescript
await graph.updateState(
  { configurable: { thread_id: "thread-1" } },
  { messages: [new AIMessage("Updated")] }
);
```

### Resume from Checkpoint

```typescript
// Get specific checkpoint
const state = await graph.getState({
  configurable: {
    thread_id: "thread-1",
    checkpoint_id: "checkpoint-abc",
  },
});

// Resume from that point
const result = await graph.invoke(null, {
  configurable: {
    thread_id: "thread-1",
    checkpoint_id: "checkpoint-abc",
  },
});
```

## Thread Management

### List Threads

```typescript
// list() returns every checkpoint, so collect the distinct threads
const threadIds = new Set<string>();

for await (const { config } of checkpointer.list({})) {
  const threadId = config.configurable?.thread_id;
  if (typeof threadId === "string") threadIds.add(threadId);
}
```

### Delete Thread

```typescript
await checkpointer.deleteThread("thread-1");
```

## Store (Long-term Memory)

```typescript
import { PostgresStore } from "@langchain/langgraph-checkpoint-postgres/store";

// For development, use `new InMemoryStore()` from "@langchain/langgraph"
const store = PostgresStore.fromConnString(connectionString);
await store.setup(); // Creates the tables. Needed the first time

const graph = workflow.compile({
  checkpointer,
  store,
});
```

## Namespace Patterns

```typescript
// Per-user data
await store.put(["users", userId], "preferences", data);

// Per-organization
await store.put(["orgs", orgId, "users", userId], "profile", data);

// Shared knowledge
await store.put(["global", "knowledge"], "facts", data);
```

## Error Recovery

```typescript
try {
  await graph.invoke(input, config);
} catch (error) {
  // Get last successful state
  const state = await graph.getState(config);

  if (state.next.length > 0) {
    // Resume from last checkpoint
    await graph.invoke(null, config);
  }
}
```

## Checkpoint Metadata

```typescript
const result = await graph.invoke(input, {
  configurable: {
    thread_id: "thread-1",
    checkpoint_ns: "production",
  },
  metadata: {
    user_id: "user-123",
    session_id: "session-abc",
  },
});
```
