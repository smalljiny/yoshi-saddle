# Story 완료 확인

> `/flow-impl`은 Story 완료를 구현 주체의 자기 보고가 아니라 검증 가능한 기록으로 판정한다. 구현 주체가 정해진 형식의 완료 보고서를 쓰면 `story-check.js`가 이를 계획 문서·`git` 작업 트리와 대조한다. 보고서 검증 뒤 파일이 바뀌면 커밋 전에 테스트를 다시 실행하고, 커밋한 내용이 검증한 내용과 같은지 확인한 뒤 커밋 SHA를 계획 문서에 기록한다.

## Overview

Story 완료 확인은 `/flow-impl`의 Step 4–10 사이에서 동작하는 장치다. 다음 세 가지를 보장한다.

- **변경 대조**: 파일을 하나도 바꾸지 않았거나, 보고한 목록과 실제 변경이 다르면 커밋하지 않는다.
- **커밋 전 재시험**: code-reviewer 수정이나 simplify로 보고서 검증 뒤 파일이 바뀌면, 보고서의 테스트 명령을 다시 실행한다. 하나라도 실패하면 커밋하지 않는다.
- **완료 기록과 재개**: Story 헤더 체크박스와 함께 `- **Done**: <sha>` 줄을 계획 문서에 쓴다. 재실행할 때는 이 기록으로 완료 여부를 판정한다.

Task 체크박스도 이 보고서로 갱신한다. Claude Task 도구(`TaskCreate`·`TaskUpdate`)는 진행 표시용으로만 쓴다. 따라서 Task 도구가 노출되지 않은 세션에서도 Story 진행이 멈추지 않는다.

구성 요소는 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| `.harness/contracts/completion-report.md` | 완료 보고서 JSON 형식, 필드 의미, 작성 주체, 저장 경로 |
| `.harness/scripts/story-check.js` | `snapshot`·`verify`·`finalize`·`record-retest`·`record-criteria`·`precommit`·`postcommit` 서브커맨드 |
| `.harness/scripts/story-check-lib.js` | 인자·경로 검증, git 호출, 작업 트리 상태·해시 계산, 계획 문서 파싱, 기록 파일 입출력 |
| `.claude/skills/flow-impl/SKILL.md` | 각 서브커맨드를 부르는 시점과 실패 시 정지 규칙 ([workflows/impl.md](workflows/impl.md)) |
| `tdd-specialist`·`refactor-cleaner`·`prompt-engineer` | 작업 끝에 계약을 Load해 보고서를 쓴다. `config`·`infra` Story는 메인 세션이 쓴다 |

## Structure / Schema

### 파일 위치

모든 기록은 로컬 토픽 폴더(`dev-context.json`의 `localDir`, `docs/_local/topics/<topic>/`) 아래 `story-reports/`에 있다. 이 경로는 `docs/_local/` 아래라 git이 추적하지 않는다. 계획 문서는 추적 폴더 `docs/topics/<topic>/`에 있어 기록과 위치가 다르다.

```
<localDir>/story-reports/
├── S2.json               완료 보고서 (구현 주체가 씀)
├── S2.baseline.json      Story 시작 시 작업 트리 기준선과 attempt (snapshot)
├── S2.verified.json      보고서 검증 시점의 해시 (verify)
├── S2.final.json         커밋 대상 finalFiles, retestRuns, criteria (finalize·record-retest·record-criteria)
├── S2.precommit.json     커밋 직전 확인 기록: headBefore, finalFiles, 해시 (precommit)
└── attempts/
    └── S2-<이전 attempt>/   같은 Story를 다시 시작할 때 옮겨 둔 이전 시도 기록
```

Story ID `S<N>`은 계획 문서의 `### [ ] Story N`(또는 `### [x] Story N`)에 대응한다. 구현 주체는 `<id>.json`만 쓰고, 나머지 파일은 `story-check.js`와 `/flow-impl`이 쓴다.

### 완료 보고서 (`<id>.json`)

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

