# Fastify Quick Reference

## Request

| Member | Notes |
|---|---|
| `body`, `query`, `params`, `headers` | `body`, `query`, and `params` are `unknown` unless a schema type provider or a route generic types them |
| `id`, `log` | Request ID, and a logger that adds it to every line |
| `ip`, `ips`, `host`, `hostname`, `protocol` | Read `X-Forwarded-*` only when `trustProxy` is set |
| `method`, `url`, `originalUrl` | `originalUrl` is the URL before `rewriteUrl` |
| `routeOptions` | `url` (the pattern), `config`, `schema`, `bodyLimit` |
| `raw`, `server` | The Node.js request, and the Fastify instance |
| `validateInput(data, schema)` | Validates by hand. Returns a boolean |

## Reply

| Member | Notes |
|---|---|
| `code(n)` / `status(n)`, `statusCode` | Set or read the status |
| `header(k, v)`, `headers(obj)`, `getHeader(k)`, `removeHeader(k)`, `type(mime)` | Headers |
| `send(payload)` | In an async handler, `return reply.send(...)` or return the payload |
| `redirect(url, code?)` | The URL comes first. Do not pass an unchecked user value |
| `sent`, `elapsedTime` | Whether a reply was sent, and milliseconds so far |
| `hijack()`, `raw` | You write to the Node.js response yourself |
| `callNotFound()` | Runs the 404 handler |

## Route Options

```typescript
import Fastify from "fastify";

const app = Fastify();

app.route({
  method: "GET",
  url: "/items/:id",
  schema: {
    params: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] },
    response: { "2xx": { type: "object", properties: { id: { type: "integer" } } } },
  },
  config: { audit: true }, // your own data, read at request.routeOptions.config
  bodyLimit: 1_048_576,
  logLevel: "warn",
  constraints: { version: "1.0.0" }, // answers 404 without a matching Accept-Version header
  preHandler: async (request) => {
    request.log.debug("before the handler");
  },
  handler: async (request) => request.params,
});
```

Other options: every hook below except the application hooks, `errorHandler`, `attachValidation` (puts the error on `request.validationError` and still runs the handler), `exposeHeadRoute`, `prefixTrailingSlash`.

## Hooks

| Hook | Arguments after `request, reply` | Notes |
|---|---|---|
| `onRequest` | | No body yet |
| `preParsing` | `payload` | Return a stream to replace the body |
| `preValidation` | | Can change `request.body` before validation |
| `preHandler` | | Body is validated |
| `preSerialization` | `payload` | Return the new payload. Skipped for strings, buffers, and streams. In 5.12 it runs for `null`, although the docs say it does not |
| `onSend` | `payload` | Payload is a string, buffer, stream, or `null` |
| `onResponse` | | Response was sent. Use it for metrics |
| `onError` | `error` | For logging. It can set headers but cannot send a reply |
| `onTimeout`, `onRequestAbort` | | `onTimeout` runs only for `connectionTimeout`. `onRequestAbort` gets only `request` |

Application hooks: `onReady`, `onListen`, `preClose`, `onClose`, `onRoute`, `onRegister`.

```typescript
import Fastify from "fastify";

const app = Fastify();

app.addHook("onRequest", async (request, reply) => {
  if (request.headers["x-client-version"] === undefined) {
    return reply.code(400).send({ error: "X-Client-Version is required" }); // ends the request
  }
});
app.get("/", async () => ({ ok: true }));
```

- Write a hook as `async`, or with the `done` callback, never both.
- To answer from an async hook, `return reply.send(...)`. Without `return`, the later hooks and the handler can still run.
- A hook applies to every route in its scope and child scopes, even routes registered before it. To leave a route out, put the hook and its routes in their own plugin.
- A route takes one hook or an array: `onRequest: [first, second]`.

## JSON Schema

