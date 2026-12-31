# Review Adversarial Workflow

> `/flow-review`가 code-reviewer, security-reviewer, adversarial-review 세 리뷰어를 회차 단위로 실행하고, 중단돼도 저장된 기록에서 이어 가며, 결과를 `review-report-<timestamp>.md`로 저장하는 워크플로우.

## 개요

`/flow-review`는 구현 완료 후 PR 전 단계에서 실행한다. code-reviewer와 security-reviewer는 병렬로 실행되고, adversarial-review는 CRITICAL·HIGH 수정이 완료된 후 순차적으로 실행된다. 세 리뷰어의 결과와 처리 결과(`## Resolution`)는 로컬 폴더의 `<localDir>/review-report-<YYMMDDHHmmss>.md`(`docs/_local/topics/<topic>/`)에 저장되며, `/flow-done`이 로컬 폴더를 삭제할 때 함께 지워진다.

리뷰는 **회차**로 진행한다. 한 회차는 시작 커밋(토픽 필드 `reviewStartSha`)과 리뷰어 출력·결정을 보관하는 회차 폴더를 가진다. 실행이 중간에 멈추면 다음 실행이 이 기록에서 상태 전환 없이 이어 간다. 리뷰는 Step 9가 보고서 파일을 쓰고 **그다음에** 그 경로를 `reviewReport` 토픽 필드에 기록해야 완료다.

## 구조

### 관련 파일

| 파일 | 역할 |
|---|---|
| `.claude/skills/flow-review/SKILL.md` | `/flow-review` 실행 흐름 정의 |
| `.claude/skills/flow-review/templates/messages.<lang>.md` | 사용자 대면 메시지 카탈로그 (ko·en) |
| `.harness/contracts/review-report.md` | review-report 파일 포맷·회차 폴더·Resolution 알고리즘 계약 |
| `.claude/skills/flow-done/SKILL.md` | 로컬 폴더(`review-report-*.md`, `review-run/` 포함) 삭제 |

### review-report 파일

```
<localDir>/review-report-<YYMMDDHHmmss>.md
```

`<localDir>`은 `dev-context.js read --topic=<topic> --field=localDir`의 출력이며 정확히 `docs/_local/topics/<topic>`이어야 한다. 파일은 git-ignored `docs/_local/` 하위에 저장된다. `<YYMMDDHHmmss>`는 보고서를 쓸 때 한 번 실행한 `date +%y%m%d%H%M%S`(로컬 시간) 출력이며 sibling 계약 `spec-review`, `plan-review`와 같은 포맷이다.

### 토픽 필드

| 필드 | 의미 |
|---|---|
| `reviewStartSha` | 현재 회차의 시작 커밋. 회차 폴더 이름이자 Resolution의 커밋 범위 시작점 |
| `reviewReport` | 완료 기록. 보고서 파일을 쓴 뒤에만 기록한다 |

`dev-context.js`는 토픽이 `spec`·`plan`·`impl` 단계로 전환될 때 두 필드를 지운다.

### 회차 폴더

```
<localDir>/review-run/<reviewStartSha>/
├── code-reviewer.md
├── security-reviewer.md
├── re-review-<n>-code-reviewer.md
├── re-review-<n>-security-reviewer.md
├── adversarial-review.md
├── adversarial-result.md
├── decisions.md
├── step6.done
└── step7.done
```

- 현재 `reviewStartSha`와 이름이 다른 폴더의 출력은 쓰지 않는다.
- **저장 규칙**: 모든 파일을 같은 폴더의 `<name>.tmp`에 먼저 쓰고 `mv "<name>.tmp" "<name>"`로 확정한다. `decisions.md`에 줄을 더할 때도 기존 내용 + 새 줄을 `decisions.md.tmp`에 쓴 뒤 `mv`한다. 재개 시 최종 이름의 파일만 저장된 것으로 보고, 남은 `*.tmp`는 지운 뒤 그 단계를 다시 한다.
- **단계 표식**: `step6.done`은 Step 6이 남은 CRITICAL·HIGH를 처리하고 재리뷰까지 끝냈을 때, `step7.done`은 Step 7이 수정 단계를 끝냈거나 skipped 결과를 기록한 직후에 쓴다.
- **`adversarial-result.md`**: 1행 `status: run` 또는 `status: skipped`, 2행 `reason: <skipReason>`(`run`이면 `reason: -`). companion이 비-0으로 끝났으면 다음 줄들에 stdout 일부를 덧붙인다. `run`이면 `adversarial-review.md`(companion 출력)를 먼저, `adversarial-result.md`를 그 뒤에 쓴다.
- **`decisions.md`**: 사용자가 이번 리뷰에서 고치지 않겠다고 사유와 함께 밝힌 이슈를 `- <key> wontfix: <reason>` 한 줄로 즉시 적는다. 사유를 묻거나 추론하지 않는다.

