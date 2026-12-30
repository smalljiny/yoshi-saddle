# AWS Bedrock Integration

## Installation

```bash
npm install @langchain/aws
```

## Basic Usage

```typescript
import { ChatBedrockConverse } from "@langchain/aws";

const model = new ChatBedrockConverse({
  model: "global.anthropic.claude-sonnet-5-6",
  region: "us-east-1",
});

const response = await model.invoke("Hello!");
```

## Available Models

```
global.anthropic.claude-opus-5-6
global.anthropic.claude-sonnet-5-6
global.anthropic.claude-haiku-5-5
amazon.titan-text-express-v1
meta.llama3-70b-instruct-v1:0
```

- Claude IDs need an inference-profile prefix such as `global.` or `us.` in most regions; the base ID returns a 400. List the profiles in a region with `aws bedrock list-inference-profiles --region <region>`.
- Claude Opus 5.6 requires 30-day data retention on Bedrock too, unless the organization is eligible to use it under zero data retention.
- Current Claude models reject `temperature`, `top_p`, and `top_k`; do not set them.

## Configuration

```typescript
const model = new ChatBedrockConverse({
  model: "global.anthropic.claude-sonnet-5-6",
  region: "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  maxTokens: 16000, // thinking tokens count toward this limit
});
```

## With AWS Profile

```typescript
import { fromIni } from "@aws-sdk/credential-providers";

const model = new ChatBedrockConverse({
  model: "global.anthropic.claude-sonnet-5-6",
  region: "us-east-1",
  credentials: fromIni({ profile: "my-profile" }),
});
```

## Tool Calling

```typescript
const modelWithTools = model.bindTools([myTool]);
```

## Structured Output

`ChatBedrockConverse.withStructuredOutput` forces a tool call for every Claude model, and Claude Opus 5.6 and Claude Sonnet 5.6 return a 400 on that. Set `supportsToolChoiceValues` so that it does not force the call, and name the tool in the prompt. It throws when the model does not call the tool, so handle that case.

```typescript
const model = new ChatBedrockConverse({
  model: "global.anthropic.claude-sonnet-5-6",
  region: "us-east-1",
  supportsToolChoiceValues: ["auto"],
});

const structuredModel = model.withStructuredOutput(schema, { name: "extract" });
const result = await structuredModel.invoke("Use the extract tool. What is 2+2?");
```

## Streaming

```typescript
const stream = await model.stream("Tell me a story");

for await (const chunk of stream) {
  process.stdout.write(chunk.text); // chunk.content can be an array of blocks
}
```

## Environment Variables

```bash
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1
```

## With React Agent

```typescript
import { createReactAgent } from "@langchain/langgraph/prebuilt";

const agent = createReactAgent({
  llm: new ChatBedrockConverse({
    model: "global.anthropic.claude-sonnet-5-6",
    region: "us-east-1",
  }),
  tools: [myTool],
});
```
