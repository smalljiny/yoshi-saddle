# harness 명세(gate·ctx·cmd·slot·obs) ↔ yoshi-saddle 요구사항별 대조

*작성: 2026-12-01 | SOURCE: `/Users/mario/Workspace/mario/harness/docs/specs/{gate,ctx,cmd,slot,obs}.md` (144개 REQ) | TARGET: `/Users/mario/Workspace/mario/yoshi-saddle/src/` | 1차 분석: `docs/research/harness-spec-adoption-20261201.md`*

## 0. 읽는 법

**경로 약어** (모두 `/Users/mario/Workspace/mario/yoshi-saddle/` 기준)

| 약어 | 경로 |
|---|---|
| `S` | `src/.claude/settings.json` |
| `H/` | `src/.claude/scripts/hooks/` |
| `SL` | `src/.claude/scripts/status-line.sh` |
| `DC` | `src/.harness/scripts/dev-context.js` |
| `SK/` | `src/.claude/skills/` |
| `PROV` | `src/.claude/skills/wf-worktree-context/scripts/provision.sh` |
| `DEPLOY` | `scripts/deploy-harness.sh` |
| `GUIDE` | `src/.harness/harness-guide.md` |

**TARGET 상태**: 있음(같은 효과가 있다) / 부분(일부만, 또는 모델 지시로만) / 없음 / 해당없음(전제가 되는 개념이 TARGET에 없다).
**도입 판단**: 도입 / 부분(줄여서 도입) / 보류(선행 작업 뒤 재검토) / 불필요(이미 충족했거나 TARGET 설계와 맞지 않는다).

**확인 수준**: TARGET 사실은 파일을 읽거나 명령을 실행해 확인한 것만 적었다. Claude Code 자체의 동작(훅 출력 채널, 설정 우선순위, 필드 단위)은 TARGET 파일로 검증할 수 없으므로 "CC 규약"으로 표시했다. 그 밖에 확인하지 못한 것은 "추정"이다.

**상태 집계**

| 명세 | REQ 수 | 있음 | 부분 | 없음 | 해당없음 |
|---|---|---|---|---|---|
| gate | 42 | 2 | 3 | 30 | 7 |
| ctx | 27 | 2 | 6 | 17 | 2 |
| cmd | 31 | 5 | 9 | 11 | 6 |
| slot | 21 | 2 | 10 | 9 | 0 |
| obs | 23 | 4 | 8 | 10 | 1 |
| 합계 | 144 | 15 | 36 | 77 | 16 |

**도입 판단 집계**

| 명세 | 도입 | 부분 | 보류 | 불필요 |
|---|---|---|---|---|
| gate | 9 | 13 | 7 | 13 |
| ctx | 11 | 11 | 2 | 3 |
| cmd | 4 | 7 | 1 | 19 |
| slot | 1 | 6 | 2 | 12 |
| obs | 8 | 10 | 0 | 5 |
| 합계 | 33 | 47 | 12 | 52 |

---

## 1. 요구사항별 대조표

### 1.1 gate.md (42)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-GATE-001 | 모든 훅을 `hook <이벤트>` 한 진입점·한 프로세스로 처리하고 상태 CLI와 판정 코드를 공유 | 없음 | `S:24-112` 이벤트마다 별도 node 스크립트 8종. 상태 읽기도 각자 구현(`H/session-start.js:18`, `H/session-logger.js:22`, `H/memory-persist.js:19`) | 부분 | 진입점 통합은 불필요. 공통 모듈 하나(stdin 파싱, 프로젝트 루트, dev-context 읽기)만 둔다 |
| REQ-GATE-002 | 훅은 `settings.local.json`에만 등록, 추적되는 `settings.json`은 건드리지 않음 | 없음 | 반대로 한다. `S:24`에 등록하고 `DEPLOY:481-509`가 `.claude/`를 통째로 복사(settings 병합 코드 없음, 제외는 `settings.local.json`뿐 `DEPLOY:382-384`) | 보류 | 대상 프로젝트의 기존 `settings.json`을 덮어쓴다. §2 N8 |
| REQ-GATE-003 | 훅을 셸 문자열이 아니라 실행 파일+인자 목록으로 등록 | 없음 | `S:30,41,50,58,71,80,89,99,107` 전부 셸 문자열 | 불필요 | macOS 전제. 다만 셸 문자열이어서 없는 변수가 빈 인자로 조용히 치환된 것이 D1의 원리다 |
| REQ-GATE-004 | 8개 이벤트 등록, 편집 매처 `Edit\|Write\|MultiEdit\|NotebookEdit`, 관문에만 `onFailure: block` | 부분 | `S:25,35,65,94` SessionStart·PostToolUse·PreToolUse·Stop만. UserPromptSubmit·SessionEnd 0건. PostToolUse 포맷·타입체크는 `Edit`만(`S:37,46`) | 부분 | 매처를 4종으로 넓힌다. 지금은 Write로 만든 새 파일이 포맷·타입체크 대상이 아니다 |
| REQ-GATE-005 | 거부는 PreToolUse·Stop에서만, 나머지 이벤트는 실패해도 막지 않음 | 있음 | 모든 훅이 `exit(0)`(`H/git-push-review.js:27`, `H/type-check.js:53`, `H/console-log-audit.js:63`, `H/suggest-compact.js:51`). 막는 훅이 하나도 없어서 충족 | 도입 | 관문을 넣을 때의 원칙으로 명문화 |
| REQ-GATE-006 | 허용=무출력+0, 거부=stderr에 사유·다음 할 일+2, 알림=`additionalContext`, `ask` 금지 | 없음 | 훅 8종 어디에도 `exit(2)`·`additionalContext`·`hookSpecificOutput` 없음(전 파일 읽음, grep 0건) | 도입 | §2 N1: 현재 훅의 출력 채널이 전부 무효 |
| REQ-GATE-007 | hook 종료 코드는 0과 2만 | 없음 | 위와 같음 | 도입 | 관문 훅에만 적용 |
| REQ-GATE-008 | 판정 실패(예외·입력 오류)면 거부 | 없음 | 반대. 모든 예외를 삼키고 0으로 종료(`H/session-start.js:37`, `H/memory-persist.js:30`, `H/session-logger.js:53`) | 부분 | v1은 fail-open+로그, 안정된 뒤 편집 관문만 fail-closed(§4.6) |
| REQ-GATE-009 | 훅도 상태 CLI와 같은 무결성·강등·잠금 규칙으로 상태를 읽음 | 없음 | `DC:71` `JSON.parse` 예외 미처리, 잠금·사본 없음(`DC:96-104`) | 보류 | 1차 S1·S2에 종속 |
| REQ-GATE-010 | 편집 대상 경로를 cwd 기준 절대 경로로 만들고 심볼릭 링크를 따라간 뒤 판정 | 없음 | 편집 PreToolUse에는 `suggest-compact.js`만 있음(`S:67-83`) | 도입 | realpath만 쓰면 주입 심링크(`PROV:90`)를 다른 worktree로 오판한다(§4.4-11) |
| REQ-GATE-011 | 저장소 밖 경로는 판정 없이 허용 | 없음 | — | 도입 | 메모리(`~/.claude/projects/…`), scratchpad가 여기 해당 |
| REQ-GATE-012 | 같은 저장소의 다른 worktree 편집 거부 | 없음 | 문서 규칙뿐(`SK/flow-worktree/SKILL.md:198`) | 도입 | hub와 worktree의 상태가 실제로 갈라져 있다: hub `spec:confirmed`, worktree `impl:in-progress`(두 `dev-context.json` 확인) |
| REQ-GATE-013 | 토픽 없는 worktree에서 저장소 안 편집 거부 | 없음 | — | 불필요 | TARGET은 토픽 없는 작업을 허용한다. flow-spec도 등록 전에 backlog에 쓴다(`SK/flow-spec/SKILL.md:145` 저장 → `:165` 등록) |
| REQ-GATE-014 | 파일 분류를 고정된 순서로 판정 | 없음 | — | 부분 | TARGET 경로 분류로 다시 정의(§4.2) |
| REQ-GATE-015 | 하네스 소유 파일은 모든 단계에서 편집 거부 | 없음 | — | 부분 | `dev-context.json`과, 하네스 저장소의 루트 사본만. 배포 프로젝트의 `.claude/`는 `/harness:learn`(`src/.claude/commands/harness/learn.md:9`)·skill-creator가 써야 해서 전면 거부할 수 없다 |
| REQ-GATE-016 | 변경 문서 폴더 안의 정해진 파일만 허용 | 없음 | — | 불필요 | `docs/_local`은 자유 파일 관행(`docs/_local/done/message-catalogs/extras/` 존재) |
| REQ-GATE-017 | 단계×분류 편집 허용 표 | 없음 | 게이트는 스킬 본문의 표(`SK/flow-impl/SKILL.md:88-94`). 스킬 밖 편집은 통제 없음 | 부분 | §4.3의 표 |
| REQ-GATE-018 | impl에서 spec·plan이 confirmed일 때만 코드 편집 | 없음 | `SK/flow-impl/SKILL.md:92`는 phase:status만 봄. 문서 해시 없음 | 보류 | 1차 R4·S1 뒤 |
| REQ-GATE-019 | 확정본(`docs/specs/`)·리뷰·증거는 CLI만 씀 | 없음 | 모델이 직접 쓴다(`SK/flow-docs/SKILL.md:218-221`, `SK/flow-review/SKILL.md:218`) | 불필요 | 1차 P7(장기) |
| REQ-GATE-020 | 보류 중 편집 거부 | 해당없음 | pause 개념 없음(flow 스킬·`DC` grep 0건) | 불필요 | |
| REQ-GATE-021 | 세션 점유 확인·잡기 | 해당없음 | 점유 개념 없음 | 불필요 | 1차 §5와 같음 |
| REQ-GATE-022 | 거부 안내에 경로·분류·단계·규칙·다음 할 일 | 없음 | — | 도입 | 관문 stderr 형식으로 채택(§4.5) |
| REQ-GATE-023 | 셸 명령을 문법으로 해석해 git·gh 판정 | 없음 | `H/git-push-review.js:9-11` `startsWith('git push')`, 그나마 인자가 빈 값 | 부분 | 구분자 분리 수준의 토큰화만 |
| REQ-GATE-024 | 환경 변수·`-C` 등 전역 옵션을 건너뛰고 git/gh 호출 찾기 | 없음 | 위와 같음. `cd x && git push`, `git -C x push`, `A=1 git push` 미탐 | 부분 | flow 스킬이 `git -C "$MAIN"`을 표준으로 쓴다(`SK/flow-worktree/SKILL.md:142,168`). `-C` 건너뛰기는 필수 |
| REQ-GATE-025 | 중첩 명령(`bash -c`, `eval`, heredoc) 판정 | 없음 | — | 부분 | 따옴표 heredoc 본문은 데이터로 본다. 커밋 메시지를 `<<'COMMIT_MSG'`로 넘기는 관행(`SK/flow-impl/SKILL.md:301`)이 오탐되면 안 된다 |
| REQ-GATE-026 | 이력 변경 git 명령 전부 거부 | 없음 | 스킬이 직접 실행(`SK/flow-impl/SKILL.md:300-301`, `SK/flow-pr/SKILL.md:161`, `SK/flow-docs/SKILL.md:233`) | 부분 | 전면 거부는 불가. `push --force`, `commit --amend`, `reset --hard`, `branch -D`, 기준 브랜치로의 직접 push만 |
| REQ-GATE-027 | git 별칭 풀이, 해석 불가면 거부 | 없음 | — | 보류 | 조건부 차단이 자리 잡은 뒤 |
| REQ-GATE-028 | 그 밖의 셸 명령은 단계와 무관하게 통과 | 있음 | 차단이 없어서 충족 | 도입 | 원칙으로 명문화 |
| REQ-GATE-029 | 셸 거부 안내에 대체 명령 | 없음 | `H/git-push-review.js:19-23` 체크리스트는 stdout+exit 0이라 모델에 가지 않음(CC 규약) | 도입 | |
| REQ-GATE-030 | 커밋은 상태 CLI가 확인한 뒤에만 | 없음 | 커밋은 스킬 본문(`SK/flow-impl/SKILL.md:298-301`) | 불필요 | 1차 §5 |
| REQ-GATE-031 | 승인된 spec·plan만 커밋 | 해당없음 | spec·plan이 git-ignored(`.gitignore:7` `docs/_local/`)라 커밋되지 않음 | 불필요 | |
| REQ-GATE-032 | 작업 커밋의 스테이징 범위 확인 | 부분 | 모델 지시뿐: "Story 파일만 stage, `git add -A` 금지, 민감 패턴 확인"(`SK/flow-impl/SKILL.md:291-296`) | 보류 | 결정적 검사로 옮긴다면 "민감 파일·`docs/_local` staged 금지" 정도 |
| REQ-GATE-033 | 트리 해시와 일치하는 검사 통과 기록 확인 | 없음 | 1차 V1 | 보류 | V1과 함께 |
| REQ-GATE-034 | 커밋에 progress.md 갱신 포함 확인 | 부분 | Story 체크박스 갱신은 커밋 뒤 지시(`SK/flow-impl/SKILL.md:334-337`), 대상이 git-ignored | 불필요 | |
| REQ-GATE-035 | 커밋 트레일러(Refs/Harness/Task) | 없음 | 커밋 형식에 트레일러 없음(`src/.harness/rules/git-workflow.md` Commit Message Format) | 보류 | 1차 P4 |
| REQ-GATE-036 | 취소 정리 커밋 예외 | 해당없음 | cancel 없음 | 불필요 | |
| REQ-GATE-037 | 배치 실행 중 무단 Stop 거부 | 없음 | Stop 훅은 `console-log-audit`·`memory-persist`(`S:94-110`). 배치 플래그(`SK/flow-impl/SKILL.md:53-54`)를 읽는 훅 없음 | 부분 | 1차 G5. 선행 조건은 §3 C4 |
| REQ-GATE-038 | Stop을 막지 않는 경우(`stop_hook_active`, 판정 실패 등) | 없음 | `stop_hook_active` grep 0건 | 부분 | 037과 한 묶음 |
| REQ-GATE-039 | 복원 일지가 남은 동안 편집 거부 | 해당없음 | 변경 전 실행 없음 | 불필요 | |
| REQ-GATE-040 | ADR 파일 이름 규칙 | 해당없음 | `docs/decisions/` 없음 | 불필요 | 1차 P3을 도입하면 재검토 |
| REQ-GATE-041 | `gh`는 읽기 명령만 허용 | 없음 | 반대. `permissions.allow`에 `Bash(gh:*)`(`S:12`)라 모든 gh가 프롬프트 없이 실행 | 부분 | `gh pr merge`, `gh issue close/delete`, `gh repo delete`, GET이 아닌 `gh api`만 거부. `gh pr create/edit`(`SK/flow-pr/SKILL.md:174,186`)은 허용 |
| REQ-GATE-042 | 커밋 진행 중 편집 거부 | 해당없음 | `git.pending` 없음 | 불필요 | |

