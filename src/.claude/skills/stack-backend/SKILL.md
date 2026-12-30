---
version: 4
name: stack-backend
description: "Backend architecture patterns for Node.js/Fastify: API design, repository pattern, rate limiting, background jobs, and logging."
origin: ECC+SCE
capabilities: [language-patterns, typescript, backend]
---

# Backend Development Patterns

Backend architecture patterns and best practices for this project's Fastify + MongoDB + Redis stack.

## API Design Patterns

### RESTful API Structure (Fastify)

```typescript
// ✅ Resource-based URLs with Fastify
import { FastifyInstance } from 'fastify'

export async function userRoutes(fastify: FastifyInstance) {
  // List resources
  fastify.get('/users', listUsersHandler)

  // Get single resource
  fastify.get('/users/:id', getUserHandler)

  // Create resource
  fastify.post('/users', createUserHandler)

  // Update resource
  fastify.patch('/users/:id', updateUserHandler)

  // Delete resource
  fastify.delete('/users/:id', deleteUserHandler)
}

// ✅ Query parameters for filtering, sorting, pagination
// GET /users?status=active&sort=createdAt&limit=20&skip=0
```

### Fastify Plugin Pattern

```typescript
import fp from 'fastify-plugin'
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>
  }
  interface FastifyRequest {
    user: unknown // leave this out with @fastify/jwt, which declares it
  }
}

// ✅ Encapsulated plugin with decorators
export const authPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const token = request.headers.authorization?.replace('Bearer ', '')
      if (!token) throw new Error('Missing token')

      const user = await verifyJwt(token)
      request.user = user
    } catch (err) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
  })
})

// ✅ Route-level authentication: register the plugin before the routes
await fastify.register(authPlugin)

fastify.get('/protected', {
  onRequest: [fastify.authenticate]
}, async (request, reply) => {
  return { user: request.user }
})
```

## Repository Pattern (MongoDB)

### BaseRepository

```typescript
// packages/database/src/repositories/base.repository.ts
import {
  type Collection, type Document, type Filter, ObjectId, type OptionalUnlessRequiredId, type WithId
} from 'mongodb'
import { ValidationError } from '@packages/utils'

export abstract class BaseRepository<T extends Document> {
  constructor(protected collection: Collection<T>) {}

  // ✅ Anti-corruption layer: id (string) ↔ _id (ObjectId)
  protected toEntity(doc: WithId<T>): T & { id: string } {
    const { _id, ...rest } = doc
    return { ...rest, id: _id.toHexString() } as unknown as T & { id: string }
  }

  protected toObjectId(id: string): ObjectId {
    if (!ObjectId.isValid(id)) throw new ValidationError('Invalid id') // new ObjectId('abc') throws a plain error
    return new ObjectId(id)
  }

  async findById(id: string): Promise<(T & { id: string }) | null> {
    const doc = await this.collection.findOne({ _id: this.toObjectId(id) } as Filter<T>)
    return doc ? this.toEntity(doc) : null
  }

  // Build the filter from validated fields: a raw query such as { $ne: null } is an operator
  async findAll(filter: Filter<T> = {}): Promise<(T & { id: string })[]> {
    const docs = await this.collection.find(filter).toArray()
    return docs.map(doc => this.toEntity(doc))
  }

  async create(data: Omit<T, '_id'>): Promise<T & { id: string }> {
    const result = await this.collection.insertOne(data as OptionalUnlessRequiredId<T>)
    return this.toEntity({ ...data, _id: result.insertedId } as unknown as WithId<T>)
  }

  async update(id: string, data: Partial<T>): Promise<(T & { id: string }) | null> {
    const result = await this.collection.findOneAndUpdate(
      { _id: this.toObjectId(id) } as Filter<T>,
      { $set: data },
      { returnDocument: 'after' }
    )
    return result ? this.toEntity(result) : null
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: this.toObjectId(id) } as Filter<T>)
    return result.deletedCount > 0
  }
}
```

### CacheableBaseRepository (Redis Read-Through)

