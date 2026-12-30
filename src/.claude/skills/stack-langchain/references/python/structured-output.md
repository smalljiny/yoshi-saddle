# Structured Output (Python)

## From an Agent

Pass a Pydantic model as `response_format` and read `structured_response`.

```python
from langchain.agents import create_agent
from pydantic import BaseModel, Field


class Contact(BaseModel):
    """Contact information."""

    name: str = Field(description="Full name")
    email: str = Field(description="Email address")


agent = create_agent(
    model="anthropic:claude-sonnet-5-6",
    tools=[],
    response_format=Contact,
)

result = agent.invoke({"messages": [{"role": "user", "content": "Extract: Jane Doe, jane@example.com"}]})
print(result["structured_response"].email)
```

| `response_format` | How it works | Use when |
|---|---|---|
| the model class itself | Native structured output if the model's profile has it, otherwise a tool call | Default |
| `ProviderStrategy(Model)` | Always native | The provider supports it and you want an error otherwise |
| `ToolStrategy(Model)` | The model calls an extra tool whose arguments are the answer | The model has no native support, or you pass a `Union` |

- A Pydantic model or a dataclass returns an instance. A `TypedDict` or a JSON Schema dict returns a dict. `ToolStrategy` does not validate against a JSON Schema dict.
- `ToolStrategy` forces a tool call. Claude Opus and Claude Sonnet 5.5 and 5.6 reject that, so pass them the class itself.

## Validation Errors with ToolStrategy

By default a wrong answer goes back to the model as a tool message, and the model tries again.

```python
from langchain.agents import create_agent
from langchain.agents.structured_output import ToolStrategy
from pydantic import BaseModel, Field


class Rating(BaseModel):
    """A product rating."""

    rating: int = Field(ge=1, le=5)
    comment: str


agent = create_agent(
    model="openai:gpt-6-luna",
    tools=[],
    response_format=ToolStrategy(
        Rating,
        # True (default) | False | str | exception type(s) | function
        handle_errors="Give a rating from 1 to 5 and a comment.",
    ),
)
result = agent.invoke({"messages": [{"role": "user", "content": "Great product!"}]})
print(result["structured_response"].rating)
```

`handle_errors=False` raises instead. A message without a limit can loop, so set a call limit (`create-agent.md`).

## From a Model

```python
from typing import Literal

from langchain_anthropic import ChatAnthropic
from pydantic import BaseModel


class Sentiment(BaseModel):
    label: Literal["positive", "negative", "neutral"]


model = ChatAnthropic(model="claude-haiku-5-5")
classify = model.with_structured_output(Sentiment, method="json_schema", include_raw=True)
result = classify.invoke("I love this!")
parsed = result["parsed"]  # None when parsing failed
print(parsed.label if parsed else result["parsing_error"], result["raw"].usage_metadata)
```

- With `ChatAnthropic` and `ChatBedrockConverse`, pass `method="json_schema"`.
- `include_raw=True` keeps the message, so you can read token usage and see why parsing failed (`parsing_error`).

## Schema Design

- Describe every field. The description is the instruction the model gets.
- Use `Literal` for fixed choices, and `str | None` for a value that can be missing. A required field makes the model invent one.
- Validation checks the shape, not the truth. Check IDs and amounts against your own data.