| 필드 | 규칙 |
|---|---|
| `schema` | 항상 `1` |
| `story` | 위임 프롬프트의 Story ID |
| `attempt` | Step 4 `snapshot`이 출력한 시도 ID를 그대로 복사한다. 다른 값이면 `attempt-mismatch` |
| `result` | `complete` 또는 `failed`. `failed`면 `failureReason`이 비어 있지 않다 |
| `tasks` | Story의 모든 Task ID마다 한 항목(`{id, done, evidence}`). 다른 ID는 넣지 않는다. `complete`면 모두 `done: true` |
| `changedFiles` | 저장소 루트 기준 상대 경로. 삭제한 경로, 이름 변경의 옛 경로와 새 경로를 모두 넣는다. 보고서 파일과 gitignore 대상은 넣지 않는다 |
| `testRuns` | 구현 주체가 마지막으로 실행한 테스트. `tdd`·`refactor` Story는 1개 이상이다. `complete`면 모든 실행이 `exitCode: 0`이다. 다른 타입은 0개 이상, `prompt` Story는 빈 배열이다 |
| `failureReason` | 실패 사유. `complete`면 반드시 `null`(문자열이면 `schema`) |

`testRuns.command`는 저장소 루트에서 그대로 다시 실행할 수 있는, 비어 있지 않은 단일 명령이다. 제어 문자(줄바꿈·CR·ESC 등)와 셸 메타문자(`;`·`&`·`|`·`<`·`>`·백틱·`$`·`(`·`)`·`\`)를 넣지 않는다. `verify`가 이 형식을 확인한다. Story의 Completion Criteria 줄에 백틱 리터럴로 적힌 검증 명령이 있으면 그 명령을 쓴다. `prompt-engineer`는 Bash 도구가 없으므로 `testRuns`를 비우고, eval 결과(pass_count/M, Acceptance 충족 여부)는 해당 Task의 `evidence`에 요약한다.

구현 주체는 성공해도 실패해도 보고서를 쓴다. 텍스트로만 실패를 보고하고 보고서 파일이 없으면 Story는 정지한다.

### "바뀐 경로"와 내용 해시

- **바뀐 경로**는 기준선과 비교해 상태나 내용 해시가 달라진 경로다(순변경).
  - 기준선에서 이미 변경 상태였고 내용이 그대로인 경로는 제외한다.
  - 구현이 바꾼 파일을 리뷰가 기준선 내용으로 되돌리면, 그 경로는 바뀐 경로에서 빠진다.
- **내용 해시**는 `git hash-object`의 blob 해시다. 삭제된 경로는 해시 대신 `deleted`로 적어, 커밋 트리와 직접 비교한다.
- **민감 경로**는 경로의 마지막 구간이 `.env*`·`*.pem`·`*.key`·`credentials.json` 중 하나와 맞는 경로다. 대소문자를 구분하지 않는다(macOS 기본 파일 시스템에서 `.ENV`·`server.PEM`은 같은 파일이다).
- **계획 문서 파싱**은 fenced code block(```` ``` ````·`~~~`) 안의 줄을 무시한다. Task·기준 설명의 예시 코드가 Story 헤더·필드·체크박스로 읽히지 않는다. `/flow-impl`이 기준 줄을 세고 체크박스를 고칠 때도 같은 규칙을 따른다. 닫히지 않은 펜스는 무시하지 않는다.
- gitignore 대상(`docs/_local/`, `story-reports/` 등)은 `git status`에 나오지 않으므로 대조 대상이 아니다.
- **추적 토픽 폴더 제외**: `snapshot --tracked-dir=docs/topics/<topic>`가 그 값을 기준선(`<id>.baseline.json`의 `trackedDir`, 없으면 `null`)에 기록하면, `verify`·`finalize`·`record-criteria`·`precommit`·`postcommit`이 그 폴더 아래 경로를 바뀐 경로·기준선 대조·커밋 경로 확인에서 뺀다. 계획 문서의 진행 표시(`**Done**`, 체크박스)는 추적 폴더 안에 있으므로 Story 변경으로 세지 않는다. 그래서 진행 표시만 바뀐 Story는 바뀐 경로가 0개라 `verify`에서 `no-change`가 된다.
  - 값은 끝 `/`를 지운 뒤 `^docs/topics/[A-Za-z0-9_-]+$`에 맞아야 한다. 저장소 밖 경로거나 이 형식이 아니면 `--tracked-dir must be docs/topics/<topic>` 등으로 거부한다(종료 코드 1). 기록된 `trackedDir`이 이 형식이 아니면 기록 형식 오류다.
  - 이후 서브커맨드에 준 `--tracked-dir`는 기록 값(기준선 또는 `precommit.json`)과 같아야 한다. 기록이 `null`인데 값을 주거나 다른 폴더를 주면 거부한다.
  - `--tracked-dir` 없이 `snapshot`하면 추적 폴더도 일반 경로로 센다.