### 1.2 ctx.md (27)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-CTX-001 | 알림은 `hookSpecificOutput.additionalContext` JSON 하나, exit 0 | 부분 | `H/session-start.js:25-33` 평문 stdout, exit 0. SessionStart의 stdout은 컨텍스트에 들어가므로(CC 규약) 유일하게 채널이 맞는 훅 | 도입 | JSON으로 바꾸면 fixture 시험이 쉬워진다 |
| REQ-CTX-002 | 모든 `source`에서 같은 알림, 알릴 것이 없어도 알림 | 부분 | 매처 없이 등록(`S:25-33`)이라 모든 source에서 실행. 토픽이 없으면 무출력(`H/session-start.js:21`) | 도입 | 지금은 "알림 없음"과 "훅 고장"을 구분할 수 없다 |
| REQ-CTX-003 | 첫 줄 `[harness]`+기준 시각+"이전 알림은 지난 내용" | 없음 | 접두 `[Context restore]`, 시각 없음(`H/session-start.js:25`) | 도입 | compact·resume 뒤 낡은 알림과 구분 |
| REQ-CTX-004 | 20줄 상한과 줄 순서 | 있음 | 최대 4줄(`H/session-start.js:25-33`) | 도입 | 알림을 늘릴 때 상한을 명시 |
| REQ-CTX-005 | 알림 훅은 로컬만 읽음 | 부분 | 알림 자체는 로컬. 같은 훅이 codex companion `setup --json`을 실행(`H/session-start.js:45` → `src/.claude/scripts/codex/detect-and-cache.js:132`). 네트워크 사용 여부는 추정 | 부분 | 알림과 codex 감지를 분리(§2 N5) |
| REQ-CTX-006 | 알림 계산 실패 시 오류 한 줄을 내고 exit 0 | 없음 | `H/session-start.js:37` 예외 무시 | 도입 | 1차 G3 |
| REQ-CTX-007 | 알림 훅은 상태를 바꾸지 않음 | 없음 | 위반. SessionStart가 `config.codex.*`를 4번 나눠 쓴다(`detect-and-cache.js:27-43`). Stop 훅은 턴마다 `topics[].updatedAt`을 쓴다(`H/memory-persist.js:27-29`) | 도입 | §2 N5·N6 |
| REQ-CTX-008 | 기본 줄: 토픽·경로·단계·보류·점유·다음 할 일·읽을 것 | 부분 | topic, phase(status 없음), currentStory, plan 경로(`H/session-start.js:25-33`) | 도입 | status, hub/worktree 구분, spec 경로를 더한다 |
| REQ-CTX-009 | 다음 할 일 = 다음 전이의 미충족 조건 | 부분 | currentStory가 있을 때만 `/flow-impl`(`H/session-start.js:27-30`) | 도입 | phase:status → 다음 커맨드 표가 이미 있다(`src/.claude/rules/common/development-workflow.md` State Transition Summary) |
| REQ-CTX-010 | 읽을 것은 단계별 문서 경로만, 본문 없음 | 부분 | plan 경로만(`H/session-start.js:32`). 본문은 넣지 않음 | 도입 | spec 단계면 spec, impl이면 plan |
| REQ-CTX-011 | "delta가 확정본보다 우선" 줄 | 해당없음 | delta 모델 없음 | 불필요 | |
| REQ-CTX-012 | 주의 항목 11종을 정해진 순서로 | 없음 | — | 부분 | TARGET용 5종: ①훅 고장 ②dev-context 파싱 실패 ③stale 배치(`currentBatchRunning=true`) ④worktree로 넘긴 토픽을 hub에서 열었음 ⑤리뷰 중 끊김(`*:reviewing`) |
| REQ-CTX-013 | pr·done 단계의 남은 마무리 알림 | 없음 | — | 부분 | `pr:created`면 `/flow-done`, done 뒤 worktree가 남았으면 teardown. 메모리에 "worktree teardown 남음"이 수기로 적혀 있다 |
| REQ-CTX-014 | 알림 값은 `status`와 같은 코드로 계산 | 없음 | `H/session-start.js:18` 직접 `JSON.parse`. `DC`를 쓰지 않아 currentTask→currentStory 마이그레이션(`DC:81-92`)도 건너뜀 | 도입 | `DC`에 `status --json`을 두고 훅이 import |
| REQ-CTX-015 | 토픽 없는 worktree에서 토픽 목록 한 줄 | 없음 | — | 부분 | hub에서 `<repo>.worktrees/*`의 dev-context를 읽어 한 줄 |
| REQ-CTX-016 | 손상된 토픽 worktree 알림 | 없음 | — | 보류 | |
| REQ-CTX-017 | 세션 시작 때 설치 상태 8종 확인 | 없음 | 가장 가까운 것은 수동 `/harness:audit`. 파일 존재·문자열 포함만 본다(`src/.claude/scripts/harness-audit.js:104-128,391`) | 부분 | 3종만: 훅 자가 진단(§2 N14), 로그 폴더, `codex`·`gh` PATH |
| REQ-CTX-018 | 설치 문제마다 고치는 방법을 담은 한 줄 | 없음 | — | 부분 | 017과 한 묶음 |
| REQ-CTX-019 | UserPromptSubmit에서 상태 요약을 계산해 비교 | 없음 | UserPromptSubmit 등록 없음 | 부분 | 1차 G6 |
| REQ-CTX-020 | 바뀐 항목만 갱신 알림 | 없음 | — | 부분 | Codex가 상태를 직접 쓰는 구조(1차 R3)라 다른 프로세스의 전이를 세션이 모른다 |
| REQ-CTX-021 | 승인 대기 문서가 있으면 입력마다 한 줄 | 없음 | reviewed 상태 없음 | 보류 | 1차 S6 뒤 |
| REQ-CTX-022 | 입력 기록 뒤에 알림 계산 | 해당없음 | 입력 기록 없음 | 불필요 | |
| REQ-CTX-023 | 세션별 알림 기록 파일 | 없음 | — | 부분 | G6을 넣는다면 `docs/_local/.notices/<session_id>.json` |
| REQ-CTX-024 | SessionEnd에서 알림 기록 삭제 | 없음 | SessionEnd 등록 없음 | 부분 | 세션별 임시 파일을 지울 곳이 없다(§2 N3) |
| REQ-CTX-025 | 7일 지난 알림 기록 정리 | 없음 | — | 부분 | |
| REQ-CTX-026 | 상시 안내 문단은 짧게, "알림 없이 시작하면 멈춰라" 포함 | 없음 | 반대. `src/CLAUDE.md:30-37`이 `harness-guide.md`(23,179B)와 규칙 6개를 `@import`. `.claude/rules/common/` 5개(42,508B)도 자동 로드 | 도입 | 1차 G4에 "알림이 없으면 설치를 점검" 문장을 더한다. 크기 정정은 §3 C5 |
| REQ-CTX-027 | 상태 CLI와 훅은 AGENTS.md를 고치지 않음 | 있음 | `DC`와 훅 8종에 CLAUDE.md·AGENTS.md 쓰기 없음(전 파일 읽음). 수정은 사용자가 부르는 flow-init뿐(`SK/flow-init/SKILL.md:11`) | 불필요 | 이미 충족 |