### review-report 포맷

`.harness/contracts/review-report.md`가 필수 구조를 정의하는 유일한 원본이다. `flow-review` SKILL은 형식 블록을 복제하지 않고 각 섹션을 채울 값만 기술한다. 제목·표 헤더는 영어로 고정한다.

```markdown
# Review Report
- topic / timestamp / baseBranch

## Reviewers
| reviewer | status | skipReason |

## Code Review      ← code-reviewer 원문 + 재리뷰 출력
## Security Review  ← security-reviewer 원문 + 재리뷰 출력
## Adversarial Review  ← companion stdout 또는 "skipped: <skipReason>" (비-0 종료면 뒤에 stdout 발췌)

## Resolution
| issue (80자 이내) | severity | reviewer | status | evidence |
```

`## Code Review`·`## Security Review`에는 저장된 원문 뒤에 해당 리뷰어의 `re-review-<n>-<reviewer>.md`가 `<n>` 오름차순으로 이어지고, 각각 앞에 `Re-review <n>:` 줄이 붙는다.

## 동작

### 게이트와 회차 입력

Step 1은 `phase:status`가 `impl:in-progress`나 `review:in-progress`가 아니면 멈춘다. 두 상태에서는 다른 확인·폴더 삭제·생성·상태 쓰기보다 먼저 **회차 입력** 세 가지를 한 번 읽고, 이후 단계는 다시 읽지 않는다.

| 입력 | 규칙 |
|---|---|
| `localDir` | 읽기 실패·빈 값이면 멈춘다. 값이 정확히 `docs/_local/topics/<topic>`이 아니어도 멈춘다. 두 경우 모두 `review-run/`을 지우거나 만들지 않고 상태도 쓰지 않는다 |
| `pullRemote` | `config.git.pullRemote`. 빈 값(exit 0)은 `origin` |
| `baseBranch` | `resolve-base --topic=<topic>`(고정하지 않음). 미설정이면 설정 안내 후 멈추고, 그 밖의 비-0이면 stderr를 보이고 멈춘다. 첫 실행은 새 회차 시작 직전(Step 3 동작 0)에 `--pin`으로 고정한다 |

`review:in-progress`에서는 완료 기록 `reviewReport`를 읽는다. 기록은 값이 `<localDir>/review-report-<12자리 숫자>.md` 형태(형식 검사)이고 그 파일이 존재할 때(파일 검사) 유효하다.

| `phase:status` | `reviewReport` | 동작 |
|---|---|---|
| `impl:in-progress` | — | Step 2(Story 완료 확인) 후 Step 3 (새 회차 시작, 첫 실행) |
| `review:in-progress` | 비어 있음 | **재개**. 상태 전환 없음 |
| `review:in-progress` | 값 있음, 형식·파일 검사 통과 | **완료된 회차** |
| `review:in-progress` | 값 있음, 형식 또는 파일 검사 실패 | **잘못된 기록** — 이유(형식 불일치/파일 없음)를 알리고 기록을 비운 뒤 재개 |
| (그 밖) | — | 게이트 실패 메시지 후 정지 |

### 완료된 회차

아무것도 출력하기 전에 보고서 뒤에 만든 커밋이 있는지 확인해 권장 옵션을 정한다. 보고서 시각은 파일 이름의 12자리다. HEAD의 committer date를 같은 형식·로컬 시간으로 읽는다.

```bash
git log -1 --format=%cd --date=format-local:%y%m%d%H%M%S HEAD
```

명령이 실패하면 보고서 경로와 오류를 출력하고 멈춘다. 성공하면 두 값을 12자 문자열로 비교하고, 아래 본문을 모두 보여 준 뒤 다음 턴에서 재리뷰 여부를 묻는다([show-then-ask.md](../show-then-ask.md)).

| 비교 | 본문 | 선택지 순서 |
|---|---|---|
| HEAD가 더 큼 (보고서 뒤 커밋 있음) | 보고서 경로(`REPORT_RECORDED`), `REPORT_STALE` 안내 | RUN (Recommended), KEEP |
| 그 밖 | 보고서 경로(`REPORT_RECORDED`) | KEEP (Recommended), RUN |

