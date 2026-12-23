---
version: 10
---
# Git Workflow

## Commit Message Format

```
<type>(<scope>): <description>

<optional body>
```

**Types**: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`

**Scope**: 변경 범위를 나타낸다. 프로젝트별 허용 scope 목록은 `.harness/commit-scopes.md`에 정의된다.
`plan-review`는 이 목록을 warning 수준으로만 검증한다 (error 아님).

```
feat(command): add /flow-docs command
fix(rule): correct auto_commit default value
docs(harness): update workflow in CLAUDE.md
```

## 메시지 콘텐츠 정책: 워크플로우 노출 차단

**핵심 규칙**: 커밋·PR 메시지는 변경된 산출물과 그 이유만 기술한다. 메시지를 만든 하네스 워크플로우 도구(슬래시 커맨드·서브에이전트·스킬 이름)는 노출하지 않는다.

**적용 대상**:
- 신규 커밋 메시지 (plan의 `**Commit**` 필드 포함)
- PR 제목
- PR 본문의 사용자 편집 섹션

**금지 카테고리**:

| # | 카테고리 | 예시 패턴 |
|---|---------|----------|
| (a) | 슬래시 커맨드 명시 | `/flow-*`, `/dev:*`, `/harness:*`, `/graphify`, `/codex:*` |
| (b) | 워크플로우 narrative | `auto-invoked`, `RED-GREEN-REFACTOR`, `스킬 실행`, `에이전트 호출` |
| (c) | 도구 내부 상태 | `dev-context.json` 전이 narrative |
| (d) | 절차적 "via" 구문 | `via tdd-specialist`, `/flow-docs로 생성` |

**Carve-out 규칙**: 컴포넌트 이름(planner·tdd-specialist 등)·슬래시 커맨드 이름(`/flow-spec` 등)은 그 컴포넌트가 변경 대상(`scope` 또는 변경된 파일 경로)일 때만 허용한다. `feat(agent): add Write tool to planner`는 planner가 변경 대상이므로 적법, `feat(command): improve /flow-spec status display`는 `/flow-spec`(`.claude/commands/flow-spec.md` 또는 `.claude/skills/flow-spec/SKILL.md`)이 변경 대상이므로 적법, `feat: signup endpoint via planner`는 planner가 변경 대상이 아니므로 위반이다.

**Grandfathering 규칙**: 정책 병합 시점에 이미 작성된 plan `**Commit**` 필드는 위반이라도 재작성하지 않고 그대로 사용한다.

**Before/After 예시**:

(a) 슬래시 커맨드 명시 — 위반:
```
Before: feat: add signup endpoint via /flow-impl
After:  feat: add signup endpoint
```

(b) 서브에이전트 narrative — 위반:
```
Before: fix: review feedback (tdd-specialist 재실행 후 통과)
After:  fix: review feedback
```

(c) Carve-out 적법 사례 (컴포넌트가 변경 대상):
```
Before: feat(agent): add Write tool to planner
After:  feat(agent): add Write tool to planner
```
planner는 변경된 파일(`.claude/agents/planner.md`)이므로 메시지에 등장해도 적법하다.

## Commit Timing: Task Completion

`/flow-impl`이 Task를 완료하면 plan에 명시된 `**Commit**` 섹션의 메시지로 commit을 실행한다.

- **기본값**: `config.dev_impl.auto_commit = false` — Task 완료 후 사용자에게 commit 메시지와 함께 y/n/skip 프롬프트 표시
- **자동화**: `config.dev_impl.auto_commit = true` — 승인 없이 즉시 commit 실행

```bash
# auto_commit 활성화
node .harness/scripts/dev-context.js set-field \
  --field=config.dev_impl.auto_commit --value=true
