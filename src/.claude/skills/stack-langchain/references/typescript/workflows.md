# Workflows (TypeScript)

Common shapes for fixed steps with model calls. Use an agent (`create-agent.md`) when the steps are not known in advance.

| Shape | Use when | Build it with |
|---|---|---|
| Chain | Each step needs the previous result | Edges, with a check between steps |
| Routing | Inputs need different handling | Structured output, then a conditional edge |
| Parallel | Independent views of one input | Several edges from `START`, a reducer to collect |
| Orchestrator and workers | The model decides how many subtasks there are | Structured output, then `Send` (`graph.md`) |
| Evaluate and improve | Quality can be checked and feedback helps | A loop with a limit |

## Routing

```typescript
import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { initChatModel } from "langchain";
import { z } from "zod";

const model = await initChatModel("anthropic:claude-sonnet-5-6");
const Route = z.object({ team: z.enum(["billing", "technical"]).describe("Team that should answer") });
const router = model.withStructuredOutput(Route, { method: "jsonSchema" });

const State = new StateSchema({
  question: z.string(),
  team: z.enum(["billing", "technical"]).optional(),
  answer: z.string().default(""),
});

const answerAs = (role: string) => async (state: typeof State.State) => {
  const reply = await model.invoke([
    { role: "system", content: `You are a ${role} specialist.` },
    { role: "user", content: state.question },
  ]);
  return { answer: reply.text };
};

const graph = new StateGraph(State)
  .addNode("route", async (state) => ({ team: (await router.invoke(state.question)).team }))
  .addNode("billing", answerAs("billing"))
  .addNode("technical", answerAs("technical support"))
  .addEdge(START, "route")
  .addConditionalEdges("route", (state) => state.team ?? "technical", ["billing", "technical"])
  .addEdge("billing", END)
  .addEdge("technical", END)
  .compile();

console.log((await graph.invoke({ question: "Why was I charged twice?" })).answer);
```

## Evaluate and Improve

```typescript
import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { initChatModel } from "langchain";
import { z } from "zod";

const MAX_ATTEMPTS = 3;
const model = await initChatModel("anthropic:claude-sonnet-5-6");
const Review = z.object({ passes: z.boolean(), feedback: z.string() });
const reviewer = model.withStructuredOutput(Review, { method: "jsonSchema" });

const State = new StateSchema({
  task: z.string(),
  draft: z.string().default(""),
  feedback: z.string().default(""),
  passes: z.boolean().default(false),
  attempts: z.number().default(0),
});

const graph = new StateGraph(State)
  .addNode("write", async (state) => {
    const reply = await model.invoke(
      `Task: ${state.task}\nPrevious draft: ${state.draft}\nFeedback: ${state.feedback}`,
    );
    return { draft: reply.text, attempts: state.attempts + 1 };
  })
  .addNode("review", async (state) =>
    reviewer.invoke(`Does this draft complete the task "${state.task}"?\n\n${state.draft}`),
  )
  .addEdge(START, "write")
  .addEdge("write", "review")
  .addConditionalEdges(
    "review",
    (state) => (state.passes || state.attempts >= MAX_ATTEMPTS ? END : "write"),
    ["write", END],
  )
  .compile();

const result = await graph.invoke({ task: "Write a haiku about otters" });
console.log(result.attempts, result.passes); // check passes: the loop can end without it
```

Prefer a check in code (tests, a schema, a length limit) over a model reviewer when one exists.
