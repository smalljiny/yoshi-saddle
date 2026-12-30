---
version: 17
name: meta-dev-context
description: Shared contract for reading and writing dev-context.json via the dev-context.js CLI. Load this skill whenever a command needs to inspect or mutate topic lifecycle state.
origin: harness
---

# dev-context Skill

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/meta-dev-context/templates/messages.<lang>.md` for the chosen language and `.claude/skills/meta-dev-context/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

## Overview

All dev-context.json access goes through `.harness/scripts/dev-context.js`. Never read or write the file directly. This skill defines the canonical invocation patterns for each workflow command.

## CLI Reference

```
node .harness/scripts/dev-context.js <subcommand> [--option=value ...]
```

### `register-topic`

Register a new topic at `spec:drafting`. Sets `current_topic`. Fails if the topic already exists.

`--topic` follows the Topic Name Rule. `--spec` follows the path rule in the Topic Field Table; an empty value or `null` is rejected.

`--split-from=<parent>` (optional) registers a split child topic: the new topic gets `splitFrom: <parent>` in the same single write as the registration. `<parent>` follows the Topic Name Rule and differs from `--topic` (checked before the state file is read; a violation, `null`, a value equal to `--topic`, or the option without a value exits 2). The command does not check that the parent exists. Without the option the topic has no `splitFrom` key.

```bash
node .harness/scripts/dev-context.js register-topic \
  --topic=<name> \
  --spec=<spec-path> \
  [--split-from=<parent>]
```

### `update-state`

Transition a topic to a new `phase:status`. Validates against the allowed transition table. Exits 3 on a transition the table does not allow or a topic that does not exist, and 2 on a missing argument or a topic name that breaks the Topic Name Rule.

```bash
node .harness/scripts/dev-context.js update-state \
  --topic=<name> \
  --phase=<phase> \
  --status=<status>
```

**Review record cleanup**: when the target phase is `spec`, `plan`, or `impl`, `update-state` and `force-state` set `reviewStartSha` and `reviewReport` to `null` in the same write as the state change, so a topic that went back from review does not reuse the earlier review record. A key that is not present is not created. Transitions to `review` or `docs` (or later) keep both fields, and a transition to the current state (no-op) writes nothing.

### `set-field`

Update a single data field on a topic. `phase` and `status` are protected — use `update-state` for those.

`--field` is a writable field in the Topic Field Table, and `--value` passes that field's value rule. The literal `null` is accepted for every writable field and stores JSON null.

```bash
node .harness/scripts/dev-context.js set-field \
  --topic=<name> \
  --field=<field> \
  --value=<value>        # use "null" to set null
```

### `remove-topic`

Remove a topic from dev-context.json. Switches `current_topic` to another remaining topic, or null if none remain. No state validation — the caller (`/flow-done`) is responsible for pre-validation.

```bash
node .harness/scripts/dev-context.js remove-topic --topic=<name>
```

### `scope-topic`

Keep only one topic in a state file. Used on a worktree's copy of `dev-context.json`, so the worktree holds only its own topic.

- Behavior: `topics` keeps only `<name>` (its entry unchanged), `current_topic` becomes `<name>`, `config` and every other top-level key stay as they are (no normalization: a legacy `currentTask` is not migrated, a missing or non-object `config` is not created or replaced), and `updatedAt` is refreshed. Running it again gives the same result.
- Existence: `Object.hasOwn(topics, <name>)`, the same rule as `remove-topic` (an entry whose value is not an object still counts).
- Exit codes: `--topic` missing or a topic name that breaks the name rule → 2 (checked before the state file is read). Topic not in `topics` (including a missing state file or a non-object `topics`) → 3 with stderr `scope-topic: topic '<name>' not found`; the file is not written or created. A state file that cannot be parsed (or whose top-level value is not an object) and a failed write → 1.

```bash
DEV_CONTEXT_PATH=<copy> node <hub>/.harness/scripts/dev-context.js scope-topic --topic=<name>
```

### `read`

Print a single field value to stdout.

For a topic-level read, `--field` is a field in the Topic Field Table. A field in the table that is not stored prints an empty line (exit 0). Stored values are printed as they are, even when they break the current write rules.

