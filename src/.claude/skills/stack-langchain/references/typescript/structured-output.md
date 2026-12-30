# Structured Output (TypeScript)

## From an Agent

Pass a Zod schema as `responseFormat` and read `structuredResponse`.

```typescript
import { createAgent } from "langchain";
import { z } from "zod";

const Contact = z.object({
  name: z.string().describe("Full name"),
  email: z.string().describe("Email address"),
});

const agent = createAgent({
  model: "anthropic:claude-sonnet-5-6",
  tools: [],
  responseFormat: Contact,
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "Extract: Jane Doe, jane@example.com" }],
});
console.log(result.structuredResponse.email);
```

| `responseFormat` | How it works | Use when |
|---|---|---|
| the schema itself | Native structured output if the model's profile has it, otherwise a tool call | Default |
| `providerStrategy(schema)` | Always native | The provider supports it and you want an error otherwise |
| `toolStrategy(schema)` | The model calls an extra tool whose arguments are the answer | The model has no native support, or you pass several schemas |

With Claude models:

- `toolStrategy` forces a tool call. Claude Opus and Claude Sonnet 5.5 and 5.6 reject that. Pass the schema itself to the 5.6 models and `providerStrategy(schema)` to the 5.5 models.
- `createAgent` sends the schema unchanged, and Claude rejects numeric and length limits. Leave out `.int()`, `.min()`, `.max()`, and `.multipleOf()`, state the limit in `.describe()`, and check it in code. `withStructuredOutput` below converts these limits for you.

## Validation Errors with toolStrategy

By default a wrong answer goes back to the model as a tool message, and the model tries again.

```typescript
import { createAgent, toolStrategy } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

const Rating = z.object({ rating: z.number().min(1).max(5), comment: z.string() });

const agent = createAgent({
  model: new ChatOpenAI({ model: "gpt-6-luna", useResponsesApi: true }),
  tools: [],
  responseFormat: toolStrategy(Rating, {
    handleError: "Give a rating from 1 to 5 and a comment.", // true (default) | false | string | function
  }),
});
const result = await agent.invoke({ messages: [{ role: "user", content: "Great product!" }] });
console.log(result.structuredResponse.rating);
```

`handleError: false` throws instead. A message without a limit can loop, so set a call limit (`create-agent.md`).

## From a Model

```typescript
import { ChatAnthropic } from "@langchain/anthropic";
import { z } from "zod";

const Sentiment = z.object({ label: z.enum(["positive", "negative", "neutral"]) });

const model = new ChatAnthropic({ model: "claude-haiku-5-5" });
const classify = model.withStructuredOutput(Sentiment, { method: "jsonSchema", includeRaw: true });
const { parsed, raw } = await classify.invoke("I love this!");
console.log(parsed?.label, raw.response_metadata);
```

- With `ChatAnthropic`, pass `method: "jsonSchema"`. With `ChatBedrockConverse`, see `models.md`.
- `includeRaw: true` keeps the message, so you can read token usage and see why parsing failed (`parsed` is then `null`).

## Schema Design

- Describe every field. The description is the instruction the model gets.
- Use `z.enum` for fixed choices, and `.nullable()` for a value that can be missing. A required field makes the model invent one.
- Validation checks the shape, not the truth. Check IDs and amounts against your own data.