```typescript
// packages/database/src/repositories/cacheable-base.repository.ts
import type { Redis } from 'ioredis'
import type { Collection, Document } from 'mongodb'
import { BaseRepository } from './base.repository'

export abstract class CacheableBaseRepository<T extends Document> extends BaseRepository<T> {
  constructor(
    collection: Collection<T>,
    protected redis: Redis,
    protected cachePrefix: string,
    protected ttl: number = 300 // 5 minutes
  ) {
    super(collection)
  }

  // ✅ Cache key pattern: {prefix}:{id}
  protected getCacheKey(id: string): string {
    // Check the id before it reaches Redis: 'email:a@b.c' would read another key. This also lowercases it.
    return `${this.cachePrefix}:${this.toObjectId(id).toHexString()}`
  }

  async findById(id: string): Promise<(T & { id: string }) | null> {
    const cacheKey = this.getCacheKey(id)

    // Check cache first
    const cached = await this.redis.get(cacheKey)
    if (cached) {
      return JSON.parse(cached) // Date fields come back as strings: convert them in the subclass
    }

    // Cache miss - fetch from database
    const entity = await super.findById(id)

    if (entity) {
      await this.redis.setex(cacheKey, this.ttl, JSON.stringify(entity))
    }

    return entity
  }

  // ✅ Write first, then invalidate. The other order lets a reader cache the old value again.
  async update(id: string, data: Partial<T>): Promise<(T & { id: string }) | null> {
    const updated = await super.update(id, data)
    await this.redis.del(this.getCacheKey(id))
    return updated
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await super.delete(id)
    await this.redis.del(this.getCacheKey(id))
    return deleted
  }

  async invalidateCache(id: string): Promise<void> {
    await this.redis.del(this.getCacheKey(id))
  }
}
```

## Service Layer Pattern

```typescript
// apps/api/src/services/user.service.ts
import { UserRepository } from '@packages/database'
import { CreateUserDto, UpdateUserDto } from '@packages/types-shared'
import { ConflictError, NotFoundError } from '@packages/utils'

export class UserService {
  constructor(private userRepo: UserRepository) {}

  async createUser(dto: CreateUserDto) {
    // Business logic validation
    const existing = await this.userRepo.findByEmail(dto.email)
    if (existing) {
      throw new ConflictError('Email already exists')
    }

    // Hash password before storing
    const hashedPassword = await hashPassword(dto.password)

    const { password: _hash, ...user } = await this.userRepo.create({
      ...dto,
      role: 'user', // set by the server, never by the request
      password: hashedPassword,
      createdAt: new Date()
    })
    return user // never return the password hash
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    const updated = await this.userRepo.update(id, dto)
    if (!updated) {
      throw new NotFoundError('User not found')
    }

    const { password: _hash, ...user } = updated
    return user // never return the password hash
  }
}
```

## Database Patterns (MongoDB)

### Query Optimization

```typescript
// ✅ GOOD: Project only needed fields
const users = await collection
  .find({ status: 'active' })
  .project({ name: 1, email: 1, status: 1 })
  .sort({ createdAt: -1 })
  .limit(10)
  .toArray()
```

```typescript
// ❌ BAD: Fetch all fields
const users = await collection.find({ status: 'active' }).toArray()
```

### N+1 Query Prevention

```typescript
// ❌ BAD: N+1 query problem
const posts = await postRepo.findAll()
for (const post of posts) {
  post.author = await userRepo.findById(post.authorId)  // N queries
}
```

```typescript
// ✅ GOOD: Batch fetch with $in
const posts = await postRepo.findAll()
const authorIds = [...new Set(posts.map(p => p.authorId))]
const authors = await userRepo.findByIds(authorIds)  // 1 query
const authorMap = new Map(authors.map(a => [a.id, a]))

posts.forEach(post => {
  post.author = authorMap.get(post.authorId)
})
```

### MongoDB Transaction

```typescript
async function transferCredits(fromUserId: string, toUserId: string, amount: number) {
  // A negative amount would move credits the other way
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Amount must be a positive integer')

  const session = client.startSession()

  try {
    await session.withTransaction(async () => {
      // Deduct from sender
      const debit = await usersCollection.updateOne(
        { _id: new ObjectId(fromUserId), credits: { $gte: amount } },
        { $inc: { credits: -amount } },
        { session }
      )
      // An update that matches nothing is not an error. Throw, or the credit below still happens.
      if (debit.modifiedCount !== 1) throw new Error('Insufficient credits')

      // Add to receiver
      const credit = await usersCollection.updateOne(
        { _id: new ObjectId(toUserId) },
        { $inc: { credits: amount } },
        { session }
      )
      if (credit.modifiedCount !== 1) throw new Error('Receiver not found')
    })
  } finally {
    await session.endSession()
  }
}
```

### Aggregation Pipeline

```typescript
// ✅ Complex queries with aggregation
const stats = await collection.aggregate([
  { $match: { status: 'active' } },
  { $group: {
    _id: '$category',
    count: { $sum: 1 },
    avgPrice: { $avg: '$price' }
  }},
  { $sort: { count: -1 } },
  { $limit: 10 }
]).toArray()
```

