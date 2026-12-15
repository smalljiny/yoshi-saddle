# Contract: Story Completion Report

- **Producer**: the Story implementer — `tdd-specialist` (`tdd`), `refactor-cleaner` (`refactor`), `prompt-engineer` (`prompt`), and the main session for `config` and `infra` Stories
- **Consumer**: `.harness/scripts/story-check.js verify` (compares the report with the plan and the working tree) and `/flow-impl` (Task checkboxes, retest commands, resume check in Step 1)

## File Location

```
<topic dir>/story-reports/<story_id>.json
```

- `<topic dir>` is the topic's local folder: the dev-context `localDir` value (`docs/_local/topics/<topic>/`). It is gitignored. The plan itself lives in the tracked topic folder `docs/topics/<topic>/`.
- `<story_id>` has the form `S<N>`. It maps to the plan heading `### [ ] Story N` or `### [x] Story N` (for example `S2` ↔ `### [ ] Story 2`).
- The delegation prompt gives the exact report path. Write to that path.

## Example

```json
{
  "schema": 1,
  "story": "S2",
  "attempt": "20261205T134143Z-4f1a",
  "result": "complete",
  "tasks": [{ "id": "T2.1", "done": true, "evidence": "..." }],
  "changedFiles": ["src/foo.js", "src/foo.test.js"],
  "testRuns": [{ "command": "node --test src/foo.test.js", "exitCode": 0, "summary": "pass 12 fail 0" }],
  "failureReason": null
}
```

## Fields

| Field | Type | Meaning |
|---|---|---|
| `schema` | number | Always `1` |
| `story` | string | Story ID `S<N>` given in the delegation prompt |
| `attempt` | string | Attempt ID printed by `story-check.js snapshot` at Story start |
| `result` | `"complete"` \| `"failed"` | Outcome of the Story work |
| `tasks` | array of `{id, done, evidence}` | One entry per Task ID `T<N>.<M>` in the Story's `**Tasks**:` list. `id` string, `done` boolean, `evidence` string (one line: what shows the Task is done, or why it is not) |
| `changedFiles` | array of string | Every path the Story changed, relative to the repository root |
| `testRuns` | array of `{command, exitCode, summary}` | Test commands the implementer ran last. `command` string, `exitCode` integer, `summary` string |
| `failureReason` | string \| null | Why the Story failed. `null` when `result` is `complete` |

## Rules

- Copy `attempt` unchanged from the delegation prompt. Do not generate or edit it. A report with another attempt ID is rejected (`attempt-mismatch`).
- Write the report when the Story work ends, whether it succeeded or failed. On failure set `result` to `failed` and put a non-empty reason in `failureReason`. Without the file the Story stops; a text-only failure report does not replace it.
- List one `tasks` entry for every Task ID of the Story and no other IDs. When `result` is `complete`, every entry has `done: true`.
- `changedFiles` uses repository-root relative paths. Include deleted paths. For a rename, list both the old path and the new path. Do not list the report file or other gitignored paths. Do not list paths in the tracked topic folder (`docs/topics/<topic>/`): plan progress marks are committed with the next Story commit, not as Story changes. `verify` rejects them as `phantom-change`.
- `testRuns`: `tdd` and `refactor` Stories list one or more runs, and at least one run has `exitCode: 0`. Other Story types list zero or more runs. `/flow-impl` re-runs every `command` from the repository root when files change after verification, so record each command exactly as it can be re-run: one non-blank plain command with no control character (newline, carriage return, escape) and no shell metacharacter (`;`, `&`, `|`, `<`, `>`, backtick, `$`, `(`, `)`, `\`) — no pipes, redirects, substitutions, or variables. `verify` rejects any other form (`unsafe-test-command`). On a `complete` report every run has `exitCode: 0` (`test-run-failed` otherwise). Prefer the verification command written as a backtick literal on a Completion Criteria line of the Story; `/flow-impl` runs those without asking and asks the user before running any other command. `prompt` Stories leave `testRuns` empty (`prompt-test-run` otherwise).
- In `story-reports/`, the implementer writes only `<story_id>.json`, with only the fields above. The other files in `story-reports/` (`<id>.baseline.json`, `<id>.verified.json`, `<id>.final.json`, `<id>.precommit.json`, `attempts/`) belong to `story-check.js` and `/flow-impl`. Do not create or edit them.
