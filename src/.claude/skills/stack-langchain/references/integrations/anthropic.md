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
  // Optional; thinking tokens count toward this limit
  maxTokens: 16000,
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
  process.stdout.write(chunk.text); // chunk.content is an array of blocks on models that always think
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

With `ChatAnthropic`, pass `method: "jsonSchema"`. The default method, `functionCalling`, does not suit Claude Opus 5.6 and Claude Sonnet 5.6, which return a 400 on forced `tool_choice`: a release that knows these models sends the tool without forcing it and throws when the model does not call it, and an older release can still force the call.

```typescript
const schema = z.object({
  answer: z.string(),
  confidence: z.number(),
});

const structuredModel = model.withStructuredOutput(schema, { method: "jsonSchema" });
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
    display: "summarized", // the default returns empty thinking text
  },
  outputConfig: { effort: "medium" }, // low | medium (default) | high | xhigh | max
});
```

Claude Opus 5.6 and Claude Sonnet 5.6 always think. For both:

- Omit `thinking` or use `adaptive`; `disabled` and a fixed budget are rejected. Lower `effort` to think less.
- Do not set `temperature`, `topP`, or `topK`.
- At `xhigh` or `max` effort, start `maxTokens` at 64000 and stream; for agentic coding, start at 128000 and stream.
- Claude Opus 5.6 requires 30-day data retention, unless the organization is eligible to use it under zero data retention.

## Configuration Options

```typescript
const model = new ChatAnthropic({
  model: "claude-sonnet-5-6",
  maxTokens: 16000,        // Max output tokens, thinking included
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
