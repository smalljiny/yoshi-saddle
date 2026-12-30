# Fastify Common Patterns

## Service Plugin

```typescript
import Fastify, { type FastifyInstance } from "fastify";
import fp from "fastify-plugin";

interface User {
  id: string;
  name: string;
}
interface UserService {
  findById(id: string): Promise<User | null>;
}

declare module "fastify" {
  interface FastifyInstance {
    userService: UserService;
  }
}

export const userServicePlugin = fp(
  async (app: FastifyInstance) => {
    const users = new Map([["1", { id: "1", name: "Ada" }]]);
    app.decorate("userService", { findById: async (id) => users.get(id) ?? null });
  },
  { name: "user-service" },
);

export const userRoutes = fp(
  async (app: FastifyInstance) => {
    app.get<{ Params: { id: string } }>("/users/:id", async (request, reply) => {
      const user = await app.userService.findById(request.params.id);
      return user ?? reply.code(404).send({ error: "User not found" });
    });
  },
  // Fails at start if user-service is missing.
  { name: "user-routes", dependencies: ["user-service"], encapsulate: true },
);

const app = Fastify();
await app.register(userServicePlugin);
await app.register(userRoutes);
```

`dependencies` needs `fp`. For a route plugin, add `encapsulate: true`, so that its `prefix` and hooks stay local. Without it, `fp` ignores the `prefix`.

## Types per Route

```typescript
import Fastify from "fastify";

const app = Fastify();

app.get<{
  Params: { id: string };
  Querystring: { include?: string };
  Reply: { 200: { id: string; include: string | null }; 404: { error: string } };
}>("/users/:id", async (request, reply) => {
  if (request.params.id === "0") return reply.code(404).send({ error: "Not found" });
  return reply.code(200).send({ id: request.params.id, include: request.query.include ?? null });
});
```

These generics do not check the request. Add a `schema`, or use the type provider in `SKILL.md`, which gives both from one source.

## Schema as a Type

```typescript
import { Type, type Static } from "typebox";

export const CreateUser = Type.Object({
  name: Type.String({ minLength: 1 }),
  email: Type.String({ format: "email" }),
});
export type CreateUser = Static<typeof CreateUser>;
```

## Request Decorator

```typescript
import Fastify from "fastify";

declare module "fastify" {
  interface FastifyRequest {
    tenantId: string | null;
  }
}

const app = Fastify();

// Start with null and set the value per request. An object here is refused: all requests would share it.
app.decorateRequest("tenantId", null);
app.addHook("onRequest", async (request) => {
  request.tenantId = request.headers.host?.split(".")[0] ?? null;
});
app.get("/tenant", async (request) => ({ tenant: request.tenantId }));
```

The client controls the `Host` header. Check that the signed-in user belongs to the tenant before you use it to select data.

## Error Classes

```typescript
import createError from "@fastify/error";
import Fastify from "fastify";

const NotFoundError = createError("NOT_FOUND", "%s not found", 404);
const ConflictError = createError("CONFLICT", "%s already exists", 409);

const app = Fastify();
app.get("/users/:id", async () => {
  throw new NotFoundError("User");
});
app.post("/users", async () => {
  throw new ConflictError("User");
});
```

The message goes to the client, so do not put internal details in it.

## Error Handler per Plugin

```typescript
import Fastify, { type FastifyError } from "fastify";

const app = Fastify();

await app.register(
  async (api) => {
    api.setErrorHandler<FastifyError>((error, request, reply) => {
      if (error.statusCode === 404) {
        return reply.code(404).send({ error: "Resource not found", path: request.url });
      }
      throw error; // goes to the parent handler
    });
    api.get("/resource", async () => {
      throw Object.assign(new Error("missing"), { statusCode: 404 });
    });
  },
  { prefix: "/api" },
);
```

## JWT and Roles

```typescript
import fastifyJwt from "@fastify/jwt";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import fp from "fastify-plugin";

type Role = "admin" | "user";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { userId: string; roles: Role[] };
    user: { userId: string; roles: Role[] };
  }
}
declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  }
}

const authPlugin = fp(async (app: FastifyInstance) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  await app.register(fastifyJwt, { secret, sign: { expiresIn: "15m" } });

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Unauthorized" });
    }
  });
});

// Use it after authenticate, which sets request.user.
const requireRole = (role: Role) => async (request: FastifyRequest, reply: FastifyReply) => {
  if (!request.user.roles.includes(role)) {
    return reply.code(403).send({ error: "Forbidden" });
  }
};

const app = Fastify();
await app.register(authPlugin);

app.get("/me", { onRequest: [app.authenticate] }, async (request) => request.user);
app.get(
  "/admin",
  { onRequest: [app.authenticate, requireRole("admin")] },
  async () => ({ admin: true }),
);
```