## Behavior

### 서브커맨드

모든 서브커맨드는 저장소 루트에서 `--story=S<N> --topic-dir=<dir>`로 실행한다. `<dir>`은 로컬 토픽 폴더(`localDir`)이고, 추적 토픽 폴더는 `--tracked-dir`로 따로 넘긴다. 출력은 stdout 한 줄 JSON이다. 판정 결과가 `ok:false`이면 종료 코드는 0이다. 인자 오류나 기록 누락 같은 실행 실패는 `{"ok":false,"error":...}`와 종료 코드 1이다. `/flow-impl`은 종료 코드 0이면서 `ok:true`인 경우에만 다음 단계로 간다.

| 서브커맨드 | `/flow-impl` 단계 | 동작 | 출력 |
|---|---|---|---|
| `snapshot [--tracked-dir=<dir>]` | Step 4 | 같은 Story의 기존 기록을 `attempts/<id>-<이전 attempt>/`로 옮긴다. 새 시도 ID를 만들고, `git status --porcelain=v1 -z`의 각 경로(스테이징 여부 포함)와 내용 해시를 `<id>.baseline.json`에 쓴다 | `{"ok":true,"attempt":...}` |
| `verify --plan=<plan>` | Step 5.5 | 보고서를 계획 문서·작업 트리와 대조한다(아래 문제 코드). 통과하면 `attempt`와 검증 시점 해시를 `<id>.verified.json`에 쓴다 | `{"ok":bool,"problems":[...]}` |
| `finalize` | Step 6.5 ① | 그 시점의 바뀐 경로 전체를 커밋 대상 `finalFiles`로 정하고, 경로별 해시와 함께 `<id>.final.json`에 쓴다. 검증 시점 이후 바뀐 경로가 있으면 `retestNeeded:true`이고, 이때 보고서 `testRuns`의 명령 형식을 다시 확인한다. 문제 코드: `no-change`, `baseline-overlap`, `sensitive-path`, `unsafe-test-command`(재시험이 필요할 때), `schema`(재시험이 필요한데 보고서를 읽을 수 없을 때) | `{"ok":bool,"finalFiles":[...],"retestNeeded":bool,"problems":[...]}` |
| `record-retest` (stdin: 결과 배열) | Step 6.5 ③ | 재실행 결과를 `final.json`의 `retestRuns`에 쓴다. 종료 코드가 0이 아닌 명령이 있으면 `retest-failed`다. 재시험 뒤 작업 트리의 경로나 내용이 `finalize` 시점과 다르면 `retest-side-effect`다 | `{"ok":bool,"problems":[...]}` |
| `record-criteria --plan=<plan>` (stdin: `{text, pass, evidence}` 배열) | Step 7 (b) | 기준별 판정을 `final.json`의 `criteria`에 덮어쓴다. 배열 길이가 계획 문서의 현재 Story 기준 줄 수와 다르면 `criteria-count`다 | `{"ok":bool,"problems":[...]}` |
| `precommit` | Step 8 | ① 네 기록(`baseline`·보고서·`verified`·`final`)의 `attempt`가 모두 있고 같은지 확인한다(`attempt-mismatch`). 재시험이 필요했으면 `retestRuns`가 보고서 `testRuns`의 명령을 같은 순서로 모두 `exitCode: 0`으로 실행했는지 확인한다(`retest-incomplete`). 재시험 여부와 관계없이 `criteria`가 기록됐는지 확인한다(`finalize`는 `null`로 둔다, `criteria-missing`). ② 작업 트리의 바뀐 경로·해시가 `final.json`과 같은지 확인한다(`changed-after-check`). ③ `git add -A -- <finalFiles>` 뒤 인덱스 blob 해시가 같은지 확인한다(`changed-after-check`). 통과하면 `attempt`·`headBefore`·`finalFiles`·해시를 `<id>.precommit.json`에 쓴다. 실패하면 스테이징을 `git reset -q -- <finalFiles>`로 되돌리고 기록을 쓰지 않는다 | `{"ok":bool,"finalFiles":[...],"problems":[...]}` |
| `postcommit` | Step 8, Step 1 복구 확인 | `precommit.json`의 `headBefore`가 전체 SHA이고 `finalFiles`·해시가 맞는 형태인지 먼저 확인한다(아니면 실행 실패). HEAD의 부모가 하나이고 그 부모가 `headBefore`인지, HEAD가 바꾼 경로 집합과 각 경로의 트리 blob 해시가 `precommit.json`과 같은지 확인한다(`commit-mismatch`). 기록을 쓰지 않는다 | `{"ok":bool,"sha":...,"problems":[...]}` |