- KEEP: 기존 보고서를 유지하고 `/flow-verify`를 안내한 뒤 멈춘다.
- RUN: Step 3 동작 1~3을 실행(상태 전환 없음, Step 2와 동작 0·4는 건너뜀)하고 Step 4로 간다.

**한계**: 보고서보다 먼저 다른 곳에서 만든 뒤 나중에 pull·merge·다른 worktree로 들어온 커밋은 committer date가 보고서보다 앞서므로 감지하지 못한다. 이 검사는 권장 옵션만 바꾸며 선택은 사용자가 한다.

### Step 3 — 새 회차 시작

회차 입력을 읽은 뒤 리뷰어를 부르기 전에 다음 순서로 실행한다. 각 동작은 앞 동작이 성공했을 때만 진행하며, 실패하면 명령 실패를 알리고 멈춘다.

| 동작 | 내용 |
|---|---|
| 0 | 첫 실행만: `resolve-base --topic=<topic> --pin`. 비-0이거나 출력이 Step 1의 `<baseBranch>`와 다르면 멈춘다 |
| 1 | `review-run/` 전체를 지우고(`rm -rf`) 사라졌는지 확인(`test ! -e`). 확인에 실패하면 시작 커밋을 쓰지 않는다 |
| 2 | `git rev-parse HEAD`로 시작 커밋을 구해 `reviewStartSha`에 기록 |
| 3 | `reviewReport`를 `null`로 비움 |
| 4 | 첫 실행만: `update-state --phase=review --status=in-progress` |

**시작 커밋 규칙**: `reviewStartSha`를 쓰는 모든 경로(새 회차 시작, 대체 시작 커밋)는 먼저 `review-run/` 전체를 지우고 사라졌는지 확인한다. 그래서 회차 폴더는 자기 시작 커밋이 기록된 뒤에만 만들어지고, 새 시작 커밋이 이전과 같아도 이전 회차 출력이 새 회차의 입력이 되지 않는다.

중단 지점별 다음 실행:
- 첫 실행이 동작 4 전에 멈춤: 아직 `impl:in-progress`이므로 Step 2와 동작 0부터 다시 시작한다.
- 재리뷰가 동작 1·2에서 멈춤: `reviewReport`가 이전 보고서를 가리키므로 재리뷰 질문을 다시 묻는다.
- 동작 3 뒤에 멈춤: 동작 2에서 쓴 시작 커밋으로 **재개**한다.

### 재개

상태 전환 없이 `reviewStartSha`를 읽는다.

**`reviewStartSha`가 비어 있음** (필드 도입 전에 시작한 리뷰, 또는 전환 때 `dev-context.js`가 지운 기록): 저장된 출력을 쓰지 않는다. 다음 순서로 대체 시작 커밋을 정한다.
1. `git merge-base <pullRemote>/<baseBranch> HEAD`의 출력이 대체 시작 커밋이다.
2. `review-run/`을 지우고 확인한다(시작 커밋 규칙). 확인되지 않으면 기록하지 않는다.
3. `reviewStartSha`에 기록한다.
4. 재개 안내 후 Step 4로 간다. 회차 폴더가 새것이므로 Step 5가 두 리뷰어를 모두 부른다.

`dev-context.js read`는 저장된 값을 검사하지 않으므로, 값이 있으면 경로나 명령에 쓰기 전에 `^[0-9a-f]{40}$` 형식과 `git cat-file -e '<sha>^{commit}'`로 커밋 존재를 확인한다. 하나라도 실패하면 `review-run/`을 건드리지 않고 상태도 쓰지 않은 채 멈춘다. 다시 시작하려면 `reviewStartSha`를 `null`로 비우고 재실행해 위 대체 시작 커밋 경로로 간다.

**`reviewStartSha`가 있음**(위 확인 통과): 재개 안내 후 회차 폴더의 남은 `*.tmp`를 지우고, 저장된 출력으로 재개 지점을 고른다.

| 저장된 리뷰어 출력 | 재개 지점 |
|---|---|
| `code-reviewer.md`와 `security-reviewer.md` 모두 있음 | Step 4·5를 건너뛰고 저장된 출력을 쓴다. 아래 단계 표식 표로 이어 간다 |
| 하나라도 없음 | Step 4, 그다음 Step 5가 출력이 없는 리뷰어만 부른다 |

| 단계 표식 | 동작 |
|---|---|
| `step6.done` 없음 | Step 6 재개 모드: 결정 대조 후 남은 이슈를 처리하고, 남은 이슈가 없어도 재리뷰를 실행한다(수정 커밋 직후 중단한 실행과 재리뷰까지 끝낸 실행을 구분할 기록이 없다). 그다음 `step6.done`을 쓰고 Step 7로 |
| `step6.done`만 있음 | Step 6을 건너뛰고 Step 7로 |
| 둘 다 있음 | Step 8로 |

