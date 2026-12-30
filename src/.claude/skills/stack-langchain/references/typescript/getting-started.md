# Getting Started (TypeScript)

## Install

Requires Node.js 22 or later.

```bash
npm install langchain @langchain/core zod

# One package per model provider
npm install @langchain/anthropic   # Claude
npm install @langchain/openai      # OpenAI and Azure OpenAI
npm install @langchain/google      # Gemini
npm install @langchain/aws         # Bedrock

# Only when you build graphs yourself or need persistence
npm install @langchain/langgraph @langchain/langgraph-checkpoint-postgres

# Only for Deep Agents
npm install deepagents
```

Keep a single copy of `@langchain/core` in the dependency tree (`npm ls @langchain/core`). Two copies break `instanceof` checks and message types.

Set the key of the provider you use: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GOOGLE_API_KEY`. Azure and Bedrock settings are in `models.md`.

## First Agent

```typescript
import { createAgent, tool } from "langchain";
import { z } from "zod";

const getWeather = tool(async ({ city }) => `Weather in ${city}: sunny, 22°C`, {
  name: "get_weather",
  description: "Get the current weather for a city",
  schema: z.object({ city: z.string().describe("City name") }),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [getWeather],
  systemPrompt: "You are a concise weather assistant.",
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "What's the weather in Tokyo?" }],
});
console.log(result.messages.at(-1)?.text);
```

- `createAgent` runs the loop: call the model, run the tools it asks for, repeat until it answers.
- A `provider:model` string creates the model. Pass a model instance when you need to set options (`models.md`).
- Read text with `.text`. `.content` can be an array of blocks.

## Remember the Conversation

Add a checkpointer and pass the same `thread_id` on every call of one conversation.

```typescript
import { createAgent } from "langchain";
import { MemorySaver } from "@langchain/langgraph";

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [],
  checkpointer: new MemorySaver(), // in-process only; use a database checkpointer in production
});

const config = { configurable: { thread_id: "user-123" } };
await agent.invoke({ messages: [{ role: "user", content: "My name is Alice." }] }, config);
const reply = await agent.invoke({ messages: [{ role: "user", content: "What's my name?" }] }, config);
console.log(reply.messages.length); // 4: both turns are in the thread
```

## Stream Tokens

```typescript
import { createAgent } from "langchain";

const agent = createAgent({ model: "anthropic:claude-sonnet-5-6", tools: [] });

const stream = await agent.stream(
  { messages: [{ role: "user", content: "Tell me a short joke." }] },
  { streamMode: "messages" },
);
for await (const [token] of stream) {
  process.stdout.write(token.text);
}
```

## Test Without an API Key

`fakeModel` from `langchain` replays scripted replies, so agent tests need no network.

```typescript
import { AIMessage, createAgent, fakeModel, tool } from "langchain";
import { z } from "zod";

const add = tool(async ({ a, b }) => String(a + b), {
  name: "add",
  description: "Add two numbers",
  schema: z.object({ a: z.number(), b: z.number() }),
});

const model = fakeModel()
  .respondWithTools([{ name: "add", args: { a: 2, b: 3 } }])
  .respond(new AIMessage("The sum is 5."));

const agent = createAgent({ model, tools: [add] });
const result = await agent.invoke({ messages: [{ role: "user", content: "2 + 3?" }] });
console.log(result.messages.map((m) => m.text)); // [..., "5", "The sum is 5."]
```
