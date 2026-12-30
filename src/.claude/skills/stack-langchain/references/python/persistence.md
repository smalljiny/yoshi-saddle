# Persistence and Resume (Python)

A checkpointer saves the state of a thread after every step. It gives you conversation memory, approval pauses, and resume after a failure.

| Need | Use |
|---|---|
| State of one conversation or job | Checkpointer + `thread_id` |
| Data shared across threads, such as user preferences | Store (`memory.md`) |

## Resume After a Failure

```python
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph


class State(TypedDict, total=False):
    order: str
    receipt: str


gateway = {"up": False}


def validate(state: State) -> State:
    return {"order": state["order"].strip()}


def charge(state: State) -> State:
    if not gateway["up"]:
        raise RuntimeError("gateway unavailable")
    return {"receipt": f"receipt for {state['order']}"}


builder = StateGraph(State)
builder.add_node("validate", validate)
builder.add_node("charge", charge)
builder.add_edge(START, "validate")
builder.add_edge("validate", "charge")
builder.add_edge("charge", END)
graph = builder.compile(checkpointer=InMemorySaver())

config = {"configurable": {"thread_id": "order-1"}}
try:
    graph.invoke({"order": " A1 "}, config)
except RuntimeError:
    print("stopped before", graph.get_state(config).next)  # ('charge',)

gateway["up"] = True
result = graph.invoke(None, config)  # None resumes
print(result["receipt"])
```

- Nodes that finished before the failure do not run again. The failed node, and any parallel node that was still running, run again from the first line, so make their side effects idempotent.
- New input instead of a resume runs from `START` again, on top of the saved state.
- `get_state(config).next` is empty when the run is complete.
- To resume from an `interrupt()`, pass `Command(resume=...)` instead (`human-in-the-loop.md`).

## Production Checkpointer

```python
import os

from langgraph.checkpoint.postgres import PostgresSaver

with PostgresSaver.from_conn_string(os.environ["DATABASE_URL"]) as checkpointer:
    checkpointer.setup()  # creates and migrates the tables; run it at deploy time
    # Compile and run the graph inside this block: the connection closes when it ends.
```

- With `ainvoke` and `astream`, use `AsyncPostgresSaver` from `langgraph.checkpoint.postgres.aio`, with `async with` and `await checkpointer.setup()`.
- `InMemorySaver` loses everything on restart. Use it in tests only.
- `invoke(input, config, durability="sync")` saves each step before the next starts. The default, `"async"`, can lose the most recent steps in a crash. `"exit"` saves only when the run ends, fails, or pauses, so a crash loses the whole run.
- Checkpoints grow with every step. Delete finished threads with `checkpointer.delete_thread(thread_id)`.
- Anyone who can choose a `thread_id` can read that thread. Check on the server that it belongs to the caller.

## Inspect and Edit a Thread

```python
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph


class State(TypedDict):
    count: int


builder = StateGraph(State)
builder.add_node("first", lambda state: {"count": state["count"] + 1})
builder.add_node("second", lambda state: {"count": state["count"] * 10})
builder.add_edge(START, "first")
builder.add_edge("first", "second")
builder.add_edge("second", END)
graph = builder.compile(checkpointer=InMemorySaver())

config = {"configurable": {"thread_id": "t1"}}
graph.invoke({"count": 1}, config)

history = graph.get_state_history(config)  # newest first
before_second = next(s for s in history if s.next == ("second",))
fork = graph.update_state(before_second.config, {"count": 5})  # a new checkpoint; the old one stays
print(graph.invoke(None, fork)["count"])  # 50
```

Running from an old checkpoint calls the later nodes again, with their model calls and side effects. `update_state` goes through reducers, so a list field is appended to.