### 결정 대조 (Decision reconciliation)

저장된 출력에서 수정 단계가 시작될 때 실행한다: 재개가 Step 6에 들어갈 때(대상 출력은 `code-reviewer.md`, `security-reviewer.md`, 저장된 모든 `re-review-<n>-*.md`)와, Step 7이 `adversarial-result.md`가 `status: run`인 상태로 수정 단계에 들어갈 때(대상 출력은 `adversarial-review.md`).

1. 추적 토픽 폴더를 뺀 미커밋 변경을 확인한다.
   ```bash
   git status --short -- . ':(exclude)docs/topics/<topic>'
   ```
   추적 폴더 `docs/topics/<topic>/`를 뺀 이유는 계획의 마지막 진행 표시가 리뷰 동안 의도적으로 미커밋으로 남기 때문이다(`/flow-docs`가 폴더와 함께 지운다). 출력이 있으면 변경 목록을 모두 보여 주고 다음 턴에서 `UNCOMMITTED_FIX` 질문을 한다.
   - FIX(Recommended): 남은 이슈의 수정 작업이므로 마무리해 review-fix 커밋에 넣는다.
   - UNRELATED: 그 경로를 스테이징하지 않아 모든 review-fix 커밋에서 뺀다.
2. 대상 출력의 이슈를 키와 함께 나열하고, `git log <reviewStartSha>..HEAD --format='%h%n%B'`의 커밋 본문에 `- <key>`로 시작하는 줄이 있는 이슈와 `decisions.md`에 `- <key> wontfix:` 줄이 있는 이슈를 뺀다.
3. 남은 이슈만 해당 단계의 수정 규칙으로 처리한다.

### `/flow-review` 실행 흐름

| Step | 내용 |
|---|---|
| 1 | Gate Check, 회차 입력 읽기, 게이트 표 적용 (위 절) |
| 2 | 모든 Story 완료 확인 (`currentStory=null`, 미체크 Story 헤더·nested Task 0건). `grep -nE "^### \[ \]\|^- \[ \] T" <plan>`으로 두 조건을 동시 검사한다. 대상은 추적 계획 `docs/topics/<topic>/implementation-plan.md`다 |
| 3 | 새 회차 시작 (위 절) |
| 4 | 변경 범위 식별: `git diff <pullRemote>/<baseBranch>...HEAD`, `git log ... --oneline` |
| 5 | 회차 폴더를 만들고 출력이 없는 리뷰어를 **병렬**로 호출. 각 출력은 반환 즉시 저장 규칙대로 저장한다. code-reviewer는 코드 품질뿐 아니라 plan 내 모든 Story `**Commit**` 필드의 워크플로우 노출 패턴(슬래시 커맨드·서브에이전트·스킬 이름)을 일괄 점검하여 WARNING만 출력한다 — 자동 수정·차단 없음. 정책은 [commit-pr-message-policy.md](../commit-pr-message-policy.md) 참조 |
| 6 | 이슈 분류(CRITICAL/HIGH/MEDIUM/LOW) → CRITICAL·HIGH 수정 → review-fix commit → 재리뷰 → `step6.done` |
| 7 | adversarial-review **순차** 실행 (활성화 조건 충족 시) → `step7.done` |
| 8 | Resolution 산출 (`git log <reviewStartSha>..HEAD` 커밋 본문의 이슈 줄 대조) |
| 9 | review-report 파일 저장 후 `reviewReport` 기록 |
| 10 | Completion Report 출력 (Step 9가 파일 쓰기와 기록을 모두 마친 경우에만) |

### Step 6 재리뷰

수정 뒤 변경 범위(`<pullRemote>/<baseBranch>...HEAD`, review-fix 커밋 포함)에 대해 code-reviewer와 security-reviewer를 같은 Language 줄 규칙·같은 점검 목록으로 병렬 재호출한다. 각 리뷰어는 CRITICAL·HIGH 수정을 확인하고 남았거나 새로 생긴 이슈를 같은 형식으로 보고한다.

