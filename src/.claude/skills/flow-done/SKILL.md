---
version: 5
name: flow-done
description: Remove the topic's local folder (review and Story reports) and remove the topic from dev-context.json, without an archive. Run after /flow-pr (pr:created state). Reference document generation is handled by /flow-docs.
origin: harness
user-invocable: true
disable-model-invocation: true
---

# /flow-done

Remove the topic's git-ignored local folder (review and Story reports) and remove the topic from `dev-context.json`; nothing is archived, because git history keeps the topic documents. This skill runs **after** `/flow-pr` has created the PR (`pr:created` state). Reference document generation is the responsibility of `/flow-docs`.

## Usage

```
/flow-done    Complete the current topic
```

Always operates on `current_topic`. To complete a different topic, run `/flow-topic switch <name>` first.

## Execution Flow

### 1. Read current topic

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/flow-done/templates/messages.<lang>.md` for the chosen language and `.claude/skills/flow-done/templates/messages.en.md` and `.harness/i18n/<lang>/common.md` for the chosen language and `.harness/i18n/en/common.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

```bash
node .harness/scripts/dev-context.js read --field=current_topic
```

- If `current_topic` is empty or missing, output {{msg:NO_TOPIC}} and stop.
- Resolve `<topic>` from `current_topic`
- Validate topic name matches `^[a-zA-Z0-9_-]+$` — if not, output {{msg:common:INVALID_TOPIC_NAME}} and stop.

### 2. Gate: verify pr:created

```bash
node .harness/scripts/dev-context.js read --topic=<topic> --field=phase
node .harness/scripts/dev-context.js read --topic=<topic> --field=status
```

If `phase:status` is not `pr:created`, output {{msg:GATE_FAILED}} (`{phase}`, `{status}`: the values read above) and stop immediately.

Do not warn and continue — stop entirely.

> **PR 수정이 필요한 경우**: `/flow-done` 이전에 `/flow-pr` 재실행 또는 상태를 `docs:generated`로 복귀시킨 후 `/flow-docs` → `/flow-pr` 순서로 재실행하세요.

### 3. Remove the local topic folder

There is no archive: the spec, plan, and decision record are in git history (committed by `/flow-spec`, `/flow-plan`, and `/flow-impl`, and deleted by `/flow-docs`), and the reference document is `docs/specs/`. Only the git-ignored local folder with review reports and Story reports is left, and it is removed here.

1. Read the local folder:
   ```bash
   node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir
   ```
2. Compare the output (trailing newline removed) with the expected value `docs/_local/topics/<topic>`:
   - Exactly equal: when the folder exists, remove it with `rm -rf -- 'docs/_local/topics/<topic>'` and output {{msg:LOCAL_DIR_REMOVED}}; when it does not exist (a re-run), skip the removal and output {{msg:LOCAL_DIR_ABSENT}}. `{local_dir}` is `docs/_local/topics/<topic>`. When `rm` exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}` is the `rm` command, `{error}` is its stderr) and stop without removing the topic.
   - Empty, a non-zero exit, or any other value: do not delete anything. Output {{msg:LOCAL_DIR_UNEXPECTED}} (`{local_dir}` is the output, or `-` when it is empty or the read failed; `{expected}` is `docs/_local/topics/<topic>`) and stop without removing the topic.
3. When the tracked folder `docs/topics/<topic>` still exists (`/flow-docs` did not delete it), do not delete it here: output {{msg:TRACKED_DIR_LEFT}} (`{tracked_dir}` is `docs/topics/<topic>`) and continue.

### 4. Remove topic from dev-context.json

```bash
node .harness/scripts/dev-context.js remove-topic --topic=<topic>
```

`remove-topic` automatically sets `current_topic` to another remaining active topic, or `null` if none remain. When it exits non-zero, output {{msg:common:COMMAND_FAILED}} (`{command}` is the `remove-topic` command, `{error}` is its stderr) and stop without the completion report.

### 5. Output completion report

Output {{msg:DONE_TITLE}} (`{topic}`: the completed topic), a blank line, {{msg:DONE_LOCAL_DIR}} (`{local_dir}`: `docs/_local/topics/<topic>`), a blank line, and {{msg:DONE_CURRENT}} (`{next_topic}`: the new `current_topic`, or {{msg:NONE_VALUE}} when none remains).

If there are remaining active topics, output {{msg:NEXT_TOPIC_SWITCHED}} (`{next_topic}`: the new `current_topic`).

If no active topics remain, output {{msg:ALL_DONE}}.

## Key Principles

- **current_topic only** — `/flow-done` always operates on `current_topic`. Use `/flow-topic switch` to change.
- **Gate: pr:created** — `/flow-done` only proceeds when `phase=pr && status=created`; stop entirely on mismatch.
- **Gate validation is /flow-done's responsibility** — `remove-topic` has no state validation; `/flow-done` pre-validates before calling it.
- **No archive, history in git** — the spec, plan, and decision record live in git history; `/flow-done` creates no `done/` folder and only removes the git-ignored local folder `docs/_local/topics/<topic>`.
- **Delete only the expected folder** — the `localDir` value must equal `docs/_local/topics/<topic>` exactly; any other value stops without deleting.
- **Tracked folder is not touched** — deleting `docs/topics/<topic>/` is `/flow-docs`'s commit; `/flow-done` only warns when it is still there.
- **Reference document is NOT generated here** — that is `/flow-docs`'s responsibility; `docs/specs/` is the tracked record.

## Next Steps

- Continue with another topic: `/flow-topic` to see active list
- Start new work: `/flow-spec <new-topic>`
