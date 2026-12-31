# /flow-impl 워크플로우

> `/flow-impl`은 구현 계획의 Story를 하나씩, 또는 `--all` 배치로 순차 실행한다. Story 완료는 구현 주체가 쓰는 완료 보고서와 `story-check.js`의 대조로 판정한다. 커밋은 계획의 `**Commit**` 필드로 만들고, 커밋 SHA는 계획 문서의 `- **Done**:` 줄에 기록한다.

## Overview

기본적으로 `/flow-impl`은 Story 하나를 실행하고 멈춘다. 배치 모드(`--all` 또는 `config.dev_impl.batch_mode=true`)에서는 미완료 Story 전체를 순차로 실행한다.

각 Story는 다음 순서로 진행된다.

1. 기준선 기록
2. 구현 위임과 완료 보고서 작성
3. 보고서 대조
4. code-reviewer
5. 커밋 대상 확정과 재시험
6. Completion Criteria 판정
7. 확인된 커밋
8. 계획 문서에 완료 기록 (Story 커밋 뒤 수정, 다음 Story 커밋에 실림)

어느 단계든 실패하면 완료를 기록하기 전에 정지한다. 배치 실행이면 배치 전체가 멈춘다.

완료 판정의 근거는 다음 셋이다.

| 판정 대상 | 근거 |
|---|---|
| Task 체크박스 | 완료 보고서의 `tasks` |
| 변경 범위 | 기준선 대비 `git` 작업 트리 |
| 테스트 | 보고서 `testRuns`. 리뷰 뒤 파일이 바뀌었으면 재실행 결과 `retestRuns` |

Claude Task 도구(`TaskCreate`·`TaskUpdate`)는 진행 표시용이다. Task 도구가 없는 세션에서도 질문 없이 진행된다. 보고서 형식, `story-check.js` 서브커맨드, 문제 코드, 복구 후보 조건의 상세는 [story-completion-check.md](../story-completion-check.md)에 있다.

## Structure / Schema

### 관련 파일

```
.claude/skills/flow-impl/SKILL.md          Story 실행 흐름·정지 규칙 (단일 진실 원천)
.claude/skills/wf-task-tracking/SKILL.md   Task 도구 진행 표시 패턴
.claude/agents/tdd-specialist.md           tdd Story 구현 + 완료 보고서
.claude/agents/refactor-cleaner.md         refactor Story 구현 + 완료 보고서
.claude/agents/prompt-engineer.md          prompt Story 구현 + 완료 보고서
.harness/
├── commit-scopes.md                       프로젝트별 commit scope 목록 (교체 가능)
├── rules/git-workflow.md                  commit/PR/브랜치 정책 (공유)
├── contracts/
│   ├── implementation-plan.md             Story·Task 계층, Commit 섹션, Done 줄 형식
│   └── completion-report.md               Story 완료 보고서 JSON 형식
└── scripts/
    ├── story-check.js                     보고서 대조·재시험 기록·커밋 확인 CLI
    └── story-check-lib.js                 공용 도우미
```

### 토픽 폴더 변수

`/flow-impl`은 Step 1에서 두 폴더를 읽는다.

| 변수 | 값 | 용도 |
|---|---|---|
| `<topic_dir>` | `localDir` (`docs/_local/topics/<topic>`) | `story-reports/` 보고서·기준선·`final.json` |
| `<tracked_dir>` | 추적 폴더 `docs/topics/<topic>` | 계획 문서 위치. `story-check.js`에 `--tracked-dir`로 전달 |

`localDir`이 없으면(옛 폴더 구조) 안내를 출력하고 어떤 Story도 실행하지 않고 정지한다. `<tracked_dir>`이 현재 토픽의 `docs/topics/<topic>`과 정확히 같지 않으면 `TRACKED_DIR_UNEXPECTED`로 정지한다(`story-check`는 별도로 `^docs/topics/[A-Za-z0-9_-]+$` 형식을 검사한다). 두 정지 모두 배치 상태를 정리하지 않아 다음 호출에서 재개 질문이 뜬다.

