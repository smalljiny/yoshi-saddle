---
version: 3
name: stack-db-migrations
description: Database migration best practices for schema changes, data migrations, rollbacks, and zero-downtime deployments across PostgreSQL, MySQL, and common ORMs (Prisma, Drizzle, Kysely, Django, TypeORM, golang-migrate).
origin: ECC
capabilities: [database, migrations]
---

# Database Migration Patterns

Safe, reversible database schema changes for production systems.

## When to Activate

- Creating or altering database tables
- Adding/removing columns or indexes
- Running data migrations (backfill, transform)
- Planning zero-downtime schema changes
- Setting up migration tooling for a new project

## Core Principles

1. **Every change is a migration** — never alter production databases manually
2. **Migrations are forward-only in production** — rollbacks use new forward migrations
3. **Schema and data migrations are separate** — never mix DDL and DML in one migration
4. **Test migrations against production-sized data** — a migration that works on 100 rows may lock on 10M
5. **Migrations are immutable once deployed** — never edit a migration that has run in production

## Migration Safety Checklist

Before applying any migration:

- [ ] Migration has both UP and DOWN (or is explicitly marked irreversible)
- [ ] No full table locks on large tables (use concurrent operations)
- [ ] New columns have defaults or are nullable (never add NOT NULL without default)
- [ ] Indexes created concurrently (not inline with CREATE TABLE for existing tables)
- [ ] Data backfill is a separate migration from schema change
- [ ] Tested against a copy of production data
- [ ] Rollback plan documented

## PostgreSQL Patterns

These examples are for PostgreSQL. MySQL has no `CONCURRENTLY` and commits each DDL statement implicitly.

### Adding a Column Safely

```sql
-- GOOD: Nullable column, no rewrite. The lock is brief, but while it waits, other queries on the table wait too:
-- run SET lock_timeout = '5s' first, and retry when it times out
ALTER TABLE users ADD COLUMN avatar_url TEXT;

-- GOOD: Column with a constant default (Postgres 11+, no rewrite). A volatile default such as gen_random_uuid() rewrites the table
ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;

-- BAD: NOT NULL without default fails when the table has rows
ALTER TABLE users ADD COLUMN role TEXT NOT NULL;
-- ERROR: column "role" of relation "users" contains null values
```

### Adding an Index Without Downtime

```sql
-- BAD: Blocks writes on large tables
CREATE INDEX idx_users_email ON users (email);

-- GOOD: Non-blocking, allows concurrent writes
CREATE INDEX CONCURRENTLY idx_users_email ON users (email);

-- Note: CONCURRENTLY cannot run inside a transaction block
-- Prisma: see "Index on a Large Table". Kysely: kysely migrate latest --no-transaction
-- Django: AddIndexConcurrently in a migration with atomic = False. golang-migrate: one statement per file
-- drizzle-kit migrate always uses a transaction: build the index separately
```

### Renaming a Column (Zero-Downtime)

Never rename directly in production. Use the expand-contract pattern:

```sql
-- Step 1: Add new column (migration 001)
ALTER TABLE users ADD COLUMN display_name TEXT;

-- Step 2: Deploy application code that writes both columns and still reads the old one

-- Step 3: Backfill the older rows (migration 002, data migration)
UPDATE users SET display_name = username WHERE display_name IS NULL;

-- Step 4: Deploy code that reads the new column and still writes both

-- Step 5: If the old column is NOT NULL, make it nullable (migration 003)
ALTER TABLE users ALTER COLUMN username DROP NOT NULL;

-- Step 6: Deploy code that uses only the new column, then drop the old one (migration 004)
ALTER TABLE users DROP COLUMN username;
```

### Removing a Column Safely