```bash
# Topic-level field
node .harness/scripts/dev-context.js read --topic=<name> --field=<field>

# Global field (current_topic only — no --topic)
node .harness/scripts/dev-context.js read --field=current_topic
```

> `--field=current_topic` must NOT be combined with `--topic`.

### `resolve-base`

Decide a topic's base branch and print it on one line. Callers use this instead of reading `config.git.baseBranch` or the topic's `baseBranch` directly. It never runs git.

```bash
node .harness/scripts/dev-context.js resolve-base [--topic=<name>] [--explicit=<branch>] [--pin]
```

Decision order: the topic's recorded `baseBranch` → `--explicit` → `config.git.baseBranch`. An empty string or `null` counts as absent. There is no default branch.

- `--pin` and `--explicit` require `--topic`. `--pin` takes no value.
- `--explicit` must pass the Branch Name Rule.
- With `--pin`, the decided value is written to the topic's `baseBranch` only when the topic has no recorded value (same write path as `set-field`). The file is re-read before the write; if a value was recorded in between, it is kept and printed instead. Without `--pin`, the state file is never written.

| Case | stdout | stderr | Exit |
|---|---|---|---|
| Argument error: `--pin`/`--explicit` without `--topic`, `--pin=<value>`, empty `--explicit`, Topic Name Rule or Branch Name Rule violation (checked before the state file is read) | — | one line | `2` |
| Topic not registered, or `--topic` given and the state file is missing | — | `resolve-base: topic not found: <topic>` | `3` |
| Recorded value (valid) differs from `--explicit` | — | `resolve-base: explicit base <b> conflicts with recorded <r>` | `3` |
| Nothing decided | — | `resolve-base: base branch not configured` | `3` |
| Recorded value or decided value breaks the Branch Name Rule (a broken record is reported before the `--explicit` conflict check) | — | `resolve-base: invalid baseBranch in <topic\|config>: <value>` | `2` |
| State file cannot be parsed, the topic entry is not an object, or the `--pin` write fails | — | one line | `1` |
| Success | the branch | — | `0` |

Callers handle the result the same way: exit 0 → use stdout; stderr exactly `resolve-base: base branch not configured` → show the skill's "not configured" message and stop; any other non-zero → show stderr and stop.

### `set-field` (global variant)

`set-field` also supports setting the global `current_topic` field without `--topic` (parallel to `read`):

```bash
# Update current_topic globally
node .harness/scripts/dev-context.js set-field \
  --field=current_topic --value=<topic>

# Clear current_topic
node .harness/scripts/dev-context.js set-field \
  --field=current_topic --value=null
```

A `current_topic` value other than `null` follows the Topic Name Rule; a violation exits 2.

> `--field=current_topic` must NOT be combined with `--topic`.

---

## Topic Name Rule

A topic name passes when all of these hold:

- It matches `^[A-Za-z0-9_-]+$`.
- It does not start with `-`.
- It is not `null` (`set-field` stores `null` as JSON null).
- It is not `__proto__`, `constructor`, or `prototype`.

Every subcommand that takes `--topic` applies this rule before reading the state file, and exits 2 on a violation.

## Topic Field Table

`read --topic` and `set-field --topic` accept only the fields below. Any other field exits 2 (`unknown topic field`) before the state file is read. Value rules apply to writes only (`set-field`, `register-topic --spec` for `spec`, and `register-topic --split-from` for `splitFrom`).

| Field | Read | Write (`set-field`) | Write value rule (besides `null`) |
|---|---|---|---|
| `phase`, `status` | yes | no — `update-state`/`force-state` only | — |
| `createdAt`, `updatedAt` | yes | no | — |
| `spec`, `plan`, `specReview`, `planReview`, `refDoc` | yes | yes | Repo-relative path accepted by `resolveSafePath` in `validate-path.js`: no absolute path, no `..`, no leading `-`, only `[A-Za-z0-9_./-]` |
| `currentStory` | yes | yes | `^[A-Za-z0-9._-]+$` |
| `reviewBaseline` | yes | yes | empty string, or `^(spec\|plan)-review-\d{12}\.md$` |
| `baseBranch` | yes | yes | Branch Name Rule |
| `reviewStartSha` | yes | yes | `^[0-9a-f]{40}$` (full lowercase commit SHA) |
| `reviewReport` | yes | yes | Same path rule as `spec` (`resolveSafePath`) |
| `splitTopics` | yes | yes | `^[a-z0-9]+(-[a-z0-9]+)+(,[a-z0-9]+(-[a-z0-9]+)+)*$` (comma-separated child topic names); each entry also has a letter, passes the topic name rule, and appears once; `set-field` rejects an entry equal to `--topic` |
| `splitFrom` | yes | yes | Topic Name Rule; a value equal to `--topic` is rejected before the state file is read (also set by `register-topic --split-from`) |

