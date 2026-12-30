---
version: 3
name: stack-claude-api
description: Anthropic Claude API patterns for Python and TypeScript. Covers Messages API, streaming, tool use, vision, adaptive thinking, batches, prompt caching, and a manual agent loop. Use when building applications with the Claude API or Anthropic SDKs. Trigger when code imports `anthropic` or `@anthropic-ai/sdk`.
origin: ECC
capabilities: [language-patterns, python, typescript, claude-api]
---

# Claude API

Build applications with the Anthropic Claude API and SDKs.

## When to Activate

- Building applications that call the Claude API
- Code imports `anthropic` (Python) or `@anthropic-ai/sdk` (TypeScript)
- User asks about Claude API patterns, tool use, streaming, or vision
- Implementing an agent loop on the Messages API
- Optimizing API costs, token usage, or latency

## Model Selection

| Model | ID | Best For |
|-------|-----|----------|
| Opus 5.6 | `claude-opus-5-6` | Complex reasoning, architecture, research |
| Sonnet 5.6 | `claude-sonnet-5-6` | Balanced coding, most development tasks |
| Haiku 5.5 | `claude-haiku-5-5` | Fast responses, high-volume, cost-sensitive |

Default to Sonnet unless the task requires deep reasoning (Opus) or speed/cost optimization (Haiku). Use the IDs exactly as listed; do not append a date suffix. Thinking tokens count toward `max_tokens`, so leave room for them.

## Python SDK

### Installation

```bash
pip install anthropic
```

### Basic Message

```python
import anthropic

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from env

message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    messages=[
        {"role": "user", "content": "Explain async/await in Python"}
    ]
)
for block in message.content:  # a thinking block can come first
    if block.type == "text":
        print(block.text)
```

### Streaming

```python
with client.messages.stream(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    messages=[{"role": "user", "content": "Write a haiku about coding"}]
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
```

### System Prompt

```python
message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    system="You are a senior Python developer. Be concise.",
    messages=[{"role": "user", "content": "Review this function"}]
)
```

## TypeScript SDK

### Installation

```bash
npm install @anthropic-ai/sdk
```

### Basic Message

```typescript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

const message = await client.messages.create({
  model: "claude-sonnet-5-6",
  max_tokens: 16000,
  messages: [
    { role: "user", content: "Explain async/await in TypeScript" }
  ],
});
for (const block of message.content) {
  if (block.type === "text") console.log(block.text);
}
```

### Streaming

```typescript
const stream = client.messages.stream({
  model: "claude-sonnet-5-6",
  max_tokens: 16000,
  messages: [{ role: "user", content: "Write a haiku" }],
});

for await (const event of stream) {
  if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
    process.stdout.write(event.delta.text);
  }
}
```

## Tool Use

Define tools and let Claude call them:

```python
tools = [
    {
        "name": "get_weather",
        "description": "Get current weather for a location",
        "input_schema": {
            "type": "object",
            "properties": {
                "location": {"type": "string", "description": "City name"},
                "unit": {"type": "string", "enum": ["celsius", "fahrenheit"]}
            },
            "required": ["location"]
        }
    }
]

message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    tools=tools,
    messages=[{"role": "user", "content": "What's the weather in SF?"}]
)

for block in message.content:
    if block.type == "tool_use":
        result = get_weather(**block.input)
        follow_up = client.messages.create(
            model="claude-sonnet-5-6",
            max_tokens=16000,
            tools=tools,
            messages=[
                {"role": "user", "content": "What's the weather in SF?"},
                {"role": "assistant", "content": message.content},
                {"role": "user", "content": [
                    {"type": "tool_result", "tool_use_id": block.id, "content": str(result)}
                ]}
            ]
        )
```

## Vision

Send images for analysis:

```python
import base64

with open("diagram.png", "rb") as f:
    image_data = base64.standard_b64encode(f.read()).decode("utf-8")

message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    messages=[{
        "role": "user",
        "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": image_data}},
            {"type": "text", "text": "Describe this diagram"}
        ]
    }]
)
```