### 1.3 cmd.md (31)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-CMD-001 | 스킬은 `.claude/skills/`에만, Codex 위치에는 두지 않음 | 부분 | `src/.claude/skills/*` 있음. `src/.codex/skills/`에도 둠(`GUIDE:141-`) | 불필요 | Codex 리뷰 스킬이 필요한 구조 |
| REQ-CMD-002 | 스킬 목록 고정(진입 1+단계 8+슬롯 3) | 해당없음 | flow 13, wf 9, adapter 5, meta 2, stack 17 | 불필요 | |
| REQ-CMD-003 | 진입 스킬에 `disable-model-invocation: true`와 `argument-hint` | 없음 | 두 키 모두 0건. flow-*는 `user-invocable: true`만. `Skill(*)` 허용(`S:21`)이라 모델이 `/flow-pr`·`/flow-done`을 스스로 부를 수 있다 | 부분 | 되돌리기 어려운 flow-pr·flow-done·flow-worktree에 `disable-model-invocation`, 모든 flow에 `argument-hint`(§2 N15) |
| REQ-CMD-004 | 단계 스킬은 `user-invocable: false` | 부분 | wf-/adapter-/meta-는 키를 적지 않음(`GUIDE` "미명시"). 이 세션의 스킬 목록에 wf-tdd·adapter-exa 등이 보인다(확인). `/` 메뉴 노출은 기본값 true 기준 추정 | 도입 | `user-invocable: false`를 명시. `component-boundaries.md`의 "명시적 선언" 논리와 같다 |
| REQ-CMD-005 | 서브에이전트 정의를 설치하지 않음 | 해당없음 | 반대 설계. `src/.claude/agents/` 11개 | 불필요 | 1차 §5 |
| REQ-CMD-006 | 인자 없는 호출: 상태를 읽고 현재 단계 스킬로 넘김 | 없음 | 단계마다 다른 커맨드를 사용자가 친다. `/flow-topic` 무인자는 목록만(`SK/flow-topic/SKILL.md:32-40`) | 부분 | `/flow-topic` 출력에 "다음 커맨드" 한 줄만 더한다. 자동 호출은 불필요 |
| REQ-CMD-007 | 토픽 없는 worktree: 토픽 목록과 안내 | 부분 | active+backlog 목록과 Next Steps(`SK/flow-topic/SKILL.md:34-40,56-60`). worktree를 가로지르지 않음 | 부분 | hub에서 worktree 토픽의 실제 상태를 보인다(N9) |
| REQ-CMD-008 | start: 토픽을 만들고 새 세션을 연 뒤 멈춤 | 부분 | flow-spec이 등록(`SK/flow-spec/SKILL.md:165`), flow-worktree start가 세션 기동 뒤 보고·정지(`SK/flow-worktree/SKILL.md:94-107`) | 불필요 | 이슈 필수가 아님 |
| REQ-CMD-009 | open <토픽> | 부분 | flow-worktree start가 멱등 재프로비저닝+세션 기동을 겸함(`PROV:66` skip create) | 불필요 | |
| REQ-CMD-010 | status는 읽기 전용, CLI 출력 그대로 | 부분 | `/flow-topic` 무인자가 `dev-context.json`을 직접 읽는다(`SK/flow-topic/SKILL.md:34`). CLI에 목록 명령이 없다(`DC:363`) | 도입 | §2 N9: `dev-context.js status --json` |
| REQ-CMD-011 | help: 지금 쓸 수 있는 하위 동작만 | 없음 | — | 불필요 | |
| REQ-CMD-012 | pause·resume | 없음 | 0건 | 불필요 | |
| REQ-CMD-013 | cancel: 사유와 발견 사항을 남기고 정리 | 없음 | cancel·abandon 0건. flow-done은 `pr:created` 전용(`SK/flow-done/SKILL.md:47`), 포기한 토픽은 `remove-topic`을 손으로 실행 | 부분 | §2 N10: `/flow-topic drop <name>` |
| REQ-CMD-014 | 단계 지정은 현재 phase와 같을 때만, 단계 전이 안 함 | 있음 | flow별 게이트 표(`SK/flow-impl/SKILL.md:88-94`, `SK/flow-docs/SKILL.md:55-58`, `SK/flow-pr/SKILL.md:54-57`, `SK/flow-done/SKILL.md:47`) | 부분 | 예외: flow-verify에는 게이트도 상태 읽기도 없다(`SK/flow-verify/SKILL.md` 19줄 전체, `SK/wf-verification/SKILL.md`). 게이트 한 줄 추가 |
| REQ-CMD-015 | 알 수 없는 인자면 아무것도 하지 않음 | 부분 | flow-topic `<name>`은 deprecated 안내(`SK/flow-topic/SKILL.md:52-54`). 다른 flow는 정의 없음 | 불필요 | |
| REQ-CMD-016 | 전이·커밋·git·gh·codex·실행기는 CLI로만, 스킬 본문에 명령 금지 | 없음 | 반대. 변경형 git·gh·codex·cmux 명령 줄 수: flow-pr 13, flow-worktree 16, adapter-codex-review 19, flow-impl 5(grep 집계). heredoc 따옴표 규칙은 지킨다(`SK/flow-impl/SKILL.md:301`) | 보류 | 1차 §5. 이 명령들이 셸 관문 허용 목록의 기준이 된다 |
| REQ-CMD-017 | 종료 코드 3·1·2별 스킬 처리, 우회 금지 | 없음 | `DC:120-123` 항상 1. 스킬은 "non-zero면 정지"(`SK/flow-impl/SKILL.md:98`). `force-state`가 열려 있다(`DC:310`) | 도입 | 1차 S5. "다른 명령·직접 편집으로 같은 결과를 만들지 않는다"를 `meta-dev-context`에 추가 |
| REQ-CMD-018 | 경로가 건너뛰는 단계는 부르지 않음 | 해당없음 | 경로 개념 없음 | 불필요 | |
| REQ-CMD-019 | `EnterWorktree`로 세션을 옮기지 않음 | 있음 | `src/.claude`, `src/.harness`에 `EnterWorktree` 0건. 새 pane에 세션 기동(`SK/flow-worktree/SKILL.md:94-101`), 운영 규칙(`:198`) | 불필요 | 이미 충족 |
| REQ-CMD-020 | topics: 모든 worktree의 토픽 상태 목록 | 없음 | `DC`는 자기 위치 기준 파일 하나(`DC:10-11`). worktree마다 사본(`PROV:133-135`) | 도입 | §2 N9 |
| REQ-CMD-021 | open 대상 해석(이름·이슈 번호) | 해당없음 | — | 불필요 | |
| REQ-CMD-022 | open은 상태를 바꾸지 않음 | 부분 | start가 worktree에 dev-context 사본을 만든다(`PROV:134`). hub 상태는 그대로 | 불필요 | |
| REQ-CMD-023 | 실행기는 git 설정에서 읽음 | 없음 | cmux 고정(`SK/flow-worktree/SKILL.md:11,76-92`) | 불필요 | macOS+cmux 전제를 명시함 |
| REQ-CMD-024 | 실행기는 `claude`만 실행, 첫 입력·플래그 없음 | 있음 | `cd $WT && claude`(`SK/flow-worktree/SKILL.md:99`) | 불필요 | 이미 충족. 경로 따옴표는 N11 |
| REQ-CMD-025 | 내장 실행기 명령과 조건(cmux는 `CMUX_WORKSPACE_ID`) | 부분 | cmux 분기는 같음(`SK/flow-worktree/SKILL.md:79-90`). 명세는 `cd '<경로>'`, TARGET은 따옴표 없음(`:99`) | 부분 | 따옴표만 고친다(N11) |
| REQ-CMD-026 | Orca 등록 안내 | 해당없음 | — | 불필요 | |
| REQ-CMD-027 | 직접 지정 실행기 | 없음 | — | 불필요 | |
| REQ-CMD-028 | 실행기 실패 시 실행 안내로 대신 | 있음 | 수동 폴백 `READY_MANUAL`(`SK/flow-worktree/SKILL.md:83,107`) | 불필요 | 이미 충족 |
| REQ-CMD-029 | 경로 제안 절차 | 해당없음 | — | 불필요 | |
| REQ-CMD-030 | 전이 뒤 다음 단계 스킬을 이어서 부름 | 없음 | 의도적으로 정지("Stop immediately" `SK/flow-impl/SKILL.md:445`) | 불필요 | 사용자 주도 유지 |
| REQ-CMD-031 | cleanup <토픽> | 있음 | `flow-worktree teardown`(`SK/flow-worktree/SKILL.md:109-194`): done 게이트 T2, 머지 확인 T3, 안전 삭제 T5 | 부분 | T3이 `origin develop` 고정(`:142-144`). 1차 D5의 추가 사례 |

