---
version: 5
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

### Constraints on Opus 5.6 and Sonnet 5.6

A request that breaks one of these rules can return a 400:

- **Thinking**: omit `thinking` or use `{"type": "adaptive"}`. `disabled`, `between_tools`, and `enabled` with `budget_tokens` are rejected.
- **Tool choice**: use `auto` or `none`. Forced `any` and `tool` are rejected; say in the prompt when to use the tool, and handle a response without a tool call.
- **Sampling**: do not send `temperature`, `top_p`, or `top_k`.
- **Prefill**: end `messages` with a user turn, not a partial assistant turn.
- **History**: keep it append-only. Send thinking blocks back unchanged, and do not edit the `system` prompt, `tools`, or messages before them.
- **Data retention (Opus 5.6 only)**: 30-day retention is required, unless the organization is eligible to use the model under zero data retention.

The default effort is `medium` on both. At `xhigh` or `max`, start `max_tokens` at 64,000; for agentic coding, start at 128,000. Stream at these limits.

### Stop Reasons

Check `stop_reason` before you use the content:

| `stop_reason` | Action |
|---|---|
| `end_turn` | Use the response |
| `tool_use` | Run every requested tool and return all results in one user message |
| `max_tokens`, `model_context_window_exceeded` | The output is cut off and can have no text. Raise `max_tokens` or lower effort; shorten the input when the context window is full |
| `refusal` | Do not use the output. Check `stop_details.category`: for `reasoning_extraction`, change the prompt; otherwise show a message or retry on a fallback model |
| other | Treat the response as incomplete |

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

if message.stop_reason == "tool_use":
    # Claude can call several tools in one turn: return every result in one message.
    tool_results = [
        {"type": "tool_result", "tool_use_id": block.id, "content": str(get_weather(**block.input))}
        for block in message.content if block.type == "tool_use"
    ]
    follow_up = client.messages.create(
        model="claude-sonnet-5-6",
        max_tokens=16000,
        tools=tools,
        messages=[
            {"role": "user", "content": "What's the weather in SF?"},
            {"role": "assistant", "content": message.content},
            {"role": "user", "content": tool_results}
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
    output_config={"effort": "high"},  # low | medium | high | xhigh | max (xhigh and max: 64000 max_tokens and streaming)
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
    if result.result.type != "succeeded":
        print(f"{result.custom_id}: {result.result.type}")
        continue
    message = result.result.message
    if message.stop_reason != "end_turn":  # for example refusal or max_tokens
        print(f"{result.custom_id}: stopped with {message.stop_reason}")
        continue
    print("".join(b.text for b in message.content if b.type == "text"))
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
    with client.messages.stream(
        model="claude-sonnet-5-6",
        max_tokens=128000,
        tools=tools,
        messages=messages,
    ) as stream:
        response = stream.get_final_message()
    messages.append({"role": "assistant", "content": response.content})
    if response.stop_reason == "end_turn":
        break
    if response.stop_reason != "tool_use":  # for example refusal or max_tokens
        raise RuntimeError(f"Agent stopped early: {response.stop_reason}")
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
| Lower effort (`output_config.effort`) | Variable | Simple tasks where quality holds at `low`. Do not cut `max_tokens` to save cost: it includes thinking, so the answer can be cut off |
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

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| pypi | anthropic | 2.25.0 | 2026-12-30 | https://github.com/anthropics/anthropic-sdk-python |
| npm | @anthropic-ai/sdk | 1.25.0 | 2026-12-30 | https://github.com/anthropics/anthropic-sdk-typescript |
| doc | Claude model list | - | 2026-12-30 | https://platform.claude.com/docs/en/models/overview |
| doc | Claude model deprecations | - | 2026-12-30 | https://platform.claude.com/docs/en/about-claude/model-deprecations |
| doc | Claude Sonnet 5.6 migration guide | - | 2026-12-30 | https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide |
| doc | Claude effort | - | 2026-12-30 | https://platform.claude.com/docs/en/build-with-claude/effort |
| doc | Claude stop reasons | - | 2026-12-30 | https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons |
| doc | Claude pricing | - | 2026-12-30 | https://platform.claude.com/docs/en/about-claude/pricing |

Not verified: calls to the real API (the examples ran against a local fake server). The Python examples under Tool Use and Manual Agent Loop run, but do not pass mypy: `tools`, `tool_results` (Tool Use), and `messages` (Manual Agent Loop) have no type annotations.
