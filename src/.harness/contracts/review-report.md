# Contract: Review Report

- **Producer**: Claude `/flow-review` command
- **Consumers**: `/flow-review` resolution check, user (review history). `/flow-done` deletes the local topic folder with the reports in it.

## File Naming

```
docs/_local/topics/<topic>/review-report-<YYMMDDHHmmss>.md
```

The directory is the topic's local folder (dev-context `localDir`). It is gitignored and is not committed.

Timestamp format matches sibling contracts (`spec-review`, `plan-review`): 2-digit year, `YYMMDDHHmmss`.

The latest review report is determined by descending filename sort. The completion record of the current review round is the topic's `reviewReport` field, not the file listing: `/flow-review` writes it only after the report file is written (see State Transition Responsibility), and the next `/flow-review` reads the field to decide whether the round is complete.

## Round Folder

`/flow-review` keeps the records of a review round in `<localDir>/review-run/<reviewStartSha>/` (reviewer outputs `code-reviewer.md`·`security-reviewer.md`·`adversarial-review.md`, the Step 6 re-review outputs `re-review-<n>-<reviewer>.md`, `adversarial-result.md`, `decisions.md`, and the step markers `step6.done`·`step7.done`). A new round start or an alternate start commit deletes the whole `review-run/` before it writes `reviewStartSha`. The round folder stays after Step 9 writes the report; `/flow-done` deletes it together with the local topic folder.

## Required Format

```markdown
# Review Report

- topic: <topic>
- timestamp: <YYMMDDHHmmss>
- baseBranch: <baseBranch>

## Reviewers

| reviewer | status | skipReason |
|---|---|---|
| code-reviewer | run \| skipped | — |
| security-reviewer | run \| skipped | — |
| adversarial-review | run \| skipped | <reason or —> |

## Code Review
<raw code-reviewer output>

## Security Review
<raw security-reviewer output>

## Adversarial Review
<raw companion stdout or "skipped: <skipReason>" (for `companion exited non-zero`, followed by the stdout excerpt)>

## Resolution

| issue | severity | reviewer | status | evidence |
|---|---|---|---|---|
| <one-line issue summary (80 characters or fewer)> | CRITICAL \| HIGH \| MEDIUM \| LOW | <reviewer> | fixed \| wontfix \| deferred | <short SHA \| reason \| —> |
```

## Field Definitions

### Reviewers Table

| Field | Value | Description |
|---|---|---|
| `reviewer` | `code-reviewer` \| `security-reviewer` \| `adversarial-review` | Reviewer identifier |
| `status` | `run` \| `skipped` | Execution state |
| `skipReason` | string or `—` | Required when skipped; `—` when run |

### Resolution Table

| Field | Value | Description |
|---|---|---|
| `issue` | string | One-line summary of the original issue, 80 characters or fewer |
| `severity` | `CRITICAL` \| `HIGH` \| `MEDIUM` \| `LOW` | Severity assigned in the review |
| `reviewer` | Reviewer identifier | Source of the issue |
| `status` | `fixed` \| `wontfix` \| `deferred` | Resolution outcome, decided per issue (see Resolution Algorithm) |
| `evidence` | short SHA \| reason \| `—` | `fixed`: the short SHA of the commit that fixed the issue. `wontfix`: the user's reason. `deferred`: `—` |

Exclude issues without an explicit severity (such as adversarial-review design challenges) from the Resolution table.
Those items remain in the raw `## Adversarial Review` section.

## Resolution Algorithm

Decide the status of each issue from evidence, not from its severity.

1. `/flow-review` records the start commit of the round in the topic field `reviewStartSha`: `git rev-parse HEAD` at a new round start (Step 3, first run or re-review), or the alternate start commit `git merge-base <pullRemote>/<baseBranch> HEAD` when a resumed review has no recorded start commit. Issues come from the reviewer outputs saved in the round folder, including the re-review outputs (an issue key that appears in several outputs is listed once), so an issue fixed before an interruption still appears with its severity. In `## Code Review` and `## Security Review`, each reviewer's re-review outputs follow its original output, each preceded by a line `Re-review <n>:`.
2. Each issue has a key that does not depend on the docs or commit language: `[<reviewer>] <file>:<line>` as the reviewer wrote the location (for an issue without a location, `[<reviewer>] ` followed by the first 60 characters of the reviewer's issue text, copied verbatim). A re-review reports an issue already listed in an earlier output of the same reviewer with the location text (or the first 60 characters of the issue text) copied from the earliest output that lists it, so the key stays the same after fix commits move lines. Each review-fix commit lists the issues it fixes in its message body, one `- <key> <free text>` line per issue. A fix that arrives as a squash-merged pull request carries the same lines in its commit message.
3. After the review-fix commits are done, execute `git log <reviewStartSha>..HEAD --format='%h%n%B'` and decide each issue with the first matching row:

| Condition | `status` | `evidence` |
|---|---|---|
| A commit body in the range has a line that starts with `- <key>` for the issue | `fixed` | short SHA of that commit (the latest one when several list it) |
| `decisions.md` in the round folder has a `- <key> wontfix: <reason>` line for the issue (written when the user stated in this review that the issue will not be fixed, with a reason) | `wontfix` | the user's reason from that line |
| Otherwise | `deferred` | `—` |

Do not mark an issue `fixed` without a commit that lists it.

## Skip Reasons

| skipReason | Condition | Warning |
|---|---|---|
| `disabled` | `config.review.adversarial_enabled` unset or `false` | None (normal opt-out) |
| `codex unavailable` | `config.codex.available=false` | Printed |
| `codex not authenticated` | `config.codex.authenticated=false` | Printed |
| `invalid baseBranch` | The base branch failed the format check (`^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$`, no `..`) | Printed |
| `companion not found` | Failed to resolve the companion script path (cache directory missing or containment check failed) | Printed |
| `companion exited non-zero` | Companion exited with a non-zero exit code | Printed |

## State Transition Responsibility

`/flow-review` Step 3 (new round start, first run) moves the workflow state to `review:in-progress`; a resume or re-review makes no transition. Writing the report (Step 9) makes no further state transition. Step 9 writes the report file first and, only after the file is written, records its path in the topic field `reviewReport` (`set-field --field=reviewReport`). When that record fails, the completion message is not shown, the file stays without a record, and the next `/flow-review` resumes and writes a new report. Step 9 does not delete the round folder `review-run/`.

## Example

```markdown
# Review Report

- topic: my-feature
- timestamp: 260417143022
- baseBranch: main

## Reviewers

| reviewer | status | skipReason |
|---|---|---|
| code-reviewer | run | — |
| security-reviewer | run | — |
| adversarial-review | skipped | disabled |

## Code Review
**CRITICAL**: `auth.ts:42` — The JWT secret is hardcoded. Move it to an environment variable.
**MEDIUM**: `utils.ts:15` — The function name does not describe its behavior.

## Security Review
**HIGH**: `api.ts:88` — Input is inserted into a SQL query without validation.

## Adversarial Review
skipped: disabled

## Resolution

| issue | severity | reviewer | status | evidence |
|---|---|---|---|---|
| Hardcoded JWT secret (auth.ts:42) | CRITICAL | code-reviewer | fixed | a264cea |
| Missing SQL input validation (api.ts:88) | HIGH | security-reviewer | fixed | a264cea |
| Unclear function name (utils.ts:15) | MEDIUM | code-reviewer | wontfix | Name matches the public API; renaming breaks callers |
```
