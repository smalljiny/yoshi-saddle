# Model Providers (TypeScript)

Check a model's retirement date on the provider's own page before you use it. Examples in framework docs can name retired models.

| Provider | Package | Class | Default choice | Stronger |
|---|---|---|---|---|
| Anthropic | `@langchain/anthropic` | `ChatAnthropic` | `claude-sonnet-5-6` | `claude-opus-5-6` |
| OpenAI | `@langchain/openai` | `ChatOpenAI` | `gpt-6-luna` | `gpt-6.2-sol` |
| Google | `@langchain/google` | `ChatGoogle` | `gemini-4-neon` | `gemini-4-carbon` |
| Azure OpenAI | `@langchain/openai` | `AzureChatOpenAI` | your deployment | |
| AWS Bedrock | `@langchain/aws` | `ChatBedrockConverse` | `global.anthropic.claude-sonnet-5-6` | `global.anthropic.claude-opus-5-6` |

## Shared Interface

```typescript
import { initChatModel } from "langchain";

const model = await initChatModel("openai:gpt-6-luna");

const reply = await model.invoke("Say hello.");
console.log(reply.text, reply.usage_metadata?.total_tokens);

for await (const chunk of await model.stream("Tell me a story.")) {
  process.stdout.write(chunk.text);
}
```

- Always write the `provider:` prefix. A bare `gemini-…` name resolves to the legacy `google-vertexai` provider, and a bare `gpt-6…` name fails with `Unable to infer model provider`.
- Provider names: `anthropic`, `openai`, `google`, `azure_openai`, `bedrock`.
- Every class below has the same `invoke`, `stream`, `batch`, `bindTools`, and `withStructuredOutput`.

## Anthropic

```typescript
import { ChatAnthropic } from "@langchain/anthropic";

const model = new ChatAnthropic({
  model: "claude-sonnet-5-6",
  maxTokens: 16000, // thinking tokens count toward this limit
  thinking: { type: "adaptive", display: "summarized" }, // the default returns empty thinking text
  outputConfig: { effort: "medium" }, // low | medium (default) | high | xhigh | max
});
```

Claude Opus 5.6 and Claude Sonnet 5.6 always think. For both:

- Omit `thinking` or use `adaptive`; `disabled` and a fixed budget are rejected. Lower `effort` to think less.
- Do not set `temperature`, `topP`, or `topK`.
- At `xhigh` or `max` effort, start `maxTokens` at 64000 and stream.
- Claude Opus 5.6 requires 30-day data retention, unless the organization is eligible to use it under zero data retention.

They also reject a forced `tool_choice`, which the default structured output method relies on. Pass `method: "jsonSchema"`:

```typescript
import { ChatAnthropic } from "@langchain/anthropic";
import { z } from "zod";

const Answer = z.object({ answer: z.string(), confidence: z.number() });
const model = new ChatAnthropic({ model: "claude-sonnet-5-6" });
const structured = model.withStructuredOutput(Answer, { method: "jsonSchema" });
const result = await structured.invoke("What is 2+2?");
console.log(result.answer);
```

## OpenAI

```typescript
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

const model = new ChatOpenAI({
  model: "gpt-6-luna",
  reasoning: { effort: "low" },
  timeout: 60_000,
  maxRetries: 2,
});

const Answer = z.object({ answer: z.string(), sources: z.array(z.string()) });
const result = await model.withStructuredOutput(Answer).invoke("What is LangChain?");
console.log(result.sources);
```

- Tool calls with GPT-6 models need the Responses API. An `openai:` model string in `createAgent` uses it. With `new ChatOpenAI(...)` or `initChatModel(name, ...)`, set `useResponsesApi: true` yourself.
- Set `configuration: { baseURL }` for an OpenAI-compatible proxy.

## Google Gemini

`@langchain/google` replaces the two older Google packages (`…-genai` and `…-vertexai`).

```typescript
import { ChatGoogle } from "@langchain/google/node"; // "@langchain/google" on web and edge runtimes

const model = new ChatGoogle({
  model: "gemini-4-neon",
  maxOutputTokens: 8192,
});
```

- An API key (`GOOGLE_API_KEY`) selects the Gemini API. Google Cloud credentials (`GOOGLE_APPLICATION_CREDENTIALS`) select Google Cloud. Add `platformType: "gcp"` to use an API key with Google Cloud.
- Leave `temperature`, `topP`, and `topK` at their defaults.

## Azure OpenAI

```typescript
import { AzureChatOpenAI } from "@langchain/openai";

const model = new AzureChatOpenAI({
  model: "gpt-6-luna", // the model behind the deployment
  azureOpenAIApiKey: process.env.AZURE_OPENAI_API_KEY,
  azureOpenAIApiInstanceName: process.env.AZURE_OPENAI_API_INSTANCE_NAME,
  azureOpenAIApiDeploymentName: process.env.AZURE_OPENAI_API_DEPLOYMENT_NAME,
  azureOpenAIApiVersion: process.env.AZURE_OPENAI_API_VERSION,
});
```

These four variables are read automatically when you leave the options out. With a managed identity, pass `azureADTokenProvider` (from `getBearerTokenProvider` in `@azure/identity`) instead of the key. Azure sets its own retirement dates per deployment.

## AWS Bedrock

```typescript
import { ChatBedrockConverse } from "@langchain/aws";
import { z } from "zod";

const model = new ChatBedrockConverse({
  model: "global.anthropic.claude-sonnet-5-6",
  region: "us-east-1",
  maxTokens: 16000,
  supportsToolChoiceValues: ["auto"], // this package still forces tool calls for Claude 5 models
});

const Answer = z.object({ answer: z.string() });
const structured = model.withStructuredOutput(Answer, { name: "extract" });
const result = await structured.invoke("Use the extract tool. What is 2+2?");
console.log(result.answer);
```

- Credentials come from the standard AWS chain (environment, profile, role). `AWS_BEARER_TOKEN_BEDROCK` sets a Bedrock API key.
- Most Claude IDs need an inference-profile prefix such as `global.` or `us.`. List the profiles of a region with `aws bedrock list-inference-profiles --region <region>`.
- Without `supportsToolChoiceValues: ["auto"]`, structured output forces a tool call, and Claude Opus 5.6 and Claude Sonnet 5.6 return a 400. With it, the call throws when the model does not use the tool, so handle that case.

## Images

```typescript
import { HumanMessage, initChatModel } from "langchain";

const model = await initChatModel("anthropic:claude-sonnet-5-6");
const reply = await model.invoke([
  new HumanMessage({
    contentBlocks: [
      { type: "text", text: "Describe this image." },
      { type: "image", url: "https://example.com/cat.png" }, // or { type: "image", data: base64, mimeType: "image/png" }
    ],
  }),
]);
console.log(reply.text);
```

Support differs by package:

- `ChatAnthropic` and `ChatOpenAI` accept both the URL and the base64 form.
- `ChatGoogle` accepts base64. It drops a URL block without a `mimeType` and reports no error.
- `ChatBedrockConverse` rejects these blocks. Pass `content: [{ type: "image_url", image_url: { url: "data:image/png;base64,…" } }]` instead.
