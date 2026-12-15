# Review Adversarial Workflow

> `/flow-review`가 code-reviewer, security-reviewer, adversarial-review 세 리뷰어를 순서에 따라 실행하고 결과를 `review-report-<timestamp>.md`로 저장하는 워크플로우.

## 개요

`/flow-review`는 구현 완료 후 PR 전 단계에서 실행한다. code-reviewer와 security-reviewer는 병렬로 실행되고, adversarial-review는 CRITICAL·HIGH 수정이 완료된 후 순차적으로 실행된다. 세 리뷰어의 결과와 처리 결과(`## Resolution`)는 로컬 폴더의 `<localDir>/review-report-<YYMMDDHHmmss>.md`(`docs/_local/topics/<topic>/`)에 저장되며, `/flow-done`이 로컬 폴더를 삭제할 때 함께 지워진다.

## 구조

### 관련 파일

| 파일 | 역할 |
|---|---|
| `.claude/skills/flow-review/SKILL.md` | `/flow-review` 실행 흐름 정의 |
| `.harness/contracts/review-report.md` | review-report 파일 포맷 계약 |
| `.claude/skills/flow-done/SKILL.md` | 로컬 폴더(`review-report-*.md` 포함) 삭제 |

### review-report 파일

```
<localDir>/review-report-<YYMMDDHHmmss>.md
```

`<localDir>`은 `dev-context.js read --topic=<topic> --field=localDir`의 출력(`docs/_local/topics/<topic>`)이다. 읽기가 실패하거나 비어 있으면 보고서를 쓰지 않고 정지하며, 폴더가 없으면 `mkdir -p`로 만든 뒤 쓴다. 타임스탬프 포맷은 `YYMMDDHHmmss` (sibling 계약 `spec-review`, `plan-review`와 동일). 파일은 git-ignored `docs/_local/` 하위에 저장된다.

## 동작

### `/flow-review` 실행 흐름

| Step | 내용 |
|---|---|
| 1 | Gate Check: `impl:in-progress` 상태 확인 |
| 2 | 모든 Story 완료 확인 (`currentStory=null`, 미체크 Story 헤더·nested Task 0건). `grep -nE "^### \[ \]|^- \[ \] T"` 로 두 조건을 동시 검사한다. |
| 3 | `resolve-base --topic=<topic> --pin`으로 기준 브랜치 결정(미설정·오류면 상태를 바꾸지 않고 멈추므로 다시 실행할 수 있다) → `review:in-progress` 전환 + `SAVED_SHA = git rev-parse HEAD` 캡처 |
| 4 | 변경 범위 식별 (Step 3의 기준 브랜치, `config.git.pullRemote`) |
| 5 | code-reviewer + security-reviewer **병렬** 실행. code-reviewer는 코드 품질뿐 아니라 plan 내 모든 Story `**Commit**` 필드에 대해 워크플로우 노출 패턴(슬래시 커맨드·서브에이전트·스킬 이름)을 일괄 점검하여 WARNING만 출력한다 — 자동 수정·차단 없음. 정책 정의는 [commit-pr-message-policy.md](../commit-pr-message-policy.md) 참조. |
| 6 | 이슈 분류(CRITICAL/HIGH/MEDIUM/LOW) → CRITICAL·HIGH 수정 → review-fix commit |
| 7 | adversarial-review **순차** 실행 (활성화 조건 충족 시) |
| 8 | Resolution 산출 (`git log SAVED_SHA..HEAD` 커밋 본문의 이슈 줄 대조) |
| 9 | review-report 파일 저장 — 작성 직전 `.harness/contracts/review-report.md`를 읽고 그 형식을 그대로 따른다 |
| 10 | Completion Report 출력 |

### adversarial-review 활성화 조건

아래 순서로 평가하며 첫 매치만 적용한다. 미정의/빈값은 `false`로 취급한다.

`config.codex.available`·`config.codex.authenticated` 값은 `codex-session-detection` 시스템이 세션 시작 시 캐싱한다. 캐시 스키마·TTL·갱신 방법은 `codex-session-detection.md` 참조.

| 조건 | skipReason | 경고 |
|---|---|---|
| `config.review.adversarial_enabled=false` 또는 미정의 | `disabled` | 없음 (정상 opt-out) |
| `config.codex.available=false` | `codex unavailable` | 출력 |
| `config.codex.authenticated=false` | `codex not authenticated` | 출력 |
| 모두 true → companion 경로 해결 실패 | `companion not found` | 출력 |
| 모두 true → companion 비-0 exit | `companion exited non-zero` | 출력 |

활성화 방법 (기본값 false, 명시적 opt-in 필요):
```bash
node .harness/scripts/dev-context.js set-field \
  --field=config.review.adversarial_enabled --value=true
```

### Resolution 산출

심각도가 아니라 이슈별 근거로 상태를 정한다. review-fix commit은 본문에 자신이 고친 이슈를 `- <키> <설명>` 한 줄씩 적고(키는 언어와 무관하게 `[<리뷰어>] <file>:<line>`, 위치가 없으면 `[<리뷰어>] ` 뒤에 리뷰어 원문 앞 60자를 그대로)(squash 병합 PR도 같은 줄을 커밋 메시지에 둔다), `SAVED_SHA`(Step 3 캡처)..HEAD 범위의 커밋 본문과 대조한다.

| 조건 | `status` | `evidence` |
|---|---|---|
| 범위 안 커밋 본문에 그 이슈의 `- <키>` 줄이 있다 | `fixed` | 그 커밋의 짧은 SHA |
| 사용자가 이번 리뷰에서 고치지 않겠다고 사유와 함께 밝혔다(묻지 않고 추론하지 않는다) | `wontfix` | 사용자의 사유 |
| 그 밖 | `deferred` | `—` |

이슈를 적은 커밋 없이 `fixed`로 기록하지 않는다. 리뷰 수정이 외부 PR의 squash 커밋 하나로 들어와도 본문의 이슈 줄로 항목별 상태를 구분한다.

severity가 명시되지 않은 adversarial-review 이슈(설계 challenge 등)는 `## Resolution` 표에서 제외하고 `## Adversarial Review` 원문 섹션에 보존한다.

### review-report 포맷

`.harness/contracts/review-report.md`가 필수 구조를 정의하는 유일한 원본이다. `flow-review` SKILL은 형식 블록을 복제하지 않고 각 섹션을 채울 값만 기술한다. 제목·표 헤더는 영어로 고정한다.

```markdown
# Review Report
- topic / timestamp / baseBranch

## Reviewers
| reviewer | status | skipReason |

## Code Review      ← code-reviewer 원문
## Security Review  ← security-reviewer 원문
## Adversarial Review  ← companion stdout 또는 "skipped: <skipReason>"

## Resolution
| issue (80자 이내) | severity | reviewer | status | evidence |
```

## 제약사항

- adversarial-review 결과를 CRITICAL/HIGH/MEDIUM으로 재분류하지 않는다 — 원문 그대로 보존
- review-report를 `docs/specs/`(git-tracked)에 저장하지 않는다 — 민감한 이슈 내용 노출 방지
- `/flow-review` 자동 재실행 루프 없음 — 사용자가 직접 재실행
- `/codex:adversarial-review` 신규 명령 없음 — 플러그인 기존 companion 재사용
- `config.review.adversarial_enabled=false` opt-out 시 경고 없음