- 각 리뷰어의 위임 프롬프트에 그 리뷰어의 이전 출력 경로(`<reviewer>.md`와 이미 저장된 `re-review-<n>-<reviewer>.md`)를 준다. 이전 출력에 이미 나온 이슈는 수정 커밋으로 줄이 움직였어도 가장 먼저 나온 출력의 위치 문구(위치가 없으면 이슈 원문 앞 60자)를 그대로 복사해 보고하게 하여 이슈 키가 유지된다. 이전 출력에 없는 이슈만 현재 위치를 쓴다.
- 출력은 반환 즉시 `re-review-<n>-<reviewer>.md`로 저장한다. `<n>`은 두 리뷰어를 호출하기 직전에 한 번만 정한다(회차 폴더에 저장된 `re-review-<n>-*.md`의 최대 `<n>` + 1, 없으면 1). 같은 재리뷰의 두 출력은 같은 `<n>`을 쓴다. `code-reviewer.md`·`security-reviewer.md`는 덮어쓰지 않는다.
- 재리뷰가 보고한 CRITICAL·HIGH는 원래 이슈와 같은 수정 규칙으로 처리하고, Step 8은 재리뷰 출력도 읽는다.

### 수정 커밋 규칙

- 모든 수정은 별도 commit이다. plan의 `**Commit**` 필드를 amend하거나 덮어쓰지 않는다.
- **명시 경로 스테이징**: 각 review-fix 커밋은 이슈를 위해 바꾼 파일을 `git add -- <path>`로 하나씩 스테이징한다. `git add -A`·`git add .`·`git commit -a`는 쓰지 않는다. 추적 토픽 폴더 `docs/topics/<topic>/` 아래는 스테이징하지 않는다(계획의 진행 표시는 리뷰 수정이 아니다).
- 커밋 본문에 고친 이슈를 `- <키> <설명>` 한 줄씩 적는다(squash 병합 PR도 같은 줄을 커밋 메시지에 둔다). 키는 언어와 무관하게 `[<리뷰어>] <file>:<line>`이고, 위치가 없으면 `[<리뷰어>] ` 뒤에 리뷰어 원문 앞 60자를 그대로 쓴다.
- `wontfix`는 사용자가 이번 리뷰에서 사유와 함께 고치지 않겠다고 직접 밝힌 경우에만 `decisions.md`에 즉시 기록한다.

### adversarial-review 활성화 조건

결과 파일이 있으면 설정을 읽지 않고 그 결과를 따른다.

| `adversarial-result.md` | 동작 |
|---|---|
| 없음 | 남은 `adversarial-review.md`를 지우고 아래 활성화 조건을 처음부터 평가 |
| `status: run` | 설정·조건·companion 호출 없이 저장된 `adversarial-review.md`로 수정 단계 진입 |
| `status: skipped` | 설정·조건·companion 호출 없이 `step7.done`을 쓰고 Step 8로. Step 9는 기록된 사유를 쓴다 |

skipped로 끝나는 모든 결과(조건 1~3, invalid baseBranch, companion 미발견, companion 비-0 종료)는 `adversarial-result.md`를 먼저, `step7.done`을 그다음에 쓰고 Step 8로 간다.

아래 순서로 평가하며 첫 매치만 적용한다. 미정의/빈 값은 `false`로 취급한다.

`config.codex.available`·`config.codex.authenticated` 값은 `codex-session-detection` 시스템이 세션 시작 시 캐싱한다. 캐시 스키마·TTL·갱신 방법은 `codex-session-detection.md` 참조.

| 조건 | skipReason | 경고 |
|---|---|---|
| `config.review.adversarial_enabled=false` 또는 미정의 | `disabled` | 없음 (정상 opt-out) |
| `config.codex.available=false` | `codex unavailable` | 출력 |
| `config.codex.authenticated=false` | `codex not authenticated` | 출력 |
| `baseBranch`가 `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$`에 맞지 않거나 `..` 포함 | `invalid baseBranch` | 출력 |
| 모두 true → companion 경로 해결 실패 | `companion not found` | 출력 |
| 모두 true → companion 비-0 exit | `companion exited non-zero` | 출력 |

활성화 방법 (기본값 false, 명시적 opt-in 필요):
```bash
node .harness/scripts/dev-context.js set-field \
  --field=config.review.adversarial_enabled --value=true
```

companion이 exit 0이면 출력을 `adversarial-review.md`에 쓰고 `adversarial-result.md`를 `status: run`으로 쓴다. 비-0이면 `adversarial-review.md`를 쓰지 않고 skipped로 기록한다. `run`이면 Step 6과 같은 규칙으로 CRITICAL·HIGH를 review-fix 커밋으로 반영하고 `step7.done`을 쓴 뒤 Step 8로 간다. 수정 단계는 결정 대조로 시작한다.

### Resolution 산출

