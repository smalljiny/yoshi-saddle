# Streaming (Python)

| `stream_mode` | Yields as `data` | Use for |
|---|---|---|
| `messages` | `(token, metadata)` | Text as the model writes it |
| `updates` | `{node_name: update}` after each step | Progress, tool results, interrupts |
| `custom` | What your code sends to `runtime.stream_writer` | Progress inside a tool |
| `values` | The whole state after each step | The final state |

```python
from langchain.agents import create_agent
from langchain.messages import AIMessage
from langchain.tools import ToolRuntime, tool


@tool
def search(query: str, runtime: ToolRuntime) -> str:
    """Search the web."""
    runtime.stream_writer({"status": f"Searching for {query}"})
    return f"Results for {query}"


agent = create_agent("anthropic:claude-sonnet-5-6", tools=[search])

for part in agent.stream(
    {"messages": [{"role": "user", "content": "Search for otters"}]},
    stream_mode=["messages", "custom"],
    version="v2",
):
    if part["type"] == "custom":
        print(part["data"]["status"])
    elif part["type"] == "messages":
        token, _metadata = part["data"]
        # Skips tool results. AIMessage covers chunks and whole replies written by middleware.
        if isinstance(token, AIMessage):
            print(token.text, end="", flush=True)
```

- With `version="v2"`, every part is a dict with `type`, `ns`, and `data`. Without it, the shape changes with the number of modes and `subgraphs`.
- `subgraphs=True` adds the parts of subgraphs. `part["ns"]` is empty for the outer graph.
- A model called directly inside a tool also shows up in `messages`, with `metadata["langgraph_node"] == "tools"`. Give that model `tags=["nostream"]` to leave it out. Tokens of a subagent show up only with `subgraphs=True`.
- An interrupt does not raise. Look for `__interrupt__` in `updates` parts (`human-in-the-loop.md`).
- An error in the run is raised inside the loop, after part of the text was already sent.
- In a web server, use `async for part in agent.astream(...)`. `stream` blocks the event loop.
- Text goes to the user before `after_model` checks run (`middleware.md`).
- Do not use `stream_events` or `astream_events` with `version="v3"` on agents and graphs. It is deprecated.