### 1.4 slot.md (21)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-SLOT-001 | 슬롯은 web-search·stack-guide·code-graph, 모두 선택 | 부분 | web-search≈`[search-adapter]`(`SK/adapter-exa/SKILL.md:6`, `SK/adapter-firecrawl/SKILL.md:6`). stack-guide≈stack-* 17개(정적 가이드). code-graph≈`adapter-dependency-analysis`(JS/TS만)·graphify(수동) | 보류 | 이름 붙은 슬롯은 불필요. 빠진 것은 폴백(012)과 호출 시점(014~016) |
| REQ-SLOT-002 | 연결은 `harness.toml [slots]`에 선언 | 없음 | 선언 대신 frontmatter `capabilities` 스캔(`SK/skill-registry/SKILL.md:53-90`) | 불필요 | |
| REQ-SLOT-003 | 선언 오류를 검사해 보고 | 없음 | 검사 스크립트 없음(`SK/skill-registry/SKILL.md:271`). capabilities가 없으면 조용히 건너뜀(`:68-69`) | 부분 | 정적 검사(`i18n-check.js` 옆)에 그룹 태그 검증 한 가지 |
| REQ-SLOT-004 | 제공자 문자열 3종(mcp:, 플러그인, 스킬) | 없음 | 로컬 스킬만 | 불필요 | |
| REQ-SLOT-005 | web-search 최소 응답 계약 | 부분 | 어댑터별 정규화 표(`SK/adapter-exa/SKILL.md:128`), adapter pattern(`SK/skill-registry/SKILL.md:222`) | 불필요 | 이미 비슷함 |
| REQ-SLOT-006 | stack-guide 계약(library, version, topic) | 없음 | — | 불필요 | |
| REQ-SLOT-007 | code-graph 계약(symbol/path → references) | 없음 | — | 불필요 | |
| REQ-SLOT-008 | 출처 없는 결과는 근거로 쓰지 않음 | 부분 | "Every claim must cite a source"(`SK/adapter-deep-research/SKILL.md:176`). url 없는 결과를 버리라는 규칙은 없음 | 부분 | 한 줄 규칙 |
| REQ-SLOT-009 | 슬롯마다 슬롯 스킬(계약+선택·대체) | 부분 | `adapter-deep-research`가 선택·실패 처리를 담음(`:63-99`) | 불필요 | |
| REQ-SLOT-010 | 설명을 보고 제공자 하나를 고름 | 부분 | 2개 이상이면 전부 차례로 쓰고 병합(`SK/adapter-deep-research/SKILL.md:67-69`), deep-read 우선순위 exa>firecrawl(`:75`) | 불필요 | |
| REQ-SLOT-011 | 실패하면 다음 제공자 | 있음 | Partial Failure Policy(`SK/adapter-deep-research/SKILL.md:88-97`) | 불필요 | 이미 충족 |
| REQ-SLOT-012 | 모두 실패하면 대체 경로(내장 WebSearch, 텍스트 검색) | 없음 | 0개면 정지(`SK/adapter-deep-research/SKILL.md:66`), 전부 실패면 정지(`:97`). flow-spec은 조사를 건너뜀(`SK/flow-spec/SKILL.md:81,117`). `WebSearch` 0건 | 도입 | §2 N12 |
| REQ-SLOT-013 | 실패를 한 줄로 보고 | 있음 | `⚠️ <adapter>: <reason>`(`SK/adapter-deep-research/SKILL.md:91-99,186,217`), `RESEARCH_NO_FILE`(`SK/flow-spec/SKILL.md:117`) | 불필요 | 이미 충족. §3 C6 |
| REQ-SLOT-014 | 스펙의 외부 사실은 검색으로 확인하고 URL을 근거로 | 부분 | Step 2.5는 선택적 사전 조사(`SK/flow-spec/SKILL.md:72-86`). 요구사항별 확인이 아님 | 부분 | `wf-brainstorming`에 "외부 사실에는 출처 URL, 없으면 Open Question" |
| REQ-SLOT-015 | 계획 전에 외부 사실 확인과 영향 범위 조회 | 부분 | `SK/flow-plan/SKILL.md:68`이 `adapter-dependency-analysis`를 로드. package.json이 없으면 건너뜀(`SK/adapter-dependency-analysis/SKILL.md:25-27`). 이 저장소 루트에는 package.json이 없어 항상 건너뜀(확인) | 부분 | 텍스트 검색 폴백(N12와 같은 형태) |
| REQ-SLOT-016 | 구현 전 라이브러리 문서 확인 | 없음 | stack-*를 capabilities로 찾는 호출처가 없음. `skill-registry` 참조는 `SK/flow-spec/SKILL.md:79`와 `SK/adapter-deep-research/SKILL.md:51`뿐. 직접 로드는 database-reviewer(`src/.claude/agents/database-reviewer.md:97`)와 prompt-engineer(`:40`) | 보류 | §2 N13 |
| REQ-SLOT-017 | 확인하지 못한 외부 사실은 open 미결 항목으로 적고 물음 | 부분 | Open Questions는 spec-review 기준 5(`GUIDE` spec-review 절). 검색 실패와 연결되지 않음 | 부분 | 1차 R1(질문 채널)과 함께 |
| REQ-SLOT-018 | 제공자의 로컬 확인(있음/없음/확인 못 함) | 부분 | codex만 캐시(`detect-and-cache.js`). 검색 어댑터는 실행할 때 키 확인(`SK/adapter-exa/SKILL.md:283`) | 불필요 | |
| REQ-SLOT-019 | 세션 시작 알림에 없는 제공자만 | 없음 | — | 불필요 | |
| REQ-SLOT-020 | status에 슬롯 절 | 없음 | — | 불필요 | |
| REQ-SLOT-021 | 쓸 때만 확인하고 결과를 저장하지 않음 | 부분 | 검색 어댑터는 충족. codex는 SessionStart에서 실행하고 저장(`detect-and-cache.js:132,27-43`, TTL 1시간) | 부분 | codex 감지를 `/codex:setup`과 리뷰 직전으로 옮긴다(N5) |

### 1.5 obs.md (23)

| REQ ID | 요지 | TARGET 상태 | TARGET 근거 | 도입 판단 | 비고 |
|---|---|---|---|---|---|
| REQ-OBS-001 | 로그는 주 worktree 한 곳, 월별 파일 | 부분 | `PWD/.claude/sessions/<UTC 날짜>.jsonl`(`H/session-logger.js:10,30,41`). PWD 기준이라 9개 디렉터리에 흩어짐(`find` 결과, §2 N2) | 도입 | 루트를 고정하고 worktree도 hub로 모은다 |
| REQ-OBS-002 | 로그 폴더가 git 무시 대상일 때만 씀 | 부분 | 루트는 `/.claude/` 무시(`.gitignore:2`), `src/.claude/sessions/`는 사후 추가(`.gitignore:10`). 훅은 확인 없이 어디든 `mkdir`(`H/session-logger.js:33-35`) | 부분 | 루트를 고정하면 검사 한 번으로 충분 |
| REQ-OBS-003 | 한 줄=JSON 하나, 한 번의 쓰기, snake_case | 있음 | `appendFileSync` 한 번(`H/session-logger.js:52`), 키 `ts,tool,file,topic` | 불필요 | 이미 충족 |
| REQ-OBS-004 | 공통 필드 at·actor·session_id·event·worktree·topic | 부분 | `ts`, `tool`, `topic`만(`H/session-logger.js:44-49`) | 도입 | 1차 G7 |
| REQ-OBS-005 | 빠진 값은 `null`, `"unknown"` 금지, 실제 훅 입력으로 시험 | 없음 | 위반. `\|\| 'unknown'`(`H/session-logger.js:11`). 실측 2,480줄 전부 unknown, `file` 필드 0줄. session-logger 시험 없음, 다른 훅 시험은 argv 주입(`H/prettier-format.test.js:103,123`) | 도입 | 이 요구사항 하나가 D1을 예방했을 것이다 |
| REQ-OBS-006 | 관문 판정마다 decision·rule·duration_ms 기록 | 없음 | 판정이 없음 | 도입 | 관문과 함께. v1의 `would_deny` 관측(§4.6)에 필요 |
| REQ-OBS-007 | target은 상대 경로 또는 git 하위 명령 목록 | 없음 | `file`이 한 번도 기록되지 않음(실측 0줄) | 도입 | |
| REQ-OBS-008 | 비차단 이벤트도 한 줄(source, reason, duration) | 부분 | PostToolUse만(`S:54-62`) | 부분 | SessionStart의 source만 추가 |
| REQ-OBS-009 | 단계 전이마다 from·to·cause 한 줄 | 없음 | `update-state`(`DC:161-189`)는 기록 없음. `force-state`만 stderr 한 줄(`DC:354`) | 도입 | `writeContext` 옆에 append 한 줄. 1차 §2-2의 리뷰 횟수(30/21/9)를 손으로 세지 않아도 된다 |
| REQ-OBS-010 | 리뷰어 실행마다 결과·duration 한 줄 | 없음 | adapter-codex-review는 보고서 파일만 남김 | 부분 | 1차 R10(시간 상한)의 근거 자료 |
| REQ-OBS-011 | 원문(입력, 명령 전문, 절대 경로)을 넣지 않음 | 있음 | `tool,file,topic`만 기록. 우연히 충족 | 도입 | D1을 고치면서 command 전문을 넣지 않도록 원칙으로 명시 |
| REQ-OBS-012 | 로그 쓰기 실패는 결과를 바꾸지 않음 | 있음 | 예외 무시 뒤 exit 0(`H/session-logger.js:53-57`), async(`S:60`) | 불필요 | 이미 충족 |
| REQ-OBS-013 | 세션 시작 때 로그 폴더 확인 | 없음 | — | 부분 | CTX-017 축소판에 포함 |
| REQ-OBS-014 | 90일 지난 로그 정리 | 없음 | 정리 없음. 일별 파일이 쌓임(루트 11개, 2026-11-13~) | 부분 | 월별 파일+SessionStart 정리 |
| REQ-OBS-015 | 토픽 없는 worktree의 입력 기록 7일 정리 | 해당없음 | 입력 기록 없음 | 불필요 | |
| REQ-OBS-016 | statusline: stdin JSON, 한 줄, 언제나 exit 0 | 부분 | stdin 읽음(`SL:12`), 한 줄, exit 0. `workspace.current_dir` 대신 스크립트 위치 사용(`SL:26-27`) | 부분 | |
| REQ-OBS-017 | 상태 파일만 읽고 자식 프로세스 없음 | 없음 | 갱신마다 node 1회(`SL:49`), jq 3회(`SL:31,60,73`), tail | 부분 | `dev-context.json`을 jq로 직접 읽으면 node 기동이 없어진다 |
| REQ-OBS-018 | 토픽 줄: 이슈·단계·task n/m·상황 | 부분 | `<model> \| 📌<topic> \| <bar> <pct>%`(`SL:110`). phase·status·Story 진행 없음 | 도입 | 1차 G8 |
| REQ-OBS-019 | 상황 하나를 우선순위로 | 없음 | — | 부분 | 3종: 리뷰 중(`*:reviewing`), stale 배치, worktree로 넘긴 토픽 |
| REQ-OBS-020 | 토픽 없는 worktree 표시 | 부분 | `(no topic)`(`SL:51`) | 불필요 | |
| REQ-OBS-021 | statusline은 읽기만 | 있음 | 쓰기 없음(`SL` 전체) | 불필요 | 이미 충족 |
| REQ-OBS-022 | 읽기 실패는 고정 문구, exit 0 | 부분 | node 실패도 `(no topic)`으로 표시(`SL:49-51`, `2>/dev/null`). "읽지 못함"과 "토픽 없음"을 구분할 수 없음 | 부분 | 종료 코드로 구분 |
| REQ-OBS-023 | 사용자 상태 줄이 없을 때만 `settings.local.json`에 등록 | 없음 | 반대. 추적되는 `settings.json`에 무조건 등록, 상대 경로(`S:2-5`) | 부분 | §2 N7 |

