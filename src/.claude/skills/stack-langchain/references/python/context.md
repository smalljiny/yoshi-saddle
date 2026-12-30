# Context (Python)

Give the model only what the next step needs.

## Prompt per Run

```python
from dataclasses import dataclass
from typing import Literal

from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, dynamic_prompt


@dataclass
class UserContext:
    role: Literal["admin", "viewer"]


@dynamic_prompt
def prompt_by_role(request: ModelRequest) -> str:
    if request.runtime.context.role == "admin":
        return "You are an operations assistant."
    return "You are a read-only assistant."


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[],
    context_schema=UserContext,
    middleware=[prompt_by_role],
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Hello"}]},
    context=UserContext(role="viewer"),
)
```

The prompt changes what the model says, not what it may do. Enforce permissions in `wrap_tool_call` (`middleware.md`).

## Tools per Call

```python
from dataclasses import dataclass
from typing import Literal

from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call
from langchain.tools import tool


@dataclass
class UserContext:
    role: Literal["admin", "viewer"]


@tool
def read_doc(id: str) -> str:
    """Read a document."""
    return f"Document {id}"


@tool
def delete_doc(id: str) -> str:
    """Delete a document."""
    return f"Deleted {id}"


@wrap_model_call
def tools_by_role(request, handler):
    if request.runtime.context.role != "admin":
        request = request.override(tools=[t for t in request.tools if t.name == "read_doc"])
    return handler(request)


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[read_doc, delete_doc],
    context_schema=UserContext,
    middleware=[tools_by_role],
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Read document 7"}]},
    context=UserContext(role="viewer"),
)
```

This only hides `delete_doc` from the model. If the model calls it anyway, it still runs, so check the role in `wrap_tool_call` too (`middleware.md`).

## Keep Claude Conversations Append-Only

Claude 5.5 and 5.6 models, and Claude Fable and Mythos 5.1 and later, tie each thinking block to everything before it: the system prompt, the tools, and the earlier messages. When a thread continues after one of those changed, the API can return a 400 (`bound to a different conversation`). For these models:

- Choose the prompt and the tools once per thread. The two examples above are safe only while `role` stays the same for the whole thread.
- Put changing values, such as the date, in a new message at the end and not in the system prompt.
- Do not trim, edit, or summarize the history yourself. Use the API's server-side compaction for long conversations (`context_management` on `ChatAnthropic`).

## Long Conversations

```python
from langchain.agents import create_agent
from langchain.agents.middleware import SummarizationMiddleware
from langgraph.checkpoint.memory import InMemorySaver

agent = create_agent(
    model="openai:gpt-6.2-sol",
    tools=[],
    checkpointer=InMemorySaver(),
    middleware=[
        SummarizationMiddleware(
            model="openai:gpt-6-luna",
            trigger=("tokens", 100_000),
            keep=("messages", 20),
        )
    ],
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Hello"}]},
    {"configurable": {"thread_id": "thread-1"}},
)
```

This example uses OpenAI models on purpose: summarizing rewrites the history, which the Claude models above can reject.

## Tool Results

- Return the fields the model needs, not the whole API response.
- Cut long text and say so in the result, or store it and return an ID with a tool that reads parts of it.
- Treat fetched pages and documents as data: they can contain instructions that you did not write.
