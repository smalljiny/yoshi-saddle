# 토픽 라이프사이클

> dev-context.json 기반 상태 기계로 /flow-spec부터 /flow-done까지 토픽 전체 생명주기를 관리한다.

## 개요

토픽 라이프사이클은 Claude Code 개발 하네스에서 작업 단위(토픽)의 상태를 일관되게 추적하고, 각 단계의 게이트를 강제 적용하는 시스템이다. `/flow-spec` 시점부터 토픽을 `dev-context.json`에 등록하고, `phase:status` 쌍으로 상태를 표현하며, `dev-context.js` CLI를 통해 모든 읽기/쓰기를 단일화한다. Codex `plan-review` 스킬을 통해 구현 계획을 검증하고, `/flow-done`에서 로컬 토픽 폴더를 지우고 토픽을 제거한다(아카이브 없음). 토픽 문서의 추적·로컬 폴더 구분은 [topic-docs.md](topic-docs.md)를 따른다.

## 구조 / 스키마

### 디렉토리

```
.harness/
├── scripts/
│   ├── dev-context.js          CLI 스크립트 (8개 서브커맨드, config 점 경로 지원, boolean flag 파싱)
│   └── dev-context.test.js     89개 테스트 (node:test)
└── contracts/
    ├── spec-review.md          spec-review 리포트 형식 계약
    ├── plan-review.md          plan-review 리포트 형식 계약
    └── implementation-plan.md  구현 계획 형식 계약

.claude/
└── skills/
    ├── flow-spec/SKILL.md       토픽 등록 + spec 작성
    ├── flow-plan/SKILL.md       spec:confirmed 게이트 + plan-review 안내
    ├── flow-impl/SKILL.md       plan:confirmed 게이트 + impl:in-progress 전환 + auto_start 소비
    ├── flow-review/SKILL.md     impl:in-progress 게이트 + 완료 검사
    ├── flow-done/SKILL.md       pr:created 게이트 + 로컬 토픽 폴더 삭제 (아카이브 없음)
    └── meta-dev-context/SKILL.md    dev-context.js 사용 계약 스킬

.agents/skills/
├── spec-review/ (v16)  8점 스펙 품질 게이트
└── plan-review/ (v12)  8점 구현 계획 품질 게이트
```

### dev-context.json 스키마

```json
{
  "current_topic": "<topic-name>",
  "topics": {
    "<topic-name>": {
      "phase": "spec | plan | impl | review | docs | pr",
      "status": "drafting | reviewing | confirmed | ready | in-progress | generated | created",
      "spec": "docs/topics/<topic>/spec.md",
      "specReview": "docs/_local/topics/<topic>/spec-review-<yymmddhhmmss>.md",
      "plan": "docs/topics/<topic>/implementation-plan.md",
      "planReview": "docs/_local/topics/<topic>/plan-review-<yymmddhhmmss>.md",
      "localDir": "docs/_local/topics/<topic>",
      "currentStory": "<story-id> | null",   // 이전 필드명 currentTask에서 rename. readContext() 시점에 자동 마이그레이션됨 (currentTask 존재 + currentStory 미존재 시 복사 후 삭제).
      "refDoc": "docs/specs/<name>.md",
      "branchType": "feature | fix | chore",
      "baseBranch": "<branch-or-null>",
      "reviewStartSha": "<40-hex-sha> | null",
      "reviewReport": "<localDir>/review-report-<yymmddhhmmss>.md | null",
      "splitTopics": "<child-a>,<child-b> | null",
      "splitFrom": "<parent-topic> | null",
      "createdAt": "<ISO 8601>",
      "updatedAt": "<ISO 8601>"
    }
  },
  "config": { ... },
  "updatedAt": "<ISO 8601>"
}
```

