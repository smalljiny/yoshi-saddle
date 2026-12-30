---
version: 18
---
# Development Workflow

This rule extends the feature implementation workflow from git-workflow.md.

## Overall Flow

```
/flow-spec → /flow-plan → (plan-review) → /flow-impl (repeat) → /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

## Step-by-Step Rules

### 1. Write Spec (`/flow-spec`)

- Start a new topic with `/flow-spec <topic>`
- Load the brainstorming skill to write a spec draft collaboratively
- Save draft to the tracked topic folder `docs/topics/<topic>/spec.md` (with `spec-decisions.md`); review reports go to the local folder `docs/_local/topics/<topic>/` (`localDir`, git-ignored)
- **Register topic** in `dev-context.json` at `spec:drafting` immediately after saving
- Transition to `spec:reviewing` before requesting a review (records `reviewBaseline` for the new round)
- Run the review loop with the engine in `config.review.engine` (`codex`·`antigravity`·`claude`) until READY. Automatic runs go through the `adapter-review-cli` skill, which verifies the result and publishes only a verified report; manual runs show the engine's command, e.g. `codex "spec-review 스킬로 docs/topics/<topic>/spec.md를 리뷰해줘"`
- NOT READY → rollback to `spec:drafting`, fix and re-review
- Spec is confirmed (`spec:confirmed`) when this round's published report (chosen by `review-guard.js select`) has decision `READY` or `READY WITH NOTE`
- **Confirmation commit**: after `spec:confirmed`, `spec.md` and `spec-decisions.md` are committed to the base branch and pushed (`topic-docs.js commit --kind=spec`, path-limited). The draft is never committed during review. A re-run resumes a confirmed-but-uncommitted or committed-but-unpushed spec

### 2. Plan (`/flow-plan`)

- **Gate**: topic must be `spec:confirmed` — checked via `dev-context.js read --field=phase/status`
- Run with a topic argument or select from the topics in `docs/topics/` whose spec is confirmed
- No folder move: the spec stays in `docs/topics/<topic>/`
- **planner** agent auto-activates with `docs/topics/<topic>/spec.md` as input
- Deliverable: `docs/topics/<topic>/implementation-plan.md` (tracked); plan-review reports go to `docs/_local/topics/<topic>/`
- After planner completes: transition to `plan:ready`, then `plan:reviewing`
- Run plan-review with the engine in `config.review.engine` (automatic: `adapter-review-cli`; manual: the engine's command)
- NOT READY → `plan:ready`, re-plan; READY → `plan:confirmed` (set by the adapter's publish in automatic runs, by the plan-review skill in manual runs)
- **Confirmation commit**: at `plan:confirmed`, `/flow-plan` commits `implementation-plan.md` to the base branch and pushes it (`topic-docs.js commit --kind=plan`). After a manual review, re-run `/flow-plan` to make this commit
- The hub runs `/flow-spec` and `/flow-plan` on the base branch; `/flow-worktree start` needs `plan:confirmed` or later and the committed documents

### 3. Implement Stories (`/flow-impl`)

- **Gate**: topic must be `plan:confirmed` — blocks if not met, shows plan-review command
- Progress one Story at a time in order
- First Story: transitions to `impl:in-progress`
- 1. **tdd-specialist** auto-called → RED-GREEN-REFACTOR cycle
- 2. Immediately after implementation, **code-reviewer** auto-called → instant feedback + fixes
- 3. Commit — the plan's progress marks (`**Done**`, checkboxes) are written after the Story commit and ride the next Story commit (the last Story's marks are removed with the folder by the `/flow-docs` deletion commit); `story-check` leaves `docs/topics/<topic>/` out of the Story change check

### 4. Final Review (`/flow-review`)

- **Gate**: topic must be `impl:in-progress` (new round) or `review:in-progress` (an earlier run) — blocks otherwise
- `impl:in-progress`: starts a new round — pins the base branch (`resolve-base --pin`, first run only, just before the new round starts), clears the round folder `<localDir>/review-run/`, records the review start commit (`reviewStartSha` = `git rev-parse HEAD`), clears the completion record (`reviewReport`), then transitions to `review:in-progress`. Resume and re-review read the base branch without pinning
- `review:in-progress` by the completion record (`reviewReport`): empty → **resume** without a transition from the saved start commit and round folder; set, in the form `<localDir>/review-report-<12 digits>.md`, and the file exists → shows the report and asks whether to re-review (keep → points to `/flow-verify`; re-review → new round without a transition); set but the form or file check fails → clears the record and resumes
- Resume with an empty `reviewStartSha` (a review started before the field existed, or a record cleared on a transition): the alternate start commit is `git merge-base <pullRemote>/<baseBranch> HEAD`; the round folder `<localDir>/review-run/` is cleared before it is recorded, and no saved output is reused (all reviewers run again)
- **code-reviewer** + **security-reviewer** run in parallel; their outputs, the Step 6 re-review outputs `re-review-<n>-<reviewer>.md`, and the decision records are saved in the round folder `<localDir>/review-run/<reviewStartSha>/` so a resumed run reuses them
- Quality review of full change scope
- Completion: the report is written first, then its path is recorded in `reviewReport`. `dev-context.js` clears `reviewStartSha` and `reviewReport` on any transition to `spec`, `plan`, or `impl`

### 5. Verify (`/flow-verify`)

Must pass before completing:
- `build` — build succeeds
- `type-check` — no type errors
- `lint` — lint passes
- `test` — tests pass (80%+ coverage)
- `security` — security scan passes

### 6. Docs (`/flow-docs`)

- **Gate**: the first run needs all four conditions — the topic is `review:in-progress`, its `reviewReport` value is not empty, the value is `<localDir>/review-report-<12 digits>.md`, and that report file exists. When any fails, it names the failing condition, points to `/flow-review`, and stops. Re-entry from `docs:generated` asks for confirmation and skips this check
- Reconciles spec with implementation, updates existing `docs/specs/` files (or creates new ones), carries still-valid decisions into them, and deletes `docs/topics/<topic>/` in the same commit
- On completion: transitions to `docs:generated`

### 7. PR (`/flow-pr`)

- **Gate**: topic must be `docs:generated` — blocks if not met
- Pushes the current branch to `pushRemote` and creates a GitHub Pull Request
- PR title and body come from the plan `**Commit**` field + `.harness/templates/pr-body.md`; the plan and spec are read with `git show` from the commit before the `/flow-docs` deletion, and the Spec link points to the `docs/specs/` document
- On completion: transitions to `pr:created`

### 8. Done (`/flow-done`)

- **Gate**: topic must be `pr:created` — blocks if not met
- Deletes the local topic folder `docs/_local/topics/<topic>/` (review reports, `story-reports/`, `review-report-*`) — no `done/` archive; the spec, plan, and decision record stay in git history
- Removes topic from `dev-context.json` via `remove-topic`
- Switches `current_topic` to next active topic (or null if none remain)
- Reference document generation is handled by `/flow-docs` — `/flow-done` does not regenerate or modify `docs/specs/`

## Topic Management

```
/flow-topic                   현재 토픽·등록 토픽과 docs/topics/의 미등록 토픽 목록 확인
/flow-topic switch <name>     다른 등록 토픽으로 전환 (미등록 토픽은 그 상태를 가진 체크아웃에서 진행)
```

Topic registration happens at `/flow-spec` (not `/flow-plan`). Running `/flow-topic <name>` directly is deprecated.

## Document Lifecycle

토픽 문서는 두 폴더에 둔다. 단계 폴더(`backlog/`·`active/`·`done/`)와 그 사이의 이동은 없다 — 단계는 `dev-context.json` 상태가 표현한다.

- **추적 폴더** `docs/topics/<topic>/` — `spec.md`, `spec-decisions.md`, `implementation-plan.md`. 확정 때 기준 브랜치에 커밋·push한다.
- **로컬 폴더** `docs/_local/topics/<topic>/` (`localDir`, git-ignored) — `spec-review-*`, `plan-review-*`, `story-reports/`, `review-report-*`.

```
스펙 초안  →  docs/topics/<topic>/spec.md, spec-decisions.md   (추적, 리뷰 중 커밋하지 않음)
              리뷰 보고서 → docs/_local/topics/<topic>/        (git-ignored)
              dev-context.json: phase=spec, status=drafting → reviewing → confirmed
              확정 커밋: spec.md·spec-decisions.md → 기준 브랜치 커밋 + push

