# docs/specs 인덱스

harness 구성 요소의 설계 계약과 동작 명세. 각 파일은 단일 관심사를 다룬다.

---

## 워크플로우 전체 흐름

```
/flow-spec → /flow-plan → /flow-impl* → /flow-review → /flow-verify → /flow-docs → /flow-pr → /flow-done
```

---

## 파일 목록

### 루트 잔류 (라이프사이클·상태 관리·기타)

| 파일 | 내용 |
|------|------|
| [topic-lifecycle.md](topic-lifecycle.md) | 전체 토픽 상태 기계. `phase:status` 전환표, 커맨드 게이트, `dev-context.js` CLI 계약, 리뷰 엔진 스킬 연동 |
| [dev-context-config.md](dev-context-config.md) | `dev-context.json`의 전역 `config` 섹션 계약. `config.dev_impl.*`·`config.git.*`·`config.review.*`·`config.codex.*`·`config.antigravity.*`·`config.docs.*`·`config.graphify.*` 스키마 및 `/flow-setup git` 동작 |
| [hook-command-paths.md](hook-command-paths.md) | Claude Code hook 설정의 command 경로 prefix는 `${CLAUDE_PROJECT_DIR}` 사용. 작업 디렉토리 무관 정상 동작 |
| [cross-platform-support.md](cross-platform-support.md) | 플랫폼별 지원 범위(Windows 동결)와 Windows(Git Bash) 대응 — deploy cp 대체, 훅 셸 없는 실행, 상태줄 Python 탐색, 검증 명령(macOS 머지 게이트) |
| [planner-progress-tracking.md](planner-progress-tracking.md) | `planner` 에이전트 5개 마일스톤(P1~P5)을 Claude Code Task 도구로 표면화하는 진행 추적 프로토콜 |
| [statusline.md](statusline.md) | Claude Code 상태줄 설정. 토픽·phase 표시 |
| [adapter-deep-research](wf-deep-research.md) | skill-registry search-adapter 기반 6단계 심층 연구 워크플로우 (firecrawl·exa 동적 선택). 파일명은 후속 cleanup 토픽에서 rename. |
| [language-resolution.md](language-resolution.md) | `lang.js`로 대화·문서·커밋 언어를 `ko`/`en`으로 결정 (`resolve`·`explain`·`recommend`·`check`). CLAUDE.md·AGENTS.md `## Language` 마커 블록 문법과 Claude Code `language` 설정 우선순위, 오류·경고 계약 |
| [flow-init-language-block.md](flow-init-language-block.md) | `/flow-init`의 `## Language` 블록 생성과 쓰기 안전장치 — recommend 권장값 질문, 시작 시 스냅숏, `lang.js check` 쓰기 전 검사, 재확인·백업 순서, 쓰기 중단 상태, explain 적용값 안내 |
| [message-catalogs.md](message-catalogs.md) | 사용자 대면 메시지의 ko·en 카탈로그 — 카탈로그 위치·형식, `{{msg:…}}`·`{{ask:…}}` 참조 토큰, 로드와 누락 처리(답을 받는 질문은 멈춤), 에이전트 `Language:` 줄 전달, `i18n-check.js` 검사와 `residual-allow.json`, 배포 시 언어 블록 부재 안내 |
| [show-then-ask.md](show-then-ask.md) | 본문을 모두 보여 준 뒤 다음 턴에서 질문하는 절차(`wf-show-then-ask`) — 적용 기준, 답으로 인정하는 메시지, 절차를 따르는 단계와 바로 묻는 단계의 이유 |
| [doc-format-unification.md](doc-format-unification.md) | 산출물 형식 단일 원본(`.harness/contracts/`·`pr-body.md`), 영어 고정 제목·체크 항목 이름, 형식 복제본 대신 contract 필수 읽기, Codex spec-review 구 한국어 제목 별칭과 섹션 중복 판정 |
| [wf-task-tracking.md](wf-task-tracking.md) | implementation 에이전트(tdd-specialist·refactor-cleaner·prompt-engineer)의 Task 도구 진행 표시 패턴. Task 완료는 완료 보고서로 판정 |
| [agent-command-safety.md](agent-command-safety.md) | Bash를 쓰는 에이전트의 명령 안전 기준 — 리뷰·그 밖의 에이전트별 허용 명령, 공용 캐시 예외, 임시 폴더 격리 방법, 격리할 수 없을 때의 보고, 누락 검사 시험 |
| [story-completion-check.md](story-completion-check.md) | `/flow-impl`의 Story 완료 확인 — 완료 보고서 계약, `story-check.js` 서브커맨드와 문제 코드, 커밋 전 재시험과 명령 승인, 확인된 커밋, `- **Done**: <sha>` 기록과 재개 판정 |
| [executable-plan-criteria.md](executable-plan-criteria.md) | 구현 계획의 커밋할 변경 조건과 완료 기준의 표준 검사 형태 — 계획 리뷰 Check 3·4의 판정, 계약의 명령을 실행하는 재현 테스트 |
| [skill-source-check.md](skill-source-check.md) | `stack-*` 스킬의 `## Sources` 출처 표 형식과, 낡은 스킬을 알리는 `check-skill-versions.mjs`의 판정·종료 코드 |
| [topic-docs.md](topic-docs.md) | 토픽 문서 git 추적 — 추적 폴더 `docs/topics/<topic>/`와 로컬 폴더 `docs/_local/topics/<topic>/`(`localDir`), 단계별 커밋·삭제 동작, `topic-docs.js`(`commit`·`check`·`retire`), `story-check --tracked-dir`, `migrate-layout`, teardown 가드, 설계 결정 |
| [worktree-provisioning.md](worktree-provisioning.md) | 토픽 sibling worktree 프로비저닝 — 하네스 원본 저장소의 1b self-sync, base 결정(`resolve-base`: 토픽 기록→`--base`→`config.git.baseBranch`, 기본값 없음, 생성 시 토픽에 고정), `current_topic` 고정과 `DEV_CONTEXT_PATH`, 배포 프로젝트의 하네스 복사·링크와 제외 목록 등록, 입력 검증, `flow-worktree` S3 판정과 T3 머지 확인, `provision.test.sh` 케이스 |