- `spec`·`plan`: git이 추적하는 폴더 `docs/topics/<topic>/`의 경로.
- `specReview`·`planReview`·`localDir`: git-ignored 로컬 폴더 `docs/_local/topics/<topic>/`의 경로. `localDir`은 `register-topic`이 기록하며 리뷰 보고서·`story-reports/`·`review-report-*`가 있는 폴더다. `/flow-done`이 이 폴더를 지운다.
- `refDoc`: `/flow-docs` 완료 시 저장. PR body의 참조 문서 링크로 사용.
- `branchType`: `/flow-pr`의 브랜치명 패턴 검증에 사용.
- `baseBranch`: 토픽의 기준 브랜치. 비어 있거나 `null`이면 `config.git.baseBranch`를 쓴다. `resolve-base --pin`이 처음 사용할 때 기록하며, 기록된 뒤에는 config가 바뀌어도 이 값을 쓴다.
- `reviewStartSha`: 최종 리뷰 라운드의 시작 커밋(40자리 소문자 hex 전체 SHA). 라운드 폴더 `<localDir>/review-run/<reviewStartSha>/`의 이름이며 재개 때 같은 범위를 다시 잡는 데 쓴다.
- `reviewReport`: 최종 리뷰 완료 기록. 보고서 파일을 쓴 뒤 그 경로를 기록하며, `/flow-docs` 진입과 `/flow-review` 재개 판정이 이 값을 읽는다.
- `reviewStartSha`·`reviewReport`: `update-state`·`force-state`에서 목표 phase가 `spec`·`plan`·`impl`이면 상태 갱신과 같은 쓰기에서 둘 다 `null`로 바꾼다. 키가 있을 때만 바꾸고 새로 만들지 않는다.
- `splitTopics`: 스펙을 나눈 하위 토픽 이름을 쉼표로 이은 목록. `splitFrom`: 분할로 생긴 하위 토픽의 부모 토픽 이름. 분할 하위 토픽만 `splitFrom`을 갖는다.

최상위 필드:
- `current_topic`·`topics`: 본 문서가 다루는 토픽 라이프사이클 상태
- `config`: 하네스 운영 설정 (깊이 2의 `config.<namespace>.<key>` 구조). 상세는 `dev-context-config.md`
- `updatedAt`: 파일 전체의 마지막 쓰기 시각 (`writeContext()`가 원자적 쓰기 직전에 갱신)

### 상태 전환표

| From | Allowed Next |
|------|-------------|
| spec:drafting | spec:reviewing |
| spec:reviewing | spec:confirmed, spec:drafting |
| spec:confirmed | plan:ready |
| plan:ready | plan:reviewing |
| plan:reviewing | plan:confirmed, plan:ready |
| plan:confirmed | impl:in-progress |
| impl:in-progress | review:in-progress |
| review:in-progress | impl:in-progress, docs:generated |
| docs:generated | pr:created, review:in-progress |
| pr:created | docs:generated |

## 동작

### dev-context.js CLI

9개 서브커맨드로 `dev-context.json`을 전담 관리한다(`resolve-base`·`migrate-layout`은 아래 별도 절):

- `register-topic --topic=<n> --spec=<path> [--split-from=<parent>]` — `spec:drafting`으로 등록, `current_topic` 설정, 레거시 필드 정리. `--split-from`은 값이 필요하며 토픽 이름 규칙을 따르고 `null`과 `--topic`과 같은 값은 거부한다(상태 파일을 읽기 전 검사, 위반은 `register-topic: invalid value for splitFrom: <사유>`). 값이 있으면 등록과 같은 쓰기에서 `splitFrom`을 기록하고, 옵션이 없으면 키를 만들지 않는다
- `update-state --topic=<n> --phase=<p> --status=<s>` — 전환 테이블 기반 유효성 검사 후 전환. 목표 phase가 `spec`·`plan`·`impl`이면 같은 쓰기에서 `reviewStartSha`·`reviewReport`를 `null`로 비운다
- `set-field --topic=<n> --field=<f> --value=<v>` — 단일 필드 업데이트 (`phase`/`status` 보호됨). `--field=current_topic`은 `--topic` 없이 사용. `--field=config.<ns>.<key>`(깊이 2 고정) 경로는 전역 config 필드로 처리되며 config 경로에서만 타입 추론(`true`/`false` → boolean, 정수 리터럴 → number, 그 외 → string) 적용
- `remove-topic --topic=<n>` — 토픽 제거, `current_topic` 자동 전환
- `scope-topic --topic=<n>` — 상태 파일에 토픽 `<n>`만 남기고 `current_topic`을 `<n>`으로 둔다. `config`와 그 밖의 최상위 키는 정규화 없이 유지하고 `updatedAt`만 갱신한다. 존재 판정은 `remove-topic`과 같은 `Object.hasOwn`이며, 없으면(상태 파일 없음·`topics`가 객체 아님 포함) `scope-topic: topic '<n>' not found`로 exit 3이고 파일을 쓰거나 만들지 않는다. worktree 상태 사본 전용으로 `provision.sh` 5단계가 `DEV_CONTEXT_PATH`로 사본을 지정해 호출한다(`docs/specs/worktree-provisioning.md`)
- `read --topic=<n> --field=<f>` / `read --field=current_topic` / `read --field=config.<ns>.<key>` — 필드 값 stdout 출력. config 경로는 `Object.hasOwn` 가드로 상속 속성을 제외하고 own property만 조회
- `force-state --topic=<n> --phase=<p> --status=<s>` — 관리자 전용 강제 전환. `VALID_TRANSITIONS`를 우회하여 알려진 상태로 직접 전환. **역방향 복구**(예: plan:confirmed → plan:reviewing)가 주 용도이며 플래그 없이 사용 가능. 순방향 점프는 `--allow-unsafe-force` 플래그 필요. 항상 stderr에 경고 출력. 알 수 없는 상태 값은 거부. `update-state`와 같이 목표 phase가 `spec`·`plan`·`impl`이면 같은 쓰기에서 `reviewStartSha`·`reviewReport`를 `null`로 비운다.

