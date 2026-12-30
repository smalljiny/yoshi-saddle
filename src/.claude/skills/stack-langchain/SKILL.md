---
version: 12
name: stack-langchain
description: LangChain, LangGraph, and Deep Agents implementation guide for TypeScript and Python. Use when building or changing AI agents, workflows, or multi-agent applications with these libraries, or when moving code from LangChain 0.x to v1. Covers agents, tools, structured output, middleware, human approval, memory, streaming, graphs, and persistence.
origin: SCE
capabilities: [language-patterns, python, typescript, langchain]
---

# LangChain and LangGraph

Find the project language, pick the right layer, then read only the topic files you need.

## 1. Find the Language

1. Use the language of the file you are changing: `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs` → TypeScript; `.py`, `.ipynb` → Python.
2. With no file yet, look at the project root: `package.json` → TypeScript; `pyproject.toml` or `requirements.txt` → Python.
3. When both or neither exist, call `AskUserQuestion` with the options TypeScript and Python. Put the likelier one first and add `(Recommended)` to its label.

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
| Memory | `typescript/memory.md` | `python/memory.md` |
| Streaming | `typescript/streaming.md` | `python/streaming.md` |
| Graphs | `typescript/graph.md` | `python/graph.md` |
| Persistence and resume | `typescript/persistence.md` | `python/persistence.md` |
| Subgraphs | `typescript/subgraphs.md` | `python/subgraphs.md` |
| Workflows | `typescript/workflows.md` | `python/workflows.md` |
| Multi-agent | `typescript/multi-agent.md` | `python/multi-agent.md` |
| Deep Agents | `typescript/deep-agents.md` | `python/deep-agents.md` |
| Migrating to v1 | `typescript/migration-v1.md` | `python/migration-v1.md` |

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | langchain | 1.6.16 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langchain/overview |
| npm | @langchain/core | 1.5.7 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langchain/overview |
| npm | @langchain/langgraph | 1.8.2 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langgraph/overview |
| npm | @langchain/langgraph-checkpoint-postgres | 1.3.0 | 2026-12-30 | https://docs.langchain.com/oss/javascript/langgraph/persistence |
| npm | deepagents | 1.18.0 | 2026-12-30 | https://docs.langchain.com/oss/javascript/deepagents/overview |
| npm | @langchain/anthropic | 1.6.12 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/anthropic |
| npm | @langchain/openai | 1.9.1 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/openai |
| npm | @langchain/google | 0.2.23 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/google |
| npm | @langchain/aws | 1.5.6 | 2026-12-30 | https://docs.langchain.com/oss/javascript/integrations/chat/bedrock_converse |
| pypi | langchain | 1.7.1 | 2026-12-30 | https://docs.langchain.com/oss/python/langchain/overview |
| pypi | langgraph | 1.3.6 | 2026-12-30 | https://docs.langchain.com/oss/python/langgraph/overview |
| pypi | langgraph-checkpoint-postgres | 3.3.1 | 2026-12-30 | https://docs.langchain.com/oss/python/langgraph/persistence |
| pypi | deepagents | 0.7.58 | 2026-12-30 | https://docs.langchain.com/oss/python/deepagents/overview |
| pypi | langchain-anthropic | 1.9.3 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/anthropic |
| pypi | langchain-openai | 1.8.11 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/openai |
| pypi | langchain-google-genai | 4.6.1 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/google_generative_ai |
| pypi | langchain-aws | 1.10.6 | 2026-12-30 | https://docs.langchain.com/oss/python/integrations/chat/bedrock |
| doc | Anthropic models | - | 2026-12-30 | https://platform.claude.com/docs/en/about-claude/model-deprecations |
| doc | OpenAI models | - | 2026-12-30 | https://developers.openai.com/api/docs/deprecations |
| doc | Google Gemini models | - | 2026-12-30 | https://ai.google.dev/gemini-api/docs/deprecations |

Not verified: calls to real model APIs (no API keys were used; the examples ran with fake model replies); the PostgreSQL examples against a database (type-checked only).