심각도가 아니라 이슈별 근거로 상태를 정한다. 이슈 목록은 회차 폴더의 저장된 출력에서 만든다: `code-reviewer.md`, `security-reviewer.md`, `re-review-<n>-*.md`(`<n>` 오름차순), 그리고 `adversarial-result.md`가 `run`이면 `adversarial-review.md`. 키가 여러 출력에 나오면 한 번만 올리고 심각도는 먼저 나온 출력을 따른다. 중단 전에 고친 이슈도 저장된 출력에 남으므로 심각도와 함께 표에 나온다. 커밋 범위는 `git log <reviewStartSha>..HEAD --format='%h%n%B'`다. 이 명령(결정 대조의 같은 명령 포함)이 실패하면 보고서를 쓰지 않고 멈춘다.

| 조건 | `status` | `evidence` |
|---|---|---|
| 범위 안 커밋 본문에 그 이슈의 `- <키>` 줄이 있다 | `fixed` | 그 커밋의 짧은 SHA (여러 개면 최신) |
| `decisions.md`에 `- <키> wontfix: <사유>` 줄이 있다 | `wontfix` | 사용자의 사유 |
| 그 밖 | `deferred` | `—` |

이슈를 적은 커밋 없이 `fixed`로 기록하지 않는다. 리뷰 수정이 외부 PR의 squash 커밋 하나로 들어와도 본문의 이슈 줄로 항목별 상태를 구분한다. severity가 명시되지 않은 adversarial-review 이슈(설계 challenge 등)는 `## Resolution` 표에서 제외하고 `## Adversarial Review` 원문 섹션에 보존한다.

### 보고서 저장과 완료

1. `.harness/contracts/review-report.md`를 읽고 형식을 그대로 따른다. `## Resolution`의 이슈 요약은 docs 언어로 쓰고, 리뷰어 출력은 그대로 복사한다.
2. `mkdir -p "<localDir>"` 후 `review-report-<YYMMDDHHmmss>.md`를 쓴다. 파일 쓰기가 실패하면 멈춘다.
3. 파일을 쓴 **뒤에** `reviewReport`에 경로를 기록한다. 기록이 실패하면 완료 메시지를 내지 않고 멈춘다. 보고서 파일은 기록 없이 남고, 다음 실행은 재개로 저장된 회차 기록에서 새 보고서를 쓴다.
4. `review-run/`은 Step 9와 그 뒤에서 지우지 않는다. `/flow-done`이 로컬 토픽 폴더와 함께 지운다.
5. Step 10은 파일 쓰기와 기록이 모두 끝났을 때만 심각도별 남은 이슈 수와 adversarial 결과, 보고서 경로를 출력한다.

## 제약사항

- adversarial-review 결과를 CRITICAL/HIGH/MEDIUM으로 재분류하지 않는다 — 원문 그대로 보존
- review-report를 `docs/specs/`(git-tracked)에 저장하지 않는다 — 민감한 이슈 내용 노출 방지
- `/flow-review` 자동 재실행 루프 없음 — 사용자가 직접 재실행
- `/codex:adversarial-review` 신규 명령 없음 — 플러그인 기존 companion 재사용
- `config.review.adversarial_enabled=false` opt-out 시 경고 없음
- 회차 폴더의 파일은 저장 규칙(`.tmp` 후 `mv`)을 따르며, 현재 `reviewStartSha`와 다른 이름의 폴더 출력은 입력으로 쓰지 않는다
- 완료된 회차의 보고서 이후 커밋 감지는 committer date 비교이므로, 보고서보다 먼저 만든 커밋이 나중에 들어온 경우는 감지하지 못한다 (권장 옵션만 영향)

## Decisions