```sql
-- Step 0: If the column is NOT NULL without a default, make it nullable first, or inserts fail after step 2
ALTER TABLE orders ALTER COLUMN legacy_status DROP NOT NULL;

-- Step 1: Remove all application references to the column
-- Step 2: Deploy application without the column reference
-- Step 3: Drop column in next migration
ALTER TABLE orders DROP COLUMN legacy_status;

-- For Django: use SeparateDatabaseAndState to remove from model
-- without generating DROP COLUMN (then drop in next migration)
```

### Large Data Migrations

```sql
-- BAD: Updates all rows in one transaction (locks every row until it ends)
UPDATE users SET normalized_email = LOWER(email);

-- GOOD: Batch update with progress. Run it outside a transaction: COMMIT fails inside one
DO $$
DECLARE
  batch_size INT := 10000;
  rows_updated INT;
BEGIN
  LOOP
    UPDATE users
    SET normalized_email = LOWER(email)
    WHERE id IN (
      SELECT id FROM users
      WHERE normalized_email IS NULL AND email IS NOT NULL  -- a row that stays NULL would repeat forever
      LIMIT batch_size
      FOR UPDATE
    );
    GET DIAGNOSTICS rows_updated = ROW_COUNT;
    RAISE NOTICE 'Updated % rows', rows_updated;
    EXIT WHEN rows_updated = 0;
    COMMIT;
  END LOOP;
END $$;
```

## Prisma (TypeScript/Node.js)

Prisma 8 changed the migration commands. Check the installed version with `npx prisma --version` before you run or write one. For a project on Prisma 7, use the table under "Prisma 7".

### Workflow

```bash
npm install --save-dev prisma

# Set up the project: prisma.config.ts and src/prisma/contract.prisma
npx prisma orm init --target postgres --authoring psl

# After each change to contract.prisma, update contract.json and the types
npx prisma contract emit

# Write a migration to migrations/app/ from the change (does not connect to the database)
npx prisma migration plan --name add_user_avatar

# Show what would run, then apply the pending migrations
npx prisma db migrate --dry-run
npx prisma db migrate
```

- Review and commit the whole `migrations/` folder. In production, run only `npx prisma db migrate --no-advance-ref`, with `DATABASE_URL` set. Without the flag, a run outside CI records the production state as your development state.
- `npx prisma db update` changes a development database directly and writes no migration. Do not use it in production.
- `migration plan` starts from the contract that your development database was last brought to. When migrations exist but your development database has not run them, run `db migrate` first or pass `--from <migration-folder>`.
- A plan that would lose data stops and asks. Answer with `--rename User.name:User.fullName` to keep the data or `--delete User.name` to drop it. `--rename` renames the column in place, which breaks application code that is still running. In production, follow "Renaming a Column (Zero-Downtime)" instead.
- On PostgreSQL, one `db migrate` run is one transaction. When a migration fails, the whole run is rolled back; fix the migration and run it again.
- To check a database, run `npx prisma migration status` (pending migrations) and `npx prisma db verify` (the schema matches the contract).

### Schema Example

In `src/prisma/contract.prisma`, keep `// use prisma-8` as the first line. Prisma ignores a file that has another comment above it. In `capabilities`, name the version of your oldest server, `+postgres15` to `+postgres18`:

```prisma
// use prisma-8

capabilities {
  +postgres18
  +postgresDriver
}

model User {
  id        Int      @id @default(autoincrement())
  email     String   @unique
  name      String?
  avatarUrl String?  @map("avatar_url")
  createdAt DateTime @default(now()) @map("created_at")

  @@index([createdAt], map: "users_created_at_idx")
  @@map("users")
}
```

`@unique` already creates an index. Do not add `@@index` for the same column.

### Index on a Large Table

Prisma 8 creates indexes inside its transaction, so it cannot run `CREATE INDEX CONCURRENTLY`. Build the index yourself first, with the name from `map`:

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS users_created_at_idx ON users (created_at);