플랜 수립  →  docs/topics/<topic>/implementation-plan.md      (폴더 이동 없음)
              dev-context.json: phase=plan, status=ready → reviewing → confirmed (review engine)
              확정 커밋: implementation-plan.md → 기준 브랜치 커밋 + push (/flow-plan)
              이후 /flow-worktree start 가능 (커밋된 문서를 base 체크아웃에서 받음)

구현 중    →  토픽 브랜치. 계획 진행 표시는 다음 Story 커밋에 실림 (마지막 Story 표시는 커밋되지 않음)
              Story 보고서 → docs/_local/topics/<topic>/story-reports/
              dev-context.json: phase=impl, status=in-progress

리뷰       →  review-report-* → docs/_local/topics/<topic>/
              dev-context.json: phase=review, status=in-progress

문서       →  docs/specs/<confirmed-name>.md 생성·갱신 + 유효한 결정 이전
              같은 커밋에서 docs/topics/<topic>/ 삭제 (/flow-docs)
              dev-context.json: phase=docs, status=generated

PR         →  계획·스펙은 삭제 직전 커밋에서 git show로 읽음, Spec 링크는 docs/specs/ 문서
              GitHub PR 생성, 브랜치 push
              dev-context.json: phase=pr, status=created

완료       →  docs/_local/topics/<topic>/ 삭제 (아카이브 없음, 이력은 git)
              dev-context.json에서 토픽 제거 (/flow-done은 docs/specs/를 변경하지 않음)
