# Anthropic Integration (Claude)

## Installation

```bash
npm install @langchain/anthropic
```

## Basic Usage

```typescript
import { ChatAnthropic } from "@langchain/anthropic";

const model = new ChatAnthropic({
  model: "claude-sonnet-5-6",
  // Optional
  maxTokens: 4096,
});

const response = await model.invoke("Hello!");
console.log(response.content);
```

## Available Models

| Model | Use Case |
|-------|----------|
| `claude-sonnet-5-6` | Balanced performance (recommended) |
| `claude-opus-5-6` | Most capable, complex tasks |
| `claude-haiku-5-5` | Fast, simple tasks |

## With System Message

```typescript
import { SystemMessage, HumanMessage } from "@langchain/core/messages";

const response = await model.invoke([
  new SystemMessage("You are a helpful assistant."),
  new HumanMessage("Hello!"),
]);
```

## Streaming

```typescript
const stream = await model.stream("Tell me a story");

for await (const chunk of stream) {
  process.stdout.write(chunk.content);
}
```

## Tool Calling

```typescript
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const weatherTool = tool(
  async ({ city }) => `Weather in ${city}: Sunny`,
  {
    name: "get_weather",
    description: "Get weather for a city",
    schema: z.object({ city: z.string() }),
  }
);

const modelWithTools = model.bindTools([weatherTool]);
const response = await modelWithTools.invoke("What's the weather in Tokyo?");

if (response.tool_calls?.length) {
  console.log("Tool call:", response.tool_calls[0]);
}
```

## Structured Output

Claude Sonnet 5.6 returns a 400 on forced `tool_choice`. When the installed `@langchain/anthropic` release does not know this model ID, `withStructuredOutput` can still force a tool call: upgrade the package, or use its JSON schema method.

```typescript
const schema = z.object({
  answer: z.string(),
  confidence: z.number(),
});

const structuredModel = model.withStructuredOutput(schema);
const result = await structuredModel.invoke("What is 2+2?");
// { answer: "4", confidence: 1.0 }
```

## With React Agent

```typescript
import { createReactAgent } from "@langchain/langgraph/prebuilt";

const agent = createReactAgent({
  llm: new ChatAnthropic({ model: "claude-sonnet-5-6" }),
  tools: [weatherTool],
});
```

## Adaptive Thinking (Claude)

```typescript
const model = new ChatAnthropic({
  model: "claude-sonnet-5-6",
  thinking: {
    type: "adaptive",
  },
});
```

## Configuration Options

```typescript
const model = new ChatAnthropic({
  model: "claude-sonnet-5-6",
  maxTokens: 4096,         // Max output tokens
  stopSequences: ["END"],  // Stop generation
});
```

## Environment Variable

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

## Error Handling

```typescript
try {
  const response = await model.invoke(prompt);
} catch (error) {
  if (error.status === 429) {
    console.log("Rate limited");
  } else if (error.status === 401) {
    console.log("Invalid API key");
  }
}
```