### `verify` 문제 코드

| 코드 | 조건 |
|---|---|
| `report-missing` | `<id>.json`이 없음 |
| `schema` | JSON 파싱 실패, 필드 누락·타입 오류, `schema`가 1이 아님 |
| `story-mismatch` | `story`가 인자와 다름 |
| `attempt-mismatch` | `attempt`가 기준선의 시도 ID와 다름(이전 시도의 보고서) |
| `reported-failure` | `result`가 `failed`. `detail`은 `failureReason` |
| `task-missing` / `task-unknown` | 계획 문서의 Task ID가 보고서에 없음 / 계획에 없는 ID가 있음 |
| `task-not-done` | `result`가 `complete`인데 `done:false`인 Task가 있음 |
| `no-change` | 기준선 대비 바뀐 경로가 0개 |
| `unreported-change` / `phantom-change` | 바뀌었는데 `changedFiles`에 없음 / `changedFiles`에 있는데 바뀌지 않음 |
| `baseline-overlap` | 바뀐 경로가 기준선에서 이미 수정·스테이징·미추적 상태였음 (사용자의 기존 변경과 Story 변경이 한 파일에 섞임) |
| `sensitive-path` | 바뀐 경로에 민감 경로가 있음 |
| `no-test-run` | `tdd`·`refactor` Story인데 `testRuns`가 비었거나 `exitCode`가 0인 실행이 없음 |
| `test-run-failed` | `result`가 `complete`인데 `exitCode`가 0이 아닌 실행이 있음 |
| `unsafe-test-command` | `command`가 비었거나 제어 문자·셸 메타문자를 담음(재시험이 셸로 다시 실행하므로 스크립트가 막는다) |
| `prompt-test-run` | `prompt` Story인데 `testRuns`가 비어 있지 않음 |

### 재시험 명령 판정

`finalize`가 `retestNeeded:true`를 내면, `/flow-impl`은 보고서 `testRuns`의 명령을 실행하기 전에 다음 순서로 판정한다. 명령은 구현 주체가 쓴 값이기 때문이다.