A rejected value exits 2 with `<subcommand>: invalid value for <field>: <reason>` and leaves the file unchanged.

**Branch Name Rule** — the value is a string, matches `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$`, does not contain `..`, and is not `null`, `true`, `false`, or an integer string (`^-?\d+$`). The same rule applies to `set-field --field=config.git.baseBranch` (checked before the state file is read; the literal `null` is rejected there) and to `resolve-base`.

## Exit Codes

| Code | Meaning | Cases |
|---|---|---|
| `0` | Success | — |
| `1` | Error | State file cannot be parsed or its top-level value is not an object; the targeted topic entry is not an object; the file cannot be read or written (including the `resolve-base --pin` write) |
| `2` | Usage or input error | Missing argument or an option given without a value; unknown subcommand; Topic Name Rule violation; field outside the Topic Field Table; value rule violation; malformed config path; invalid config array value; `--topic` combined with a global field; write to a protected or read-only field; `resolve-base` argument error or a decided value that breaks the Branch Name Rule |
| `3` | Rule rejection | Transition not allowed; registering a topic that already exists; topic not found; `force-state` to an unknown state, or a forward `force-state` without its flag; `resolve-base` conflict between the record and `--explicit`, or base branch not configured |

Input errors (exit 2) are detected before the state file is read. Messages for the input, name, field, value, and corrupted-file checks are one line on stderr; the usage, transition, and `force-state` messages keep their earlier multi-line text. Callers may keep treating any non-zero exit as failure; the codes only add detail.

---

## Gate Validation Pattern

Before proceeding in a command, verify the topic is in the expected state using **both fields as a pair**:

```bash
PHASE=$(node .harness/scripts/dev-context.js read --topic=<name> --field=phase)
STATUS=$(node .harness/scripts/dev-context.js read --topic=<name> --field=status)
```

Then check `$PHASE:$STATUS` against the required state. If it does not match, halt and output {{msg:GATE_TEMPLATE}} (`{command}`: the invoking command, `{phase}`·`{status}`: the values read, `{required_state}`: the required `phase:status`).

---

## Command-by-Command Invocation Map

### `/flow-spec`

| Step | Call |
|------|------|
| After saving spec draft | `register-topic --topic=<name> --spec=docs/topics/<name>/spec.md` |
| Before the review | `update-state --topic=<name> --phase=spec --status=reviewing` |
| Review returns NOT READY | `update-state --topic=<name> --phase=spec --status=drafting` |
| Spec confirmed | `update-state --topic=<name> --phase=spec --status=confirmed` |

### `/flow-plan`

> `plan:confirmed` and `plan:ready` after a review are set by the adapter's publish step in automatic runs and by the `plan-review` skill in manual runs, whichever engine `config.review.engine` selects.

| Step | Call |
|------|------|
| Gate check (new plan) | `read --topic=<name> --field=phase` + `read --topic=<name> --field=status` → must be `spec:confirmed` |
| After the plan is approved | `update-state --topic=<name> --phase=plan --status=ready`, then `set-field --topic=<name> --field=plan --value=docs/topics/<name>/implementation-plan.md` |
| Before the plan review | `set-field --topic=<name> --field=reviewBaseline --value=<latest report name>`, then `update-state --topic=<name> --phase=plan --status=reviewing` |
| *(plan review)* READY / READY WITH NOTE | `update-state --topic=<name> --phase=plan --status=confirmed` |
| *(plan review)* NOT READY | `update-state --topic=<name> --phase=plan --status=ready` |
| *(plan review)* After writing the review file | `set-field --topic=<name> --field=planReview --value=<review-path>` |

### `/flow-impl`