-- A failed build leaves an invalid index behind. This must return no rows.
SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
```

Then run `npx prisma db migrate`. It finds the index, skips that step, and records the migration. When the second query returns your index, drop it with `DROP INDEX CONCURRENTLY` and build it again: Prisma does not notice that it is invalid.

### New Required Column on Existing Rows

```bash
npx prisma migration plan --name add_display_name --backfill User.displayName
```

The new `migration.ts` has two `placeholder(...)` calls. Replace `check` with a query that finds the rows still to fill and `run` with the update:

```typescript
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";

const { sql: db } = postgres({ contract: contractFromJson<End>(endContract) });

// In operations:
this.dataTransform(this.endContract, "backfill-users-display_name", {
  backfillsColumn: { schema: "public", table: "users", column: "display_name" },
  check: () => db.public.users.select("id").where((f, fns) => fns.eq(f.display_name, null)).limit(1),
  run: () =>
    db.public.users
      .update((row) => ({ display_name: row.email }))
      .where((f, fns) => fns.eq(f.display_name, null)),
}),
```

Run the file with `node migrations/app/<migration-folder>/migration.ts` after every edit. This rewrites `ops.json`, which is what `db migrate` executes.

This adds the column, fills it, and makes it required in one transaction. For a large table, do these in separate deployments instead: see "Zero-Downtime Migration Strategy".

For a change that `migration plan` cannot derive from the contract, create an empty migration with `npx prisma migration new --name <name>`.

When only data changes and the contract stays the same, add `--from <last-migration-folder>`. A plain `db migrate` reports "Already up to date" and skips such a migration. Give its `dataTransform` an `invariantId: "<id>"` next to `check` and `run`, run the file with `node`, then apply it through a ref:

```bash
npx prisma migration ref set production <migration-folder>
npx prisma migration ref invariant add production <id>
npx prisma db migrate --to production
```

### Rollback

Plan a new migration that goes back to the contract before a migration (`^`):

```bash
npx prisma migration plan --to '<migration-folder>^' --name rollback --delete User.displayName
```

Review it. Then change `contract.prisma` back, run `npx prisma contract emit`, and only then run `npx prisma db migrate`. Before the emit, `db migrate` reports "Already up to date" and rolls back nothing.

### Prisma 7

Install the Prisma 7 CLI as `@prisma/prisma7@7`. Its command is `prisma7`, so it can stay next to Prisma 8.

| Task | Prisma 8 | Prisma 7 |
|---|---|---|
| Create a migration | `prisma migration plan --name <name>` | `prisma7 migrate dev --name <name>` |
| Create one to edit by hand | `prisma migration new --name <name>` | `prisma7 migrate dev --create-only --name <name>` |
| Apply in production | `prisma db migrate` | `prisma7 migrate deploy` |
| Show pending migrations | `prisma migration status` | `prisma7 migrate status` |
| Change a development database without a migration | `prisma db update` | `prisma7 db push` |
| Update the generated types | `prisma contract emit` | `prisma7 generate` |
| After a failed migration | Fix it and run `prisma db migrate` again | Undo any partial changes, fix the SQL, and run `prisma7 migrate resolve --rolled-back <migration>`, then `prisma7 migrate deploy` |

For `CREATE INDEX CONCURRENTLY` in Prisma 7, create a migration with `--create-only` and make it the only statement in `migration.sql`.

The two versions store migrations in different formats. Do not run Prisma 8 commands in a Prisma 7 project until you have upgraded it (`npx prisma orm init --from-prisma7-schema prisma/schema.prisma`).

## Drizzle (TypeScript/Node.js)

### Workflow

```bash
# Generate migration from schema changes
npx drizzle-kit generate

# Apply migrations
npx drizzle-kit migrate

# Push schema directly (dev only, no migration file)
npx drizzle-kit push
```

### Schema Example

```typescript
import { pgTable, text, timestamp, uuid, boolean } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
```

## Kysely (TypeScript/Node.js)

### Workflow (kysely-ctl)

```bash
# Initialize config file (kysely.config.ts)
kysely init