### workflows/ — 단계별 워크플로우 (커맨드)

| 파일 | 담당 커맨드 | 내용 |
|------|------------|------|
| [workflows/spec.md](workflows/spec.md) | `/flow-spec` | 스펙 작성 흐름. brainstorming 스킬 연동, 토픽 등록, Codex spec-review 루프 |
| [workflows/plan.md](workflows/plan.md) | `/flow-plan` | 구현 계획 생성. planner 에이전트, `implementation-plan.md` 산출, Codex plan-review 루프 (`config.plan.auto_review`) |
| [workflows/impl.md](workflows/impl.md) | `/flow-impl` | Story 실행 흐름·커밋 계약 및 배치 모드. 보고서 대조·재시험·확인된 커밋·Done SHA 기록, 커밋 메시지 형식, auto_commit, `--all` 순차 자동 실행, 실패 중단 정책 |
| [workflows/review.md](workflows/review.md) | `/flow-review` | 리뷰 워크플로우. code-reviewer·security-reviewer 병렬 실행, adversarial-review 활성화 조건, review-report 형식 |
| [workflows/docs.md](workflows/docs.md) | `/flow-docs` | 참조 문서 생성·갱신 흐름. git diff 기반 파일 수집, `docs/specs/<name>.md` 업데이트, `refDoc` 필드 기록 |
| [workflows/pr.md](workflows/pr.md) | `/flow-pr` | PR 발행 흐름. first-run(`gh pr create`)·re-entry(`gh pr edit`) 분기, PR body 템플릿, 브랜치 설정 |
| [workflows/done.md](workflows/done.md) | `/flow-done` | 완료 워크플로우. 아카이브 없이 로컬 토픽 폴더 삭제, 토픽 제거. 게이트: `pr:created`. 참조 문서 생성은 `/flow-docs` 1차 책임 |

### infrastructure/ — 배포 인프라

| 파일 | 내용 |
|------|------|
| [infrastructure/src-layout.md](infrastructure/src-layout.md) | `src/`를 배포 단일 진실 원천으로 두고 self-sync(루트↔src)·외부 프로젝트 배포 두 모드를 운용 |
| [infrastructure/scripts-esm-compat.md](infrastructure/scripts-esm-compat.md) | `.harness/scripts/`·`.claude/scripts/` Node 스크립트 ESM 통일과 디렉토리별 `package.json` 격리 |
| [infrastructure/deploy-manifest.md](infrastructure/deploy-manifest.md) | `deploy-harness.sh` 매니페스트 기반 selective cleanup. 이전 deploy 파일만 정리, 사용자 추가 파일 보존 |
| [infrastructure/harness-uv-runtime.md](infrastructure/harness-uv-runtime.md) | 하네스 전용 Python 환경 `.harness/runtime/` — `setup.sh` 설치·복구, `run.sh` 실행과 종료 코드, 준비 상태, 배포·배포 해제·worktree 연동 |
| [infrastructure/root-drift-check.md](infrastructure/root-drift-check.md) | 루트 사본이 `src/`와 다른지 검사 — 차이의 종류, 종료 코드, 세션 시작 알림 |
| [infrastructure/ci.md](infrastructure/ci.md) | 시험 그룹과 `run-tests.sh`, PR과 `develop` push의 macOS CI |

### search-adapters/ — 검색 API 어댑터

| 파일 | 내용 |
|------|------|
| [search-adapters/exa.md](search-adapters/exa.md) | Exa REST API search-adapter 스킬 (`$EXA_API_KEY` 기반 curl) — search·contents·answer·findSimilar |
| [search-adapters/firecrawl.md](search-adapters/firecrawl.md) | Firecrawl REST API v2 search-adapter 스킬 (`$FIRECRAWL_API_KEY` 기반 curl) — search·scrape·crawl |

### prompt/ — 프롬프트 작성·평가