| Step | Call |
|------|------|
| Gate check | `read --topic=<name> --field=phase` + `read --topic=<name> --field=status` → `plan:confirmed` or `impl:in-progress` |
| On first Story start (`plan:confirmed`) | `update-state --topic=<name> --phase=impl --status=in-progress` |
| After each Story | `set-field --topic=<name> --field=currentStory --value=<story-id>` |

### `/flow-review`

| Step | Call |
|------|------|
| Gate check | `read --topic=<name> --field=phase` + `read --topic=<name> --field=status` → `impl:in-progress` (new round) or `review:in-progress` (then `read --topic=<name> --field=reviewReport` picks resume, re-review question, or invalid record) |
| Round inputs (every run, before any write) | `read --topic=<name> --field=localDir`, `read --field=config.git.pullRemote`, `resolve-base --topic=<name>` (no `--pin`) |
| New round, first run only, before deleting `review-run/` | `resolve-base --topic=<name> --pin` (stop if it fails or differs from the value read above) |
| New round start (first run and re-review) | `set-field --topic=<name> --field=reviewStartSha --value=<HEAD sha>`, then `set-field --topic=<name> --field=reviewReport --value=null` |
| New round start, first run only | `update-state --topic=<name> --phase=review --status=in-progress` |
| Invalid `reviewReport` record | `set-field --topic=<name> --field=reviewReport --value=null`, then resume |
| Resume | `read --topic=<name> --field=reviewStartSha`; when empty, `set-field --topic=<name> --field=reviewStartSha --value=<merge-base sha>` |
| Step 9, after the report file is written | `set-field --topic=<name> --field=reviewReport --value=<report-path>` |

### `/flow-docs`, `/flow-pr`

| Step | Call |
|------|------|
| `/flow-docs` Step 1 review completion check (first run, `review:in-progress` only) | `read --topic=<name> --field=reviewReport`, `read --topic=<name> --field=localDir` |
| `/flow-docs` Step 3 (before collecting the diff) and `/flow-pr` Step 3 (Read config) | `resolve-base --topic=<name> --pin` |
| `/flow-docs` Step 7 | `set-field --topic=<name> --field=refDoc --value=docs/specs/<selected>.md` |
| `/flow-docs` Step 9, after the commit | `update-state --topic=<name> --phase=docs --status=generated` |
| `/flow-pr` Step 8, after the PR is created or updated | `update-state --topic=<name> --phase=pr --status=created` |

### `/flow-worktree` (worktree provisioning and teardown)

| Step | Call |
|------|------|
| Provisioning, before creating the worktree (against the main state file) | `resolve-base --topic=<name> [--explicit=<base>]`, then, when creating a new worktree, after the branch existence check `resolve-base --topic=<name> --pin --explicit=<value>` |
| Provisioning step 5 (against the worktree state copy) | `scope-topic --topic=<name>` (hub CLI, `DEV_CONTEXT_PATH` points at the copy) |
| Teardown merge check (against the main state file) | `resolve-base --topic=<name>` (no `--pin`) |

### `/flow-verify`

No `dev-context.json` calls. This command runs quality gates (build, type-check, lint, test, security) without mutating lifecycle state.

### `/flow-done`

| Step | Call |
|------|------|
| Gate check | `read --topic=<name> --field=phase` + `read --topic=<name> --field=status` → must be `pr:created` |
| After deleting the local topic folder | `remove-topic --topic=<name>` |

---

## State Transition Table

| From | Allowed Next States |
|------|---------------------|
| `spec:drafting` | `spec:reviewing` |
| `spec:reviewing` | `spec:confirmed`, `spec:drafting` |
| `spec:confirmed` | `plan:ready` |
| `plan:ready` | `plan:reviewing` |
| `plan:reviewing` | `plan:confirmed`, `plan:ready` |
| `plan:confirmed` | `impl:in-progress` |
| `impl:in-progress` | `review:in-progress` |
| `review:in-progress` | `impl:in-progress` (review failure → re-impl), `docs:generated` |
| `docs:generated` | `pr:created`, `review:in-progress` |
| `pr:created` | `docs:generated` (rewrite the reference document, then update the PR) |

Any transition not listed above exits 3 with an error message.