```

확정 문서는 토픽 브랜치를 만들기 전에 기준 브랜치에 있으므로 PR diff에는 세 문서의 삭제만 나타나고, 병합 뒤 기준 브랜치에는 `docs/topics/<topic>/`가 남지 않는다. 옛 구조(`backlog/`·`active/`)의 토픽은 `dev-context.js migrate-layout`으로 옮긴다(`.harness/harness-guide.md` > 업그레이드: 토픽 문서 구조 이전).

## Shell Portability

macOS의 기본 셸은 **zsh**이며, bash 전용 구문은 스킬·커맨드 파일에서 에러를 유발한다.
Claude Code Bash 도구도 zsh로 실행된다.

**금지 구문:**

| 구문 | 이유 |
|------|------|
| `declare -A` (associative array) | zsh 미지원 |
| `declare -a` (indexed array) | 사용 가능하나 `typeset -a`가 portable |
| `mapfile` / `readarray` | bash 전용 builtin |

**대안:**

- 연상 배열 → 명시적 변수 (`KEY1=val1; KEY2=val2`) 또는 Node.js 스크립트 위임
- 배열 반복 → POSIX `for` 루프 + 명시적 변수 나열
- 여러 파일 복사 → 명시적 `cp` 명령어 나열

**사전 점검:** 스킬·커맨드 파일 추가·수정 시 아래 명령으로 잔존 여부 확인 권장:
```bash
grep -rnE 'declare\s+-[aA]|mapfile|readarray' .claude .harness
```

금지 구문을 설명하는 이 규칙 파일과 `wf-worktree-context/SKILL.md`의 언급은 위반이 아니다.

**`set -u` 환경에서 빈 배열 확장:**

`set -u`(nounset)가 활성화된 셸에서 빈 배열을 `${arr[@]}`로 확장하면 "unbound variable" 에러가 발생한다.

```bash
# WRONG: set -u 환경에서 배열이 비어 있으면 에러
cmd "${arr[@]}"

# CORRECT: 배열이 비어 있을 때 안전하게 확장
cmd ${arr[@]+"${arr[@]}"}
```

이 패턴은 `arr`가 설정됐고 비어 있지 않을 때만 확장하므로, `set -u`·`set -e` 모두에서 안전하다.

**Quoting glob arguments:**

zsh enables `nomatch` by default. When an unquoted glob matches no file, zsh prints `no matches found` and does **not run** the command (exit code 1). That is the same exit code as `grep` finding no match, so a check that expects zero matches looks as if it passed without ever running.

```bash
# WRONG: with no *.ts file in the current directory, zsh never runs grep
grep -rn 'from "lodash"' src --include=*.ts

# CORRECT: quote every glob the tool itself interprets
grep -rn 'from "lodash"' src --include='*.ts'
```

- Wrap every glob pattern passed to a tool (`--include=`, `--exclude=`, `find -name`, `rg -g`, and similar) in single quotes.
- For a check that expects zero matches, check the exit code as well as the empty output. `grep` exits `1` for no match and `2` for an error; a zsh glob failure also exits `1`, so first confirm the command has no unquoted glob.

## State Transition Summary

| State | Trigger |
|-------|---------|
| `spec:drafting` | `/flow-spec` registers topic |
| `spec:reviewing` | `/flow-spec` before the review request |
| `spec:confirmed` | `/flow-spec` after READY decision (then commits `spec.md`·`spec-decisions.md` to the base branch and pushes) |
| `plan:ready` | `/flow-plan` after planner |
| `plan:reviewing` | `/flow-plan` before the plan-review request |
| `plan:confirmed` | plan-review READY (automatic: adapter publish; manual: plan-review skill; on resume: `/flow-plan` re-entry); `/flow-plan` then commits `implementation-plan.md` to the base branch and pushes |
| `impl:in-progress` | `/flow-impl` first Story |
| `review:in-progress` | `/flow-review` on start |
| `docs:generated` | `/flow-docs` after the commit that updates `docs/specs/` and deletes `docs/topics/<topic>/` |
| `pr:created` | `/flow-pr` after PR creation |
