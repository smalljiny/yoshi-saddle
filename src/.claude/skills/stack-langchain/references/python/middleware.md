# Middleware (Python)

Middleware runs your code before, after, or around the model and tool calls of a `create_agent` agent. Test each guardrail with input it must block.

## Hooks

| Hook | Runs | Use for |
|---|---|---|
| `before_agent` / `after_agent` | Once per run | Input checks, loading data, cleanup |
| `before_model` / `after_model` | Around every model call, as separate steps | Editing state, stopping early, checking the response |
| `wrap_model_call` | Wraps every model call | Changing the prompt, model, or tools (limits for Claude models: `context.md`); fallback |
| `wrap_tool_call` | Wraps every tool call that your agent runs | Permission checks, error handling |

- Each hook is a decorator in `langchain.agents.middleware`. For several hooks or settings, subclass `AgentMiddleware`.
- `before_*` and `after_*` receive `(state, runtime)`. Return `None`, or a dict with the state fields to update.
- `wrap_*` receive `(request, handler)`. Return `handler(request)`, or your own result to skip the call.
- Provider tools such as web search and code execution run at the provider. Neither `wrap_tool_call` nor human approval sees them.
- To end the run early, use `can_jump_to=["end"]` and return `"jump_to": "end"`.
- For `middleware=[first, second]`: `before_*` runs first → second, `wrap_*` nests first around second, `after_*` runs second → first.
- `ainvoke` and `astream` need an async wrap hook: decorate an `async def` function, or define `awrap_tool_call` and `awrap_model_call` in the class. A sync-only wrap hook raises `NotImplementedError` there, and an async-only hook fails with `invoke`.
- Read text with `.text`. `.content` can be a list of blocks, and a string check on it finds nothing.

## Tool Permission

```python
from dataclasses import dataclass

from langchain.agents import create_agent
from langchain.agents.middleware import wrap_tool_call
from langchain.messages import ToolMessage
from langchain.tools import tool

PERMISSIONS = {"admin": {"delete_file"}}


@dataclass
class UserContext:
    user_id: str


@tool
def delete_file(path: str) -> str:
    """Delete a file."""
    return f"Deleted {path}"


@wrap_tool_call
def tool_permission(request, handler):
    context = request.runtime.context
    name = request.tool_call["name"]
    # Deny by default. Check request.tool_call["args"] too when a user may not own every record.
    if context is None or name not in PERMISSIONS.get(context.user_id, set()):
        return ToolMessage(
            "Permission denied",
            name=name,
            tool_call_id=request.tool_call["id"],
            status="error",
        )
    return handler(request)


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[delete_file],
    middleware=[tool_permission],
    context_schema=UserContext,
)

result = agent.invoke(
    {"messages": [{"role": "user", "content": "Delete a.txt"}]},
    context=UserContext(user_id="guest"),  # set by your server, never taken from the messages
)
print(result["messages"][-2].text)
```

## Input and Output Guardrail

```python
from langchain.agents import create_agent
from langchain.agents.middleware import after_model, before_agent
from langchain.messages import AIMessage, HumanMessage


def is_harmful(text: str) -> bool:
    return "forbidden" in text


@before_agent(can_jump_to=["end"])
def check_input(state, runtime):
    message = state["messages"][-1]
    if is_harmful(message.text):
        return {
            # The same id replaces the message, so later turns do not send it to the model.
            "messages": [
                HumanMessage("[Removed]", id=message.id),
                AIMessage("I cannot help with that request."),
            ],
            "jump_to": "end",
        }
    return None


@after_model(can_jump_to=["end"])
def check_output(state, runtime):
    response = state["messages"][-1]
    if is_harmful(response.text):
        # Replacing the message also drops its tool calls.
        return {
            "messages": [AIMessage("I cannot provide that.", id=response.id)],
            "jump_to": "end",
        }
    return None


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[],
    middleware=[check_input, check_output],
)
result = agent.invoke({"messages": [{"role": "user", "content": "a forbidden topic"}]})
print(result["messages"][-1].text)
```

- This checks only the newest message. Accept one user message per call from the client, and build the rest on your server.
- `after_model` runs after the tokens were streamed. Do not stream to the user when the output must be checked first.
- `.text` leaves out tool call arguments. Check arguments and tool results in `wrap_tool_call`.
- With `response_format`, also check `state.get("structured_response")`, and return `"structured_response": None` when you block. Replacing the message does not clear it. With `ToolStrategy`, the blocked data also stays in the messages, so do not return those to the user.

## Built-in Middleware

```python
from langchain.agents import create_agent
from langchain.agents.middleware import (
    ModelCallLimitMiddleware,
    ModelFallbackMiddleware,
    ModelRefusalMiddleware,
    ModelRetryMiddleware,
    ToolRetryMiddleware,
)
from langchain.tools import tool


@tool
def search(query: str) -> str:
    """Search the web."""
    return f"Results for: {query}"


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[search],
    middleware=[
        ModelCallLimitMiddleware(run_limit=10, exit_behavior="error"),
        ModelFallbackMiddleware("anthropic:claude-haiku-5-5"),
        ModelRefusalMiddleware(),  # after the fallback, so a refusal is retried on the next model
        ModelRetryMiddleware(max_retries=2, on_failure="error"),
        ToolRetryMiddleware(tools=["search"], max_retries=2),
    ],
)
agent.invoke({"messages": [{"role": "user", "content": "Search for LangGraph"}]})
```

| Middleware | Watch out for |
|---|---|
| `ModelCallLimitMiddleware` | The default ends the run without an error. `thread_limit` needs a checkpointer |
| `ToolCallLimitMiddleware` | The default blocks the extra calls and lets the model continue. Add a model call limit to stop the run |
| `ModelRetryMiddleware` | The default `on_failure="continue"` returns the error text as the answer |
| `ToolRetryMiddleware` | List only tools that are safe to run twice |
| `ModelRefusalMiddleware` | Without it, a refused request ends as a successful run |
| `HumanInTheLoopMiddleware` | See `human-in-the-loop.md` |
| `SummarizationMiddleware` | See `context.md` |
| `PIIMiddleware` | Checks only user messages unless you turn on the other options. Test it with your real message shapes |