---

## 2. 1차 분석에 없던 발견

### 2.1 훅 스크립트 전수 감사

"입력이 오는가"는 세션 로그·임시 파일 실측으로 확인했다. "출력 채널의 효과"는 CC 규약 기준이다: PreToolUse·PostToolUse·Stop에서 exit 0의 stdout·stderr는 모델에 전달되지 않는다. 모델에 가는 것은 exit 2의 stderr와 JSON 출력(`additionalContext`, `decision`)뿐이다. SessionStart·UserPromptSubmit만 exit 0의 stdout이 컨텍스트에 들어간다.

| 훅 (등록) | 기대하는 입력 | 입력이 실제로 오는가 | 실패 시 동작 | 출력 채널과 실제 효과 | 판정 |
|---|---|---|---|---|---|
| `session-start.js` (SessionStart, 매처 없음 `S:25-33`) | 입력 없음. `PWD/docs/_local/dev-context.json`(`:11-12`) | 온다. 단 PWD가 루트일 때만 | 파싱 예외 무시(`:37`), 무출력 | 평문 stdout, exit 0 → 컨텍스트에 들어감 | **동작한다.** 문제: ① status 없이 phase만 ② hub에서는 worktree로 넘긴 토픽의 낡은 상태를 "복원"한다(현재 hub가 `phase: spec`, 실제는 impl) ③ codex 감지를 동기로 실행(N5) |
| `suggest-compact.js` (PreToolUse Edit, Write `S:67-83`) | `CLAUDE_SESSION_ID` 또는 `PPID` 환경 변수(`:16`) | **안 온다.** `$TMPDIR/harness-tool-count-default` 하나만 있고 값이 1883(실측) → 둘 다 없어서 `'default'`로 떨어짐 | 카운터 쓰기 실패면 exit 0 | stderr, exit 0 → 모델·사용자에게 보이지 않음 | **이중 무효.** 카운터가 모든 세션·저장소 공용이고 초기화되지 않는다. 50은 평생 한 번 지나간다. 알림 채널도 틀렸다 |
| `git-push-review.js` (PreToolUse Bash `S:85-91`) | argv[2]=명령(`:7`) | **안 온다**(D1) | — | stdout, exit 0 → 모델에 가지 않음 | **이중 무효.** D1을 고쳐도 체크리스트는 전달되지 않는다. `startsWith('git push')`는 `cd x && git push`도 놓친다 |
| `type-check.js` (PostToolUse Edit `S:37-43`) | argv[2]=파일 경로(`:11`) | **안 온다**(D1). 항상 `:24-26`에서 종료 | tsc 실패를 `console.warn`+exit 0(`:49-53`) | stderr, exit 0 → 모델에 가지 않음 | **이중 무효.** 고친 뒤에는 편집마다 프로젝트 전체 `npx tsc --noEmit`을 동기로 30초까지 실행한다(`:35-38`) |
| `prettier-format.js` (PostToolUse Edit `S:46-52`) | argv[2]=파일 경로(`:57`) | **안 온다**(D1). 항상 `:62-64`에서 종료 | 조용히 exit 0 | 출력 없음(파일을 고치는 것이 효과) | **무효.** 입력만 고치면 동작한다. Write로 만든 파일은 매처 밖 |
| `session-logger.js` (PostToolUse 전체, async `S:54-62`) | argv[2]=도구 이름, argv[3]=파일(`:11-12`) | **안 온다**(D1) | 예외 무시 | 파일 append | **절반 무효.** `ts`와 `topic`만 남는다. 위치도 틀린다(N2) |
| `console-log-audit.js` (Stop `S:96-101`) | 입력 없음. `git diff --name-only HEAD` | 온다. 단 `grep`을 PWD 기준 상대 경로로 실행(`:35-36`)해서 PWD가 루트가 아니면 조용히 0건 | 빈 배열 | stderr, exit 0 → 모델에 가지 않음 | **무효.** 실행은 되지만 결과를 아무도 보지 못한다. 턴마다 실행된다 |
| `memory-persist.js` (Stop `S:103-109`) | 입력 없음. `PWD/docs/_local/dev-context.json` | 온다(PWD가 루트일 때) | 예외 무시 | `dev-context.json` 전체를 다시 씀(`:29`) | **동작하지만 해롭다**(N6) |
| `status-line.sh` (`statusLine` `S:2-5`) | stdin JSON(model, transcript_path) | 온다 | `(no topic)`으로 뭉갬 | stdout 한 줄 | **동작한다.** 문제는 N7 |

요약: 훅 8종 가운데 의도대로 효과를 내는 것은 `session-start.js` 하나다. 나머지 가운데 넷(suggest-compact, git-push-review, type-check, console-log-audit)은 **입력을 고쳐도 무효**다.

### 2.2 발견 목록