### implementation-plan.md 포맷

```markdown
## Story List

### [ ] Story N: <title>
- **Type**: tdd | config | infra | refactor | prompt
- **Goal**: ...
- **Tasks**:
  - [ ] T<N>.<M> — <imperative one-liner subject>
  - [ ] T<N>.<M+1> — <imperative one-liner subject>
- **Completion Criteria**: ...
- **Commit**: `<type>(<scope>): <subject>`
```

계층 구조는 Story List → Story N → Tasks(`T<storyN>.<taskM>`) → Completion Criteria → Commit이다. 각 Task 불릿의 첫 줄은 한 줄 명령형 subject이며, `TaskCreate`의 `subject`로 그대로 쓴다. sub-bullet·코드 블록·표는 구현자용 세부 내용으로 허용하며 Task 도구 항목에는 반영하지 않는다.

Story가 완료되면 같은 Edit에서 헤더를 `### [x] Story N`으로 바꾸고, `- **Commit**:` 줄 바로 위에 Done 줄을 넣는다.

```markdown
### [x] Story N: <title>
...
- **Done**: <full sha>
- **Commit**: `<type>(<scope>): <subject>`
```

커밋을 생략했으면 `- **Done**: skipped`다. `**Commit**` 필드가 없는 Story는 블록의 마지막 줄 뒤에 넣는다. Done 줄이 없는 `[x]` Story(이 규칙 전의 계획)는 완료로 본다. `plan-review`는 Done 줄을 검사하지 않는다.

`prompt` 타입은 Completion Criteria에 Eval Cases와 Acceptance를 포함한다(아래 Eval Case 스키마).

### Eval Case 스키마

`prompt` 타입 Story의 Completion Criteria에 적는 평가 케이스 형식이다. planner·plan-review·prompt-engineer가 공유하는 계약이다.

| 전략 | 적용 기준 | 필수 필드 |
|------|----------|---------|
| `direct` (기본값, 생략 가능) | 정확한 텍스트·구조 일치 | Input, Expected |
| `rubric` | 주관적 품질 (어조, 간결성, 준수 여부) | Input, Criteria, Rubric, Pass |
| `judge` | 복잡한 추론·정확성 (Claude-as-judge) | Input, Expected, Pass |

**`direct` 전략** (전략 태그 생략 가능):
```markdown
- [ ] Eval 1: Input: "<시나리오>" → Expected: "<기대 출력 텍스트 또는 패턴>"
```

**`rubric` 전략:**
```markdown
- [ ] Eval 2 [rubric]: Input: "<시나리오>"
    Criteria: "<평가 기준>"
    Rubric: "1=<나쁜 예 설명>, 5=<좋은 예 설명>"
    Pass: score >= N
```

**`judge` 전략:**
```markdown
- [ ] Eval 3 [judge]: Input: "<시나리오>"
    Expected: "<기대 동작 설명 (비교 기준용)>"
    Pass: judge 통과
```

**Acceptance 계산 규칙:**
```markdown
- [ ] Acceptance: N/M eval 통과
```
- M은 Eval Case 총 개수, N은 통과해야 하는 개수다(일반적으로 N = M).
- N ≠ M이면 명시한다(예: `Acceptance: 2/3 eval 통과`).
- 각 Eval의 Pass 조건 충족 여부로 통과를 센다.

정체 감지 지표는 전략과 무관하게 각 Eval의 이진 통과(1)/실패(0)를 합한 pass_count다. 연속 2회 증가가 없으면 정체로 판정한다.

### plan-review 검증 규칙 (`prompt` 타입)