## Redis Caching Patterns

### Cache Key Conventions

```typescript
// ✅ Consistent key naming
const CACHE_KEYS = {
  user: (id: string) => `user:${id}`,
  userByEmail: (email: string) => `user:email:${email}`,
  userList: (page: number) => `users:list:${page}`,
  session: (token: string) => `session:${token}`,
} as const
```

### Cache Invalidation Strategies

```typescript
// ✅ Pattern-based invalidation
async function invalidateUserCache(userId: string) {
  // SCAN works in small steps. KEYS blocks the whole Redis server.
  for await (const keys of redis.scanStream({ match: `user:${userId}:*` })) {
    if (keys.length > 0) await redis.del(...keys)
  }
  await redis.del(`user:${userId}`)
}

// ✅ Event-driven invalidation
eventEmitter.on('user:updated', (userId: string) => {
  // Nothing awaits an event handler, so an unhandled rejection here would end the process
  invalidateUserCache(userId).catch((err) => logger.error({ err }, 'Cache invalidation failed'))
})
```

## Error Handling Patterns

### Custom Error Classes

```typescript
// packages/utils/src/errors.ts
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public code?: string
  ) {
    super(message)
    this.name = this.constructor.name
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, message, 'NOT_FOUND')
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(409, message, 'CONFLICT')
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', public details?: unknown) {
    super(400, message, 'VALIDATION_ERROR')
  }
}
```

### Fastify Error Handler

```typescript
// apps/api/src/plugins/error-handler.ts
import type { FastifyReply, FastifyRequest } from 'fastify'
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod'
import { MongoServerError } from 'mongodb'
import { ZodError } from 'zod'
import { AppError } from '@packages/utils'

export function errorHandler(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply
) {
  // The request does not match the Zod schema of the route
  if (hasZodFastifySchemaValidationErrors(error)) {
    return reply.code(400).send({
      success: false,
      error: 'Validation failed',
      details: error.validation.map(({ instancePath, message }) => ({ path: instancePath, message }))
    })
  }

  // Zod error from your own parse() call on client input
  if (error instanceof ZodError) {
    return reply.code(400).send({
      success: false,
      error: 'Validation failed',
      details: error.issues
    })
  }

  // Custom app error
  if (error instanceof AppError) {
    return reply.code(error.statusCode).send({
      success: false,
      error: error.message,
      code: error.code
    })
  }

  // MongoDB duplicate key error
  if (error instanceof MongoServerError && error.code === 11000) {
    return reply.code(409).send({
      success: false,
      error: 'Duplicate entry',
      code: 'DUPLICATE_KEY'
    })
  }

  // Fastify and plugin errors, such as a broken JSON body (400) or a rate limit (429).
  // The message goes to the client. Catch errors from HTTP clients yourself: they can carry their own statusCode.
  const { statusCode, message } = (error ?? {}) as { statusCode?: unknown; message?: unknown }
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return reply.code(statusCode).send({ success: false, error: message })
  }

  // Unexpected error
  request.log.error({ err: error }, 'Unexpected error')
  return reply.code(500).send({
    success: false,
    error: 'Internal server error'
  })
}
```

## Authentication & Authorization

### JWT with Fastify

```typescript
// apps/auth/src/plugins/jwt.ts
import fp from 'fastify-plugin'
import fastifyJwt from '@fastify/jwt'
import { FastifyReply, FastifyRequest } from 'fastify'

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>
  }
}

export const jwtPlugin = fp(async (fastify) => {
  fastify.register(fastifyJwt, {
    secret: process.env.JWT_SECRET!,
    sign: { expiresIn: '15m' } // a role in the token stays valid until it expires
  })

  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify()
    } catch (err) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
  })
})

// Usage in routes: register the plugin first
await fastify.register(jwtPlugin)

fastify.get('/me', {
  onRequest: [fastify.authenticate]
}, async (request) => {
  return { user: request.user }
})
```

### Role-Based Access Control

```typescript
type Role = 'admin' | 'moderator' | 'user'
type Permission = 'read' | 'write' | 'delete' | 'admin'

const rolePermissions: Record<Role, Permission[]> = {
  admin: ['read', 'write', 'delete', 'admin'],
  moderator: ['read', 'write', 'delete'],
  user: ['read', 'write']
}

export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as { role: Role }

    if (!rolePermissions[user.role]?.includes(permission)) {
      return reply.code(403).send({ error: 'Insufficient permissions' })
    }
  }
}

// Usage
fastify.delete('/users/:id', {
  onRequest: [fastify.authenticate, requirePermission('delete')]
}, deleteUserHandler)
```