| # | 발견 | 근거 | 제안 |
|---|---|---|---|
| N1 | **출력 채널 오류.** 알림형 훅 넷이 exit 0의 stdout·stderr에 쓴다. 이 채널은 모델에 닿지 않는다. D1(입력)과 별개의 결함이다 | `H/suggest-compact.js:42-51`, `H/git-push-review.js:19-27`, `H/type-check.js:49-53`, `H/console-log-audit.js:53-63`. 완료된 토픽 `script-messages-en`은 이 메시지들을 영어로 옮기면서 "출력 채널은 바꾸지 않는다"를 명시했다(`docs/_local/done/script-messages-en/spec.md:62-65`). 아무도 보지 못하는 문구를 번역한 것이다 | hook-input-fix 토픽의 범위를 "stdin 입력"에서 "입력+출력 계약"으로 넓힌다. 훅마다 의도를 고른다: 모델에 알림(`hookSpecificOutput.additionalContext`), 막기(exit 2+stderr), 사용자에게만(`systemMessage`). 실제 훅 입력 JSON fixture를 넣고 stdout·stderr·exit code를 단언하는 시험을 훅마다 둔다(REQ-OBS-005의 시험 조건) |
| N2 | **프로젝트 루트를 `PWD`로 잡는다.** 세션의 cwd가 움직이면 로그 디렉터리가 그 자리에 생기고, 상태를 읽는 훅은 조용히 아무것도 하지 않는다 | `process.env.PWD`: `H/session-start.js:11`, `H/session-logger.js:10`, `H/memory-persist.js:10`, `H/type-check.js:12`, `H/console-log-audit.js:9`, `H/prettier-format.js:53`, `detect-and-cache.js:16`. 엉뚱한 곳에 생긴 `.claude/sessions/` 7곳: `.claude/skills/`, `docs/_local/`, `docs/_local/backlog/`, `docs/_local/backlog-split/language-io-separation/`, `docs/_local/done/{spec-review-convergence,flow-init-language-block}/`, `docs/_local/done/message-catalogs/extras/`. `.gitignore:10`의 `/src/.claude/sessions/`는 이 증상을 가린 것이다. `docs/specs/hook-command-paths.md`는 "hook 실행 시점의 cwd가 프로젝트 루트라는 보장이 없다"고 적었지만 command 문자열만 고쳤다 | 공통 모듈에서 루트를 `CLAUDE_PROJECT_DIR`(없으면 스크립트 위치 기준 `import.meta.url`)로 정한다. `status-line.sh:26-27`이 이미 그렇게 한다. 흩어진 7개 디렉터리는 지운다 |
| N3 | **suggest-compact의 세션 식별이 없다.** 카운터 파일 하나를 모든 세션이 공유하고 지우지 않는다 | `H/suggest-compact.js:14-21`, 실측 `harness-tool-count-default`=1883. 이 셸의 환경에는 `CLAUDE_CODE_SESSION_ID`가 있고 `CLAUDE_SESSION_ID`·`PPID`는 없다(확인). `wf-compact`는 "Trust the hook"이라고 적는다(`SK/wf-compact/SKILL.md` Best Practices 5) | stdin의 `session_id`로 파일을 나누고 SessionStart(`source=startup\|clear\|compact`)에서 초기화한다. 알림은 `additionalContext`로 낸다. 더 간단한 길: 훅을 없애고 `wf-compact`의 표만 남긴다. 도구 횟수는 컨텍스트 사용량의 대리 지표로도 약하다 |
| N4 | **`"timeout": 10000`은 단위 오류로 보인다.** CC 규약에서 훅 timeout은 초 단위다. 10000초(약 2.8시간)다 | `S:59`, `src/.claude/hooks/hooks.json:65`. 스크립트 안의 `timeout: 10000`(`H/prettier-format.js:82`)은 ms라 맞다 | `10`으로 고친다 |
| N5 | **SessionStart 훅이 외부 프로세스를 동기로 기다리고 상태 파일을 쓴다.** | `H/session-start.js:45` `spawnSync`에 timeout 없음 → `detect-and-cache.js:132` companion `setup --json`(timeout 8초) → `:27-43` `set-field`를 node 4번으로 따로 실행. 캐시 TTL 1시간(`:19`)이라 한 시간 넘게 쉰 뒤의 세션 시작마다 실행된다. 4번의 쓰기 사이에 끊기면 `config.codex`가 반쯤 갱신된다 | codex 감지를 SessionStart에서 뺀다. 리뷰 직전의 Availability Gate(`SK/adapter-codex-review/SKILL.md`)와 `/codex:setup`에서만 실행한다. REQ-CTX-007·REQ-SLOT-021과 같은 방향이다 |
| N6 | **`memory-persist.js`는 지워도 된다.** 턴마다(Stop은 세션 종료가 아니라 응답 종료) `dev-context.json` 전체를 잠금 없이 읽고 고쳐 쓴다. 쓰는 값 `topics[].updatedAt`을 읽는 곳이 없다 | `H/memory-persist.js:19-29`. `updatedAt` 소비처 검색 결과: `DC`의 쓰기와 이 훅뿐. `GUIDE:109`는 "세션 종료 / 메모리 지속"이라고 설명한다. 같은 파일을 Codex(plan-review의 `update-state`)와 다른 세션이 쓰는 동안 읽고 쓰면 그 전이를 덮어쓸 수 있다(경합 자체는 추정) | 훅을 지운다. 1차 G5의 "원자적 쓰기로 바꾼다"보다 싸고 안전하다 |
| N7 | **상태 줄 등록이 사용자 상태 줄을 가리고 상대 경로다.** | `S:2-5` `"command": ".claude/scripts/status-line.sh"`. 프로젝트 설정은 사용자 설정보다 우선한다(CC 규약). `docs/specs/hook-command-paths.md`의 `${CLAUDE_PROJECT_DIR}` 정책은 훅 9곳만 다루고 `statusLine`은 빠졌다. 갱신마다 node 1회+jq 3회(`SL:31,49,60,73`). 컨텍스트 분모 기본값이 1M 고정(`SL:64`)이라 200k 모델에서는 비율이 1/5로 나온다 | ① 경로를 `"${CLAUDE_PROJECT_DIR}/.claude/scripts/status-line.sh"`로(셸 치환 여부는 훅과 같다고 추정, 시험 필요) ② 배포 때 대상에 이미 `statusLine`이 있으면 넣지 않는다(REQ-OBS-023의 조건) ③ `dev-context.json`을 jq로 직접 읽어 topic·phase·status를 한 번에 얻는다 |
| N8 | **배포가 대상 프로젝트의 `.claude/settings.json`을 통째로 바꾼다.** 넓은 허용 목록도 함께 들어간다 | `DEPLOY:481-509`는 `.claude` 항목을 그대로 복사한다. 보존 예외는 `CLAUDE.md`·`AGENTS.md`·`commit-scopes.md`뿐(`DEPLOY:484-503`). `S:7-21`의 `Bash(git:*)`, `Bash(gh:*)`, `Bash(node:*)`, `Skill(*)`가 대상에 들어간다. 그러면 `git push --force`, `gh pr merge`가 프롬프트 없이 실행된다. deny·ask 항목은 없다(grep 0건) | ① 셸 관문(1차 G2)의 가치를 다시 매긴다. 지금은 기본 권한 프롬프트라는 마지막 사람 관문을 하네스가 스스로 끈 상태다 ② 배포 때 settings는 병합한다(hooks·permissions 키 단위). 또는 훅만 `settings.local.json`으로 옮긴다(REQ-GATE-002) ③ 당장 할 일: `permissions.deny`에 `Bash(git push --force:*)`, `Bash(git push -f:*)`, `Bash(gh pr merge:*)` 세 줄. 훅 없이도 된다 |
| N9 | **CLI에 토픽 목록·상태 조회가 없어 스킬이 상태 파일을 직접 읽는다.** | `DC:363`의 하위 명령 6개에 목록이 없다. `read`는 `current_topic`·`config.*` 말고는 `--topic`이 필수(`DC:300`). `/flow-topic`은 "Read `docs/_local/dev-context.json`"과 "update `current_topic` … and save"를 지시한다(`SK/flow-topic/SKILL.md:34,44-45`). `meta-dev-context`는 "Never read or write the file directly"다(`SK/meta-dev-context/SKILL.md:21`). 두 지시가 충돌한다. hub와 worktree의 상태도 따로 논다(실측: hub `spec:confirmed`, worktree `impl:in-progress`) | `dev-context.js status --json`을 더한다. 내용: 토픽별 phase·status, current_topic, `<repo>.worktrees/*`의 dev-context를 읽은 worktree 토픽 상태(`handedOff: true`). 소비자: `/flow-topic`, SessionStart 알림, statusline, 편집 관문. REQ-CMD-020·REQ-CTX-014·REQ-OBS-017을 하나로 충족한다 |
| N10 | **토픽을 그만두는 경로가 없다.** | cancel·abandon·pause 0건. `/flow-done`은 `pr:created`만 받는다(`SK/flow-done/SKILL.md:47`). 포기한 토픽의 `backlog/`·`active/` 폴더와 dev-context 항목은 손으로 치운다. `docs/_local/backlog-split/`가 그 흔적이다 | `/flow-topic drop <name>`: AskUserQuestion으로 사유를 받고, 문서를 `done/<topic>-dropped-<ts>/`로 옮기고 `DROPPED.md`에 사유 한 줄, `remove-topic`. REQ-CMD-013의 최소판 |
| N11 | **worktree 경로를 따옴표 없이 셸에 넘긴다.** | `cmux send --surface <TARGET> "cd $WT && claude`(`SK/flow-worktree/SKILL.md:99`). 저장소 경로에 공백이 있으면 깨진다. 프로비저닝 로그가 고정 경로 `/tmp/flow-worktree-provision.log`(`:68-69`)라 두 토픽을 동시에 시작하면 섞인다 | `cd '$WT' && claude`(REQ-CMD-025의 형식), 로그는 `mktemp` |
| N12 | **검색 어댑터가 없거나 전부 실패하면 조사를 포기한다.** | 0개 → 정지(`SK/adapter-deep-research/SKILL.md:66`), 전부 실패 → 정지(`:97`), flow-spec은 조사 없이 진행(`SK/flow-spec/SKILL.md:81,117`). 내장 `WebSearch`를 쓰는 지시가 없다(0건). 키가 없는 환경에서는 스펙 조사가 항상 빠진다 | `adapter-deep-research`의 표 두 줄을 바꾼다: "0개 또는 전부 실패 → 내장 WebSearch·WebFetch로 Step 2~6을 실행하고 보고서 메타 줄에 `source: builtin`". REQ-SLOT-012의 `web-search` 줄만 가져온다 |
| N13 | **stack-* 스킬 15개의 `capabilities` 태그를 쓰는 호출처가 없다.** | `capabilities`가 있는 stack 스킬 15개(grep). `skill-registry`를 부르는 곳은 `[search-adapter]` 질의 두 곳뿐(`SK/flow-spec/SKILL.md:79`, `SK/adapter-deep-research/SKILL.md:51`). tdd-specialist·planner·flow-impl 본문에 stack-·registry 참조 0건. `component-boundaries.md`는 stack을 "skill-registry 탐색"으로 호출한다고 적는다 | 둘 중 하나: ① tdd-specialist 시작 단계에 "Story가 건드리는 파일 확장자·의존성으로 `[language-patterns, <lang>]`을 질의해 맞는 스킬을 Load" 한 단계를 넣는다(REQ-SLOT-016의 최소판) ② 규칙 문서를 현실에 맞춰 "stack-*은 description 자동 호출"로 고치고 태그는 search-adapter에만 남긴다. 태그와 문서만 있고 호출이 없는 지금이 가장 나쁘다 |
| N14 | **`harness-audit.js`는 훅이 죽어 있어도 통과시킨다.** | 검사는 파일 존재와 문자열 포함뿐(`src/.claude/scripts/harness-audit.js:104-128,391`). `hooks.json`(`src/.claude/hooks/hooks.json`)은 Claude Code가 읽지 않는 두 번째 사본이고, 읽는 곳은 이 감사 스크립트뿐이다(`:100`). 감사는 `hooks.json`의 `"async": true`를 보고 통과시킨다 | ① `hooks.json`을 지우고 감사가 `settings.json`만 읽게 한다(사본 표류 방지) ② 감사에 실효 검사를 넣는다: 최근 세션 로그에서 `tool`이 null·unknown인 비율, command 문자열에 CC가 제공하지 않는 `${CLAUDE_TOOL_*}` 변수가 있는지, 훅 timeout이 600을 넘는지 ③ 같은 검사를 SessionStart 알림의 주의 항목으로 낸다(REQ-CTX-017의 최소판) |
| N15 | **상태를 바꾸는 flow 스킬을 모델이 스스로 부를 수 있다.** | `Skill(*)` 허용(`S:21`), flow-* 13개 모두 `user-invocable: true`만 있고 `disable-model-invocation` 0건. 이 세션의 모델용 스킬 목록에 flow-pr·flow-done·flow-worktree가 있다(확인) | flow-pr(push·PR 생성), flow-done(아카이브·토픽 제거), flow-worktree(worktree 제거)에 `disable-model-invocation: true`. 배치 모드가 다음 단계로 넘어가지 않는 현재 설계(`SK/flow-impl/SKILL.md:445`)와도 맞는다 |
| N16 | **포맷·타입체크 매처가 `Edit`뿐이다.** | `S:37,46`. `GUIDE:106`은 "`.ts` 파일 편집 후"라고만 적는다 | `Edit\|Write\|MultiEdit`. D1 수정과 같이 한다 |
| N17 | **flow-verify에는 게이트도 상태도 없다.** | `SK/flow-verify/SKILL.md` 19줄 전체가 위임 한 줄. `SK/wf-verification/SKILL.md`에 phase 읽기 없음. `VALID_TRANSITIONS`(`DC:14-25`)에 verify 상태 없음. 1차 V1은 증거 기록을 다뤘지만 "어느 phase에서든 실행된다"는 빠졌다 | V1을 넣기 전에도 `review:in-progress` 게이트 한 줄은 넣을 수 있다 |