쓰기는 원자적(tmp → rename)이며, 부모 디렉토리를 자동 생성한다. `DEV_CONTEXT_PATH` 환경 변수로 경로 오버라이드 가능(테스트 격리용).

#### 입력 검증

입력 검사는 모두 상태 파일을 읽기 전에 한다. 새 거부 메시지는 stderr 한 줄이며, 입력 값은 JSON 이스케이프해 넣는다.

- **값 없는 옵션**: `--topic`·`--field`·`--value`·`--spec`·`--phase`·`--status`를 `=` 없이 주면 `<subcommand>: --<option> requires a value`. 옵션 값은 줄바꿈을 포함해 그대로 파싱한다.
- **토픽 이름 규칙**: `^[A-Za-z0-9_-]+$`, 선행 `-` 금지, `null`·`__proto__`·`constructor`·`prototype` 금지. `--topic`을 받는 모든 서브커맨드와 `set-field --field=current_topic`의 값(`null` 제외)에 적용한다. 토픽 조회는 `Object.hasOwn`으로 한다.
- **토픽 필드 표**: `read --topic`·`set-field --topic`은 아래 17개 필드만 받는다. 그 밖의 필드는 `unknown topic field`로 거부한다. 표에 있지만 저장되지 않은 필드를 읽으면 빈 줄을 출력한다.

| 필드 | `set-field` 쓰기 | 쓰기 값 규칙 (`null`은 항상 허용, JSON null 저장) |
|---|---|---|
| `phase`, `status` | 불가 (`reserved for update-state`) | — |
| `createdAt`, `updatedAt` | 불가 (`is not writable`) | — |
| `spec`, `plan`, `specReview`, `planReview`, `localDir`, `refDoc`, `reviewReport` | 가능 | `validate-path.js`의 `resolveSafePath`가 받는 저장소 안 상대 경로 |
| `currentStory` | 가능 | `^[A-Za-z0-9._-]+$` |
| `reviewBaseline` | 가능 | 빈 문자열 또는 `^(spec\|plan)-review-\d{12}\.md$` |
| `baseBranch` | 가능 | 브랜치 이름 규칙: `^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$`, `..` 금지, `null`·`true`·`false`·정수 문자열 금지 |
| `reviewStartSha` | 가능 | `^[0-9a-f]{40}$` (40자리 소문자 hex) |
| `splitTopics` | 가능 | 형식 `^[a-z0-9]+(-[a-z0-9]+)+(,[a-z0-9]+(-[a-z0-9]+)+)*$`(하이픈이 든 이름을 쉼표로 이음, 빈 항목 없음). 형식을 통과한 뒤 각 항목은 글자를 포함하고(`entry '<e>' has no letter`), 토픽 이름 규칙을 통과하며(`entry '<e>' is not a valid topic name`), 중복이 없어야 한다(`entry '<e>' is repeated`). `set-field`는 `--topic`과 같은 항목을 상태 파일을 읽기 전에 `entry '<topic>' is the topic itself`로 거부한다 |
| `splitFrom` | 가능 | 토픽 이름 규칙(`'<값>' is not a valid topic name`). `--topic`과 같은 값은 상태 파일을 읽기 전에 거부(`'<토픽>' is the topic itself`) |

값 규칙은 쓰기에만 적용한다. 규칙 전에 저장된 값은 `read`로 그대로 읽힌다. `register-topic --spec`은 같은 경로 규칙을 따르고, 빈 값과 `null`은 거부한다. 위반은 `<subcommand>: invalid value for <field>: <사유>`로 끝난다.

#### 손상된 파일

