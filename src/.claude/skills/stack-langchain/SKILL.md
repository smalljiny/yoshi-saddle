---
version: 8
name: stack-langchain
description: LangChain and LangGraph TypeScript 1.0 implementation guide. This skill should be used when building AI agents, workflows, RAG systems, or multi-agent applications using LangChain/LangGraph in TypeScript. Covers agent patterns, memory management, streaming, tools, integrations, and Deep Agents.
origin: SCE
capabilities: [language-patterns, typescript, langchain]
---

# LangChain and LangGraph

Find the project language, pick the right layer, then read only the topic files you need.

## 1. Find the Language

1. Use the language of the file you are changing: `.ts`, `.tsx`, `.js`, `.mjs` → TypeScript; `.py`, `.ipynb` → Python.
2. With no file yet, look at the project root: `package.json` → TypeScript; `pyproject.toml` or `requirements.txt` → Python.
3. When both or neither exist, ask the user.

Read only the column of that language in the topic table. The two languages differ in names and behavior, so do not translate an example from one to the other.

## 2. Pick the Layer

| Need | Use |
|---|---|
| One model call: classify, extract, summarize | A chat model, with structured output when the result is data |
| A model that decides which tools to call | `createAgent` / `create_agent` |
| Approval, permission checks, retries, or prompt changes around an agent | Middleware on that agent |
| Fixed steps, branches, or parallel work that your code controls | A LangGraph graph |
| Long tasks with planning, files, and subagents built in | Deep Agents |

Start with the first row that fits. An agent from `createAgent` / `create_agent` is itself a LangGraph graph, so it can become a node of a larger graph later.

## 3. Read the Topic

Paths are relative to `references/`.

| Topic | TypeScript | Python |
|---|---|---|
| Install, first agent, testing without a key | `typescript/getting-started.md` | `python/getting-started.md` |
| Model providers | `typescript/models.md` | `python/models.md` |
| Agents | `typescript/create-agent.md` | `python/create-agent.md` |
| Tools | `typescript/tools.md` | `python/tools.md` |
| Structured output | `typescript/structured-output.md` | `python/structured-output.md` |
| Middleware | `typescript/middleware.md` | `python/middleware.md` |
| Human approval | `typescript/human-in-the-loop.md` | `python/human-in-the-loop.md` |
| Context | `typescript/context.md` | `python/context.md` |
| Memory | `memory/short-term.md`, `memory/long-term.md` | not available yet |
| Streaming | `streaming/modes.md` | not available yet |
| Graphs | `typescript/graph.md` | `python/graph.md` |
| Persistence and resume | `typescript/persistence.md` | `python/persistence.md` |
| Subgraphs | `typescript/subgraphs.md` | `python/subgraphs.md` |
| Workflows | `typescript/workflows.md` | `python/workflows.md` |
| Multi-agent | `agents/supervisor.md` | not available yet |
| Deep Agents | `deepagents/overview.md`, `deepagents/quickstart.md`, `deepagents/customization.md` | not available yet |
| Migrating to v1 | `migration/langchain-v1.md`, `migration/langgraph-v1.md` | not available yet |

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | langchain | 1.6.16 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langchain/overview |
| npm | @langchain/core | 1.5.7 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langchain/overview |
| npm | @langchain/langgraph | 1.8.2 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langgraph/overview |
| npm | @langchain/langgraph-checkpoint-postgres | 1.3.0 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langgraph/persistence |
| npm | @langchain/anthropic | 1.6.12 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/anthropic |
| npm | @langchain/openai | 1.9.1 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/openai |
| npm | @langchain/google | 0.2.23 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/google |
| npm | @langchain/aws | 1.5.6 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/bedrock_converse |
| pypi | langchain | 1.7.1 | 2026-12-30 | https://docs.langchain.com/oss/python/langchain/overview |
| pypi | langgraph | 1.3.6 | 2026-12-30 | https://docs.langchain.com/oss/python/langgraph/overview |
| pypi | langgraph-checkpoint-postgres | 3.3.1 | 2026-12-30 | https://docs.langchain.com/oss/python/langgraph/persistence |
| pypi | langchain-anthropic | 1.9.3 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/anthropic |
| pypi | langchain-openai | 1.8.11 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/openai |
| pypi | langchain-google-genai | 4.6.1 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/google_generative_ai |
| pypi | langchain-aws | 1.10.6 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/bedrock |
| doc | Anthropic models | - | 2026-12-30 | https://platform.claude.com/docs/en/about-claude/model-deprecations |
| doc | OpenAI models | - | 2026-12-30 | https://developers.openai.com/api/docs/deprecations |
| doc | Google Gemini models | - | 2026-12-30 | https://ai.google.dev/gemini-api/docs/deprecations |

Not verified: calls to real model APIs (no API keys were used; the examples ran with fake model replies); the PostgreSQL examples against a database (type-checked only).