```

## Review-fix Commit

`/flow-review`에서 발생한 수정은 **별도 commit으로 분리**한다.

- **amend 금지**: plan의 `**Commit**` 필드 불변성을 유지하고 review feedback 추적성을 확보한다.
- **권장 메시지 패턴** (강제 아님):
  ```
  fix: review feedback
  refactor: address review comments
  ```
- **Issue lines in the body**: list every review issue the commit fixes, one `- <key> <free text>` line per issue, where the key is the reviewer and location (`[code-reviewer] auth.ts:42`). The review report marks an issue `fixed` only when a commit lists it (`.harness/contracts/review-report.md` > Resolution Algorithm).

## Branch Strategy

- `main` — production branch
- `develop` — integration branch
- `feature/<scope>-<description>` — feature development (기본 branchType)
- `fix/<scope>-<description>` — bug fixes
- `chore/<scope>-<description>` — configuration, dependencies, etc.

**branchType**: 기본값은 `feature`. `hotfix`/`release` 브랜치는 현재 미구현이며 별도 토픽에서 확장한다.
브랜치 패턴은 `config.git.branchPattern`으로 override 가능하다.

## Topic Document Commits

토픽 문서(`docs/topics/<topic>/`의 `spec.md`·`spec-decisions.md`·`implementation-plan.md`)의 확정 커밋은 토픽 브랜치가 아니라 **기준 브랜치에 직접** 들어가고 바로 push된다. 스펙은 `spec:confirmed` 때(`/flow-spec`), 계획은 `plan:confirmed` 때(`/flow-plan`) `topic-docs.js commit`이 커밋한다.

- hub의 체크아웃 브랜치가 토픽의 기준 브랜치(`resolve-base`)와 같아야 한다. 다르면 멈춘다.
- 커밋하기 전에 원격 기준 브랜치를 가져와 비교한다. 원격만 앞서 있고 이 토픽 폴더가 원격과 같으며 커밋할 변경이 있으면 로컬 기준 브랜치를 fast-forward한 뒤 커밋하고 push한다. 커밋할 변경이 없으면 fast-forward하지 않는다.
- 다음 네 경우에는 커밋을 만들기 전에 멈춘다.
  - `fetch-failed`: 원격 기준 브랜치를 가져오지 못했다.
  - `base-diverged`: 로컬과 원격에 서로 없는 커밋이 있다.
  - `remote-topic-changed`: 원격이 앞서 있고 이 토픽 폴더의 내용이 원격과 다르다.
  - `fast-forward-failed`: 로컬 변경이 원격 커밋과 겹치는 등으로 fast-forward하지 못했다.
- 커밋은 경로를 지정해 만들어 hub의 다른 변경을 섞지 않는다.
- 커밋·push가 실패하면 멈춘다. 상태 전이는 되돌리지 않고, 재실행이 "확정됐지만 커밋되지 않음"·"커밋됐지만 push되지 않음"을 감지해 이어 간다.
- push가 거절되면(`push-rejected`) 커밋은 로컬에 남는다. 원격을 가져온 뒤 push하기 전에 원격이 또 바뀐 경우나 원격이 push를 거부한 경우에 생긴다.
- rebase와 merge 커밋은 자동으로 하지 않는다. 자동으로 하는 것은 fast-forward뿐이며, 맞출 수 없으면 멈추고 알린다.
- 기준 브랜치에 push하지 않은 로컬 커밋 중 `docs/topics/` 밖을 바꾼 커밋이 있으면 push하지 않고 멈춘다(`unrelated-local-commits`).

구현 중 계획의 진행 표시는 Story 커밋 뒤에 고쳐 다음 Story 커밋에 실리고(마지막 Story 표시는 커밋되지 않는다), `/flow-docs`가 참조 문서 갱신 커밋에서 토픽 폴더를 지운다. 확정 문서는 토픽 브랜치를 만들기 전에 기준 브랜치에 있으므로 PR diff에는 세 문서의 삭제만 나타나고, 병합 뒤 기준 브랜치에 `docs/topics/<topic>/`가 남지 않는다.

## PR Workflow

PR 생성은 `/flow-docs → /flow-pr → /flow-done` 순서로 진행한다:

1. **`/flow-docs`** — 구현 완료 후 참조 문서(`docs/specs/<name>.md`) 생성·갱신 + 추적 토픽 폴더(`docs/topics/<topic>/`) 삭제를 한 commit으로
2. **`/flow-pr`** — push + PR 제목·body 작성(`.harness/templates/pr-body.md` 기반) + `gh pr create` 실행
3. **`/flow-done`** — PR 생성 완료 후 로컬 토픽 폴더(`docs/_local/topics/<topic>/`) 삭제 + topic 제거 (아카이브 없음)

**`/flow-pr` 실행 전 체크리스트:**
- [ ] working tree clean (uncommitted 변경 없음)
- [ ] `/flow-verify` 통과
- [ ] `/flow-docs` 완료 (`docs:generated` 상태)
- [ ] `config.git.{pushRemote, pullRemote, baseBranch}` 설정 확인

## git config: Remote 설정

| Config 필드 | 기본값 | 설명 |
|---|---|---|
| `config.git.pushRemote` | `origin` | 브랜치를 push할 remote |
| `config.git.pullRemote` | `origin` | base branch를 pull할 remote (fork 사용 시 `upstream`) |
| `config.git.baseBranch` | 없음 (미설정이면 정지) | PR base branch |
| `config.git.branchPattern` | `^(feature\|fix\|chore)/` | 유효 브랜치 패턴 |

기준 브랜치는 `dev-context.js resolve-base`가 토픽 기록(`baseBranch`) → `config.git.baseBranch` 순서로 정하고, 처음 사용할 때 토픽에 고정한다(이후 config를 바꿔도 그 토픽에는 기록 값을 쓴다).

**Private Fork 설정 예시:**
```bash
node .harness/scripts/dev-context.js set-field --field=config.git.pullRemote --value=upstream
```

## Feature Implementation Workflow

```
/flow-spec → /flow-plan → /flow-impl (repeat) → /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

1. **Plan first** — planner agent로 implementation-plan.md 작성. Task별 `**Commit**` 섹션 포함.
2. **TDD approach** — tdd-specialist agent, RED-GREEN-REFACTOR, 80%+ coverage.
3. **Code review** — code-reviewer agent를 구현 직후 자동 호출.
4. **Commit per Task** — 각 Task 완료 시 plan의 `**Commit**` 메시지로 commit.
5. **Docs + PR** — `/flow-docs`로 참조 문서 확정 후 `/flow-pr`로 publish.
