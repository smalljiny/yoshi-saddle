---
version: 3
name: stack-fastify
description: Fastify backend implementation guide. Use when developing backends with Fastify, implementing routes/plugins/hooks/validation logic. Includes reference documentation for Fastify patterns with TypeScript, error handling, and testing.
origin: SCE
capabilities: [language-patterns, typescript, fastify]
---

# Fastify Backend Implementation Guide

Patterns for Fastify 5 with TypeScript. Node.js 20 or later is required.

| File | Read it for |
|---|---|
| `references/quick-reference.md` | Request and reply members, route and server options, hooks, JSON Schema, error codes |
| `references/common-patterns.md` | Plugins, types, errors, authentication, testing, database, uploads |

## Request Lifecycle

```text
Request → routing → onRequest → preParsing → parsing → preValidation → validation
        → preHandler → handler → preSerialization → onSend → response → onResponse
```

`request.body` is `undefined` until parsing. Check the user in `onRequest` when the check does not need the body, so an unauthenticated body is never parsed.

## Server

```typescript
import Fastify from "fastify";

const app = Fastify({ logger: true });

app.get("/", async () => ({ hello: "world" }));

try {
  // The default host is localhost. In a container, listen on 0.0.0.0.
  await app.listen({ port: 3000, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
```

## Route with Validation

```bash
npm install fastify typebox @fastify/type-provider-typebox
```

```typescript
import Fastify from "fastify";
import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { Type } from "typebox";

const app = Fastify().withTypeProvider<TypeBoxTypeProvider>();

app.post(
  "/users",
  {
    schema: {
      body: Type.Object({
        name: Type.String({ minLength: 1 }),
        email: Type.String({ format: "email" }),
      }),
      response: {
        201: Type.Object({ id: Type.String(), name: Type.String() }),
      },
    },
  },
  async (request, reply) => {
    const { name } = request.body; // typed from the schema
    return reply.code(201).send({ id: "user-1", name });
  },
);
```

- Fastify checks the request and answers 400 before the handler runs. Without a `schema`, nothing is checked and a TypeScript type is only a claim.
- The `response` schema also removes fields it does not list. Set one for each status code that returns user data, so that a password hash is dropped. A status code without a schema, or a schema with `additionalProperties: true`, sends every field.
- By default, validation converts types (`"1"` to `1`) and removes unknown fields only where the schema has `additionalProperties: false`.
- Fastify takes JSON Schema. A Zod schema needs `fastify-type-provider-zod`: see the `stack-backend` skill.

## Plugin

```typescript
import Fastify, { type FastifyInstance } from "fastify";
import fp from "fastify-plugin";

declare module "fastify" {
  interface FastifyInstance {
    clock: () => Date;
  }
}

const clockPlugin = fp(
  async (app: FastifyInstance) => {
    app.decorate("clock", () => new Date());
  },
  { name: "clock", fastify: "5.x" },
);

const app = Fastify();
await app.register(clockPlugin);
app.get("/time", async () => ({ now: app.clock().toISOString() }));
```

- `register` creates a child scope. Hooks and decorators stay inside it unless the plugin is wrapped with `fp`.
- Wrap shared services, authentication, and database plugins with `fp`. Keep route plugins unwrapped, so that a `prefix` and their hooks stay local.
- Every `decorate` needs a `declare module "fastify"` type.

## Error Handling

```typescript
import Fastify, { type FastifyError } from "fastify";

const app = Fastify({ logger: true });

app.setErrorHandler<FastifyError>((error, request, reply) => {
  if (error?.validation) {
    return reply.code(400).send({ error: "Bad Request", message: error.message });
  }
  const status = error?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) {
    return reply.code(status).send({ error: error.code ?? "Error", message: error.message });
  }
  request.log.error(error);
  return reply.code(500).send({ error: "Internal Server Error" });
});
```

- `error` is `unknown` by default. `setErrorHandler<FastifyError>` is a claim, not a check: a handler can throw any value, even `null`. Read fields with `?.` and accept only a 4xx `statusCode`, as here.
- Never send `error.message` for a 500. It can hold SQL, paths, or secrets.
- The message of a 4xx error goes to the client. Catch errors from an HTTP client or a database driver yourself, because they can carry their own `statusCode` and internal details.
- Set the error handler before you register routes. A child scope uses the handler that its parent had when the scope was created.

## Routes with a Prefix

```typescript
import Fastify, { type FastifyInstance } from "fastify";

async function userRoutes(app: FastifyInstance) {
  app.get("/", async () => ({ users: [] }));
  app.get<{ Params: { id: string } }>("/:id", async (request) => ({ id: request.params.id }));
}

const app = Fastify();
await app.register(userRoutes, { prefix: "/users" });
```

## Testing

```typescript
import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";

// Export a function like this from your app, so that tests never open a port.
function buildApp() {
  const app = Fastify();
  app.get("/", async () => ({ hello: "world" }));
  return app;
}

test("GET / returns hello world", async (t) => {
  const app = buildApp();
  t.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { hello: "world" });
});
```

To send a JSON body, add `payload: { name: "Ada" }`.

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | fastify | 5.12.10 | 2026-12-30 | https://fastify.dev/docs/latest/ |
| npm | fastify-plugin | 6.0.1 | 2026-12-30 | https://github.com/fastify/fastify-plugin |
| npm | typebox | 1.4.13 | 2026-12-30 | https://github.com/sinclairzx81/typebox |
| npm | @fastify/type-provider-typebox | 6.3.1 | 2026-12-30 | https://github.com/fastify/fastify-type-provider-typebox |
| npm | @fastify/error | 5.0.0 | 2026-12-30 | https://github.com/fastify/fastify-error |
| npm | @fastify/jwt | 10.2.10 | 2026-12-30 | https://github.com/fastify/fastify-jwt |
| npm | @fastify/multipart | 10.1.10 | 2026-12-30 | https://github.com/fastify/fastify-multipart |
| npm | @fastify/middie | 9.4.1 | 2026-12-30 | https://github.com/fastify/middie |
| npm | mongodb | 8.0.0 | 2026-12-30 | https://www.mongodb.com/docs/drivers/node/current/ |

Not verified: the MongoDB plugin against a real database (type-checked only).