## Adaptive Thinking

Current models think adaptively. Set the depth with `effort`; a fixed budget (`type: "enabled"`, `budget_tokens`) returns a 400:

```python
message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    thinking={"type": "adaptive", "display": "summarized"},  # default display returns empty thinking text
    output_config={"effort": "high"},  # low | medium | high | xhigh | max
    messages=[{"role": "user", "content": "Solve this math problem..."}]
)

for block in message.content:
    if block.type == "thinking":
        print(f"Thinking: {block.thinking}")
    elif block.type == "text":
        print(f"Answer: {block.text}")
```

## Prompt Caching

Cache large system prompts or context to reduce costs:

```python
message = client.messages.create(
    model="claude-sonnet-5-6",
    max_tokens=16000,
    system=[
        {"type": "text", "text": large_system_prompt, "cache_control": {"type": "ephemeral"}}
    ],
    messages=[{"role": "user", "content": "Question about the cached context"}]
)
print(f"Cache read: {message.usage.cache_read_input_tokens}")
print(f"Cache creation: {message.usage.cache_creation_input_tokens}")
```

## Batches API

Process large volumes asynchronously at 50% cost reduction:

```python
import time

batch = client.messages.batches.create(
    requests=[
        {
            "custom_id": f"request-{i}",
            "params": {
                "model": "claude-sonnet-5-6",
                "max_tokens": 16000,
                "messages": [{"role": "user", "content": prompt}]
            }
        }
        for i, prompt in enumerate(prompts)
    ]
)

while True:
    status = client.messages.batches.retrieve(batch.id)
    if status.processing_status == "ended":
        break
    time.sleep(30)

for result in client.messages.batches.results(batch.id):
    if result.result.type == "succeeded":
        print(next(b.text for b in result.result.message.content if b.type == "text"))
```

## Manual Agent Loop (Messages API)

> The Claude Agent SDK is a separate package (`claude-agent-sdk`, `@anthropic-ai/claude-agent-sdk`); see https://code.claude.com/docs/en/agent-sdk. The loop below uses only the Messages API.

```python
import anthropic

tools = [{
    "name": "search_codebase",
    "description": "Search the codebase for relevant code",
    "input_schema": {
        "type": "object",
        "properties": {"query": {"type": "string"}},
        "required": ["query"]
    }
}]

client = anthropic.Anthropic()
messages = [{"role": "user", "content": "Review the auth module for security issues"}]

while True:
    response = client.messages.create(
        model="claude-sonnet-5-6",
        max_tokens=16000,
        tools=tools,
        messages=messages,
    )
    messages.append({"role": "assistant", "content": response.content})
    if response.stop_reason != "tool_use":
        break
    messages.append({"role": "user", "content": [
        {"type": "tool_result", "tool_use_id": block.id, "content": search_codebase(**block.input)}
        for block in response.content if block.type == "tool_use"
    ]})
```

## Cost Optimization

| Strategy | Savings | When to Use |
|----------|---------|-------------|
| Prompt caching | Up to 90% on cached tokens | Repeated system prompts or context |
| Batches API | 50% | Non-time-sensitive bulk processing |
| Haiku instead of Sonnet | Up to ~95% (prompts up to 100K tokens) | Simple tasks, classification, extraction |
| Shorter max_tokens | Variable | When you know output will be short |
| Streaming | None (same cost) | Better UX, same price |

## Error Handling

```python
import anthropic

# The SDK already retries 429, 5xx, and connection errors; do not add a sleep loop.
try:
    message = client.messages.create(...)
except anthropic.RateLimitError:
    print("Still rate limited after the SDK's retries")
except anthropic.APIStatusError as e:
    print(f"API error {e.status_code}: {e.message}")
except anthropic.APIConnectionError:
    print("Connection failed after the SDK's retries")
```

## Environment Setup

```bash
export ANTHROPIC_API_KEY="your-api-key-here"
```

Never hardcode API keys. Always use environment variables.