## Zod Schema Validation (SSOT)

### Schema Definition

```typescript
// packages/types-shared/src/schemas/user.schema.ts
import { z } from 'zod'

export const userSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().min(2).max(100),
  role: z.enum(['admin', 'moderator', 'user']),
  createdAt: z.date(),
  updatedAt: z.date().optional()
})

export const createUserSchema = userSchema.omit({
  id: true,
  role: true, // a client must not choose its own role
  createdAt: true,
  updatedAt: true
}).extend({
  password: z.string().min(8)
})

export const updateUserSchema = createUserSchema.partial().omit({
  password: true
})

// Type inference
export type User = z.infer<typeof userSchema>
export type CreateUserDto = z.infer<typeof createUserSchema>
export type UpdateUserDto = z.infer<typeof updateUserSchema>
```

### Fastify Schema Integration

Fastify expects JSON Schema, so a Zod schema in `schema.body` stops the server from starting. Connect Zod with `fastify-type-provider-zod` (it also needs `@fastify/swagger` and `openapi-types`):

```typescript
import Fastify from 'fastify'
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider
} from 'fastify-type-provider-zod'
import { createUserSchema } from '@packages/types-shared'

const fastify = Fastify().withTypeProvider<ZodTypeProvider>()
fastify.setValidatorCompiler(validatorCompiler)
fastify.setSerializerCompiler(serializerCompiler)
fastify.setErrorHandler(errorHandler)

fastify.post('/users', {
  schema: { body: createUserSchema }
}, async (request, reply) => {
  const { email, name } = request.body // parsed and typed; an invalid body gets a 400
  return reply.code(201).send({ email, name })
})
```

After this, use Zod for every schema in the app, including `response` schemas. A plain JSON Schema no longer works.

## Monorepo Patterns

### Package Dependencies

```
packages/types-shared  (no dependencies)
    ↓
packages/utils         (depends on types-shared)
    ↓
packages/database      (depends on utils, types-shared)
    ↓
apps/api, apps/auth    (depends on packages)
```

### Shared Configuration

```typescript
// packages/utils/src/config.ts
export function getConfig() {
  return {
    mongodb: {
      uri: process.env.MONGODB_URI!,
      dbName: process.env.MONGODB_DB_NAME!
    },
    redis: {
      url: process.env.REDIS_URL!
    },
    jwt: {
      secret: process.env.JWT_SECRET!
    }
  }
}
```

**Remember**: These patterns enable scalable, maintainable backend applications. Choose patterns that fit your complexity level and always follow the project's established conventions.

<!-- origin: ECC backend-patterns -->
## Rate Limiting

### Rate Limiting (Production Pattern)

> **⚠️ Security note**: Never use `request.headers.get('x-forwarded-for')` directly as a rate-limit key — this header is client-controlled and can be spoofed to bypass limits. Always derive the client IP from the framework's trusted-proxy API after explicit proxy configuration.

**Recommended approach**: Use a shared backend store (Redis) with atomic increment/expiry so limits survive restarts and work across multiple instances.

```typescript
import Fastify from 'fastify'
import fastifyRateLimit from '@fastify/rate-limit'
import { Redis } from 'ioredis'

const redis = new Redis(process.env.REDIS_URL!)

// Trust only the addresses of your proxies. `true` lets a client fake its IP. A number trusts no proxy,
// so every client behind the proxy shares one limit.
const app = Fastify({ trustProxy: ['10.0.0.0/8'] })

// Configure rate limiting with Redis store (multi-instance safe)
await app.register(fastifyRateLimit, {
  max: 100,
  timeWindow: '1 minute',
  redis,
  keyGenerator: (request) => {
    // Use framework's trusted IP resolution after proxy configuration
    return request.ip  // Fastify resolves via trustProxy setting
  },
  errorResponseBuilder: (_req, context) => ({
    statusCode: 429,
    error: 'Too Many Requests',
    message: `Rate limit exceeded. Retry after ${context.after}`,
  }),
})
```

> **Local-dev only** — If you need a simple in-memory limiter for local development:
> ```typescript
> // LOCAL DEV ONLY — not for production (single-instance, non-persistent, spoofable IP)
> const requests = new Map<string, number[]>()
> function checkLimit(key: string, max: number, windowMs: number): boolean {
>   const now = Date.now()
>   const times = (requests.get(key) || []).filter(t => now - t < windowMs)
>   if (times.length >= max) return false
>   times.push(now)
>   requests.set(key, times)
>   return true
> }
> ```