1. **거부**: 다음 중 하나면 아무것도 실행하지 않고 정지한다. 배치 실행이면 `batch_failed`다.
   - 어느 `command`든 비었거나 제어 문자·셸 메타문자(`;`·`&`·`|`·`<`·`>`·백틱·`$`·`(`·`)`·`\`)를 담는다. 따옴표 안에 있어도 거부한다.
   - `prompt` Story인데 `testRuns`가 비어 있지 않다.
   - 두 조건은 `verify`가 `unsafe-test-command`·`prompt-test-run`으로 먼저 막는다. `finalize`도 `retestNeeded`이면 명령 형식을 다시 확인한다. 여기서는 그 뒤에 보고서가 바뀐 경우를 마지막으로 막는다.
2. **묻지 않고 실행**: 모든 `command`가 현재 Story `**Completion Criteria**`의 최상위 줄에 있는 백틱 리터럴과 정확히 같고, 그 줄이 리터럴을 실행할 검증 명령으로 제시하면(예: "`node --test …`가 통과한다") 실행한다.
   - `**Tasks**` 줄·하위 항목의 리터럴, 실행하지 말라거나 금지하는 대상·예시로 적힌 리터럴은 인정하지 않는다.
   - 기준은 Step 2에서 읽은 계획이다. 구현 뒤에 계획에 추가된 리터럴은 인정하지 않는다.
3. **확인 질문**: 그 밖에는 명령 목록을 보여 주고 실행·정지를 묻는다. 배치 실행도 이 질문에서 멈춘다. 정지를 고르면 거부와 같이 처리한다.

실행할 수 있으면 명령을 나열된 순서로 저장소 루트에서 하나씩 실행한다. 명령마다 `{command, exitCode, summary}`(출력의 마지막 줄)를 모아 `record-retest`에 넘긴다. 0이 아닌 종료 코드는 그 자리에서 멈추지 않고 결과에 들어가며, `record-retest`가 `retest-failed`로 판정한다.

### 커밋과 확인

Step 8은 다음 세 단계를 **한 번의 Bash 호출** 안에서 실행한다.

1. `precommit`
2. `git --literal-pathspecs commit -F - -- <finalFiles>`
3. `postcommit`

각 단계가 실패하면 `STORY_COMMIT_STEP=precommit-failed`·`commit-failed`·`postcommit-failed` 마커를 출력하고 끝난다. 모두 통과하면 `STORY_COMMIT_STEP=done`을 출력한다.

- **커밋 범위**:
  - 스테이징·커밋 대상은 `finalFiles`뿐이다.
  - 리뷰·simplify가 더 바꾼 경로는 포함하고, 리뷰가 원복한 경로는 빠진다.
  - 경로를 지정해 커밋하므로, Story 시작 전부터 스테이징된 다른 항목은 커밋에 들어가지 않고 스테이징 상태로 남는다.
- **커밋 메시지**: 계획 문서 `**Commit**` 필드의 값을 따옴표 친 HEREDOC으로 stdin에 넘긴다. 구분자는 `COMMIT_MSG`이고, 메시지의 어느 줄이 구분자와 같으면 `_1`·`_2`…를 붙여 겹치지 않는 이름을 쓴다.
- **확인 경계**: 경로를 지정한 커밋은 작업 트리를 다시 읽는다. 그래서 `postcommit`이 커밋 트리가 검증한 해시와 같은지 확인한다. pre-commit 훅이 파일을 고친 경우도 여기서 잡힌다.
- **`commit-mismatch`**: 커밋은 이미 만들어진 상태다. amend·reset 금지 규칙에 따라 되돌리지 않는다. 완료를 기록하지 않고 정지하며, 커밋 SHA와 어긋난 경로를 보여 준다.

### 완료 기록

커밋이 끝나면 Step 9가 계획 문서를 **한 번의 Edit**으로 고친다.

1. `### [ ] Story N` → `### [x] Story N`
2. `- **Commit**:` 줄 바로 위에 `- **Done**: <full sha>`를 넣는다. 커밋을 `skip`했으면 `- **Done**: skipped`를 넣는다. `**Commit**` 필드가 없는 Story는 블록의 마지막 줄 뒤에 넣는다.
3. 보고서 `tasks`에서 `done: true`인 Task 줄을 `- [x]`로 바꾼다.
4. `final.json`의 `criteria`에서 `pass: true`인 Completion Criteria 줄을 `[x]`로 바꾼다.

Step 10은 계획 문서에서 첫 미완료 Story를 계산해 `currentStory`에 쓴다. 남은 Story가 없으면 `null`이다.

### 재개 판정

Step 1은 Story를 고르기 전에 계획 문서의 모든 Story를 분류한다. 이 단계에서 `story-reports/`는 읽기만 한다.

| 헤더 | `**Done**` / 기록 | 분류 |
|---|---|---|
| `[x]` | SHA, HEAD의 조상 | 완료 |
| `[x]` | SHA, HEAD의 조상이 아님 | 히스토리 불일치 — 정지 |
| `[x]` | `skipped` 또는 줄 없음(이 규칙 전의 계획) | 완료 |
| `[ ]` | 복구 후보 조건을 모두 만족 | 기록 확인 질문 |
| `[ ]` | 그 외 | 미완료 |

**복구 후보 조건**은 커밋 직후·계획 문서 갱신 전에 중단된 경우를 가려낸다. 다음 네 가지를 모두 만족해야 후보다.

1. `precommit`·`baseline`·보고서·`verified`·`final` 다섯 기록이 모두 있고, `attempt`가 모두 비어 있지 않은 같은 문자열이다.
2. HEAD의 첫 부모가 `headBefore`다. 이 조건과 3번은 `postcommit`의 `ok:true`로 확인한다.
3. HEAD가 바꾼 경로 집합과 각 경로의 blob 해시가 기록과 같다.
4. HEAD 커밋 제목이 Story `**Commit**` 필드의 제목과 같다.

기록 확인 질문의 답에 따라 다음과 같이 처리한다.

- **기록**: 구현·리뷰·커밋을 다시 하지 않는다. HEAD SHA와 보고서 `tasks`, `final.json`의 `criteria`로 Step 9·10만 실행한다.
- **재실행**: Step 2부터 다시 실행한다. Step 4 `snapshot`이 이전 기록을 `attempts/`로 옮긴다.

명시적 Story 인자로 이미 완료된 Story를 지정하면, 다시 실행하지 않고 이미 완료됐다고 알린 뒤 정지한다.

## Constraints

- 모든 확인 실패는 Story 완료를 기록하기 전에 정지한다. 배치 실행이면 `batch_failed`로 배치 전체가 멈춘다. 대조 실패 시 구현 에이전트에 자동으로 다시 맡기지 않는다.
- Step 5부터 커밋 실패(`precommit-failed`·`commit-failed`)까지의 구간에서 정지하면, Story 변경은 작업 트리에 남는다. `commit-failed` 뒤에는 스테이징 상태로 남는다.
  - 재실행의 `snapshot`은 이 변경을 새 기준선에 넣는다. 그래서 사용자가 먼저 되돌리거나 따로 치워 두지 않으면 재실행은 `no-change`나 `baseline-overlap`으로 정지한다.
  - 이 구간의 정지는 이 안내를 함께 출력한다.
- 바뀐 민감 경로는 `auto_commit` 값과 무관하게 정지한다. `finalFiles`에서 빼고 커밋하는 분기는 없다.
- 한 파일 안에서 사용자의 기존 변경과 Story 변경을 분리하지 않는다. 섞이면 `baseline-overlap`으로 정지한다.
- 재시험이 gitignore 밖에 새 파일을 만들거나 파일을 바꾸면 `retest-side-effect`로 정지한다. 커버리지 산출물처럼 정상적인 산출물도 마찬가지다.
- 재시험 명령의 안전성은 메타문자·제어 문자 거부(`verify`와 Step 6.5), 완료 기준 검증 리터럴 일치, 사용자 승인으로만 판정한다. 명령 내용 분석(허용 명령 목록)이나 샌드박스 실행은 하지 않는다.
- `batch_mode`·`auto_start`·`auto_commit`을 모두 켜도, 완료 기준 검증 리터럴과 같지 않은 재시험 명령에 대한 승인 질문은 남는다.
- 구현 주체가 보고서를 쓰지 못하는 환경에서, 메인 세션이 텍스트 보고를 보고서로 옮겨 적지 않는다. 이 경우 `report-missing`으로 정지한다.
- `plan-review`는 `**Done**` 줄을 검사하지 않는다.
- Task 도구 호출은 진행 표시용으로 남는다. 호출이 실패해도 경고 없이 계속한다.