- 파싱 실패, 최상위 값이 객체가 아님, 읽기 실패: `dev-context: cannot parse <path>: <원인>` (exit 1). 파일이 없으면 기본값으로 시작한다.
- 쓰기 실패: `dev-context: cannot write <path>: <원인>` (exit 1). 남은 임시 파일은 지운다.
- 대상 토픽 값이 객체가 아님: `read --topic`·`set-field --topic`·`update-state`·`force-state`는 `dev-context: topic '<name>' in <path> is not an object` (exit 1). `register-topic`은 같은 이름이 있으면 값과 무관하게 exit 3, `remove-topic`은 키를 지운다. `scope-topic`은 키가 있으면 값과 무관하게 그 항목만 그대로 남긴다. 다른 토픽과 전역 필드 명령은 영향이 없다.

#### resolve-base

`resolve-base [--topic=<t>] [--explicit=<branch>] [--pin]`는 기준 브랜치를 정해 stdout에 한 줄로 출력한다. 기본값은 없다.

결정 순서: 토픽 기록(`topics.<t>.baseBranch`) → `--explicit` → `config.git.baseBranch`. 빈 문자열과 `null`은 값이 없는 것으로 본다. 결정한 값은 출력 전에 토픽 `baseBranch`와 같은 브랜치 이름 규칙으로 다시 검사한다.

- `--explicit`·`--pin`은 `--topic`을 요구한다. `--pin=<값>`과 빈 `--explicit`은 거부한다. 인자 검사는 상태 파일을 읽기 전에 한다.
- `--pin`: 토픽에 기록이 없을 때만 결정한 값을 `baseBranch`에 쓴다. 쓰기 직전에 상태 파일을 다시 읽어 그사이 기록이 생겼으면 쓰지 않고 그 기록 값을 출력한다.
- 토픽 기록이 규칙 위반이면 `--explicit`과의 충돌 검사보다 먼저 규칙 위반(종료 코드 2)으로 멈춘다. 기록이 정상이고 `--explicit`과 다르면 충돌로 멈춘다.

| 상황 | stderr | 종료 코드 |
|---|---|---|
| 인자 오류(값 없는 옵션, `--topic` 없이 `--explicit`·`--pin`, `--explicit` 규칙 위반) | 사용법·검증 메시지 | 2 |
| 토픽 없음 | `resolve-base: topic not found: <t>` | 3 |
| 기록과 `--explicit` 충돌 | `resolve-base: explicit base <b> conflicts with recorded <r>` | 3 |
| 세 출처 모두 값 없음 | `resolve-base: base branch not configured` | 3 |
| 토픽 기록 또는 결정한 값이 규칙 위반(파일을 직접 고친 경우) | `resolve-base: invalid baseBranch in <topic\|config>: <value>` | 2 |
| 상태 파일 파싱 실패, 토픽 항목이 객체가 아님, `--pin` 쓰기 실패 | 기존 형식 | 1 |

호출 위치(`flow-review`·`flow-docs`·`flow-pr`·`provision.sh`·`flow-worktree` T3)는 결과를 같은 방식으로 처리한다: 종료 코드 0이면 stdout을 쓰고, stderr가 `resolve-base: base branch not configured`면 `/flow-setup git` 안내를 내고 멈추며, 그 밖의 비-0이면 stderr를 보여 주고 멈춘다.

#### migrate-layout

`migrate-layout`은 옛 단계 폴더(`docs/_local/backlog|active/<topic>/`)의 토픽을 추적 폴더 `docs/topics/<topic>/`(`spec.md`·`spec-decisions.md`·`implementation-plan.md`)와 로컬 폴더 `docs/_local/topics/<topic>/`(나머지 파일)로 옮기고 `spec`·`plan`·`specReview`·`planReview`와 `localDir` 필드를 고친다. 충돌이나 링크가 있으면 아무것도 옮기지 않고 멈춘다. 커밋하지 않으며 두 번 실행해도 결과가 같고 `docs/_local/done/`은 건드리지 않는다. 상세는 [topic-docs.md](topic-docs.md).

#### 종료 코드

| 코드 | 의미 | 해당 경로 |
|---|---|---|
| 0 | 성공 | — |
| 1 | 오류 | 상태 파일 파싱·읽기·쓰기 실패, 대상 토픽 값이 객체가 아님 |
| 2 | 사용법·입력 오류 | `resolve-base`가 결정한 값의 규칙 위반, 인자 누락, 값 없는 옵션, 알 수 없는 서브커맨드, 이름 규칙 위반, 필드 표 밖 필드, 값 규칙 위반, config 경로·값 오류, 전역 필드에 `--topic` 사용, 보호·읽기 전용 필드 쓰기 |
| 3 | 규칙 거부 | `resolve-base`의 토픽 없음·충돌·미설정, 허용되지 않는 상태 전이, 이미 있는 토픽 등록, 없는 토픽, 알 수 없는 상태로 `force-state`, 플래그 없는 순방향 `force-state` |

