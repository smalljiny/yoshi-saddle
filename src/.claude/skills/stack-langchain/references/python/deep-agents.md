# Deep Agents (Python)

`create_deep_agent` is `create_agent` with file tools, subagents, and context summarizing already set up. Use it for long tasks. For a chat with a few tools, use `create_agent`.

```bash
uv add deepagents langchain langgraph
```

```python
from deepagents import create_deep_agent

agent = create_deep_agent(
    model="anthropic:claude-sonnet-5-6",
    system_prompt="You write short research notes.",
    subagents=[
        {
            "name": "fact-checker",
            "description": "Checks the claims in a file",
            "system_prompt": "Check each claim and list the wrong ones.",
            "tools": [],  # your tools; the file tools are always added
        },
    ],
)

result = agent.invoke(
    {"messages": [{"role": "user", "content": "Write a note about otters to /note.md"}]}
)
print(result["messages"][-1].text, list(result.get("files", {})))
```

Built-in tools: `ls`, `read_file`, `write_file`, `edit_file`, `delete`, `glob`, `grep`, `task` (starts a subagent), and `execute` (shell commands, only with a backend that can run them). For a to-do list, add `TodoListMiddleware()` from `langchain.agents.middleware` to `middleware`.

## Where Files Live

Pass an instance as `backend`. The function form `lambda rt: StateBackend(rt)` no longer works.

| Backend | Files are kept | Use for |
|---|---|---|
| `StateBackend` (default) | In the thread's state; lost after each run without a `checkpointer` and `thread_id` | Scratch files; works on a server |
| `StoreBackend` | In a store, across threads | Memory; set `namespace` per user |
| `FilesystemBackend` | On your disk | Local tools only; keep `virtual_mode=True` |
| `LocalShellBackend` | On your disk, and adds `execute` | Local development only |
| A sandbox | In an isolated machine, and adds `execute` | Running commands in production |
| `CompositeBackend` | Routed by path prefix | Mixing the above |

```python
from dataclasses import dataclass

from deepagents import create_deep_agent
from deepagents.backends import CompositeBackend, StateBackend, StoreBackend
from langgraph.store.memory import InMemoryStore


@dataclass
class Context:
    user_id: str


agent = create_deep_agent(
    model="anthropic:claude-sonnet-5-6",
    system_prompt="Save lasting facts about the user to /memories/notes.md.",
    memory=["/memories/notes.md"],  # loaded into the prompt on every run
    context_schema=Context,
    store=InMemoryStore(),  # use a database store in production
    backend=CompositeBackend(
        default=StateBackend(),
        routes={
            "/memories/": StoreBackend(namespace=lambda rt: ("users", rt.context.user_id)),
        },
    ),
)
agent.invoke(
    {"messages": [{"role": "user", "content": "Remember that I like tea"}]},
    context=Context(user_id="user-1"),  # set by your server after sign-in
)
```

- Tell the model the path, as `system_prompt` does here. A file it writes anywhere else stays in the thread.
- Use an ID such as a UUID. An email address fails, because a namespace label cannot contain a period.

`virtual_mode=True` (the default) keeps the file tools inside `root_dir`. It never limits `execute`, which can reach the whole machine.

## Approve Commands and Writes

```python
import tempfile
from typing import Any

from deepagents import create_deep_agent
from deepagents.backends import LocalShellBackend
from langchain.agents.middleware import InterruptOnConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

review: InterruptOnConfig = {"allowed_decisions": ["approve", "reject"]}

agent = create_deep_agent(
    model="anthropic:claude-sonnet-5-6",
    backend=LocalShellBackend(
        root_dir=tempfile.mkdtemp(prefix="agent-"),
        virtual_mode=True,
        env={"PATH": "/usr/bin:/bin"},  # do not pass your secrets
    ),
    checkpointer=InMemorySaver(),
    interrupt_on={"execute": review, "write_file": review, "edit_file": review, "delete": review},
)

config: Any = {"configurable": {"thread_id": "task-1"}}
paused = agent.invoke({"messages": [{"role": "user", "content": "Execute ls in the shell"}]}, config)
print(paused["__interrupt__"][0].value)

# One decision per action. Ask a person before you approve.
result = agent.invoke(
    Command(resume={"decisions": [{"type": "reject", "message": "Not now"}]}), config
)
print(result["messages"][-1].text)
```

- Use the exact tool names above. A missing or misspelled name runs without approval. The shell tool is `execute`, not `bash` or `shell`.
- Set approval with `interrupt_on`, not with `HumanInTheLoopMiddleware` in `middleware`. Subagents, including the built-in general-purpose one, get your tools but not your `middleware`, so an approval or permission check placed there is skipped when the agent delegates with `task`. Put a permission check inside the tool.
- Subagents given as dicts like the one above inherit `interrupt_on` and `permissions`, and so does the built-in general-purpose subagent. A subagent that sets its own `interrupt_on` or `permissions` replaces the parent's completely: repeat every rule it still needs. One passed as a compiled `runnable` inherits neither: set both inside it.
- Subagents that run in parallel can pause together. Answer every interrupt by its ID with the review loop in `human-in-the-loop.md`.

## Limit File Access

```python
from deepagents import FilesystemPermission, create_deep_agent

agent = create_deep_agent(
    model="anthropic:claude-sonnet-5-6",
    permissions=[
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/workspace/**/.env", "/workspace/**/.env.*"],  # in every folder
            mode="deny",
        ),
        FilesystemPermission(
            operations=["read", "write"], paths=["/workspace", "/workspace/**"], mode="allow"
        ),
        FilesystemPermission(operations=["read", "write"], paths=["/**"], mode="deny"),
    ],
)
agent.invoke({"messages": [{"role": "user", "content": "Read /workspace/a.md"}]})
```

- The first matching rule wins, and a path that matches no rule is allowed, so end with a deny rule. `/workspace/**` does not match `/workspace` itself, which `ls`, `glob`, and `grep` need.
- `mode="interrupt"` asks for approval on matching paths. It needs a checkpointer.
- The rules cover only the built-in file tools, not your own tools.
- Tell the agent to pass a path inside `/workspace` to `glob` and `grep`. Without one, `glob` is denied and `grep` reports no matches.
- With `FilesystemBackend` on a disk that ignores case (the macOS default), a deny rule for `.env` does not stop `.ENV`. Keep secrets outside `root_dir`.
- With a backend that has `execute`, `permissions` is refused with an error: use `interrupt_on` or a sandbox there. The exception is a `CompositeBackend` where every rule path is under a route.
