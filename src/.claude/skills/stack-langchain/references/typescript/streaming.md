# Streaming (TypeScript)

| `streamMode` | Yields | Use for |
|---|---|---|
| `messages` | `[token, metadata]` | Text as the model writes it |
| `updates` | `{ nodeName: update }` after each step | Progress, tool results, interrupts |
| `custom` | What your code sends to `runtime.writer` | Progress inside a tool |
| `values` | The whole state after each step, or only `{ __interrupt__ }` at a pause | The final state |

```typescript
import { AIMessage, createAgent, tool, type ToolRuntime } from "langchain";
import { z } from "zod";

const search = tool(
  async ({ query }, runtime: ToolRuntime) => {
    runtime.writer?.({ status: `Searching for ${query}` });
    return `Results for ${query}`;
  },
  { name: "search", description: "Search the web", schema: z.object({ query: z.string() }) },
);

const agent = createAgent({ model: "anthropic:claude-sonnet-5-6", tools: [search] });

const stream = await agent.stream(
  { messages: [{ role: "user", content: "Search for otters" }] },
  { streamMode: ["messages", "custom"] },
);
for await (const [mode, data] of stream) {
  if (mode === "custom") {
    console.log(data);
  } else {
    const [token] = data;
    // Skips tool results. AIMessage covers chunks and whole replies written by middleware.
    if (AIMessage.isInstance(token)) process.stdout.write(token.text);
  }
}
```

- With one mode as a string, each chunk is the data itself. With an array, it is `[mode, data]`.
- `subgraphs: true` puts the namespace first: `[namespace, data]`, or `[namespace, mode, data]` with an array.
- A model called directly inside a tool also shows up in `messages`, with `metadata.langgraph_node === "tools"`. Give that model `tags: ["nostream"]` to leave it out. Tokens of a subagent show up only with `subgraphs: true`.
- An interrupt does not throw. Look for `__interrupt__` in `updates` chunks (`human-in-the-loop.md`).
- An error in the run throws inside the `for await` loop, after part of the text was already sent.
- Pass `signal` to stop the run when the client disconnects. A tool that is already running continues unless it checks `runtime.signal`.
- Text goes to the user before `afterModel` checks run (`middleware.md`).
- Do not use `streamEvents` with `version: "v3"` on agents and graphs. It is deprecated.
