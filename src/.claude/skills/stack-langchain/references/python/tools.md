# Tools (Python)

```python
from typing import Annotated, Literal

from langchain.tools import tool
from pydantic import Field


@tool
def search_orders(
    status: Literal["open", "shipped"],
    limit: Annotated[int, Field(description="Maximum number of orders", le=50)] = 10,
) -> list[dict]:
    """Search the current user's orders by status."""
    return [{"id": "A1", "status": status, "limit": limit}]


print(search_orders.invoke({"status": "open"}))
```

- The model sees only the name, the docstring, and the argument types. Say when to use the tool in the docstring.
- Every argument needs a type hint. Use `@tool("name", args_schema=Model)` to set the name or a Pydantic schema.
- `config` and `runtime` are reserved argument names.
- Return a string or a JSON-serializable value.

## Runtime Access

A `runtime: ToolRuntime` parameter gives state, context, store, and the tool call ID. It is not part of the schema the model sees.

```python
from dataclasses import dataclass

from langchain.agents import create_agent
from langchain.tools import ToolRuntime, tool
from langgraph.store.memory import InMemoryStore


@dataclass
class UserContext:
    user_id: str


@tool
def save_preference(theme: str, runtime: ToolRuntime[UserContext]) -> str:
    """Save the user's theme."""
    if runtime.store is None:
        raise RuntimeError("This tool needs a store")
    runtime.store.put(("preferences",), runtime.context.user_id, {"theme": theme})
    runtime.stream_writer(f"saved theme {theme}")  # visible with stream_mode="custom"
    return "Saved."


store = InMemoryStore()
agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[save_preference],
    context_schema=UserContext,
    store=store,
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Save the dark theme"}]},
    context=UserContext(user_id="user-123"),
)
print(store.get(("preferences",), "user-123"))  # None if the model did not call the tool
```

## Update State from a Tool

Return a `Command`. Include a `ToolMessage` with the current tool call ID; without it the tool node raises `ValueError`.

```python
from langchain.agents import AgentState, create_agent
from langchain.messages import ToolMessage
from langchain.tools import ToolRuntime, tool
from langgraph.types import Command


class LanguageState(AgentState):
    language: str


@tool
def set_language(language: str, runtime: ToolRuntime) -> Command:
    """Set the response language."""
    return Command(
        update={
            "language": language,
            "messages": [
                ToolMessage(f"Language set to {language}.", tool_call_id=runtime.tool_call_id)
            ],
        }
    )


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[set_language],
    state_schema=LanguageState,
)
result = agent.invoke({"messages": [{"role": "user", "content": "Set the language"}]})
print(result["language"])
```

A field that parallel tool calls can update at the same time needs a reducer (`graph.md`).

## Errors

An exception raised inside a tool ends the run. Turn expected failures into a message the model can act on:

```python
import logging

from langchain.agents import create_agent
from langchain.agents.middleware import wrap_tool_call
from langchain.messages import ToolMessage
from langchain.tools import tool
from langgraph.errors import GraphBubbleUp


@tool
def flaky() -> str:
    """Always fails."""
    raise RuntimeError("service unavailable")


@wrap_tool_call
def tool_errors(request, handler):
    try:
        return handler(request)
    except GraphBubbleUp:
        raise  # interrupts must pass through
    except Exception:
        logging.exception("tool failed")  # keep the detail in your logs, not in the prompt
        return ToolMessage(
            "The tool failed. Try again later or continue without it.",
            tool_call_id=request.tool_call["id"],
            status="error",
        )


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[flaky],
    middleware=[tool_errors],
)
result = agent.invoke({"messages": [{"role": "user", "content": "Run flaky"}]})
print(result["messages"][-2].text)
```

For retries use `ToolRetryMiddleware` (`middleware.md`).

## Skip the Final Model Call

`@tool(return_direct=True)` ends the run with the tool's output. When the model calls several tools at once, the run ends only if all of them set it.

## Without an Agent

`model.bind_tools([...])` returns the model's tool calls and does not run them. You run them and send back the results.

```python
from langchain.chat_models import init_chat_model
from langchain.tools import tool


@tool
def add(a: int, b: int) -> int:
    """Add two numbers."""
    return a + b


model = init_chat_model("anthropic:claude-sonnet-5-6")
reply = model.bind_tools([add]).invoke("Add 2 and 3")
for call in reply.tool_calls:
    result = add.invoke(call)  # a ToolMessage
    print(result.content)
```