| 파일 | 내용 |
|------|------|
| [prompt/authoring-guide.md](prompt/authoring-guide.md) | Opus 4.7 리터럴 해석 강화에 대응하는 7가지 프롬프트 작성 규칙. 베이스라인 자동 로드 + 메타 컴포넌트 명시 로드 두 채널 |
| [review-engine.md](review-engine.md) | spec-review·plan-review 리뷰 엔진 선택(`config.review.engine`: codex·antigravity·claude). `adapter-review-cli` 실행 흐름, `review-guard.js`의 실행 전 기록·검증·무효화·발행·회차 선택·복구, `doc-reviewer`, 보장 범위 |
| [prompt/eval-workflow.md](prompt/eval-workflow.md) | `prompt` 타입 Task PROPOSE→EVAL→REFINE 사이클. `prompt-engineer` 에이전트 + `stack-prompt` 스킬 |

### codex/ — Codex CLI 통합 (리뷰 엔진 중 하나)

| 파일 | 내용 |
|------|------|
| [codex/session-detection.md](codex/session-detection.md) | 리뷰 엔진 CLI 감지·캐싱(`detect-and-cache.js --engine=codex|antigravity`). `config.codex.*`·`config.antigravity.*` 캐시, 1시간 TTL, session-start 훅 연동 |
| [codex/codex-review.md](codex/codex-review.md) | Codex 리뷰 엔진의 개별 사항(`codex exec -s workspace-write` 자동 호출, 수동 명령, 게이트, 쓰기 경계). 공통 흐름은 review-engine |

### meta/ — 메타 스킬·계약

| 파일 | 내용 |
|------|------|
| [meta/skill-creator.md](meta/skill-creator.md) | 스킬 작성 메타가이드. harness 스킬 구조·컨벤션(1차), 공식 플러그인 eval 루프 개념(참조) |
| [meta/skill-registry.md](meta/skill-registry.md) | capability 기반 스킬 동적 탐색 인프라. SKILL.md `capabilities:` 규격, 어댑터 패턴 계약 |
| [meta/eval-harness.md](meta/eval-harness.md) | 스킬 품질 측정 EDD 프레임워크. Codex CLI 실행, code-based grader, pass@k 판정 |
| [meta/command-skill-boundary.md](meta/command-skill-boundary.md) | 커맨드(워크플로우 소유)와 스킬(재사용 단위 로직) 역할 경계 규칙 |

---

## 문서 간 관계

```
topic-lifecycle                          ← 상태 기계 중앙 참조
  └─ dev-context-config                  ← config.* 스키마 단일 진실 원천
       ├─ config.dev_impl.*              ← /flow-impl 동작 제어
       ├─ config.git.*                   ← /flow-setup git 동작 (dev-context-config 흡수)
       ├─ config.review.*                ← workflows/review, review-engine (소비)
       ├─ config.codex.*                 ← codex/session-detection (쓰기 전용)
       │                                    ├─ workflows/review (소비)
       │                                    └─ review-engine (소비, config.antigravity.* 포함)
       └─ config.docs.*                  ← workflows/docs (소비)
  └─ workflows/spec                      ← spec:* 상태
       └─ review-engine                  ← spec-review 1회 실행·검증·발행
  └─ workflows/plan                      ← plan:* 상태
       ├─ executable-plan-criteria       ← 커밋할 변경 조건·표준 검사·계획 리뷰 판정
       └─ review-engine                  ← plan-review 1회 실행·검증·발행
            └─ codex/codex-review        ← Codex 엔진 개별 사항
  └─ workflows/impl                      ← impl:* 상태 (커밋 계약 + 배치 모드)
       ├─ story-completion-check         ← 완료 보고서 대조·재시험·확인된 커밋·Done SHA
       ├─ wf-task-tracking               ← Task 도구 진행 표시 패턴
       └─ workflows/review               ← review-fix 상세
  └─ workflows/review                    ← review:* 상태
  └─ workflows/docs                      ← docs:* 상태 (참조 문서 생성·갱신 1차 책임)
  └─ workflows/pr                        ← pr:* 상태
  └─ workflows/done                      ← pr:created 게이트 → 토픽 제거

스킬 인프라:
  meta/skill-registry                    ← 동적 탐색 계약
       ├─ search-adapters/exa            ← search-adapter 구현
       ├─ search-adapters/firecrawl      ← search-adapter 구현
       └─ adapter-deep-research          ← search-adapter 소비

배포·인프라:
  infrastructure/src-layout              ← src/ → 루트·외부 프로젝트 배포
       ├─ infrastructure/deploy-manifest ← selective cleanup 메커니즘
       └─ infrastructure/scripts-esm-compat ← Node 스크립트 ESM 표준

디렉토리 그룹:
  workflows/                             ← spec·plan·impl·review·docs·pr·done
  infrastructure/                        ← src-layout·deploy-manifest·scripts-esm-compat
  search-adapters/                       ← exa·firecrawl
  prompt/                                ← authoring-guide·eval-workflow
  codex/                                 ← session-detection·codex-review
  meta/                                  ← skill-creator·skill-registry·eval-harness·command-skill-boundary
```