<!-- origin: ECC backend-patterns -->
## Background Jobs & Queues

### Background Jobs & Queues (Production Pattern)

> **⚠️ Data loss risk**: An in-memory queue loses all pending jobs on process restart, crash, or deploy. Never use it for work that must not be lost (payments, emails, indexing).

**Recommended approach**: Persist the job before returning 202. Use BullMQ (Redis-backed), pg-boss (Postgres), or a cloud queue (SQS/Pub-Sub) for durability and retry.

```typescript
import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { z } from 'zod'

const connection = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null })

// Producer: persist job before returning success
const indexQueue = new Queue<{ marketId: string }>('market-indexing', { connection })

export async function POST(request: Request) {
  const body = z.object({ marketId: z.string().min(1) }).safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ success: false, error: 'Invalid body' }, { status: 400 })
  const { marketId } = body.data

  // Job is persisted in Redis before we respond — survives restarts
  await indexQueue.add('index', { marketId }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
  })

  return Response.json({ success: true, message: 'Job queued' }, { status: 202 })
}

// Consumer (separate worker process or file)
const worker = new Worker<{ marketId: string }>(
  'market-indexing',
  async (job) => {
    // Idempotent job — safe to retry
    await indexMarket(job.data.marketId)
  },
  { connection, concurrency: 5 }
)

worker.on('failed', (job, err) => {
  // After the last attempt the job stays in the failed set: BullMQ has no dead-letter queue
  console.error({ jobId: job?.id, marketId: job?.data.marketId, error: err.message })
})
```

> **Local-dev only** — If you need a simple in-process queue for local development:
> ```typescript
> // LOCAL DEV ONLY — no persistence, no retry, no multi-instance support
> const queue: Array<() => Promise<void>> = []
> let running = false
> async function enqueue(fn: () => Promise<void>) {
>   queue.push(fn)
>   if (!running) { running = true; while (queue.length) { try { await queue.shift()!() } catch (e) { console.error(e) } } running = false }
> }
> ```


<!-- origin: ECC backend-patterns -->
## Logging & Monitoring

### Structured Logging

```typescript
interface LogContext {
  userId?: string
  requestId?: string
  method?: string
  path?: string
  [key: string]: unknown
}

class Logger {
  log(level: 'info' | 'warn' | 'error', message: string, context?: LogContext) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...context
    }

    console.log(JSON.stringify(entry))
  }

  info(message: string, context?: LogContext) {
    this.log('info', message, context)
  }

  warn(message: string, context?: LogContext) {
    this.log('warn', message, context)
  }

  error(message: string, error: Error, context?: LogContext) {
    this.log('error', message, {
      ...context,
      error: error.message,
      stack: error.stack
    })
  }
}

const logger = new Logger()

// Usage
export async function GET(request: Request) {
  const requestId = crypto.randomUUID()

  logger.info('Fetching markets', {
    requestId,
    method: 'GET',
    path: '/api/markets'
  })

  try {
    const markets = await fetchMarkets()
    return Response.json({ success: true, data: markets })
  } catch (error) {
    logger.error('Failed to fetch markets', error as Error, { requestId })
    return Response.json({ error: 'Internal error' }, { status: 500 })
  }
}
```

**Remember**: Backend patterns enable scalable, maintainable server-side applications. Choose patterns that fit your complexity level.

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | fastify | 5.12.10 | 2026-12-30 | https://fastify.dev/docs/latest/ |
| npm | fastify-plugin | 6.0.1 | 2026-12-30 | https://github.com/fastify/fastify-plugin |
| npm | fastify-type-provider-zod | 7.0.0 | 2026-12-30 | https://github.com/turkerdev/fastify-type-provider-zod |
| npm | zod | 4.6.7 | 2026-12-30 | https://zod.dev/v4/changelog |
| npm | @fastify/jwt | 10.2.10 | 2026-12-30 | https://github.com/fastify/fastify-jwt |
| npm | @fastify/rate-limit | 11.3.1 | 2026-12-30 | https://github.com/fastify/fastify-rate-limit |
| npm | mongodb | 8.0.0 | 2026-12-30 | https://www.mongodb.com/docs/drivers/node/current/ |
| npm | ioredis | 6.2.0 | 2026-12-30 | https://github.com/redis/ioredis |
| npm | bullmq | 6.9.8 | 2026-12-30 | https://docs.bullmq.io/ |

Not verified: the MongoDB, Redis, and BullMQ examples against real servers (they were type-checked and ran with fake clients).
