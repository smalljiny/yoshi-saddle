# Subgraphs (Python)

A compiled graph can run inside another graph. Agents from `create_agent` are graphs too.

## Shared State: Add It as a Node

```python
from typing import TypedDict

from langgraph.graph import END, START, StateGraph


class Shared(TypedDict):
    text: str


clean_builder = StateGraph(Shared)
clean_builder.add_node("trim", lambda state: {"text": state["text"].strip()})
clean_builder.add_edge(START, "trim")
clean_builder.add_edge("trim", END)
clean = clean_builder.compile()

builder = StateGraph(Shared)
builder.add_node("clean", clean)
builder.add_node("shout", lambda state: {"text": state["text"].upper()})
builder.add_edge(START, "clean")
builder.add_edge("clean", "shout")
builder.add_edge("shout", END)
graph = builder.compile()

print(graph.invoke({"text": "  hi "})["text"])
```

A subgraph that shares an appending field returns the whole list, and the parent appends it again. The `messages` reducer avoids duplicates by message ID; for your own list reducers, use different state as below.

## Different State: Call It in a Node

```python
from typing import TypedDict

from langgraph.graph import END, START, StateGraph


class SummaryState(TypedDict, total=False):
    document: str
    summary: str


class ParentState(TypedDict, total=False):
    input: str
    output: str


summary_builder = StateGraph(SummaryState)
summary_builder.add_node("shorten", lambda state: {"summary": state["document"][:5]})
summary_builder.add_edge(START, "shorten")
summary_builder.add_edge("shorten", END)
summarize = summary_builder.compile()


def run_summary(state: ParentState) -> ParentState:
    result = summarize.invoke({"document": state["input"]})
    return {"output": result["summary"]}


builder = StateGraph(ParentState)
builder.add_node("run_summary", run_summary)
builder.add_edge(START, "run_summary")
builder.add_edge("run_summary", END)
graph = builder.compile()

print(graph.invoke({"input": "Hello world"})["output"])
```

## Go to a Parent Node

A node inside a subgraph can send the run to a node of the parent graph:

```python
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Command


class Draft(TypedDict):
    text: str


def check(state: Draft) -> Command:
    # Without graph=Command.PARENT, goto looks for the node inside this subgraph.
    return Command(goto="publish", update={"text": state["text"].strip()}, graph=Command.PARENT)


child_builder = StateGraph(Draft)
child_builder.add_node("check", check)
child_builder.add_edge(START, "check")

builder = StateGraph(Draft)
builder.add_node("review", child_builder.compile(), destinations=("publish",))
builder.add_node("publish", lambda state: {"text": f"Published: {state['text']}"})
builder.add_edge(START, "review")
builder.add_edge("publish", END)
graph = builder.compile()

print(graph.invoke({"text": " hi "})["text"])
```

## What a Subgraph Remembers

Set the checkpointer on the parent only. The subgraph's `compile(checkpointer=...)` value decides what it keeps:

| Value | Behavior |
|---|---|
| not set | Starts fresh on every call. `interrupt()` and resume work through the parent. Use this by default |
| `True` | Keeps its state across runs of the calling node on the same thread. Call it once per node run: several calls in one node are matched by call order, and parallel calls overwrite each other |
| `False` | Never saved. Do not use `interrupt()` in it: with two or more, earlier answers are lost and the run never finishes |

After an `interrupt()` inside a subgraph that a node calls, that parent node runs again from its first line.

To see the steps inside a subgraph, stream with `subgraphs=True` (`streaming.md`).