---

## 3. 1차 분석 정정

| # | 1차 문서의 주장 | 정정 |
|---|---|---|
| C1 | §2-1, D1: 훅이 없는 환경 변수를 받아 무동작. 조치는 "stdin JSON을 읽게 공통 모듈화" | 원인 진단은 맞다. 그러나 **조치가 모자란다.** type-check·git-push-review·suggest-compact·console-log-audit는 입력을 고쳐도 출력이 모델에 닿지 않는다(N1). suggest-compact는 `${CLAUDE_TOOL_*}`를 쓰지 않는데도 죽어 있다(N3). console-log-audit도 D1과 무관하게 무효다. "D1을 고치면 훅이 동작한다"로 읽히면 틀린다 |
| C2 | §2-1: 세션 로그 2,364줄 | 지금은 루트 2,480줄 전부 unknown. 그 밖에 `src/.claude/sessions/` 84줄, worktree 1,132줄, 엉뚱한 디렉터리 7곳이 더 있다(N2). `file` 필드는 전체에서 0줄이다 |
| C3 | G7: 로그가 "worktree마다 흩어진다" | 원인이 둘인데 하나만 적었다. ① 현재 worktree의 `.claude`는 실제 디렉터리다(루트 `provision.sh`의 로컬 패치가 self-sync로 만든다). 그래서 worktree에 따로 쌓인다 ② `src`의 `provision.sh`는 `.claude`를 hub로 심링크한다(`PROV:90`). 이 경우 worktree 로그는 hub로 모인다. 흩어짐의 더 큰 원인은 PWD 기준 경로다(N2). 1차 P6(링크 대신 복사)을 도입하면 ①이 표준이 되므로, 로그 위치는 P6과 함께 정해야 한다 |
| C4 | G5: Stop 훅으로 배치 무단 정지 차단, 가치 중/비용 하, 도입 | **선행 조건이 빠졌다.** ① flow-impl은 `update-state` 실패 때 `currentBatchRunning=true`를 일부러 남기고 정지한다(`SK/flow-impl/SKILL.md:98`). 플래그만 보는 Stop 훅은 이 정당한 정지를 한 번 막고 계속하라고 시킨다 ② 배치 중에도 답을 받는 일반 텍스트 질문이 있다(`NO_COMMIT_FIELD` `:285`, `auto_commit=false`의 커밋 확인 `:309`). 일반 텍스트 질문은 턴을 끝내므로 Stop이 발생한다 ③ 플래그가 토픽이 아니라 전역 config에 있다(`config.dev_impl.*`). 순서: 먼저 "의도한 정지" 표시(`currentBatchStop=<reason>`)를 flow-impl의 모든 정지 지점에 넣고, 그다음 Stop 훅. 비용은 하가 아니라 중이다 |
| C5 | G4: `harness-guide.md`는 "약 23KB, 대부분 graphify 절" | graphify 절은 8,484B(37%, 377줄 중 124줄)다. Codex 스킬 절이 3,049B. 그리고 상시 컨텍스트에서 더 큰 덩어리는 따로 있다: `.claude/rules/common/` 5개 42,508B(그중 `component-boundaries.md` 19,223B)가 자동 로드된다(이 세션에서 확인). `CLAUDE.md`가 `@import`하는 규칙 6개도 17,596B다. 가이드만 줄이면 상시 약 83KB 가운데 10KB 남짓 줄어든다. 축소 대상은 `component-boundaries.md`의 Message Catalogs 절(컴포넌트 작성 때만 필요)이 먼저다 |
| C6 | §5: 슬롯 체계 전체 불필요. "skill-registry와 adapter 폴백이 이미 같은 역할", "실패 사실 한 줄 보고(SLOT-013) 문구만 흡수" | 방향은 맞지만 두 가지가 틀렸다. ① SLOT-013은 이미 있다(`⚠️ <adapter>: <reason>`, `SK/adapter-deep-research/SKILL.md:91-99`). 흡수할 것이 없다 ② 빠진 것은 SLOT-012(내장 WebSearch 폴백, N12)와 SLOT-016(stack 스킬을 부르는 시점, N13)이다. "같은 역할"이라고 하기에는 registry의 소비자가 flow-spec의 선택적 조사 한 곳뿐이다 |
| C7 | G2: 셸 관문 가치 상, "`git-push-review.js`는 안내만 하고 그마저 D1 때문에 무동작" | 빠진 맥락: `permissions.allow`의 `Bash(git:*)`·`Bash(gh:*)`(`S:11-12`)가 기본 권한 프롬프트를 끈다(N8). 가장 싼 1단계는 훅이 아니라 `permissions.deny` 세 줄이다. 훅은 조건이 필요한 것(impl 밖의 commit, 기준 브랜치 push)에만 쓴다 |
| C8 | G3: SessionStart가 "토픽과 phase만 출력" | currentStory와 plan 경로도 출력한다(`H/session-start.js:27-34`). 빠진 것은 status, hub/worktree 구분, 낡은 hub 상태 표시다. 더 큰 문제는 적지 않았다: 이 훅이 codex 감지를 동기로 실행하고 상태 파일을 쓴다(N5) |
| C9 | G1: "main hub의 토픽 파일 편집을 거부" | hub의 dev-context에는 넘긴 토픽이 프로비저닝 시점 상태로 남는다(`SK/flow-worktree/SKILL.md:175`가 스스로 "stale"이라고 적는다). hub 훅이 hub의 phase로 판정하면 틀린다. 넘겼는지를 판별하는 수단(N9의 `handedOff`)이 먼저다. §4.4-9 |
| C10 | §6 순서 1: hook-input-fix = D1+G3+G5 | G5는 C4 때문에 빼서 뒤로 보낸다. 그 자리에 N1(출력 계약), N2(루트), N4(timeout), N6(memory-persist 삭제), N14(감사 실효 검사), N16(매처)을 넣는다. 모두 같은 파일들을 건드리는 작은 수정이다 |

---

## 4. 설계 관찰: TARGET 편집 관문의 최소 설계

### 4.1 범위

- PreToolUse 훅 하나(`edit-gate.js`), 매처 `Edit|Write|MultiEdit|NotebookEdit`.
- 막는 실수는 넷이다: ① spec·plan 단계의 코드 편집 ② 다른 worktree 편집 ③ 하네스 저장소의 루트 생성 사본 편집 ④ `dev-context.json` 직접 편집.
- 셸을 통한 쓰기(`mv`, `cp`, `sed`, self-sync)는 대상이 아니다. flow-plan의 backlog→active 이동, flow-done의 아카이브, provision·teardown은 Bash라서 영향이 없다.
- Codex가 쓰는 리뷰 보고서와 상태 전이는 Claude Code 훅을 거치지 않는다. 영향이 없다.
- 서브에이전트(planner, tdd-specialist, build-error-resolver)의 편집도 같은 훅을 거친다고 본다(추정, 시험 필요).

### 4.2 경로 분류 (위에서부터 처음 맞는 것)

판정 전에 대상 경로를 `cwd` 기준 절대 경로로 만든다. 현재 worktree 루트는 `CLAUDE_PROJECT_DIR`이다. 다른 worktree 목록은 `git` 실행 없이 `<공용 .git>/worktrees/*/gitdir` 파일에서 읽는다. worktree의 `.git`은 파일이고 그 안에 `gitdir:` 줄이 있다(확인).

| 순서 | 분류 | 조건 | 실제 경로 예 |
|---|---|---|---|
| 1 | OUT | 저장소의 어느 worktree에도 속하지 않음 | `~/.claude/projects/…/memory/`, scratchpad |
| 2 | SHARED | 현재 worktree 안의 **주입 심링크**(`.claude`, `.codex`, `.agents`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `.serena` — `PROV:90`)를 거쳐 hub로 풀리는 경로 | 배포 프로젝트 worktree의 `.claude/skills/learned/x.md` |
| 3 | OTHER_WT | realpath가 같은 저장소의 다른 worktree(또는 hub) 안 | worktree 세션에서 `/…/yoshi-saddle/src/…` |
| 4 | STATE | `docs/_local/dev-context.json`, `…json.tmp` | |
| 5 | RUNTIME | `.claude/sessions/**`, `.claude/settings.local.json`, `.claude/checkpoints.log`, `.claude/skills/learned/**` | |
| 6 | ROOT_COPY | **하네스 저장소일 때만**(`scripts/deploy-harness.sh`와 `src/.claude/`가 있음 — flow-init의 감지 조건 `SK/flow-init/SKILL.md:342`와 같음): 루트 `/.claude/**`, `/.harness/**`, `/.codex/**`, `/.agents/**`, `/AGENTS.md` | `.claude/skills/wf-worktree-context/scripts/provision.sh` |
| 7 | TOPIC_DOC | `docs/_local/**` (4 제외) | `backlog/<topic>/spec.md`, `active/<topic>/implementation-plan.md`, `review-report-*.md` |
| 8 | REF_DOC | `docs/specs/**` | |
| 9 | FREE_DOC | `docs/research/**`, 루트 `CLAUDE.md` | 조사 보고서, flow-init 대상 |
| 10 | CODE | 그 밖의 모든 것 | `src/**`, `scripts/**`, `README.md`, 배포 프로젝트의 소스 |

### 4.3 판정표 (phase × 분류)

phase는 `current_topic`의 `phase:status`다. "토픽 없음"은 `current_topic`이 비었거나 등록 전인 경우다. "넘김"은 hub 세션인데 `<repo>.worktrees/<current_topic>`이 있는 경우다(§4.4-9).

