# Migrating to v1 (Python)

Move old agents from `create_react_agent` (`langgraph.prebuilt`) to `create_agent` (`langchain.agents`). Python 3.11 or later is required.

## Check Approval First

`create_react_agent` has no `middleware` and no `interrupt_on`: it raises `TypeError` for them. Approval has to move to `create_agent`, which raises `TypeError` for `prompt`, `pre_model_hook`, and `interrupt_on`; `interrupt_before` still works.

- Pass approval to `create_agent` only as `HumanInTheLoopMiddleware` in `middleware` (`human-in-the-loop.md`), and test that each sensitive tool pauses.
- While you still have `create_react_agent`, pause one tool by calling `interrupt()` inside it, before any side effect (`human-in-the-loop.md`). `interrupt_before=["tools"]` pauses before every tool, and `invoke(None, config)` approves and continues.
- Finish paused threads with the old agent before you switch. With the new agent on the same thread, `invoke(None, config)` runs the waiting tool at once, even with approval middleware.

## Replace the Agent

```python
from dataclasses import dataclass

from langchain.agents import create_agent
from langchain.agents.middleware import before_model
from langchain.tools import tool


@dataclass
class Context:
    user_id: str


@tool
def search(query: str) -> str:
    """Search the web."""
    return f"Results for: {query}"


@before_model
def log_calls(state, runtime):
    print("messages:", len(state["messages"]))


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[search],
    system_prompt="Answer briefly.",
    middleware=[log_calls],
    context_schema=Context,
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Search for LangGraph"}]},
    context=Context(user_id="user-1"),
)
```

| `create_react_agent` | `create_agent` |
|---|---|
| `prompt` as text | `system_prompt` |
| `prompt` as a function | `@dynamic_prompt` middleware (`context.md`) |
| `pre_model_hook`, `post_model_hook` | Middleware `before_model`, `after_model` (`middleware.md`) |
| `model` as a function | Middleware `wrap_model_call` with `request.override(model=...)` |
| `model` with tools already bound | A `provider:model` string or a model without bound tools |
| `ToolNode` with `handle_tool_errors` | A `tools` list, and middleware `wrap_tool_call` (`tools.md`) |
| `state_schema` as a Pydantic model or dataclass | A `TypedDict` that extends `langchain.agents.AgentState` |
| `response_format=("prompt", Schema)` | `response_format=Schema` (`structured-output.md`) |
| `config["configurable"]` for your values | `context` with `context_schema`; `thread_id` stays in `configurable` |
| Stream node name `agent` | `model` |

## Other Changes

| Old | New |
|---|---|
| `LLMChain`, retrievers, indexing, and hub imports from `langchain` | The same names from `langchain_classic` |
| `message.text()` | `message.text` |
| Provider-specific `message.content` blocks | `message.content_blocks`, the same shape for every provider |
| `AIMessage(example=...)` | `additional_kwargs` |
| `ChatAnthropic` stopped at 1,024 output tokens by default | The default depends on the model. Set `max_tokens` to keep a limit |
| `ChatOpenAI` with the Responses API kept `content` as text | `content` is a list of blocks. Read `.text`, or set `output_version="v0"` |
| `create_supervisor` from `langgraph-supervisor` | Subagents as tools (`multi-agent.md`) |
