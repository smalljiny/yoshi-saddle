# Workflows (Python)

Common shapes for fixed steps with model calls. Use an agent (`create-agent.md`) when the steps are not known in advance.

| Shape | Use when | Build it with |
|---|---|---|
| Chain | Each step needs the previous result | Edges, with a check between steps |
| Routing | Inputs need different handling | Structured output, then a conditional edge |
| Parallel | Independent views of one input | Several edges from `START`, a reducer to collect |
| Orchestrator and workers | The model decides how many subtasks there are | Structured output, then `Send` (`graph.md`) |
| Evaluate and improve | Quality can be checked and feedback helps | A loop with a limit |

## Routing

```python
from typing import Literal, TypedDict

from langchain.chat_models import init_chat_model
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

model = init_chat_model("anthropic:claude-sonnet-5-6")


class Route(BaseModel):
    team: Literal["billing", "technical"] = Field(description="Team that should answer")


router = model.with_structured_output(Route, method="json_schema")


class State(TypedDict, total=False):
    question: str
    team: Literal["billing", "technical"]
    answer: str


def route(state: State) -> State:
    return {"team": router.invoke(state["question"]).team}


def answer_as(role: str):
    def answer(state: State) -> State:
        reply = model.invoke([("system", f"You are a {role} specialist."), ("user", state["question"])])
        return {"answer": reply.text}

    return answer


builder = StateGraph(State)
builder.add_node("route", route)
builder.add_node("billing", answer_as("billing"))
builder.add_node("technical", answer_as("technical support"))
builder.add_edge(START, "route")
builder.add_conditional_edges("route", lambda state: state["team"], ["billing", "technical"])
builder.add_edge("billing", END)
builder.add_edge("technical", END)
graph = builder.compile()

print(graph.invoke({"question": "Why was I charged twice?"})["answer"])
```

## Evaluate and Improve

```python
from typing import TypedDict

from langchain.chat_models import init_chat_model
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel

MAX_ATTEMPTS = 3
model = init_chat_model("anthropic:claude-sonnet-5-6")


class Review(BaseModel):
    passes: bool
    feedback: str


reviewer = model.with_structured_output(Review, method="json_schema")


class State(TypedDict, total=False):
    task: str
    draft: str
    feedback: str
    passes: bool
    attempts: int


def write(state: State) -> State:
    reply = model.invoke(
        f"Task: {state['task']}\n"
        f"Previous draft: {state.get('draft', '')}\n"
        f"Feedback: {state.get('feedback', '')}"
    )
    return {"draft": reply.text, "attempts": state.get("attempts", 0) + 1}


def review(state: State) -> State:
    result = reviewer.invoke(f'Does this draft complete the task "{state["task"]}"?\n\n{state["draft"]}')
    return {"passes": result.passes, "feedback": result.feedback}


def next_step(state: State) -> str:
    return END if state["passes"] or state["attempts"] >= MAX_ATTEMPTS else "write"


builder = StateGraph(State)
builder.add_node("write", write)
builder.add_node("review", review)
builder.add_edge(START, "write")
builder.add_edge("write", "review")
builder.add_conditional_edges("review", next_step, ["write", END])
graph = builder.compile()

result = graph.invoke({"task": "Write a haiku about otters"})
print(result["attempts"], result["passes"])  # check passes: the loop can end without it
```

Prefer a check in code (tests, a schema, a length limit) over a model reviewer when one exists.
