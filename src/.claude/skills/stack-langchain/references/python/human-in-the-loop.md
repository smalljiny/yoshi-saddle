# Human-in-the-Loop (Python)

Pause an agent before a sensitive tool runs, and continue after a person decides.

- Provider tools such as web search never pause: they run at the provider.
- List every sensitive tool in `interrupt_on` by its exact name. A missing or misspelled name runs without approval.
- A checkpointer and a `thread_id` are required.
- Test that each sensitive tool pauses.

## Approve Tool Calls

```python
from langchain.agents import create_agent
from langchain.agents.middleware import HumanInTheLoopMiddleware
from langchain.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command


@tool
def delete_file(path: str) -> str:
    """Delete a file."""
    return f"Deleted {path}"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[delete_file],
    checkpointer=InMemorySaver(),  # use a database checkpointer in production
    middleware=[
        HumanInTheLoopMiddleware(
            interrupt_on={"delete_file": {"allowed_decisions": ["approve", "reject"]}},
        )
    ],
)


def ask_human(name: str, args: dict) -> dict:
    """Replace with your review UI. Approve only after a person says yes."""
    print("Review:", name, args)
    return {"type": "reject", "message": "No reviewer is connected"}


config = {"configurable": {"thread_id": "thread-1"}}
result = agent.invoke({"messages": [{"role": "user", "content": "Delete a.txt"}]}, config)

# The run can pause again after it resumes.
while result.get("__interrupt__"):
    # Parallel subagents can pause together, so answer every interrupt by its ID.
    # Give one decision per action, in the same order.
    resume = {
        item.id: {
            "decisions": [
                ask_human(action["name"], action["args"])
                for action in item.value["action_requests"]
            ]
        }
        for item in result["__interrupt__"]
    }
    result = agent.invoke(Command(resume=resume), config)
print(result["messages"][-1].text)
```

| Decision | Effect |
|---|---|
| `{"type": "approve"}` | Runs the tool as proposed |
| `{"type": "edit", "edited_action": {"name", "args"}}` | Runs it with a changed name or arguments |
| `{"type": "reject", "message"}` | Skips the tool and tells the model why |
| `{"type": "respond", "message"}` | Skips the tool and returns the message as a successful result. Use it for "ask the user" tools, never to deny |

- A plain `{"decisions": [...]}` raises an error when several interrupts are pending.
- `interrupt_on={"tool": True}` allows all four decisions.
- Before you resume, check on the server that this person may approve the action and owns the thread. Validate `edited_action`, or leave `edit` out.
- Add `"when": predicate` to pause only for some arguments. It runs again on resume, so it must return the same result for the same call. If it returns `False` on resume, the tool runs even after a reject.
- `interrupt_mode="per_call"` pauses once per tool call and is answered by interrupt ID, not with a `decisions` list. List it before retry and error-handling middleware, which could otherwise catch the pause.
- With `version="v2"`, `invoke` returns an object with `.interrupts` and `.value` in place of the `__interrupt__` key.

## Pause Inside a Graph

```python
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class State(TypedDict, total=False):
    action: str
    status: str


def review(state: State) -> State:
    # The node runs again from its first line on resume: put side effects after interrupt().
    answer = interrupt({"action": state["action"]})
    return {"status": "done" if answer.get("approved") is True else "rejected"}


builder = StateGraph(State)
builder.add_node("review", review)
builder.add_edge(START, "review")
builder.add_edge("review", END)
graph = builder.compile(checkpointer=InMemorySaver())

config = {"configurable": {"thread_id": "thread-2"}}
graph.invoke({"action": "delete a.txt"}, config)
result = graph.invoke(Command(resume={"approved": True}), config)
print(result["status"])
```

Do not catch the exception that `interrupt()` raises; an `except Exception` around it stops the pause. The same applies in `wrap_tool_call` (`tools.md`).
