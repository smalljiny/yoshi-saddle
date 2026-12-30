# Structured Output

Receive LLM output in structured schema format.

## Basic Usage

With `ChatAnthropic`, pass `method: "jsonSchema"`. The default method, `functionCalling`, does not suit Claude Opus 5.6 and Claude Sonnet 5.6, which return a 400 on forced `tool_choice`: a release that knows these models sends the tool without forcing it and throws when the model does not call it, and an older release can still force the call. With `ChatBedrockConverse`, see `../integrations/bedrock.md`.

```typescript
import { z } from "zod";
import { ChatAnthropic } from "@langchain/anthropic";

const model = new ChatAnthropic({ model: "claude-sonnet-5-6" });

const responseSchema = z.object({
  answer: z.string().describe("The answer to the question"),
  confidence: z.number().min(0).max(1).describe("Confidence score"),
  sources: z.array(z.string()).describe("Source references"),
});

const structuredModel = model.withStructuredOutput(responseSchema, { method: "jsonSchema" });

const result = await structuredModel.invoke("What is LangChain?");
// { answer: "...", confidence: 0.95, sources: ["..."] }
```

## Complex Schema

```typescript
const analysisSchema = z.object({
  sentiment: z.enum(["positive", "negative", "neutral"]),
  topics: z.array(z.object({
    name: z.string(),
    relevance: z.number(),
  })),
  summary: z.string(),
  metadata: z.object({
    wordCount: z.number(),
    language: z.string(),
  }),
});

const analyzer = model.withStructuredOutput(analysisSchema, { method: "jsonSchema" });
const analysis = await analyzer.invoke("Analyze this text: ...");
```

## With Method Option

```typescript
// JSON schema: the API constrains the output to the schema. Use this with Claude.
const jsonSchemaModel = model.withStructuredOutput(schema, {
  method: "jsonSchema",
});

// Function calling: the default for ChatAnthropic. Do not use it with
// Claude Opus 5.6 or Claude Sonnet 5.6 (see Basic Usage).
const fcModel = model.withStructuredOutput(schema, {
  method: "functionCalling",
});
```

## Include Raw Response

```typescript
const modelWithRaw = model.withStructuredOutput(schema, {
  method: "jsonSchema",
  includeRaw: true,
});

const result = await modelWithRaw.invoke("...");
// result.raw - original response
// result.parsed - structured output
```

## Enum Outputs

```typescript
const classificationSchema = z.object({
  category: z.enum(["bug_report", "feature_request", "question", "other"]),
});

const classifier = model.withStructuredOutput(classificationSchema, { method: "jsonSchema" });
const { category } = await classifier.invoke("I found an error in the code");
// "bug_report"
```

## Optional Fields

```typescript
const flexibleSchema = z.object({
  required: z.string(),
  optional: z.string().optional(),
  withDefault: z.string().default("default value"),
});
```

## Array Output

```typescript
const listSchema = z.object({
  items: z.array(z.object({
    title: z.string(),
    description: z.string(),
  })),
});

const listModel = model.withStructuredOutput(listSchema, { method: "jsonSchema" });
const { items } = await listModel.invoke("List 3 programming languages");
```

## In Agent Context

```typescript
const extractorTool = tool(
  async ({ text }) => {
    const extractor = model.withStructuredOutput(entitySchema, { method: "jsonSchema" });
    const entities = await extractor.invoke(`Extract entities from: ${text}`);
    return JSON.stringify(entities);
  },
  {
    name: "extract_entities",
    description: "Extract structured entities from text",
    schema: z.object({ text: z.string() }),
  }
);
```

## Error Handling

```typescript
try {
  const result = await structuredModel.invoke(prompt);
} catch (error) {
  if (error.message.includes("parsing")) {
    // Handle parsing error
    console.log("Failed to parse structured output");
  }
}
```

## Best Practices

1. **Descriptive field names**: Self-documenting schemas
2. **Use `.describe()`**: Help the model understand each field
3. **Reasonable constraints**: `.min()`, `.max()`, `.length()`
4. **Default values**: For optional fields
5. **Test edge cases**: Empty inputs, long texts
