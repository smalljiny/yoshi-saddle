# Graphs (Python)

Use a LangGraph graph when your code, not the model, decides the order of the steps.

```python
import operator
from typing import Annotated

from langchain.messages import AIMessage
from langgraph.graph import END, START, MessagesState, StateGraph


class State(MessagesState):  # messages: appends, and replaces a message that has the same id
    topic: str  # no reducer: the last write wins
    notes: Annotated[list[str], operator.add]


def research(state: State):
    return {"notes": [f"fact about {state['topic']}"]}


def write(state: State):
    return {"messages": [AIMessage("; ".join(state["notes"]))]}


def enough(state: State) -> str:
    return "research" if len(state["notes"]) < 2 else "write"


builder = StateGraph(State)
builder.add_node("research", research)
builder.add_node("write", write)
builder.add_edge(START, "research")
builder.add_conditional_edges("research", enough, ["research", "write"])
builder.add_edge("write", END)
graph = builder.compile()

result = graph.invoke({"topic": "otters"})
print(result["messages"][-1].text)
```

- A node returns only the fields it changes. Do not mutate `state`.
- Two parallel nodes that write the same field in one step need a reducer on it; without one the run fails with `InvalidUpdateError`.
- An empty list does not clear a field that appends. Return `Overwrite([])` from `langgraph.types`.
- A field without a value and without a reducer is missing from `state`, so reading it raises `KeyError`. Pass it in the input or use `state.get`.
- Async nodes (`async def`) need `ainvoke` or `astream`.
- A loop needs an exit condition in the state. `recursion_limit` only stops a runaway graph with an error, and its default is above 10,000 steps, so set one in the config.

## Update and Route in One Step

```python
from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Command


class State(TypedDict, total=False):
    text: str
    label: str


# The return type lists where goto can lead.
def classify(state: State) -> Command[Literal["billing", "general"]]:
    label: Literal["billing", "general"] = "billing" if "refund" in state["text"] else "general"
    return Command(update={"label": label}, goto=label)


builder = StateGraph(State)
builder.add_node("classify", classify)
builder.add_node("billing", lambda state: {"text": "Sent to billing"})
builder.add_node("general", lambda state: {"text": "Sent to support"})
builder.add_edge(START, "classify")
builder.add_edge("billing", END)
builder.add_edge("general", END)
graph = builder.compile()

print(graph.invoke({"text": "I want a refund"})["text"])
```

`goto` adds to the static edges of a node and does not replace them, so do not also give that node an `add_edge`.

## Fan Out over a List

```python
import operator
from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send


class State(TypedDict, total=False):
    items: list[str]
    results: Annotated[list[str], operator.add]


class Item(TypedDict):
    item: str


def process(payload: Item):  # receives the Send payload, not the graph state
    return {"results": [payload["item"].upper()]}


def fan_out(state: State):
    return [Send("process", {"item": item}) for item in state["items"]]


builder = StateGraph(State)
builder.add_node("process", process)
builder.add_conditional_edges(START, fan_out, ["process"])
builder.add_edge("process", END)
graph = builder.compile()

print(graph.invoke({"items": ["a", "b", "c"]}, {"max_concurrency": 2})["results"])
```

## Retries, Timeouts, and Failures

```python
import asyncio
from typing import TypedDict

from langgraph.errors import NodeError
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, RetryPolicy


class State(TypedDict, total=False):
    status: str


async def charge(state: State) -> State:
    raise ConnectionError("gateway unavailable")


def on_failure(state: State, error: NodeError) -> Command:  # after the last attempt
    return Command(update={"status": f"failed: {error.error}"}, goto="notify")


builder = StateGraph(State)
builder.add_node(
    "charge",
    charge,
    retry_policy=RetryPolicy(max_attempts=2, initial_interval=0.1),
    timeout=30,  # seconds per attempt; async nodes only
    error_handler=on_failure,
)
builder.add_node("notify", lambda state: {})
builder.add_edge(START, "charge")
builder.add_edge("notify", END)
graph = builder.compile()

print(asyncio.run(graph.ainvoke({}))["status"])
```

- The default policy retries every exception except common built-in ones: `ValueError`, `TypeError`, `LookupError`, `RuntimeError`, and `OSError` (this includes `TimeoutError`, but the built-in `ConnectionError` is retried). It does not retry `httpx` 4xx errors, but it does retry a provider SDK error such as a 400 from Anthropic. Set `retry_on` to choose.
- A retry runs the whole node again. Give payments, emails, and other external writes an idempotency key. Derive it from saved state, such as the order ID: a random key made inside the node changes on every attempt.
