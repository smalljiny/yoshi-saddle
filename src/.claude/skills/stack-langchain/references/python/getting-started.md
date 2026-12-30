# Getting Started (Python)

## Install

Requires Python 3.11 or later.

```bash
uv add langchain                    # includes langgraph

# One package per model provider
uv add langchain-anthropic          # Claude
uv add langchain-openai             # OpenAI and Azure OpenAI
uv add langchain-google-genai       # Gemini
uv add langchain-aws                # Bedrock

# Only when you need persistence
uv add langgraph-checkpoint-postgres "psycopg[binary]"

# Only for Deep Agents
uv add deepagents
```

Set the key of the provider you use: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GOOGLE_API_KEY`. Azure and Bedrock settings are in `models.md`.

## First Agent

```python
from langchain.agents import create_agent
from langchain.tools import tool


@tool
def get_weather(city: str) -> str:
    """Get the current weather for a city."""
    return f"Weather in {city}: sunny, 22°C"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[get_weather],
    system_prompt="You are a concise weather assistant.",
)

result = agent.invoke({"messages": [{"role": "user", "content": "What's the weather in Tokyo?"}]})
print(result["messages"][-1].text)
```

- `create_agent` runs the loop: call the model, run the tools it asks for, repeat until it answers.
- The type hints and the docstring become the tool schema, so write both.
- A `provider:model` string creates the model. Pass a model instance when you need to set options (`models.md`).
- Read text with `.text`. It is a property, and `.content` can be a list of blocks.

## Remember the Conversation

Add a checkpointer and pass the same `thread_id` on every call of one conversation.

```python
from langchain.agents import create_agent
from langgraph.checkpoint.memory import InMemorySaver

agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[],
    checkpointer=InMemorySaver(),  # in-process only; use a database checkpointer in production
)

config = {"configurable": {"thread_id": "user-123"}}
agent.invoke({"messages": [{"role": "user", "content": "My name is Alice."}]}, config)
reply = agent.invoke({"messages": [{"role": "user", "content": "What's my name?"}]}, config)
print(len(reply["messages"]))  # 4: both turns are in the thread
```

## Stream Tokens

```python
from langchain.agents import create_agent

agent = create_agent(model="anthropic:claude-sonnet-5-6", tools=[])

for token, metadata in agent.stream(
    {"messages": [{"role": "user", "content": "Tell me a short joke."}]},
    stream_mode="messages",
):
    print(token.text, end="", flush=True)
```

In async code use `ainvoke` and `astream`, and write tools as `async def`.

## Test Without an API Key

`GenericFakeChatModel` replays scripted replies. It has no `bind_tools`, so subclass it for agents with tools.

```python
from langchain.agents import create_agent
from langchain.messages import AIMessage, ToolCall
from langchain.tools import tool
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel


class FakeToolCallingModel(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


@tool
def add(a: int, b: int) -> int:
    """Add two numbers."""
    return a + b


model = FakeToolCallingModel(
    messages=iter(
        [
            AIMessage(content="", tool_calls=[ToolCall(name="add", args={"a": 2, "b": 3}, id="call_1")]),
            AIMessage(content="The sum is 5."),
        ]
    )
)

agent = create_agent(model, tools=[add])
result = agent.invoke({"messages": [{"role": "user", "content": "2 + 3?"}]})
print([m.text for m in result["messages"]])  # ['2 + 3?', '', '5', 'The sum is 5.']
```
