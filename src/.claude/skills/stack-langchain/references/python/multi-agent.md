# Multi-Agent (Python)

Try one agent with good tools first. Add agents when one prompt or tool list has become too large, or when parts need separate context.

| Pattern | Use when |
|---|---|
| Subagents as tools | One agent talks to the user and delegates to specialists |
| Handoffs | The conversation moves through stages, and each stage talks to the user |
| Routing (`workflows.md`) | One classification picks the specialist |
| Deep Agents (`deep-agents.md`) | Long tasks that need planning, files, and subagents |

## Subagents as Tools

```python
from langchain.agents import create_agent
from langchain.tools import tool


@tool
def lookup(topic: str) -> str:
    """Look up facts."""
    return f"Facts about {topic}"


researcher = create_agent(
    model="anthropic:claude-haiku-5-5",
    tools=[lookup],
    system_prompt="Research the task. Your last message must contain every finding.",
)


@tool
def research(task: str) -> str:
    """Delegate a research task. Include all the context it needs."""
    result = researcher.invoke({"messages": [{"role": "user", "content": task}]})
    return result["messages"][-1].text


supervisor = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[research],
    system_prompt="Answer the user. Delegate research.",
)
result = supervisor.invoke({"messages": [{"role": "user", "content": "Tell me about otters"}]})
print(result["messages"][-1].text)
```

- The subagent sees only `task`, and the supervisor sees only its last message.
- Give the subagent no `checkpointer`. It then starts fresh on every call; `checkpointer=True` keeps its messages between calls. An approval pause inside it reaches the outer agent, which needs a checkpointer and `thread_id`.
- Subagents called in parallel can pause together. Show every interrupt and answer each one by its ID, as in `human-in-the-loop.md`.
- On resume, the tool that called the subagent runs again from its first line. Put no side effects before `researcher.invoke`.
- Give each subagent only the tools it needs. Permission middleware on the supervisor does not cover the tools of a subagent.
- `langgraph-supervisor` still works, but LangChain recommends this pattern instead.

## Handoffs

One agent whose prompt and tools depend on a state field that a tool changes:

```python
from collections.abc import Callable
from typing import Literal, NotRequired

from langchain.agents import AgentState, create_agent
from langchain.agents.middleware import ModelRequest, ModelResponse, wrap_model_call
from langchain.messages import ToolMessage
from langchain.tools import ToolRuntime, tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command


class SupportState(AgentState):
    step: NotRequired[Literal["triage", "refund"]]


@tool
def start_refund(runtime: ToolRuntime) -> Command:
    """Move to the refund step."""
    # Every tool call needs a tool message with its id.
    message = ToolMessage("Moved to refund", tool_call_id=runtime.tool_call_id)
    return Command(update={"step": "refund", "messages": [message]})


@tool
def issue_refund(order_id: str) -> str:
    """Refund an order."""
    return f"Refunded {order_id}"


STEPS = {
    "triage": ("Find out what the user needs.", [start_refund]),
    "refund": ("Get the order ID, then refund it.", [issue_refund]),
}


@wrap_model_call(state_schema=SupportState)
def step_config(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    prompt, tools = STEPS[request.state.get("step", "triage")]
    return handler(request.override(system_prompt=prompt, tools=tools))


agent = create_agent(
    model="openai:gpt-6.2-sol",
    tools=[start_refund, issue_refund],
    middleware=[step_config],
    checkpointer=InMemorySaver(),  # keeps the step between turns
)
result = agent.invoke(
    {"messages": [{"role": "user", "content": "I want my money back"}]},
    {"configurable": {"thread_id": "chat-1"}},
)
print(result.get("step", "triage"))  # unset until a tool changes it
```

- This example uses an OpenAI model on purpose: current Claude models can reject a thread whose prompt or tools changed (`context.md`). With Claude, keep both fixed and return the instructions of the next step in the tool message.
- Hiding a tool is not a permission check. Check the step in the tool or in `wrap_tool_call` too.
- The model writes the order ID, so a user can name someone else's order. In the refund tool, check that the order belongs to the user in `runtime.context`, and add human approval (`human-in-the-loop.md`).