```typescript
import Fastify from "fastify";

const app = Fastify();

app.addSchema({
  $id: "User",
  type: "object",
  required: ["name", "email"],
  properties: {
    name: { type: "string", minLength: 1 },
    email: { type: "string", format: "email" },
    role: { type: "string", enum: ["admin", "user"] },
    tags: { type: "array", items: { type: "string", pattern: "^[a-z]+$" }, maxItems: 5 },
  },
  additionalProperties: false,
});

app.post("/users", {
  schema: {
    body: { $ref: "User#" },
    querystring: {
      type: "object",
      properties: { page: { type: "integer", minimum: 1, default: 1 } },
    },
    response: { 201: { $ref: "User#" } },
  },
  handler: async (request, reply) => reply.code(201).send(request.body),
});
```

Schemas are compiled as code. Never build one from user input.

## Server Options

```typescript
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyRequest, LogController } from "fastify";

class QuietHealth extends LogController {
  override isLogDisabled(request: FastifyRequest) {
    return request.url === "/health"; // no request or default error logs for this URL
  }
}

const app = Fastify({
  logger: { level: "info", redact: ["req.headers.authorization"] },
  logController: new QuietHealth(),
  genReqId: () => randomUUID(),
  requestIdHeader: false, // a header name here lets the client choose the ID
  trustProxy: ["10.0.0.0/8"], // the addresses of your proxies
  bodyLimit: 1_048_576,
  requestTimeout: 30_000, // time to receive the request; 0 (no limit) by default
  handlerTimeout: 10_000, // a slower handler gets a 503
  routerOptions: {
    ignoreTrailingSlash: true,
    caseSensitive: true,
    maxParamLength: 100,
  },
});
```

- The default request log has no headers, so `redact` matters only when you log them. It does have the full URL: never put a token in the query string.
- Router options at the top level (`ignoreTrailingSlash`, `caseSensitive`, `maxParamLength`, and others) and the old top-level logging options are deprecated and go away in Fastify 6.
- `trustProxy: true` trusts every address, so a client can fake its `request.ip`. A number of proxies is no longer accepted: it trusts no proxy, so `request.ip` is the proxy's address.

## Instance Methods

| Group | Methods |
|---|---|
| Start and stop | `listen({ port, host })`, `ready()`, `close()` |
| Routes | `get`, `post`, `put`, `patch`, `delete`, `options`, `all`, `route`, `hasRoute` |
| Hooks | `addHook(name, fn)`. Throws after the server is ready |
| Plugins | `register(plugin, opts)`, `after()`, `hasPlugin(name)` |
| Decorators | `decorate`, `decorateRequest`, `decorateReply`, `hasDecorator`, `hasRequestDecorator`, `hasReplyDecorator` |
| Schemas | `addSchema`, `getSchema(id)`, `getSchemas()` |
| Errors | `setErrorHandler`, `setNotFoundHandler` |
| Body parsers | `addContentTypeParser`, `hasContentTypeParser`, `removeContentTypeParser` |
| Debugging | `inject`, `printRoutes`, `printPlugins` |

## Error Codes

```typescript
import Fastify, { errorCodes } from "fastify";

const app = Fastify();
app.setErrorHandler((error, _request, reply) => {
  if (error instanceof errorCodes.FST_ERR_CTP_BODY_TOO_LARGE) {
    return reply.code(413).send({ error: "Body is too large" });
  }
  throw error; // the parent handler, or the default one, answers
});
```

| Code | Cause |
|---|---|
| `FST_ERR_VALIDATION` | The request does not match the schema. Check it as `error.code` |
| `FST_ERR_CTP_INVALID_MEDIA_TYPE` | No parser for the `Content-Type` (415) |
| `FST_ERR_DUPLICATED_ROUTE`, `FST_ERR_DEC_ALREADY_PRESENT` | Registered twice, often a plugin wrapped with `fp` and registered twice |
| `FST_ERR_REP_ALREADY_SENT` | Two replies, often a missing `return` before `reply.send` |
| `FST_ERR_PLUGIN_TIMEOUT` | A plugin never finished: a missing `done()` or a promise that does not settle |