# Create a new migration file
kysely migrate make add_user_avatar

# Apply all pending migrations
kysely migrate latest

# Rollback last migration
kysely migrate down

# Show migration status
kysely migrate list
```

### Migration File

```typescript
// migrations/2024_01_15_001_create_user_profile.ts
import { type Kysely, sql } from 'kysely'

// IMPORTANT: Always use Kysely<any>, not your typed DB interface.
// Migrations are frozen in time and must not depend on current schema types.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('user_profile')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('email', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('avatar_url', 'text')
    .addColumn('created_at', 'timestamp', (col) =>
      col.defaultTo(sql`now()`).notNull()
    )
    .execute()

  await db.schema
    .createIndex('idx_user_profile_avatar')
    .on('user_profile')
    .column('avatar_url')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('user_profile').execute()
}
```

### Programmatic Migrator

```typescript
import { FileMigrationProvider, Migrator } from 'kysely/migration'
import { promises as fs } from 'fs'
import * as path from 'path'
// ESM only — CJS can use __dirname directly
import { fileURLToPath } from 'url'
const migrationFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  './migrations',
)

// `db` is your Kysely<any> database instance
const migrator = new Migrator({
  db,
  provider: new FileMigrationProvider({
    fs,
    path,
    migrationFolder,
  }),
  // WARNING: Only enable in development. Disables timestamp-ordering
  // validation, which can cause schema drift between environments.
  // allowUnorderedMigrations: true,
})

const { error, results } = await migrator.migrateToLatest()

results?.forEach((it) => {
  if (it.status === 'Success') {
    console.log(`migration "${it.migrationName}" executed successfully`)
  } else if (it.status === 'Error') {
    console.error(`failed to execute migration "${it.migrationName}"`)
  }
})

if (error) {
  console.error('migration failed', error)
  process.exit(1)
}
```

## Django (Python)

### Workflow

```bash
# Generate migration from model changes
python manage.py makemigrations

# Apply migrations
python manage.py migrate

# Show migration status
python manage.py showmigrations

# Generate empty migration for custom SQL
python manage.py makemigrations --empty app_name -n description
```

### Data Migration

```python
from django.db import migrations

def backfill_display_names(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    batch_size = 5000
    users = User.objects.filter(display_name="").exclude(username="")  # these would never leave the loop
    while users.exists():
        batch = list(users[:batch_size])
        for user in batch:
            user.display_name = user.username
        User.objects.bulk_update(batch, ["display_name"], batch_size=batch_size)

def reverse_backfill(apps, schema_editor):
    pass  # Data migration, no reverse needed

class Migration(migrations.Migration):
    atomic = False  # Commit each batch; the default is one transaction for the whole migration
    dependencies = [("accounts", "0015_add_display_name")]

    operations = [
        migrations.RunPython(backfill_display_names, reverse_backfill),
    ]
```

### SeparateDatabaseAndState

Remove a column from the Django model without dropping it from the database immediately. If the column is NOT NULL, first deploy a migration that makes it nullable (`AlterField` with `null=True`). Otherwise every insert fails after this step, because Django no longer sends a value for the column.

```python
class Migration(migrations.Migration):
    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RemoveField(model_name="user", name="legacy_field"),
            ],
            database_operations=[],  # Don't touch the DB yet
        ),
    ]
```

## golang-migrate (Go)

### Workflow

```bash
# Create migration pair
migrate create -ext sql -dir migrations -seq add_user_avatar

# Apply all pending migrations
migrate -path migrations -database "$DATABASE_URL" up

# Rollback last migration
migrate -path migrations -database "$DATABASE_URL" down 1

# Force version (fix dirty state)
migrate -path migrations -database "$DATABASE_URL" force VERSION
```

### Migration Files

```sql
-- migrations/000003_add_user_avatar.up.sql
ALTER TABLE users ADD COLUMN avatar_url TEXT;

