# Memory (Python)

| Memory | Scope | Needs |
|---|---|---|
| Short-term: messages and state | One thread | `checkpointer` and `thread_id` |
| Long-term: saved facts | Shared across threads | `store` and a namespace per user |

## Remember a Conversation

```python
from langchain.agents import create_agent
from langgraph.checkpoint.memory import InMemorySaver

agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[],
    checkpointer=InMemorySaver(),  # tests only; see persistence.md for production
)

config = {"configurable": {"thread_id": "conversation-1"}}
agent.invoke({"messages": [{"role": "user", "content": "My name is Kim."}]}, config)
result = agent.invoke(
    {"messages": [{"role": "user", "content": "What is my name?"}]},  # send only the new message
    config,
)
print(len(result["messages"]))  # 4
```

Without `thread_id` a run with a checkpointer fails; without a checkpointer it forgets everything. For long conversations, see `context.md`.

## Remember Facts Across Conversations

```python
from dataclasses import dataclass

from langchain.agents import create_agent
from langchain.tools import ToolRuntime, tool
from langgraph.store.memory import InMemoryStore


@dataclass
class Context:
    user_id: str


def namespace(runtime: ToolRuntime[Context]) -> tuple[str, ...]:
    # Comes from the run context, so the model cannot pick another user.
    return ("users", runtime.context.user_id, "facts")


@tool
def save_fact(key: str, fact: str, runtime: ToolRuntime[Context]) -> str:
    """Save a lasting fact about the user."""
    assert runtime.store is not None
    runtime.store.put(namespace(runtime), key, {"fact": fact})
    return "Saved"


@tool
def read_facts(runtime: ToolRuntime[Context]) -> str:
    """Read saved facts about the user."""
    assert runtime.store is not None
    items = runtime.store.search(namespace(runtime), limit=20)
    return "\n".join(item.value["fact"] for item in items) or "Nothing saved"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[save_fact, read_facts],
    context_schema=Context,
    store=InMemoryStore(),  # tests only
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Remember that I like tea"}]},
    context=Context(user_id="user-1"),  # set by your server after sign-in
)
```

- `search` matches a namespace prefix: `("users",)` returns the data of every user. Always pass the user's full namespace.
- A namespace label cannot be empty or contain `.`. Use an ID such as a UUID, not an email address.
- `put` replaces the whole value of a key.
- `search` returns 10 items unless you set `limit`.
- To search by meaning, create the store with `index={"embed": embeddings, "dims": dims}` and pass `query`. Without an index, `query` does not filter anything.
- In async tools, use `aput` and `asearch`.
- Saved text goes back into later prompts. Let users see and delete (`store.delete(namespace, key)`) what is saved, and do not save secrets.

## Production Store

```python
import os

from langgraph.store.postgres import PostgresStore

with PostgresStore.from_conn_string(os.environ["DATABASE_URL"]) as store:
    store.setup()  # creates and migrates the tables; run it at deploy time
    # Create and run the agent inside this block: the connection closes when it ends.
```

With `ainvoke` and `astream`, use `AsyncPostgresStore` from `langgraph.store.postgres.aio`, with `async with` and `await store.setup()`.