분류와 무관한 고정 판정: OUT·SHARED·RUNTIME·FREE_DOC = 항상 허용. OTHER_WT·STATE·ROOT_COPY = 항상 거부.

| phase:status | TOPIC_DOC | REF_DOC | CODE | 근거가 되는 TARGET 흐름 |
|---|---|---|---|---|
| 토픽 없음 | 허용 | 허용 | 허용 | flow-spec은 등록 전에 `backlog/<topic>/spec.md`를 쓴다(`SK/flow-spec/SKILL.md:145` → `:165`). 토픽 없는 작업은 통제하지 않는다 |
| 넘김 (hub) | **거부**(그 토픽 폴더만), 나머지 허용 | 허용 | 허용 | hub에 남은 핸드오프 원본은 낡았다. teardown이 지운다(`SK/flow-worktree/SKILL.md:161`) |
| `spec:drafting` | 허용 | 거부 | **거부** | 스펙 초안 |
| `spec:reviewing` | 허용 | 거부 | **거부** | 리뷰 반영이 `spec.md`·`spec-decisions.md`를 고친다(`SK/flow-spec/SKILL.md:214,234`) |
| `spec:confirmed` | 허용 | 거부 | **거부** | planner는 이 상태에서 `implementation-plan.md`를 쓴다. `plan:ready` 전이는 그 뒤다(`SK/flow-plan/SKILL.md:120` → `:136`) |
| `plan:ready` | 허용 | 거부 | **거부** | 재계획 |
| `plan:reviewing` | 허용 | 거부 | **거부** | |
| `plan:confirmed` | 허용 | 거부 | **거부** | `/flow-impl`이 편집 전에 `impl:in-progress`로 옮긴다(`SK/flow-impl/SKILL.md:92`). 거부 안내: "/flow-impl을 실행하라" |
| `impl:in-progress` | 허용 | 허용 | 허용 | Story 구현, plan 체크박스 갱신(`SK/flow-impl/SKILL.md:334-337`) |
| `review:in-progress` | 허용 | 허용 | 허용 | review-fix(`SK/flow-review/SKILL.md:116`), build-error-resolver(`SK/wf-verification/SKILL.md:39`), flow-docs의 `spec.md` 정합화와 `docs/specs` 갱신(`SK/flow-docs/SKILL.md:115,218`) |
| `docs:generated` | 허용 | 허용 | 허용 (v1은 로그에 `would_warn`) | flow-docs 재진입. PR 뒤의 코드 수정은 `review:in-progress`로 되돌아가는 것이 원칙이지만(`DC:23`) v1은 막지 않는다 |
| `pr:created` | 허용 | 허용 | 허용 (v1은 로그에 `would_warn`) | PR 피드백 수정. 막으면 가장 자주 걸린다 |

실제로 거부가 나오는 칸은 "spec·plan 여섯 상태 × CODE·REF_DOC", "넘김 × 그 토픽 폴더", 고정 거부 셋이다.

### 4.4 잘못 막히는 TARGET 흐름과 예외

| # | 잘못 막히는 흐름 | 막히는 이유 | 예외 처리 |
|---|---|---|---|
| 1 | flow-spec이 등록 전에 `backlog/<topic>/`에 쓰기 | 토픽이 없는 worktree를 막는 규칙(REQ-GATE-013)을 그대로 가져오면 | 토픽 없음 = 전부 허용 |
| 2 | 토픽 A가 impl인 동안 다음 토픽 B의 스펙 작성 | TOPIC_DOC을 "현재 토픽 폴더"로 좁히면 | TOPIC_DOC은 `docs/_local/**` 전체. 토픽 이름으로 좁히지 않는다(넘김만 예외) |
| 3 | planner가 `spec:confirmed`에서 plan 작성 | "plan 문서는 plan 단계에서만"으로 하면 | spec·plan 여섯 상태 모두 TOPIC_DOC 허용 |
| 4 | flow-docs가 `review:in-progress`에서 `spec.md` 수정 | "확정된 spec은 편집 금지"로 하면 | TOPIC_DOC은 모든 phase에서 허용. 변경 감지는 관문이 아니라 문서 해시(1차 S1)가 맡는다 |
| 5 | flow-spec Step 2.5의 조사 보고서 `docs/research/research-*.md`. 이번 분석 문서도 hub 토픽이 `spec:confirmed`인 동안 `docs/research/`에 쓰였다(git status의 untracked 파일) | CODE로 분류되면 spec 단계에서 거부 | FREE_DOC = 항상 허용 |
| 6 | `/flow-init`이 루트 `CLAUDE.md`·`AGENTS.md`를 어느 phase에서든 수정("항상 루트 대상" `SK/flow-init/SKILL.md:488`) | `CLAUDE.md`는 CODE, 하네스 저장소의 `AGENTS.md`는 ROOT_COPY | 루트 `CLAUDE.md` = FREE_DOC. 하네스 저장소의 루트 `AGENTS.md`는 ROOT_COPY 거부를 유지한다. `src/AGENTS.md`가 원본이므로 flow-init을 하네스 저장소 루트에서 실행하는 것 자체가 표류를 만든다(확인 필요, 추정) |
| 7 | `/harness:learn`이 `.claude/skills/learned/`에 쓰기(`src/.claude/commands/harness/learn.md:9`) | 하네스 저장소에서는 ROOT_COPY, 다른 곳에서는 spec 단계의 CODE | RUNTIME에 `skills/learned/**` 포함 |
| 8 | `update-config`·`fewer-permission-prompts`가 `.claude/settings.json`·`settings.local.json` 수정 | 하네스 저장소에서 ROOT_COPY | `settings.local.json`은 RUNTIME. `settings.json`은 거부하고 "`src/.claude/settings.json`을 고친 뒤 self-sync" 안내 |
| 9 | 토픽을 worktree로 넘긴 뒤 hub에서 하는 다른 작업. hub의 dev-context는 `spec:confirmed`로 남는다(실측) | hub의 phase로 판정하면 teardown까지 hub의 모든 코드 편집이 거부된다 | "넘김" 행: `<repo>.worktrees/<current_topic>/`이 있으면 hub의 phase를 쓰지 않는다. 그 토픽의 `docs/_local/{backlog,active}/<topic>/`만 거부하고 "worktree에서 편집하라" 안내 |
| 10 | 루트 사본의 로컬 패치(#49 때 루트 `provision.sh`를 직접 고침) | ROOT_COPY 고정 거부 | 탈출구 `config.gate.rootCopy=allow`(dev-context config). 기본은 거부. 이 거부가 1차 D3(루트 표류)을 예방한다 |
| 11 | 배포 프로젝트의 worktree에서 `.claude/**` 편집. `.claude`가 hub로 가는 심링크(`PROV:87,90`) | realpath로만 판정하면(REQ-GATE-010 그대로) OTHER_WT | SHARED 분류를 OTHER_WT보다 먼저 판정 |
| 12 | 토픽이 여럿이고 `current_topic`이 spec 단계의 B를 가리키는데 impl인 A의 코드를 고침 | 판정이 `current_topic` 기준 | 거부 안내에 `/flow-topic switch A`. 등록된 토픽 가운데 하나라도 impl 이후면 허용하는 방법도 있다(더 느슨함). v1은 앞의 것 |
| 13 | spec 단계에서 README 오타 같은 사소한 수정 | CODE 거부 | 탈출구 `config.gate.mode=warn`. 받아들일 불편이다. 하네스 저장소에서는 README도 산출물이다 |
| 14 | `dev-context.json`을 직접 고치도록 지시하는 스킬: `/flow-topic switch`(`SK/flow-topic/SKILL.md:45`) | STATE 고정 거부 | 예외를 두지 않는다. 스킬을 `set-field --field=current_topic`으로 고친다(N9). 거부 안내에 그 명령을 적는다 |
| 15 | `/flow-checkpoint`가 `.claude/checkpoints.log`에 기록 | 하네스 저장소에서 ROOT_COPY | RUNTIME |
| 16 | `dev-context.json`이 없거나 파싱 실패 | fail-closed면 모든 편집 거부 | 파일 없음 = 토픽 없음(허용). 파싱 실패 = v1은 허용+로그+SessionStart 주의 항목 |
| 17 | `MultiEdit`·`NotebookEdit`의 경로 필드 차이 | `file_path`만 읽으면 판정 실패 | `tool_input.file_path ?? tool_input.notebook_path`. 둘 다 없으면 허용+로그 |

### 4.5 거부 출력

stderr 한 덩어리, exit 2. 예:

```text
[harness gate] 편집 거부: src/.claude/skills/flow-pr/SKILL.md
  분류: CODE | 토픽: review-engine-select | 단계: spec:confirmed | 규칙: G-PHASE
  다음: /flow-plan 으로 계획을 확정한 뒤 /flow-impl 에서 편집한다.
  끄기: node .harness/scripts/dev-context.js set-field --field=config.gate.mode --value=warn
```

규칙 ID는 다섯: `G-PHASE`, `G-OTHER-WT`, `G-ROOT-COPY`, `G-STATE`, `G-HANDED-OFF`. 로그에는 ID만 남긴다(REQ-OBS-006·011).

### 4.6 도입 순서

1. **관측만(mode=observe, 기본).** 판정을 계산해 로그에 `would_deny`·`rule`·`class`·`phase`를 남기고 항상 허용한다. 1~2개 토픽을 돌려 §4.4에 없는 오탐을 찾는다. 전제: D1·N1·N2 수정, N9의 `status --json`.
2. **고정 거부 셋만 집행**(OTHER_WT, STATE, ROOT_COPY). phase와 무관해서 오탐이 적다.
3. **G-PHASE 집행.** 탈출구 `config.gate.mode=warn|enforce`.
4. 판정 실패의 fail-closed 전환(REQ-GATE-008)은 3이 안정된 뒤에 정한다.

SOURCE와 다른 점: 토픽 없음 허용(GATE-013 불채택), TOPIC_DOC의 세부 파일 제한 없음(GATE-016), `docs/specs` 직접 편집 허용(GATE-019), 초기 fail-open(GATE-008), 점유 없음(GATE-021).
