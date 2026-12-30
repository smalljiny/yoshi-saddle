# Deep Agent Customization

## Custom Backend

### StateBackend (Default)

In-state filesystem. Destroyed when thread ends.

```typescript
import { createDeepAgent, StateBackend } from "deepagents";

const agent = createDeepAgent({
  backend: (config) => new StateBackend(config),
});
```

### CompositeBackend (Hybrid Storage)

Some paths are persistent, others are temporary.

```typescript
import { CompositeBackend, StateBackend, StoreBackend } from "deepagents";
import { InMemoryStore } from "@langchain/langgraph";

const agent = createDeepAgent({
  store: new InMemoryStore(),
  backend: (config) => new CompositeBackend(
    new StateBackend(config),  // Default: ephemeral
    { "/memories/": new StoreBackend(config) }  // Persistent
  ),
});

// Files in /memories/* path persist across threads
// Files in other paths are destroyed when thread ends
```

## Subagents

Configure specialized subagents.

```typescript
const agent = createDeepAgent({
  model: "claude-sonnet-5-6",
  subagents: [
    {
      name: "code-reviewer",
      description: "Reviews code for best practices",
      systemPrompt: "You are a code review expert.",
      tools: [lintTool, analyzeTool],
    },
    {
      name: "tester",
      description: "Writes and runs tests",
      systemPrompt: "You are a testing specialist.",
      tools: [testRunnerTool],
    },
  ],
});
```

## Middleware

```typescript
import { createMiddleware } from "langchain";

const loggingMiddleware = createMiddleware({
  name: "ToolLogging",
  wrapToolCall: async (request, handler) => {
    console.log(`Tool: ${request.toolCall.name}`);
    return handler(request);
  },
});

const agent = createDeepAgent({
  model: "claude-sonnet-5-6",
  middleware: [loggingMiddleware],
});
```

## Interrupt Configuration

Use the exact tool names. A tool that is missing or misspelled here runs without approval.

```typescript
const agent = createDeepAgent({
  model: "claude-sonnet-5-6",
  checkpointer: new MemorySaver(),
  interruptOn: {
    execute: true,  // Shell commands. All decisions
    write_file: { allowedDecisions: ["approve", "reject"] },
    edit_file: { allowedDecisions: ["approve", "reject"] },
    delete: true,
    read_file: false,  // No approval needed
  },
});
```

## Custom Tools

```typescript
import { tool } from "@langchain/core/tools";

const gitTool = tool(
  async ({ command }) => {
    const result = await exec(`git ${command}`);
    return result.stdout;
  },
  {
    name: "git",
    description: "Run git commands",
    schema: z.object({
      command: z.string().describe("Git command without 'git' prefix"),
    }),
  }
);

const agent = createDeepAgent({
  model: "claude-sonnet-5-6",
  tools: [gitTool],
});
```

## System Prompt Patterns

### Project-Aware

```typescript
const agent = createDeepAgent({
  systemPrompt: `You are a coding assistant for a TypeScript project.

Project structure:
- src/ - Source code
- tests/ - Test files
- package.json - Dependencies

Conventions:
- Use TypeScript strict mode
- Write tests for all functions
- Follow ESLint rules`,
});
```

### Self-Improving

```typescript
const agent = createDeepAgent({
  systemPrompt: `You have a file at /memories/instructions.txt.
Read it at the start of each conversation.
Update it when users give feedback like "always do X".`,
  backend: (config) => new CompositeBackend(
    new StateBackend(config),
    { "/memories/": new StoreBackend(config) }
  ),
});
```

## Model Configuration

```typescript
import { ChatAnthropic } from "@langchain/anthropic";

// Pass a model instance to set its options.
const agent = createDeepAgent({
  model: new ChatAnthropic({
    model: "claude-sonnet-5-6",
    maxTokens: 64000, // thinking included; for agentic coding, start at 128000
    streaming: true, // needed at limits this high
  }),
});
```