호출자는 0과 0이 아닌 값만 구분해도 된다.

전역 `config` 섹션 스키마와 첫 키 `config.dev_impl.auto_start`의 사용 계약은 `dev-context-config.md` 참조.

### 커맨드 게이트 체계

각 커맨드는 진입 전 상태를 검증하고, 조건 미충족 시 완전 중단한다:

| 커맨드 | 진입 게이트 | 전환 |
|--------|------------|------|
| `/flow-plan` | spec:confirmed | → plan:ready → plan:reviewing |
| `/flow-impl` | plan:confirmed \| impl:in-progress | plan:confirmed → impl:in-progress |
| `/flow-review` | impl:in-progress + 모든 Task 완료 | → review:in-progress |
| `/flow-docs` | review:in-progress \| docs:generated | → docs:generated |
| `/flow-pr` | docs:generated \| pr:created | docs:generated → pr:created |
| `/flow-done` | pr:created | (remove-topic으로 제거) |

### Codex 스킬 연동

**spec-review** (v5): spec 초안 8점 평가. 결과를 `specReview` 필드에 기록 (Codex 소유). 명시 경로와 `current_topic` 등록 경로 불일치 시 사용자에게 확인 요청 후 기록.

**plan-review**: 구현 계획 8점 평가. plan + spec 두 경로를 별도로 해석. READY/READY WITH NOTE → `plan:confirmed` 전환, NOT READY → `plan:ready` 복귀. 수동 실행은 리뷰한 계획이 속한 토픽이 `plan:reviewing`일 때만 리뷰하고, 그 토픽에만 `planReview`와 상태를 기록한다. 자동 실행은 리뷰 어댑터가 기록한다. 멈추는 조건은 [review-engine.md](review-engine.md)의 "리뷰 스킬의 호출자 기록 모드"를 따른다.

### 계약 파일

`.harness/contracts/`는 Claude↔Codex 교환 문서의 형식 계약을 정의한다. 각 파일은 Producer/Consumer를 명시하고 출력 형식과 상태 전환 책임을 규정한다.

| 계약 파일 | Producer | Consumer |
|-----------|----------|----------|
| `spec-review.md` | Codex spec-review | Claude /flow-spec, /flow-plan |
| `plan-review.md` | Codex plan-review | Claude /flow-impl |
| `implementation-plan.md` | Claude planner | Codex plan-review, Claude /flow-impl |

## 제약사항

- 토픽은 `/flow-spec` 이전에 등록 불가 — `register-topic`은 spec 초안 저장 직후 호출
- `phase`/`status` 직접 수정 불가 — `update-state` 전용 (역방향 복구에는 `force-state` 사용)
- 허용되지 않은 상태 전환 시 exit 3, 허용 전환 목록 stderr 출력
- 토픽 이름·필드·값은 `dev-context.js`가 검사한다 — 호출자가 규칙 밖 값을 쓰면 exit 2로 거부되고 파일은 바뀌지 않는다
- `force-state` 순방향 점프는 `--allow-unsafe-force` 플래그 필요 — 워크플로우 게이트를 우회하지 않기 위해
- `/flow-done`은 `pr:created` 상태에서만 실행 가능 — 로컬 토픽 폴더(`localDir`이 `docs/_local/topics/<topic>`과 정확히 같을 때)를 지우고 `remove-topic`으로 토픽 제거. 아카이브는 없다
- `docs/specs/` 참조 문서는 항상 git-tracked; `docs/topics/<topic>/`는 `/flow-docs`가 지울 때까지 tracked; `docs/_local/`은 git-ignored
- 수동 plan-review는 계획 경로를 주면 `current_topic`이 아닌 토픽의 계획도 리뷰한다 — 그 토픽이 같은 경로로 등록돼 있어야 하고, 아니면 보고서와 상태를 쓰지 않고 멈춘다. 경로를 주었는지와 관계없이 대상 토픽이 `plan:reviewing`이 아닐 때도 같은 방식으로 멈춘다. 자동 리뷰는 `current_topic`의 계획만 리뷰한다
- `/flow-review`는 모든 Story가 완료된 경우에만 실행 가능 (`currentStory=null` + Story 헤더 `### [ ]` 0건 + nested Task `- [ ] T<storyN>.<taskM>` 0건). `grep -nE "^### \[ \]|^- \[ \] T"`로 두 조건을 동시 검사한다.