At the top level, `app.authenticate` exists only after `await app.register(authPlugin)`. Pass hooks as an array: `[undefined]` stops the server at start, but `onRequest: undefined` is ignored and leaves the route open. TypeScript catches neither.

## Testing with a Fake Service

```typescript
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import Fastify, { type FastifyInstance } from "fastify";

// Take the service as an option, so a test can pass a fake one.
interface Options {
  findUser: (id: string) => Promise<{ id: string; name: string } | null>;
}
async function userRoutes(app: FastifyInstance, options: Options) {
  app.get<{ Params: { id: string } }>("/users/:id", async (request, reply) => {
    const user = await options.findUser(request.params.id);
    return user ?? reply.code(404).send({ error: "User not found" });
  });
}

test("GET /users/:id", async (t) => {
  const findUser = mock.fn(async (id: string) => (id === "1" ? { id, name: "Ada" } : null));
  const app = Fastify();
  t.after(() => app.close());
  await app.register(userRoutes, { findUser });

  const found = await app.inject({ method: "GET", url: "/users/1" });
  assert.equal(found.statusCode, 200);
  assert.equal(findUser.mock.callCount(), 1);

  const missing = await app.inject({ method: "GET", url: "/users/2" });
  assert.equal(missing.statusCode, 404);
});
```

For a protected route, sign a token in the test with `app.jwt.sign({ userId: "1", roles: ["user"] })` and send it as `authorization: Bearer <token>`. Test the missing token and the wrong role too.

## MongoDB Plugin

```typescript
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { type Db, MongoClient } from "mongodb";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
  }
}

export default fp(
  async (app: FastifyInstance, options: { uri: string; dbName: string }) => {
    const client = await new MongoClient(options.uri).connect();
    app.decorate("db", client.db(options.dbName));
    app.addHook("onClose", async () => {
      await client.close();
    });
  },
  { name: "mongodb" },
);
```

The `mongodb` 8 driver needs Node.js 22.24 or later. Repositories on top of the driver: see the `stack-backend` skill.

## Graceful Shutdown

```typescript
import Fastify from "fastify";

const app = Fastify({ logger: true });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    app.log.info(`Received ${signal}, closing`);
    // A keep-alive connection that becomes idle during close() would hold it open for keepAliveTimeout (72 s).
    setInterval(() => app.server.closeIdleConnections(), 500).unref();
    // Stop before the platform kills the process.
    setTimeout(() => process.exit(1), 20_000).unref();
    try {
      await app.close(); // finishes open requests and runs the onClose hooks
      process.exit(0);
    } catch (err) {
      app.log.error(err);
      process.exit(1);
    }
  });
}
```

## Express Middleware

```typescript
import middie from "@fastify/middie";
import Fastify from "fastify";

const app = Fastify();
await app.register(middie);

app.use("/legacy", (_req, res, next) => {
  res.setHeader("x-legacy", "1");
  next();
});
app.get("/legacy/ping", async () => "pong");
```

By default, middleware gets the Node.js request before parsing, without `body` or decorators. Prefer the Fastify plugins `@fastify/cors`, `@fastify/helmet`, and `@fastify/rate-limit`. Do not use path-based middleware as the only access check: use a hook on the route.

## Custom Body Parser

```typescript
import { createHmac, timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyRequest } from "fastify";

const secret = process.env.WEBHOOK_SECRET;
if (!secret) throw new Error("WEBHOOK_SECRET is not set");

const app = Fastify();

// A webhook signature covers the raw bytes, so keep the body as a Buffer in this scope only.
await app.register(async (hooks) => {
  hooks.removeContentTypeParser("application/json");
  hooks.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    async (_request: FastifyRequest, body: Buffer) => body,
  );

  hooks.post("/webhook", async (request, reply) => {
    // Without a Content-Type and a body, no parser runs.
    if (!Buffer.isBuffer(request.body)) return reply.code(400).send({ error: "No body" });

    const expected = createHmac("sha256", secret).update(request.body).digest();
    const given = Buffer.from(String(request.headers["x-signature"] ?? ""), "hex");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return reply.code(401).send({ error: "Bad signature" });
    }
    try {
      return { received: JSON.parse(request.body.toString("utf8")) };
    } catch {
      return reply.code(400).send({ error: "Invalid JSON" });
    }
  });
});
```

Do not replace the default JSON parser with a bare `JSON.parse` for normal routes: the default one also refuses `__proto__` keys.

## File Upload

```typescript
import multipart from "@fastify/multipart";
import Fastify from "fastify";

const app = Fastify();
await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

app.post("/upload", async (request, reply) => {
  const file = await request.file();
  if (!file) return reply.code(400).send({ error: "No file" });

  const buffer = await file.toBuffer(); // throws a 413 error above fileSize
  return { size: buffer.length };
});
```

The client chooses `file.filename` and `file.mimetype`. Do not use the name in a path, and check the type from the content.
