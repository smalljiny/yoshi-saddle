# Model Providers (Python)

Check a model's retirement date on the provider's own page before you use it. Examples in framework docs can name retired models.

| Provider | Package | Class | Default choice | Stronger |
|---|---|---|---|---|
| Anthropic | `langchain-anthropic` | `ChatAnthropic` | `claude-sonnet-5-6` | `claude-opus-5-6` |
| OpenAI | `langchain-openai` | `ChatOpenAI` | `gpt-6-luna` | `gpt-6.2-sol` |
| Google | `langchain-google-genai` | `ChatGoogleGenerativeAI` | `gemini-4-neon` | `gemini-4-carbon` |
| Azure OpenAI | `langchain-openai` | `AzureChatOpenAI` | your deployment | |
| AWS Bedrock | `langchain-aws` | `ChatBedrockConverse` | `global.anthropic.claude-sonnet-5-6` | `global.anthropic.claude-opus-5-6` |

## Shared Interface

```python
from langchain.chat_models import init_chat_model

model = init_chat_model("openai:gpt-6-luna")

reply = model.invoke("Say hello.")
print(reply.text, reply.usage_metadata)  # None when the provider sends no usage

for chunk in model.stream("Tell me a story."):
    print(chunk.text, end="", flush=True)
```

- Always write the `provider:` prefix. A bare `gemini-…` name resolves to the deprecated `ChatVertexAI`.
- Provider names: `anthropic`, `openai`, `google_genai`, `azure_openai`, `bedrock_converse`.
- Every class below has the same `invoke`, `stream`, `batch`, their async forms (`ainvoke`, `astream`, `abatch`), `bind_tools`, and `with_structured_output`.
- `reasoning_effort` is a standard parameter across these packages. `model.profile["reasoning_effort_levels"]` lists the levels a model accepts.

## Anthropic

```python
from langchain_anthropic import ChatAnthropic

model = ChatAnthropic(
    model="claude-sonnet-5-6",
    max_tokens=16000,  # thinking tokens count toward this limit
    thinking={"type": "adaptive", "display": "summarized"},  # the default returns empty thinking text
    reasoning_effort="medium",  # low | medium (default) | high | xhigh | max
)
```

Claude Opus 5.6 and Claude Sonnet 5.6 always think. For both:

- Omit `thinking` or use `adaptive`; `disabled` and a fixed budget are rejected. Lower the effort to think less.
- Do not set `temperature`, `top_p`, or `top_k`.
- At `xhigh` or `max` effort, start `max_tokens` at 64000 and stream.
- Claude Opus 5.6 requires 30-day data retention, unless the organization is eligible to use it under zero data retention.

They also reject a forced `tool_choice`, which the default structured output method relies on. Pass `method="json_schema"`:

```python
from langchain_anthropic import ChatAnthropic
from pydantic import BaseModel


class Answer(BaseModel):
    answer: str
    confidence: float


model = ChatAnthropic(model="claude-sonnet-5-6")
structured = model.with_structured_output(Answer, method="json_schema")
result = structured.invoke("What is 2+2?")
print(result.answer)
```

## OpenAI

```python
from langchain_openai import ChatOpenAI
from pydantic import BaseModel


class Answer(BaseModel):
    answer: str
    sources: list[str]


model = ChatOpenAI(model="gpt-6-luna", reasoning_effort="low", timeout=60, max_retries=2)
result = model.with_structured_output(Answer).invoke("What is LangChain?")
print(result.sources)
```

Set `base_url` for an OpenAI-compatible proxy.

## Google Gemini

`ChatGoogleGenerativeAI` covers both the Gemini API and Google Cloud. `ChatVertexAI` is deprecated.

```python
from langchain_google_genai import ChatGoogleGenerativeAI

model = ChatGoogleGenerativeAI(model="gemini-4-neon", max_output_tokens=8192)
```

- `GOOGLE_API_KEY` selects the Gemini API. Pass `project="…"` to use Google Cloud with application default credentials.
- Leave `temperature`, `top_p`, and `top_k` at their defaults.

## Azure OpenAI

```python
import os

from langchain_openai import AzureChatOpenAI

# Reads AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, and OPENAI_API_VERSION
model = AzureChatOpenAI(
    model="gpt-6-luna",  # the model behind the deployment
    azure_deployment=os.environ["AZURE_OPENAI_DEPLOYMENT_NAME"],
)
```

With a managed identity, pass `azure_ad_token_provider` (from `get_bearer_token_provider` in `azure-identity`) instead of the key. Azure sets its own retirement dates per deployment.

## AWS Bedrock

```python
from langchain_aws import ChatBedrockConverse
from pydantic import BaseModel


class Answer(BaseModel):
    answer: str


model = ChatBedrockConverse(
    model="global.anthropic.claude-sonnet-5-6",
    region_name="us-east-1",
    max_tokens=16000,
)
structured = model.with_structured_output(Answer, method="json_schema")
print(structured.invoke("What is 2+2?").answer)
```

- Credentials come from the standard AWS chain (environment, profile, role). `AWS_BEARER_TOKEN_BEDROCK` sets a Bedrock API key.
- Most Claude IDs need an inference-profile prefix such as `global.` or `us.`. List the profiles of a region with `aws bedrock list-inference-profiles --region <region>`.

## Images

```python
from langchain.chat_models import init_chat_model
from langchain.messages import HumanMessage

model = init_chat_model("anthropic:claude-sonnet-5-6")
reply = model.invoke(
    [
        HumanMessage(
            content_blocks=[
                {"type": "text", "text": "Describe this image."},
                # or {"type": "image", "base64": data, "mime_type": "image/png"}
                {"type": "image", "url": "https://example.com/cat.png"},
            ]
        )
    ]
)
print(reply.text)
```

Support differs by package:

- `ChatAnthropic` and `ChatOpenAI` accept both the URL and the base64 form.
- `ChatGoogleGenerativeAI` accepts base64. For a URL, your own server downloads the image, so do not pass URLs that users supply.
- `ChatBedrockConverse` accepts base64 only.