| Decision | Rationale |
|---|---|
| 리뷰 완료 판정: `reviewReport` 필드와 그 파일의 존재 | 보고서 파일명 타임스탬프의 시간대가 정해져 있지 않아(#121) 시각 비교로 회차를 판정할 수 없다. 스펙 리뷰의 `specReview`와 같은 방식이다 |
| 재개 지점: 리뷰어 출력이 저장돼 있으면 Step 5를 건너뛰고 단계 완료 표식(`step6.done`·`step7.done`)에 따라 Step 6·7·8 중 한 곳부터, 아니면 Step 4부터(저장되지 않은 리뷰어만 호출) | 커밋 본문의 `- <key>` 줄만으로는 이슈의 심각도와 요약을 되살릴 수 없다(`.harness/contracts/review-report.md`는 이슈 목록을 먼저 만들고 커밋에서 키를 대조한다). 리뷰어 출력을 단계 결과로 저장해 두면 중단 전 이슈 목록이 그대로 복원된다(리서치 보고서 §1의 완료 단계 결과 저장) |
| 시작 기록 순서: `review-run/` 삭제 → 시작 커밋 기록 → 완료 기록 비우기 → (첫 실행이면) 전이 | 첫 실행은 전이 전 어디서 끊겨도 `impl:in-progress`로 남아 처음부터 다시 한다. 재리뷰는 완료 기록을 비우기 전에 끊기면 이전 보고서가 유효한 채 남고, 비운 뒤에는 이번 회차의 시작 커밋이 이미 기록돼 있다. 삭제를 기록보다 먼저 하므로 같은 커밋으로 재리뷰해도 이전 출력과 결정이 남지 않는다 |
| 완료 기록 순서: 보고서 파일을 쓴 뒤 `reviewReport` 기록 | 어느 지점에서 끊겨도 완료로 잘못 보이지 않는다 |
| 저장 출력의 회차 판정: 회차 폴더 이름을 `reviewStartSha`로 하고, `reviewStartSha`를 쓰기 직전마다 `review-run/`을 통째로 지운다 | 같은 커밋이 두 회차의 시작 커밋이 될 수 있다(HEAD가 그대로인 재리뷰, 이전 회차와 같은 merge-base). 쓰기 전에 지우면 회차 폴더는 지금 값을 기록한 뒤에만 생겨, 폴더 이름 비교만으로 회차를 판정할 수 있다 |
| Step 6 재검토의 재개: 완료 표식(`step6.done`)이 없으면 재검토를 다시 한다 | 수정 커밋과 재검토 완료 사이를 구별하는 기록을 따로 두지 않는다. 재검토는 읽기 전용이라 다시 해도 결과가 바뀌지 않고, 표식 하나로 단계 경계가 정해진다 |
| adversarial 결과 기록: 상태·사유를 `adversarial-result.md`에 남기고, 결과 파일이 있을 때만 재사용한다. `skipped`도 재사용한다 | 출력 파일만 보면 비정상 종료의 일부 stdout을 성공 출력으로 오인할 수 있다. 결과 파일을 출력 뒤에 쓰면 그 파일의 존재가 호출 완료를 뜻한다. 건너뜀을 다시 평가하면 재개 때 판정이 바뀔 수 있다 |
| 회차 파일 저장: 임시 이름에 다 쓴 뒤 최종 이름으로 옮기고, 최종 이름의 파일만 재개 입력으로 쓴다 | 같은 파일 시스템 안의 이름 바꾸기는 원자적이라, 최종 이름의 존재가 "끝까지 쓰였음"을 뜻한다. 파일 내용에 끝 표식을 넣어 검사하는 것보다 판정이 단순하다 |
| 하위 토픽 범위 보존: `splitTopics` 기록 전에 부모 `localDir`의 `split-plan.md`에 이름별 범위를 남긴다 | 이름만 남기면 재개 때 범위를 부모 스펙에서 다시 정리해야 하고, 그 결과가 승인 때 보여 준 범위와 같다는 보장이 없다. 부모 `localDir`은 분할 정리의 마지막 단계에서 지워지므로 그때까지 남는다 |
| 커밋 이력 확인 실패: 상태를 바꾸지 않고 멈춘다 | 빈 출력만 보면 ref를 읽지 못한 실패가 "이력 없음"으로 분류돼, 커밋된 부모를 커밋 없이 지울 수 있다. 멈춘 자리는 재개 표가 다시 찾아온다 |
| 수정 결정의 복원: `fixed`는 커밋 키에서, `wontfix`는 결정 즉시 회차 폴더의 `decisions.md`에 기록 | `fixed`는 이미 커밋이 원장이다. `wontfix`의 이유는 지금 세션에만 있어 끊기면 사라지므로, 결정 시점에 남겨야 Step 8이 같은 판정을 낸다 |
| 이전 완료 기록 무효화: `dev-context.js`가 목표 `phase`가 `spec`·`plan`·`impl`인 `update-state`·`force-state` 전이에서 `reviewStartSha`와 `reviewReport`를 비운다 | `review:in-progress`로 들어오는 전이는 스킬 말고 사용자 명령으로도 일어날 수 있다. 스킬마다 정리하는 대신 상태 관리자 한 곳에서 비우면, 구현으로 돌아갔다 온 토픽이 이전 보고서로 `/flow-docs`를 통과하지 못한다 |
| 완료 기록 파일 없음: `/flow-review`가 기록을 비우고 재개한다 | 사용자가 로컬 폴더를 지운 경우 등이다. 저장된 리뷰어 출력도 같은 폴더에 있었으므로 재개는 Step 4부터가 된다 |
| 완료 뒤 재실행: 재리뷰 여부를 묻는다 | 수정 뒤 다시 보고 싶을 때 쓸 길을 두면서, 실수로 부른 실행이 리뷰를 다시 돌리지 않게 한다 |
| 이전 토픽의 시작 커밋: `reviewStartSha`가 없으면 기준 브랜치와의 merge-base | Story 커밋 본문에는 `- <key>` 줄이 없어 범위가 넓어져도 `fixed` 판정이 바뀌지 않는다 |
| `reviewStartSha` 형식: 40자리 소문자 hex | `git rev-parse HEAD` 출력과 같다. 다른 값이 들어가 `git log <sha>..HEAD`의 인자가 되는 것을 막는다 |
| 분할 검사 시점: 새 회차 시작 때, 이 토픽의 spec-review 보고서가 없을 때 | 첫 리뷰 전에 묻는다. 질문 도중 끊겨도 보고서가 아직 없으므로 다시 묻는다 |
| 분할된 부모 정리: 커밋 없이 두 폴더와 등록을 지운다 | 확정 전 초안은 기준 브랜치에 커밋되지 않는다 |
| 분할 도중 중단: 승인 때 부모의 `splitTopics`에 하위 토픽 목록을 먼저 기록하고, 재진입하면 Step 1의 첫 행에서 다시 묻지 않고 분할 재개로 간다 | 같은 질문을 다시 받으면 이름이 다른 중복 하위 토픽이 생길 수 있다. 재개 판정을 Step 1에 두어야 부모 스펙 파일을 지운 뒤 끊긴 경우에도 초안 작성(Step 3)으로 빠지지 않는다 |
| 하위 토픽 인정 기준: 등록돼 있고 `splitFrom`이 부모 이름인 토픽만 분할로 만든 하위 토픽으로 센다. 등록과 `splitFrom` 기록은 `register-topic --split-from` 한 번의 쓰기로 한다 | 이름만 보면 승인 전부터 있던 같은 이름의 토픽을 생성 완료로 세고 부모 초안을 지울 수 있다. 두 번에 나눠 쓰면 그 사이의 중단이 충돌로 보인다 |
| 하위 토픽 소유권 확인 시점: 파일을 쓰기 전에 `register-topic --split-from`으로 등록한다 | 등록이 먼저면 이 분할이 만든 폴더는 항상 등록돼 있어, 등록되지 않은 같은 이름의 폴더를 다른 작업의 것으로 확정할 수 있다 |
| 하위 토픽 생성 완료: 등록돼 있고 `splitFrom`이 부모이며 `spec.md`와 `spec-decisions.md`가 모두 있을 때 | 초안이 있으면 부모 스펙 없이도 하위 토픽이 스스로 이어 갈 수 있다. 확정까지 기다리면 부모 정리가 하위 토픽의 리뷰 회차만큼 늦어진다 |
| 재분할: 분할로 만든 하위 토픽(`splitFrom` 있음)은 분할 검사를 하지 않는다 | 하위 토픽이 다시 분할되면 부모가 기다리는 이름이 사라져 생성 완료를 판정할 수 없다. 더 나눌 필요가 있으면 새 토픽으로 시작한다 |
| 커밋 없는 부모 삭제의 전제: 분할 검사 때와 정리 직전에 기준 브랜치와 `HEAD`에서 부모 폴더의 커밋 이력이 없는지 확인하고, 이력이 있으면 삭제 커밋을 만드는 **Retire the parent**로 보낸다 | 보고서가 없다는 사실만으로는 커밋된 적 없음을 보장하지 못한다(`force-state`로 되돌린 확정 토픽 등). 커밋된 부모를 작업 트리에서만 지우면 기준 브랜치에 문서가 남는다 |
| 이름 충돌: 후보에서 기존 이름을 빼고, 승인 직전에 다시 확인해 충돌하면 기록 없이 멈춘다. 분할 재개 중 충돌하면 부모를 지우지 않고 멈춘다 | 다른 토픽을 덮어쓰거나 부모 초안을 잃지 않는다 |
| 이전 토픽의 완료 기록: 이 변경 전에 보고서를 쓴 `review:in-progress` 토픽도 `/flow-review`를 한 번 더 실행해야 `/flow-docs`에 들어간다. `/flow-docs`가 멈출 때 안내 문구에 이 사정을 적는다 | 해당 토픽이 드물고, 일회성 등록 경로를 두면 "어느 보고서가 이번 리뷰인가"를 판정하는 규칙을 따로 유지해야 한다 |