-- migrations/000003_add_user_avatar.down.sql
ALTER TABLE users DROP COLUMN IF EXISTS avatar_url;

-- migrations/000004_index_user_avatar.up.sql
CREATE INDEX CONCURRENTLY idx_users_avatar ON users (avatar_url) WHERE avatar_url IS NOT NULL;

-- migrations/000004_index_user_avatar.down.sql
DROP INDEX CONCURRENTLY IF EXISTS idx_users_avatar;
```

Put each `CONCURRENTLY` statement in its own file. PostgreSQL runs a file with several statements as one transaction, where `CONCURRENTLY` fails.

## Zero-Downtime Migration Strategy

For critical production changes, follow the expand-contract pattern:

```
Phase 1: EXPAND
  - Add new column/table (nullable or with default)
  - Deploy: app writes to BOTH old and new
  - Backfill existing data

Phase 2: MIGRATE
  - Deploy: app reads from NEW, writes to BOTH
  - Verify data consistency

Phase 3: CONTRACT
  - Deploy: app only uses NEW
  - Drop old column/table in separate migration
```

### Timeline Example

```
Day 1: Migration adds new_status column (nullable)
Day 1: Deploy app v2 — writes to both status and new_status
Day 2: Run backfill migration for existing rows
Day 3: Deploy app v3 — reads from new_status, writes to both
Day 5: Deploy app v4 — uses only new_status (make status nullable first if it is NOT NULL)
Day 7: Migration drops old status column
```

## Anti-Patterns

| Anti-Pattern | Why It Fails | Better Approach |
|-------------|-------------|-----------------|
| Manual SQL in production | No audit trail, unrepeatable | Always use migration files |
| Editing deployed migrations | Causes drift between environments | Create new migration instead |
| NOT NULL without default | Fails when the table has rows | Add nullable, backfill, `ADD CONSTRAINT … CHECK (col IS NOT NULL) NOT VALID`, `VALIDATE CONSTRAINT`, then `SET NOT NULL` |
| Inline index on large table | Blocks writes during build | CREATE INDEX CONCURRENTLY |
| Schema + data in one migration | Hard to rollback, long transactions | Separate migrations |
| Dropping column before removing code | Application errors on missing column | Remove code first, drop column next deploy |

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | prisma | 8.0.1 | 2026-12-30 | https://www.prisma.io/docs/cli |
| npm | @prisma/orm-postgres | 8.0.1 | 2026-12-30 | https://www.prisma.io/docs/orm |
| npm | @prisma/prisma7 | 7.10.1 | 2026-12-30 | https://www.npmjs.com/package/@prisma/prisma7 |
| npm | kysely | 0.29.10 | 2026-12-30 | https://kysely.dev/docs/migrations |
| npm | kysely-ctl | 0.22.0 | 2026-12-30 | https://github.com/kysely-org/kysely-ctl |
| npm | drizzle-orm | 0.45.4 | 2026-12-30 | https://orm.drizzle.team/docs/migrations |
| npm | drizzle-kit | 0.31.11 | 2026-12-30 | https://orm.drizzle.team/docs/kit-overview |
| pypi | Django | 6.1.4 | 2026-12-30 | https://docs.djangoproject.com/en/stable/topics/migrations/ |
| doc | PostgreSQL ALTER TABLE and CREATE INDEX | - | 2026-12-30 | https://www.postgresql.org/docs/current/sql-altertable.html |
| doc | golang-migrate | - | 2026-12-30 | https://github.com/golang-migrate/migrate |

Not verified: commands that apply changes to a real database server (the Prisma 8, Kysely, Drizzle, and SQL examples ran only on PGlite, an embedded PostgreSQL; `prisma db update` and the `prisma7` commands were checked only in the CLI help); the golang-migrate commands; lock waits under load; MySQL.
