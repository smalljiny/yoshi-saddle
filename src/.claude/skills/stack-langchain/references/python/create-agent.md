# Agents (Python)

`create_agent` from `langchain.agents` is the standard way to build an agent.

```python
from langchain.agents import create_agent
from langchain.tools import tool


@tool
def search(query: str) -> str:
    """Search the web."""
    return f"Results for: {query}"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[search],
    system_prompt="You are a research assistant. Cite your sources.",
    name="research_agent",  # used in traces and when the agent is a subgraph
)

result = agent.invoke({"messages": [{"role": "user", "content": "Search for LangChain"}]})
print(result["messages"][-1].text)
```

## Options

| Option | Purpose | Details |
|---|---|---|
| `model` | `provider:model` string or a model instance | `models.md` |
| `tools` | Functions the model can call | `tools.md` |
| `system_prompt` | String or `SystemMessage` | |
| `response_format` | Schema of the final answer; result in `structured_response` | `structured-output.md` |
| `middleware` | Hooks around model and tool calls | `middleware.md` |
| `checkpointer` | Keeps each `thread_id` conversation | `memory.md` |
| `store` | Data shared across threads | `memory.md` |
| `state_schema` | Extra state fields | below |
| `context_schema` | Per-run values such as the user ID | below |

## State and Context

Use **state** for values that change during a conversation, and **context** for values the caller sets for one run.

```python
from dataclasses import dataclass

from langchain.agents import AgentState, create_agent
from langchain.tools import ToolRuntime, tool


class SupportState(AgentState):  # AgentState is a TypedDict that holds messages
    topic: str


@dataclass
class UserContext:
    user_id: str


@tool
def who_am_i(runtime: ToolRuntime[UserContext, SupportState]) -> str:
    """Describe the current user."""
    return f"user {runtime.context.user_id}, topic {runtime.state['topic']}"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[who_am_i],
    state_schema=SupportState,
    context_schema=UserContext,
)

result = agent.invoke(
    {"messages": [{"role": "user", "content": "Who am I?"}], "topic": "billing"},
    context=UserContext(user_id="user-123"),
)
print(result["topic"])
```

Take identity and permissions from `context`, never from tool arguments: the model writes the arguments.

## Limit the Loop

An agent that keeps calling tools stops with `GraphRecursionError` when it reaches `recursion_limit` (default: 9,999 steps, so set one yourself). `ModelCallLimitMiddleware` (`middleware.md`) can end the run with a limit notice instead of an error.

```python
from langchain.agents import create_agent
from langgraph.errors import GraphRecursionError

agent = create_agent(model="anthropic:claude-sonnet-5-6", tools=[])

try:
    agent.invoke(
        {"messages": [{"role": "user", "content": "Hello"}]},
        {"recursion_limit": 20},
    )
except GraphRecursionError:
    print("The agent did not finish within the step limit")
```

One model call and one round of tools are two steps, and middleware hooks add more.