| 검증 항목 | 미충족 시 결정 |
|----------|-------------|
| Eval Case 최소 2개 이상 | NOTE |
| 각 Eval에 Input 필드 존재 | NOT READY |
| `direct` Eval에 Expected 필드 존재 | NOT READY |
| `rubric` Eval에 Criteria + Rubric + Pass 필드 존재 | NOT READY |
| `judge` Eval에 Expected + Pass 필드 존재 | NOT READY |
| `Acceptance: N/M eval 통과` 줄 존재 | NOT READY |
| N ≤ M 이고 N ≥ 1 | NOT READY |

### 배치 상태 필드

서브에이전트 완료 후 세션 메모리의 `batch` 변수가 사라져도 배치 루프가 이어지도록, 배치 상태를 `dev-context.json`에 저장한다.

| 필드 | 위치 | 설명 |
|------|------|------|
| `currentBatchRunning` | `config.dev_impl` | 배치 진행 중 여부 (`true`/`false`) |
| `currentBatchTopic` | `config.dev_impl` | 배치가 시작된 토픽 (topic-scoped) |
| `currentStory` | 토픽 | 다음 미완료 Story. 계획 문서에서 다시 계산해 쓴다 |

## Behavior

### 실행 흐름

**Step 1 — 컨텍스트·플래그·게이트, Story 분류와 선택**

- `--all` 플래그, 또는 인자 없이 `config.dev_impl.batch_mode=true`이면 배치 모드다. 명시적 Story 인자(`S2` 등)는 항상 단일 Story로 실행한다(explicit-Story-wins).
- 배치 상태가 남아 있으면(`currentBatchRunning == "true"`) 다음과 같이 처리한다.
  - 토픽이 다르면 조용히 초기화한다.
  - 토픽이 같으면 재개할지 초기화할지 묻는다.
  - 명시적 Story 인자가 있으면 이 감지를 건너뛴다.
- `phase:status` 게이트:

  | `phase:status` | 동작 |
  |----------------|------|
  | `plan:confirmed` | `update-state --phase=impl --status=in-progress` 호출 후 진행 |
  | `impl:in-progress` | 그대로 진행 |
  | (그 외) | 게이트 실패 메시지 출력 후 정지 |

  `update-state`가 비-0으로 끝나면 즉시 정지한다. 배치 상태 필드는 정리하지 않으므로, 다음 호출에서 재개 질문이 뜬다.
- **Story 분류**: 계획 문서의 모든 Story를 Done 줄과 `story-reports/` 기록으로 분류한다. 분류 결과는 완료·히스토리 불일치·복구 후보·미완료 중 하나다. 분류 표와 복구 후보 조건은 [story-completion-check.md](../story-completion-check.md#재개-판정)에 있다.
- **Story 선택**:

  | 대상의 분류 | 명시적 Story 인자 | 인자 없음 |
  |---|---|---|
  | 계획에 히스토리 불일치가 하나라도 있음 | 대상 자신의 행 적용 | 첫 불일치 Story로 정지 |
  | 완료 | 이미 완료됐다고 알리고 정지 | 건너뜀 |
  | 히스토리 불일치 | 정지 | (첫 행) |
  | 복구 후보 | 기록 확인 질문 | 첫 비완료 Story일 때 기록 확인 질문 |
  | 미완료 | 실행 | 첫 비완료 Story 실행 |

  인자가 없고 `currentStory`가 고른 대상과 다르면, 계획 문서를 따르고 경고한다. 비완료 Story가 없으면 다음과 같이 끝난다.
  - 이번 호출에서 Story를 완료한 배치: 배치 완료로 끝난다.
  - 그 밖: 모든 Story가 완료됐다고 알리고 정지한다.
- **기록 확인 질문**: 커밋 직후·계획 갱신 전에 중단된 Story에 대해 묻는다.
  - `RECORD`: Step 2~8을 건너뛰고 HEAD를 완료로 기록한다(Step 9·10).
  - `RERUN`: Step 2부터 다시 실행한다.

**Step 2 — Story 상세 파악**

계획 문서에서 Type, Goal, Tasks(`- [ ] T<storyN>.<taskM> — <subject>`), Completion Criteria를 읽는다. 이때 읽은 Completion Criteria의 검증 명령 리터럴은 Step 6.5 재시험 승인의 기준이 된다.

**Step 3 — 작업 전 브리핑과 승인**

- 배치 모드에서 두 번째 Story부터는 한 줄 시작 안내만 출력하고 바로 진행한다.
- 그 밖에는 `config.dev_impl.auto_start`를 먼저 읽고 전체 브리핑(개요·작업 계획·변경 파일·주의 사항)을 출력한다.
  - `"true"`이면 자동 시작 안내를 덧붙이고 승인 없이 진행한다.
  - 그 밖의 값이면 브리핑을 모두 보여 준 뒤 다음 턴에서 시작·중단을 질문 도구로 묻는다([show-then-ask.md](../show-then-ask.md)). Step 1에서 `currentStory` 불일치 안내(`CURRENT_STORY_DRIFT`)를 냈으면 브리핑 앞에 반복한다. 기타 답변은 계획 수정 요청으로 받아 같은 방식으로 다시 보여 주고 묻는다.

**Step 4 — Task 진행 표시와 기준선 기록**

1. 현재 Story의 모든 Task를 `TaskCreate(status='pending')`로 일괄 생성한다. 도구가 없거나 호출이 실패해도(재시도 Story의 중복 ID 포함) 경고 없이 계속한다.
2. `story-check.js snapshot`으로 작업 트리 기준선을 기록하고 `attempt`를 받는다. 같은 Story의 이전 시도 기록은 `story-reports/attempts/`로 옮겨진다.

**Step 5 — Story 타입별 구현 위임**

| Type | 구현 주체 | 동작 |
|------|---------|------|
| `tdd` | tdd-specialist | RED → GREEN → REFACTOR 사이클 |
| `prompt` | prompt-engineer | PROPOSE → EVAL → REFINE 사이클 (`stack-prompt` 스킬, 최대 5회) |
| `refactor` | refactor-cleaner | 기존 테스트 커버리지 확인 후 구조적 개선 |
| `config` | 메인 세션 | 설정 파일 변경 및 검증 |
| `infra` | 메인 세션 | 인프라 변경 및 문서화 |

위임 프롬프트는 다음 순서로 구성한다.

1. `Language:` 줄
2. Story ID, `attempt`, 보고서 경로(`<topic_dir>/story-reports/<id>.json`, 로컬 폴더)
3. 완료 보고서 계약 Load 지시

구현 주체는 성공해도 실패해도 작업 끝에 보고서를 쓴다. `config`·`infra` Story는 메인 세션이 쓴다. 실패의 처리는 보고서 파일 유무로 갈린다.

- 보고서 파일이 있으면: Step 5.5의 `reported-failure`로 처리한다.
- 텍스트로만 실패를 보고하고 보고서 파일이 없으면: Step 5에서 정지한다.

**Step 5.5 — 완료 보고서 대조**

`story-check.js verify`로 보고서를 계획 문서와 작업 트리에 대조한다. 대조 내용은 Task ID, 실제 변경 경로, `result`, 테스트 실행, 기존 변경과의 겹침, 민감 경로다. 유효한 `ok:true`일 때만 Step 6으로 간다.

**Step 6 — code-reviewer**

모든 타입에 적용한다. 리뷰어가 이슈를 분류하고 CRITICAL·HIGH는 즉시 수정한다.

- `tdd` 타입: code-reviewer 직후 외부 플러그인 스킬 `simplify`로 재사용·효율성·품질을 다시 검토한다. `simplify`가 등록되지 않은 환경에서는 건너뛴다.
- `prompt` 타입: code-reviewer는 comment-only로, 평가 대상 프롬프트 파일을 수정하지 않는다. 수정이 필요하면 prompt-engineer를 다시 불러 eval 게이트를 다시 통과한다.

**Step 6.5 — 커밋 대상 확정과 재시험**

1. `story-check.js finalize`가 기준선 대비 순변경 전체를 `finalFiles`로 정한다. 보고서 검증 뒤 파일이 바뀌었으면 `retestNeeded:true`를 낸다.
2. `retestNeeded`이면 보고서 `testRuns`의 명령을 판정한다.
   - 비었거나 제어 문자·메타문자가 있는 명령, 또는 `testRuns`가 있는 `prompt` Story는 거부한다(`verify`가 먼저 막는다).
   - Completion Criteria가 검증 명령으로 제시한 백틱 리터럴과 같은 명령은 묻지 않고 실행한다.
   - 그 밖의 명령은 사용자에게 승인을 묻는다.

   판정 상세는 [story-completion-check.md](../story-completion-check.md#재시험-명령-판정)에 있다. 실행 결과는 `story-check.js record-retest`로 `final.json`의 `retestRuns`에 기록한다. 실패나 부수 효과가 있으면 정지한다.

**Step 7 — Completion Criteria 판정과 기록**

Step 7은 계획 문서를 고치지 않는다.

- **(a) 판정**: 현재 Story의 모든 최상위 기준 줄을 매번 점검하고, 줄마다 `{text, pass, evidence}`를 만든다. 이미 `[x]`인 줄도 다시 점검한다.
  - 파일 존재, 내용 검색, Git 읽기 명령 같은 read-only 명령만 실행한다.
  - 기준이 백틱 리터럴로 명시한 read-only 명령은 mutating·명령 연결 토큰(`-delete`, `-exec`, `>`, `>>`, `<`, `rm`, `mv`, `cp`, `chmod`, `chown`, `|`, `;`, `&`, 백틱, `$(`, `=(`, `<(`, 줄바꿈 등)이 없을 때만 실행한다.
  - 테스트는 다시 실행하지 않는다. 재시험했으면 `retestRuns`를, 아니면 보고서 `testRuns`를 인용한다.
  - 판정 근거가 없으면 FAIL로 두고 `evidence-not-available`을 적는다.
- **(b) 기록**: 판정 배열을 `story-check.js record-criteria`로 `final.json`의 `criteria`에 쓴다. 배열 길이가 기준 줄 수와 다르면 `criteria-count`다.
- **정지 대상**: 정지 대상 기준이 하나라도 FAIL이면 정지한다.
  - `prompt` Story는 Eval Case 줄이 아니라 Acceptance 줄로 판정한다. Acceptance 허용 범위 안의 Eval 실패는 정지하지 않는다.
  - Acceptance 줄이 없거나 N/M을 읽을 수 없으면 정지한다.
- **출력**: 판정 결과를 `[PASS]`/`[FAIL]` 형식의 단순 리스트로 출력한다.

**Step 8 — 확인된 커밋**

`config.dev_impl.auto_commit`에 따라 커밋을 진행한다.

- `auto_commit`이 `true`면 묻지 않고 커밋한다.
- 그 밖(기본)이면 커밋 메시지, `finalFiles`, 추적 폴더 경로를 모두 보여 주고 다음 턴에서 커밋·건너뛰기·중단을 질문 도구로 묻는다([show-then-ask.md](../show-then-ask.md)).
  - 건너뛰면 커밋하지 않고 Step 9에서 `- **Done**: skipped`를 기록한다.
  - `**Commit**` 필드가 없는 Story는 생략 여부를 묻는다.

커밋은 한 번의 Bash 호출 안에서 `precommit` → `git --literal-pathspecs commit -F - -- <finalFiles>` → `postcommit` 순서로 실행한다. 각 단계는 `STORY_COMMIT_STEP=` 마커로 결과를 알린다. `postcommit`이 실패해도 이미 만든 커밋은 되돌리지 않고 정지한다.

`precommit`이 `finalFiles`를 스테이징한 뒤 `git status`로 추적 폴더 `<tracked_dir>`의 변경 경로를 조사해 있으면 함께 스테이징한다. 이전 Story의 진행 표시(Step 9의 계획 수정)가 이 경로로 이번 Story 커밋에 실린다. 스테이징이 실패하면(`tracked-add-failed`) 커밋하지 않고 정지한다. 커밋 확인 질문 전에 `finalFiles`와 함께 추적 폴더 경로가 표시된다.

**Step 9 — 계획 문서에 완료 기록 (한 번의 Edit)**

`<tracked_dir>`의 계획 문서를 Story 커밋 뒤에 고친다. Done 줄이 이 커밋의 SHA를 담으므로 같은 커밋에 넣을 수 없다. 수정은 다음 Story의 Step 8 커밋에 실리고, 마지막 Story의 표시는 `/flow-docs`의 폴더 삭제 커밋과 함께 사라진다. 다음 네 가지를 한 번의 Edit으로 바꾼다.

- Story 헤더를 `[x]`로 바꾼다.
- `- **Done**: <full sha>`(또는 `skipped`) 줄을 넣는다.
- 보고서 `tasks`의 `done: true` Task 줄을 `[x]`로 바꾼다.
- `criteria`의 `pass: true` 기준 줄을 `[x]`로 바꾼다.

Edit 직후 이 Story의 Task에 `TaskUpdate(status='completed')`를 호출한다. 실패는 무시한다.

**Step 10 — `currentStory` 갱신**

계획 문서에서 첫 `### [ ] Story N`을 찾아 `S<N>`을 쓴다. 남은 Story가 없으면 `null`을 쓴다.

**Step 10.5 — 배치 루프 결정**

- 명시적 Story 인자가 있었으면 루프하지 않는다.
- `currentBatchRunning == "true"`이고 토픽이 같으면 `batch = true`를 복원한다(세션 메모리 소실 보완).
- 다음 Story가 있으면 계획을 다시 분류한 뒤 Step 2로 간다(복구 후보면 기록 확인 질문). 없으면 Step 11로 간다.

**Step 11 — 완료 브리핑과 종료**

모든 종료 경로에서 브리핑 직전에 `currentBatchRunning`·`currentBatchTopic`을 `false`로 초기화한다. 브리핑은 세 종류다.

- 단일 Story 모드: Story 완료 브리핑과 다음 Story 안내
- 배치 완료: 완료 Story 목록과 `/flow-review` 안내
- 배치 중단: 중단 Story, 사유, 재개 방법 안내

### prompt 타입 상세

`prompt-engineer`는 Goal, Eval Cases(Completion Criteria에서 파싱), Acceptance 임계값, 대상 파일 경로, 보고서 경로와 `attempt`를 받아 PROPOSE→EVAL→REFINE 사이클을 실행한다.

- 최대 5회 반복한다. 연속 2회 pass_count 증가가 없으면 정체로 판단하고 즉시 보고한다.
- 보고서의 `result`: SUCCESS면 `complete`, STAGNATION·MAX_ITER면 `failed`다. 실패 사유에 pass_count/M을 적는다.
- Bash 도구가 없으므로 `testRuns`는 비운다. eval 결과는 대상 프롬프트를 다루는 Task의 `evidence`에 요약한다.

### 커밋 계약

**Story 커밋**

1. 커밋 메시지는 계획의 `**Commit**` 필드에서만 가져온다. 메시지를 새로 지어내지 않는다.
2. 스테이징·커밋 대상은 `finalFiles`뿐이다. `git add -A`나 `git add .`로 전체를 올리지 않는다.
3. 메시지는 따옴표 친 HEREDOC으로 `git commit -F -`의 stdin에 넘긴다. 메시지의 어느 줄이 구분자 `COMMIT_MSG`와 같으면 `_1`·`_2`…를 붙여 겹치지 않는 구분자를 쓴다.
4. amend하지 않는다. 항상 새 커밋을 만든다.
5. 바뀐 민감 파일(`.env*`, `*.pem`, `*.key`, `credentials.json`)은 Step 5.5·6.5에서 `sensitive-path`로 정지한다. `auto_commit` 값과 무관하다.

**review-fix 커밋** (`/flow-review`)

- CRITICAL·HIGH 이슈 수정은 별도 커밋으로 만든다.
- 권장 메시지는 `fix: review feedback`이다(강제 아님).
- 본문에 고친 이슈를 `- <키> <설명>` 한 줄씩 적는다(키: `[<리뷰어>] <file>:<line>`). 리뷰 보고서는 이 줄이 있는 이슈만 `fixed`로 기록한다.
- amend하지 않으며, 계획의 Commit 필드는 바꾸지 않는다.

**커밋 메시지 형식**

```
<type>(<scope>): <subject>   (subject 72자 이내)

[optional body]
```

- type: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`
- scope: `.harness/commit-scopes.md`에 정의된 값을 권장한다(자유 허용, warning 수준 검증).
- plan-review는 Commit 섹션의 type·scope·subject를 warning 수준으로 검증한다.
- content policy: 메시지에 하네스 워크플로우 도구(슬래시 커맨드·서브에이전트·스킬 이름)를 노출하지 않는다.
  - 단일 진실 원천은 `.harness/rules/git-workflow.md`의 "메시지 콘텐츠 정책: 워크플로우 노출 차단" 절이다.
  - 정책 분포·금지 카테고리·carve-out 규칙은 [commit-pr-message-policy.md](../commit-pr-message-policy.md)에 있다.

### 배치 모드

| 활성화 방법 | 설명 |
|------|------|
| `/flow-impl --all` | 해당 호출에 한해 배치 모드 진입 |
| `config.dev_impl.batch_mode=true` | 인자 없는 호출을 항상 배치 모드로 실행 |

명시적 Story 인자(예: `/flow-impl S2`)가 있으면 `batch_mode`와 무관하게 단일 Story만 실행한다.

**정지 조건**: 아래 중 하나라도 발생하면 그 Story의 완료를 기록하지 않고 배치를 멈춘다(`batch_failed`).

| # | 조건 | 단계 |
|---|------|------|
| 1 | 히스토리 불일치(Done SHA가 HEAD의 조상이 아님), 기준선 기록 실패(`snapshot`) | Step 1, 4 |
| 2 | 구현 주체가 보고서 없이 텍스트로만 실패 보고 | Step 5 |
| 3 | 보고서 대조 실패(`verify`, `finalize`) | Step 5.5, 6.5 |
| 4 | code-reviewer blocking 이슈 미해결 | Step 6 |
| 5 | 재시험 명령 거부·정지 선택, 재시험 실패(`record-retest`) | Step 6.5 |
| 6 | 기준 기록 실패(`record-criteria`), 정지 대상 기준 FAIL, `prompt` Story의 Acceptance 줄 없음 | Step 7 |
| 7 | `**Commit**` 필드 없는 Story에서 생략 거부, 커밋 거부(중단) | Step 8 |
| 8 | 커밋 확인 실패(`precommit-failed`, `postcommit-failed`, 마커 없음), 커밋 명령 실패(`commit-failed`) | Step 8 |

Step 5부터 커밋 실패까지의 구간에서 정지하면 Story 변경이 작업 트리에 남는다. 다시 실행하기 전에 먼저 정리하라는 안내를 함께 출력한다.

**완전 자동화 조합**: `batch_mode`, `auto_start`, `auto_commit`을 모두 켜면 첫 Story 승인 뒤의 인간 게이트가 없어진다. 단, 계획 리터럴과 같지 않은 재시험 명령의 승인 질문은 남는다. 신뢰할 수 있는 환경에서만 쓴다.

```bash
# dev-context.json config.dev_impl 예시
{
  "batch_mode": true,
  "auto_start": true,
  "auto_commit": true
}
```

### 공유 규칙 위치

- `.harness/rules/` — Claude Code + Codex 공유 (coding-style, git-workflow, testing, security, typescript)
- `.claude/rules/common/` — Claude Code 운영 규칙만 (agents, performance, development-workflow, component-boundaries)
- `.harness/commit-scopes.md` — 프로젝트별 scope 목록. 다른 프로젝트에 복사할 때 이 파일만 교체한다.

### PR 병합 단위 체크 (`/flow-spec` + `.harness/contracts/spec.md`)

스펙 작성 중 다음 기준으로 단일 PR 적합성을 검증한다(전체 기준은 `.harness/contracts/spec.md`).

- 독립 배포 가능 (다른 PR 없이 merge 가능)
- 독립 롤백 가능 (revert 시 다른 기능이 깨지지 않음)
- 3개 이상의 독립 목표 → 분할 권장

## Constraints

- **커밋 규칙**
  - `git add -A`를 쓰지 않는다. `finalFiles`만 스테이징하고 경로를 지정해 커밋한다.
  - amend하지 않는다. 항상 새 커밋을 만든다. 확인 실패 뒤에도 이미 만든 커밋을 되돌리지 않는다.
- **실행 범위**
  - 명시적 Story 인자는 `batch_mode`를 무효화하고 stale 감지를 건너뛴다(explicit-Story-wins).
  - 배치 상태(`currentBatchRunning`·`currentBatchTopic`)는 topic-scoped다. 토픽이 다른 stale 상태는 조용히 초기화한다.
  - 병렬 실행은 없다. Story는 순차로 실행한다.
  - 실패한 Story를 자동으로 다시 시도하거나 건너뛰지 않는다. 대조 실패 시 구현 에이전트에 자동으로 다시 맡기지 않는다.
  - 모든 Story가 끝나도 `/flow-review`를 자동으로 부르지 않는다.
- **완료 판정**
  - 추적 폴더(`docs/topics/<topic>/`)는 Story 변경 판정 대상에서 제외하며, 계획 문서는 그 폴더에 있다.
  - 계획 문서가 Story 완료의 원천이다. `currentStory`는 계획 문서에서 다시 계산하고, 값이 다르면 계획 문서를 따른다.
  - Task 완료는 보고서 `tasks`로 판정한다. Task 도구 상태는 세션 단위의 진행 표시이며, 완료 판정에 쓰지 않는다.
  - 사용자의 기존 변경이 섞인 파일(`baseline-overlap`)과 바뀐 민감 파일(`sensitive-path`)은 커밋하지 않고 정지한다.
- **명령 실행**
  - Step 7 (a)의 Bash 호출은 read-only 명령으로 제한한다. 기준이 명시한 명령도 mutating 토큰이 있으면 실행하지 않는다. 악의적인 계획 파일이 파괴적 명령을 우회하지 못하게 하기 위해서다.
  - 재시험 명령은 메타문자·제어 문자를 거부한다(`verify`와 Step 6.5). Completion Criteria의 검증 리터럴이 아닌 명령은 사용자 승인을 받은 뒤에만 실행한다.
- **`prompt` 타입**
  - 반복 상한은 5회다. 연속 2회 pass_count 증가가 없으면 즉시 중단하고 보고한다.
  - code-reviewer는 평가 대상 프롬프트 파일을 수정하지 않는다(comment-only).
- **보조 도구**
  - `simplify`는 `tdd` 타입에만 적용한다.
- **미지원**
  - git hooks 자동 설치(commit-msg·pre-push hook)는 하지 않는다.
  - hotfix·release 브랜치는 지원하지 않는다. `feature`·`fix`·`chore` 브랜치만 쓴다.
