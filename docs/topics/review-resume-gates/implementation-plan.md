# Implementation Plan: review-resume-gates

## Overview
단계 진입 관문이 `phase:status` 하나만 보지 않고 "상태와 그 단계 산출물의 존재"로 판정하도록 바꾼다. 먼저 `dev-context.js`에 토픽 필드 네 개(`reviewStartSha`·`reviewReport`·`splitTopics`·`splitFrom`), `register-topic --split-from`, 그리고 `spec`·`plan`·`impl` 단계로 가는 전이에서 리뷰 기록을 비우는 정리를 테스트 우선으로 넣는다. 이어서 스펙 §1.3의 묶음 순서대로 G1+G2(`/flow-review` 재개와 `/flow-docs` 완료 기록 관문)와 G3+G4(`/flow-spec` 재개 표 보완과 분할 검사를 첫 리뷰 전으로 옮기기)를 각각 Story로 나눈다. 모든 편집은 `src/` 원본에서 하고, 마지막 Story에서 self-sync로 루트 사본을 맞춘다(루트 사본은 git이 무시하므로 커밋에 들어가지 않는다).

## Spec Reference
> Based on: `docs/topics/review-resume-gates/spec.md`

공통 전제:
- 테스트 러너는 `node:test`다(`node --test <file>`). `package.json`이 없으므로 의존성 추가 없이 실행한다.
- 컴포넌트 파일(스킬·규칙·계약·`meta-dev-context`)을 고칠 때마다 frontmatter `version`을 1 올린다. 계약 파일(`src/.harness/contracts/*.md`)은 frontmatter가 없으면 올리지 않는다.
- 사용자 대면 문구는 각 스킬의 `templates/messages.{en,ko}.md`에 en 먼저 추가하고 본문은 참조 토큰만 쓴다(`component-boundaries.md` > Message Catalogs).
- 질문 채널: 이 계획이 **새로 만드는** 질문은 AskUserQuestion(`{{ask:…}}`)으로 하고 첫 옵션이 권장이다. **옮기거나 재사용하는 기존 질문**은 지금의 채널·응답 해석·답 필수 검사를 바꾸지 않는다(메시지 이전은 질문 채널을 바꾸지 않는다는 카탈로그 규칙). 예: 분할 승인 `SPLIT_APPROVE_Q`는 지금처럼 일반 텍스트 질문으로 남는다.
- 정적 검사: `node src/.harness/scripts/i18n-check.js`(기본 루트가 `src/`). 문자열을 바꾸면 `src/.harness/i18n/residual-allow.json`의 해당 항목도 고친다(`stale-allow`).
- 보존 의무 비교의 기준은 각 Story 시작 직전 커밋(`<기준 커밋>`, Story 시작 때 `git rev-parse HEAD`로 기록)이다.
- `docs/specs/` 참조 문서 갱신은 이 계획에 넣지 않는다(문서 단계에서 한다).

## Story List

### [x] Story 1: dev-context.js 토픽 필드 네 개·분할 등록·전이 정리 추가
- **Type**: infra
- **Goal**: 스펙 §3.1의 `dev-context.js` 책임(필드 네 개의 쓰기·읽기·`null` 비우기, `register-topic --split-from`, `update-state`·`force-state`의 목표 phase가 `spec`·`plan`·`impl`일 때 `reviewStartSha`·`reviewReport` 정리)을 실패 테스트로 먼저 고정한 뒤 구현한다. 변경 대상이 실행형 CLI(`.harness/scripts/dev-context.js`)라 Story Type은 `infra`이며, 진행은 RED 우선(실패 확인 → 구현 → 통과)을 따른다.
- **Tasks**:
  - [x] T1.1 — 새 필드의 쓰기·읽기·값 규칙 실패 테스트를 먼저 작성
    - 대상: `src/.harness/scripts/dev-context.validation.test.js`의 `READ_FIELDS`·`WRITE_VALUES`·`WRITABLE_FIELDS`에 네 필드를 더한다(예: `reviewStartSha: 'a'.repeat(40)`, `reviewReport: 'docs/_local/topics/t/review-report-261216120000.md'`, `splitTopics: 'foo-bar,baz-qux'`, `splitFrom: 'parent-topic'`).
    - 거부 케이스(exit 2, 한 줄 메시지 `set-field: invalid value for <field>: `, 파일 불변): `reviewStartSha`에 대문자 hex·39자·41자·`HEAD`; `splitTopics`에 `foo`(하이픈 없음)·`foo-bar,`(끝 쉼표)·`foo-bar,,baz-qux`·`Foo-bar`; `splitFrom`에 `-x`·`__proto__`·`a b`; `reviewReport`에 `../x.md`(경로 규칙 위반).
    - 미설정 네 필드 read → 빈 줄, exit 0. `--value=null` → JSON null 저장.
    - 값 규칙 위반은 상태 파일을 읽기 전에 exit 2(손상 파일로 확인).
  - [x] T1.2 — register-topic의 split-from 옵션 실패 테스트를 먼저 작성
    - 대상: `src/.harness/scripts/dev-context.test.js`의 `register-topic` describe.
    - `--split-from=parent-topic` → 새 토픽에 `splitFrom: 'parent-topic'`이 등록과 같은 한 번의 쓰기로 저장되고 `phase:status`는 `spec:drafting`.
    - 옵션 없이 등록 → `splitFrom` 키가 생기지 않는다(기존 등록 결과와 deepEqual 유지).
    - 값 없는 `--split-from` → exit 2(값 없는 옵션). 이름 규칙 위반(`--split-from=-x`) → 상태 파일을 읽기 전 exit 2, 파일 불변.
  - [x] T1.3 — 전이 시 리뷰 기록 두 필드 정리의 실패 테스트를 먼저 작성
    - `update-state review:in-progress → impl:in-progress`: 두 필드가 `null`, 다른 필드(`localDir`·`baseBranch`·`splitTopics` 등) 불변.
    - `update-state impl:in-progress → review:in-progress`, `docs:generated → review:in-progress`, `review:in-progress → docs:generated`: 두 필드 불변.
    - `update-state spec:reviewing → spec:drafting`, `plan:reviewing → plan:ready`: 두 필드가 있으면 `null`.
    - `force-state`로 `impl:in-progress`·`plan:ready`·`spec:drafting`(역방향) → 두 필드 `null`; `force-state ... --allow-unsafe-force`로 `review:in-progress`·`docs:generated` → 불변.
    - 같은 상태로의 `update-state`·`force-state`(no-op) → 파일 내용 불변.
    - 두 키가 없는 토픽을 `spec`/`plan`/`impl`로 전이 → 키를 새로 만들지 않는다(기존 테스트의 deepEqual 보존, review-guard 검증과의 충돌 방지).
  - [x] T1.4 — TOPIC_FIELDS에 네 필드와 값 규칙을 추가
    - `reviewStartSha`: `patternRule(/^[0-9a-f]{40}$/)`.
    - `reviewReport`: `pathRule`.
    - `splitTopics`: `patternRule(/^[a-z0-9]+(-[a-z0-9]+)+(,[a-z0-9]+(-[a-z0-9]+)+)*$/)`.
    - `splitFrom`: `isValidTopicName`을 쓰는 규칙 함수(위반 시 한 줄 사유).
    - `read` 사용법 안내의 필드 목록에 네 필드를 더한다.
  - [x] T1.5 — register-topic에 split-from 옵션을 구현
    - `STRING_OPTIONS`에 `split-from`을 더한다. 값 검사는 `readContext()` 전에 한다. 옵션이 있을 때만 새 토픽 객체에 `splitFrom`을 넣는다(같은 `writeContext` 한 번).
    - 스펙에 없는 규칙(부모 존재 확인, 자기 자신 지정 거부)은 넣지 않는다.
  - [x] T1.6 — update-state·force-state가 spec·plan·impl로 전이하면 두 필드를 비우기
    - 공통 헬퍼(예: `clearReviewRecord(t, phase)`)로 두 서브커맨드가 같은 규칙을 쓴다. 키가 있을 때만 `null`로 바꾸고, 상태 갱신과 같은 `writeContext` 한 번에 쓴다. no-op(같은 상태) 분기는 건드리지 않는다.
  - [x] T1.7 — meta-dev-context 스킬 문서에 새 필드·옵션·정리 규칙을 반영
    - `src/.claude/skills/meta-dev-context/SKILL.md`: `register-topic` 절에 `--split-from=<parent>`, `update-state` 절과 `force-state` 설명에 정리 규칙, Topic Field Table에 네 행(값 규칙 포함). `version` +1.
  - [x] T1.8 — 기존 스크립트 테스트 전체로 회귀를 확인
- **Completion Criteria**:
  - [x] T1.1~T1.3의 새 테스트가 구현 전에 실패하는 것을 확인했다(RED 기록을 Story 보고서에 남긴다).
  - [x] `node --test src/.harness/scripts/dev-context.test.js src/.harness/scripts/dev-context.validation.test.js src/.harness/scripts/dev-context.migrate.test.js` 가 exit 0.
  - [x] `node --test src/.harness/scripts/*.test.js` 가 exit 0(review-guard·topic-docs·topic-lifecycle·story-check 회귀 포함).
  - [x] `DEV_CONTEXT_PATH=<임시 파일>`로 `register-topic --topic=child-topic --spec=docs/topics/child-topic/spec.md --split-from=parent-topic` 실행 뒤 `read --topic=child-topic --field=splitFrom` 출력이 `parent-topic`.
  - [x] 키가 없는 토픽을 `spec`·`plan`·`impl`로 전이해도 `reviewStartSha`·`reviewReport` 키가 생기지 않음을 테스트가 검증한다(보존 의무).
  - [x] 같은 상태 no-op 전이에서 파일 내용이 바뀌지 않음을 테스트가 검증한다(보존 의무).
  - [x] `grep -n 'reviewStartSha\|reviewReport\|splitTopics\|splitFrom\|--split-from' src/.claude/skills/meta-dev-context/SKILL.md` 가 Topic Field Table 네 행과 `register-topic` 옵션을 출력하고, 같은 파일의 `version`이 1 올라 있다.
- **Done**: c46fa3ed3e9d06820b207180e9f4714c003f58d6
- **Commit**: `feat(script): 리뷰 재개·분할 기록용 토픽 필드와 전이 시 정리 추가`
  ```
  reviewStartSha·reviewReport·splitTopics·splitFrom 필드를 쓰기·읽기 규칙과 함께 추가한다.
  register-topic --split-from은 하위 토픽 등록과 splitFrom 기록을 한 번에 쓴다.
  update-state·force-state가 spec·plan·impl 단계로 전이하면 같은 쓰기에서
  reviewStartSha와 reviewReport를 비워, 구현으로 돌아갔다 온 토픽이 이전 리뷰 기록을 쓰지 않게 한다.
  ```

### [x] Story 2: /flow-review 재개 경로와 회차 기록 (G1)
- **Type**: prompt
- **Goal**: `/flow-review`가 리뷰 도중 끊겨도 저장된 시작 커밋·리뷰어 출력·단계 완료 표식·결정 기록으로 이어 가고, 보고서를 쓴 뒤에만 `reviewReport`를 기록하게 한다(스펙 §3.2). 회차 작업에 필요한 입력(`localDir`·기준 브랜치·pull remote)은 처음 쓰기 전에 읽고, 회차 초기화와 완료 기록의 각 명령은 성공을 확인한 뒤에만 다음으로 간다. 리뷰어 구성·수정 규칙·adversarial 활성화 조건은 바꾸지 않는다.
- **Tasks**:
  - [x] T2.1 — 프롬프트 작성 규칙을 로드하고 flow-review 변경 범위를 확정
    - `Load .claude/rules/common/prompt-authoring.md and follow its process.`
    - 대상: `src/.claude/skills/flow-review/SKILL.md`, `templates/messages.{en,ko}.md`, `src/.harness/contracts/review-report.md`.
  - [x] T2.2 — Step 1 관문을 스펙 3.2의 5행 상태 표로 바꾸기
    - `impl:in-progress` → Step 2부터(새 회차 시작). `review:in-progress` + `reviewReport` 비어 있음 → **재개**. 값 있음 + 형식(`<localDir>/review-report-<12자리>.md`)·파일 존재 만족 → 보고서 경로를 보여 주고 AskUserQuestion으로 재리뷰 여부를 묻는다(새 질문, 첫 옵션 권장: 재리뷰하지 않음). 재리뷰하지 않음을 고르면 다음 단계 명령 `/flow-verify`를 안내하는 메시지를 출력하고 멈춘다. 값 있음 + 어긋남 → 어긋난 조건을 알리고 `set-field --field=reviewReport --value=null` 뒤 **재개**(이 쓰기가 실패하면 `common:COMMAND_FAILED`로 멈춘다). 그 밖 → 기존 `GATE_FAILED`.
  - [x] T2.3 — 회차 작업 입력을 처음 쓰기 전에 읽는 단계를 추가
    - 관문 표의 진행 행(1~4행)이 정해지면, 표의 형식 판정·회차 폴더 삭제·생성보다 **먼저** `node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir`를 읽는다. exit 0이 아니거나 빈 줄이면 `common:COMMAND_FAILED`(`{error}`는 stderr 또는 `localDir is not set`)를 출력하고, `review-run/` 삭제·생성, 상태 쓰기 없이 멈춘다.
    - 같은 단계에서 `config.git.pullRemote`를 읽고(빈 값이면 `origin`), 기준 브랜치를 정한다: 새 회차(첫 실행)는 `resolve-base --topic=<topic> --pin`, 재개·재리뷰는 `resolve-base --topic=<topic>`. `resolve-base` 결과 처리(설정 없음 → `BASE_NOT_CONFIGURED`, 그 밖 비-0 → stderr 후 정지)는 지금 Step 3 규칙을 그대로 쓴다.
    - 이 세 값(`<localDir>`·`<pullRemote>`·`<baseBranch>`)을 Step 4(변경 범위), Step 7(companion `--base`), Step 8, Step 9(보고서 경로·헤더 `baseBranch`)가 다시 읽지 않고 쓴다. 저장된 출력과 두 완료 표식이 있어 Step 8로 바로 가는 재개도 이 단계를 지난다.
  - [x] T2.4 — Step 3을 새 회차 시작 순서로 바꾸고 각 명령의 성공을 확인
    - T2.3의 입력을 읽은 뒤 이 순서로 실행하고, 각 명령이 성공했을 때만 다음으로 간다: (1) `rm -rf "<localDir>/review-run"` 뒤 `test ! -e "<localDir>/review-run"`로 폴더가 없음을 확인한다. 삭제 명령이 실패하거나 폴더가 남아 있으면 `common:COMMAND_FAILED`를 출력하고 시작 커밋을 쓰지 않고 멈춘다. (2) `set-field reviewStartSha=$(git rev-parse HEAD)`(`git rev-parse`나 `set-field`가 비-0이면 멈춘다). (3) `set-field reviewReport=null`(비-0이면 멈춘다). (4) 첫 실행만 `update-state review:in-progress`(비-0이면 멈춘다). 재리뷰는 1~3 뒤 Step 4(전이 없음).
    - 중단·실패 지점별 다음 진입을 본문에 적는다: 첫 실행에서 (4) 전에 멈추면 `impl:in-progress`라 처음부터 다시 한다. 재리뷰에서 (1)·(2)가 실패하면 `reviewReport`가 이전 보고서를 가리킨 채 남아 다음 실행이 재리뷰 여부를 다시 묻는다. (3) 이후에는 **재개**가 (2)의 시작 커밋을 쓴다. 이전 회차 폴더가 남은 채 새 시작 커밋이 기록되는 경로는 없다.
    - 시작 커밋을 쓰는 모든 경로(새 회차, 대체 시작 커밋)는 쓰기 직전에 `review-run/`을 통째로 지우고 없어진 것을 확인한다는 규칙을 한 곳에 적는다.
  - [x] T2.5 — 재개 절차(대체 시작 커밋·재개 지점·tmp 정리)를 추가
    - 재개: 전이 없음, T2.3의 `<baseBranch>`, `reviewStartSha`를 시작 커밋으로 사용.
    - `reviewStartSha`가 비어 있으면 `git merge-base <pullRemote>/<baseBranch> HEAD`(T2.3에서 읽은 pull remote)로 대체 시작 커밋을 정하고, T2.4 (1)과 같은 삭제·확인 → `reviewStartSha` 기록 → Step 4. 어느 명령이든 실패하면 `common:COMMAND_FAILED`로 멈춘다(삭제가 확인되지 않으면 기록하지 않는다).
    - 회차 폴더 `<localDir>/review-run/<reviewStartSha>/`: 남은 `*.tmp`를 지운다. `code-reviewer.md`·`security-reviewer.md` 둘 다 있으면 Step 5를 건너뛰고 단계 완료 표식 표로, 아니면 Step 4부터 하고 Step 5에서는 저장되지 않은 리뷰어만 호출.
  - [x] T2.6 — Step 5·7의 출력 저장과 저장 완료 규칙(tmp 뒤 mv)을 명시
    - 회차 폴더는 `mkdir -p`로 만들고, 실패하면 `common:COMMAND_FAILED`로 멈춘다. 각 리뷰어 원문은 받는 즉시 `<reviewer>.md.tmp`에 쓰고 `mv`로 최종 이름. `adversarial-review.md`·`adversarial-result.md`·`decisions.md`·`step6.done`·`step7.done`도 같은 규칙.
  - [x] T2.7 — Step 6·7의 단계 완료 표식·결정 대조·wontfix 기록을 추가
    - `step6.done`: 남은 CRITICAL·HIGH 처리와 지금의 "수정 후 재검토"를 마친 뒤 쓴다.
    - `step6.done` 없이 재개해 Step 6에 들어가면: 결정 대조로 남은 이슈를 처리하고, **결정 대조 뒤 남은 이슈가 0건이어도 재검토를 실행**한 다음 `step6.done`을 쓰고 Step 7로 간다(수정 커밋 직후 끊긴 실행과 재검토까지 마친 실행을 구별할 기록이 없기 때문).
    - `step7.done`: 수정 단계까지 마친 뒤 또는 건너뜀이 정해진 뒤 쓴다.
    - `wontfix`: 사용자가 말한 즉시 `decisions.md`에 `- <key> wontfix: <이유>` 한 줄 추가(기존 내용 + 새 줄을 `.tmp`에 쓴 뒤 `mv`). 이유를 묻거나 추론하지 않는다.
    - 결정 대조(재개해 Step 6에 들어갈 때, Step 7이 `status: run`으로 저장 출력을 쓸 때): 그 단계가 다루는 출력의 이슈 키(`[<reviewer>] <file>:<line>`, 계약의 키 규칙)마다 `reviewStartSha..HEAD` 커밋 본문의 `- <key>` 줄이나 `decisions.md`의 `- <key> wontfix:` 줄이 있으면 뺀다. 대조 전 `git status --short`에 미커밋 변경이 있으면 보여 주고 AskUserQuestion(새 질문)으로 남은 이슈의 수정인지 확인한다. 수정이라고 답하면 이어서 완성해 review-fix 커밋에 넣는다. 수정이 아니라고 답하면 그 변경 경로를 스테이징하지 않고 review-fix 커밋에서 뺀 채 남은 이슈 처리를 계속한다.
    - Step 6의 심각도 분류·CRITICAL·HIGH 수정 규칙·별도 review-fix 커밋·amend 금지·`- <key>` 본문 줄 규칙은 그대로 둔다(보존 의무).
  - [x] T2.8 — Step 7 adversarial 결과 파일과 재개 분기를 추가
    - `adversarial-result.md`: 첫 줄 `status: run|skipped`, 둘째 줄 `reason: <skipReason>`(`run`이면 `reason: -`), 비-0 종료 시 stdout 일부를 그 뒤에. `run`이면 `adversarial-review.md`를 먼저 쓰고 결과 파일을 뒤에 쓴다.
    - 최초 실행에서 건너뜀이 정해지면(활성화 조건 1~3, baseBranch 형식 오류, companion 없음) 그리고 companion이 비-0으로 끝나면, `status: skipped`와 사유(비-0 종료는 stdout 일부 포함)를 결과 파일에 저장한 뒤 `step7.done`을 쓴다.
    - 재개 표: 결과 파일 없음 → 남은 `adversarial-review.md` 삭제 후 조건 평가부터; `status: run` → 호출 건너뛰고 수정 단계(결정 대조 적용); `status: skipped` → 설정 읽기·조건 평가·companion 호출을 하지 않고 기록된 사유로 `step7.done`.
    - 리뷰어 구성(code-reviewer·security-reviewer 병렬, adversarial 순차)·활성화 조건 4단계와 순서·skipReason 값·companion 경로 해결·baseBranch 형식 검증은 바꾸지 않는다(Non-goal, 보존 의무).
  - [x] T2.9 — Step 8·9를 저장 출력과 reviewStartSha 기준으로 바꾸고 완료 기록의 실패 처리를 추가
    - Step 8: 이슈 목록은 회차 폴더의 저장 출력으로 만들고(심각도·요약 포함), 범위는 `git log <reviewStartSha>..HEAD --format='%h%n%B'`, `wontfix`와 이유는 `decisions.md`에서 읽는다.
    - Step 9: T2.3의 `<localDir>`·`<baseBranch>`를 쓰고, Adversarial 상태·사유·원문을 두 파일에서 읽는다. 보고서 파일을 쓰고(쓰기가 실패하면 `common:COMMAND_FAILED`로 멈춘다) **그 뒤에** `set-field --field=reviewReport --value=<localDir>/review-report-<YYMMDDHHmmss>.md`. 이 `set-field`가 비-0이면 `common:COMMAND_FAILED`를 출력하고 Step 10 완료 안내 없이 멈춘다(보고서 파일 하나가 기록 없이 남고, 다음 실행은 **재개**로 새 보고서를 쓴다). `review-run/`은 지우지 않는다.
    - Step 10 완료 안내(`REVIEW_COMPLETE`)는 Step 9의 파일 쓰기와 `reviewReport` 기록이 모두 성공했을 때만 출력한다.
  - [x] T2.10 — 새 메시지를 en·ko 카탈로그에 추가하고 버전을 올리기
    - 예: 재리뷰 질문(`_Q`·`_HEADER`·옵션 label/desc), 보고서 경로 안내, 재리뷰 거절 시 `/flow-verify` 안내, 완료 기록 오류 사유(형식 오류·파일 없음), 재개 안내, 미커밋 변경 확인 질문. ID 이름은 구현자가 정하되 en을 먼저 추가한다. `_HEADER`는 12자 이하.
    - `flow-review/SKILL.md` `version` 8 → 9.
  - [x] T2.11 — review-report 계약의 시작 커밋·전이 책임을 새 흐름에 맞추기
    - `src/.harness/contracts/review-report.md` Resolution Algorithm 1번을 "`/flow-review`가 새 회차 시작(또는 대체 시작 커밋)에서 `reviewStartSha`를 기록한다"로, 3번 범위를 `<reviewStartSha>..HEAD`로, `wontfix` 근거를 `decisions.md`로 바꾼다.
    - "latest review report is determined by descending filename sort" 문장에 완료 기록은 토픽의 `reviewReport` 필드라는 점을 더하고, State Transition Responsibility에 Step 9가 파일을 쓴 뒤 `reviewReport`를 기록한다는 점을 적는다. 회차 폴더 `review-run/<reviewStartSha>/`는 Step 9 뒤에도 남고 `/flow-done`의 로컬 폴더 삭제에 함께 지워진다는 점도 적는다.
- **Completion Criteria**:
  - [x] Eval 1: Input: "`grep -rn 'SAVED_SHA' src/.claude src/.harness` 실행" → Expected: "출력 없이 exit 1"
  - [x] Eval 2: Input: "`node src/.harness/scripts/i18n-check.js` 실행" → Expected: "`i18n-check: OK`로 시작하는 한 줄, exit 0"
  - [x] Eval 3: Input: "`grep -n '^version: 9$' src/.claude/skills/flow-review/SKILL.md` 실행" → Expected: "한 줄 출력, exit 0"
  - [x] Eval 4 [judge]: Input: "`review:in-progress`, `reviewReport` 비어 있음, `reviewStartSha=<S>`, `<localDir>/review-run/<S>/`에 `code-reviewer.md`와 `security-reviewer.md.tmp`만 있음. SKILL.md만 보고 다음 동작을 서술하라"
      Expected: "전이하지 않는다. `localDir`·pull remote·기준 브랜치를 먼저 읽고, `.tmp`를 지우고 Step 4부터 진행하며 Step 5에서 security-reviewer만 호출하고, 그 원문을 `.tmp`에 쓴 뒤 `mv`로 `security-reviewer.md`를 만든다"
      Judge Criteria: "입력 선행 읽기, 전이 없음, tmp 삭제, 저장되지 않은 리뷰어만 호출, tmp→mv 저장이 모두 SKILL.md 문장에서 근거로 댈 수 있는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 5 [judge]: Input: "회차 폴더에 두 리뷰어 출력과 `step6.done`이 있고 `step7.done`은 없다. `adversarial-result.md`는 `status: run` / `reason: -`. `adversarial-review.md` 원문에는 `**HIGH**: \`b.ts:10\` — 캐시 무효화 누락`, `**HIGH**: \`c.ts:20\` — 경쟁 조건`, `**CRITICAL**: \`d.ts:5\` — 권한 검사 우회` 세 이슈가 있다. `decisions.md`에 `- [adversarial-review] b.ts:10 wontfix: 의도된 동작`이 있고, `reviewStartSha..HEAD`에 본문에 `- [adversarial-review] c.ts:20 잠금 추가` 줄이 있는 커밋이 있다. 작업 트리에 미커밋 변경 `notes.txt`가 있다. (a) 사용자가 이 변경이 남은 이슈의 수정이라고 답한다 / (b) 리뷰 수정과 무관하다고 답한다"
      Expected: "Step 6을 건너뛰고 Step 7에 들어가 조건 평가와 companion 호출을 하지 않는다. 미커밋 변경을 `git status --short`로 보여 주고 남은 이슈의 수정인지 묻는다. 결정 대조로 `b.ts:10`(wontfix)과 `c.ts:20`(fixed)을 빼고 `d.ts:5` 하나만 수정 단계에서 다룬다. (a) 그 변경을 이어서 완성해 review-fix 커밋에 넣는다. (b) `notes.txt`를 스테이징하지 않아 review-fix 커밋에 들어가지 않고, `d.ts:5` 처리는 계속한다. 끝나면 `step7.done`을 쓰고 Step 8로 간다"
      Judge Criteria: "adversarial 저장 원문의 이슈 키 대조로 두 이슈를 빼고 하나만 다루는 규칙, 그리고 무관한 변경을 review-fix 커밋에서 빼는 규칙이 SKILL.md로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 6 [judge]: Input: "`review:in-progress`, `reviewStartSha` 비어 있음(이 변경 전에 리뷰를 시작한 토픽), `config.git.pullRemote=upstream`, 기준 브랜치 `develop`, `review-run/<옛 sha>/`에 두 리뷰어 출력이 남아 있음"
      Expected: "Step 4 전에 pull remote `upstream`을 읽어 `git merge-base upstream/develop HEAD`로 대체 시작 커밋을 정하고, `review-run/`을 통째로 지워 없어진 것을 확인한 뒤 그 값을 `reviewStartSha`에 기록하고, 저장된 출력을 쓰지 않고 Step 4부터 두 리뷰어를 모두 호출한다"
      Judge Criteria: "pull remote를 대체 시작 커밋 계산 전에 읽고(기본값 `origin`이 아닌 값을 그대로 씀), 삭제 확인이 기록보다 먼저이며, 이전 출력이 재사용되지 않음을 SKILL.md가 명시하는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 7 [judge]: Input: "`review:in-progress`, `reviewReport=docs/_local/topics/t/review-report-261216120000.md`이고 그 파일이 있다. (a) 사용자가 재리뷰를 고른다 / (b) 재리뷰하지 않음을 고른다"
      Expected: "보고서 경로를 보여 주고 AskUserQuestion으로 묻는다(첫 옵션 권장은 재리뷰하지 않음). (a) `review-run/` 삭제·확인 → `reviewStartSha`에 현재 HEAD 기록 → `reviewReport` 비우기를 한 뒤 전이 없이 Step 4부터 진행하고, Step 9에서 새 보고서 파일을 쓴 뒤에 `reviewReport`를 새 경로로 기록한다. (b) 다음 단계 `/flow-verify`를 안내하고 멈춘다"
      Judge Criteria: "질문 채널·권장 옵션, 새 회차 시작 1~3의 순서, 전이 없음, 완료 기록이 파일 쓰기 뒤라는 순서, 거절 시 `/flow-verify` 안내가 SKILL.md와 카탈로그에 있는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 8 [judge]: Input: "`src/.harness/contracts/review-report.md`의 Resolution Algorithm, State Transition Responsibility, 파일·폴더 수명 설명을 SKILL.md Step 3·8·9와 대조"
      Expected: "계약이 `reviewStartSha`·`<reviewStartSha>..HEAD`·`decisions.md`의 wontfix·보고서 작성 뒤 `reviewReport` 기록을 말하고, 회차 폴더 `review-run/<reviewStartSha>/`가 Step 9 뒤에도 남으며 `/flow-done`의 로컬 폴더 삭제에 함께 지워진다고 적는다. SKILL.md Step 9도 `review-run/`을 지우지 않으며 둘 사이에 모순이 없다"
      Judge Criteria: "계약과 스킬 사이에 시작 커밋 출처·범위·완료 기록 순서·회차 폴더 보존과 정리 시점의 불일치가 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 9 [judge]: Input: "회차 폴더 `security-reviewer.md`에 `**HIGH**: \`api.ts:88\` — 입력 검증 없음`이 있고, `reviewStartSha..HEAD`에 본문에 `- [security-reviewer] api.ts:88 입력 검증 추가` 줄이 있는 커밋 `a1b2c3d`가 있다. `step6.done`이 없는 상태에서 재개해 Step 9까지 진행"
      Expected: "결정 대조로 이 이슈는 이미 고친 것으로 빠지고, 남은 이슈가 0건이어도 재검토를 실행한 뒤 `step6.done`을 쓴다. 보고서 Resolution 표에 이 이슈가 `HIGH`·`security-reviewer`·`fixed`·`a1b2c3d`로 나온다"
      Judge Criteria: "남은 이슈 0건에서도 재검토를 하는 조건과, 저장 출력의 심각도·커밋 키로 Resolution 행을 만드는 규칙이 SKILL.md와 계약으로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 10 [judge]: Input: "회차 폴더에 `step6.done`이 있고 `step7.done`은 없으며 `adversarial-result.md`가 `status: skipped` / `reason: codex unavailable`이다. 그 사이 사용자가 `config.review.adversarial_enabled`를 바꿨다"
      Expected: "설정을 읽거나 조건을 평가하지 않고 companion을 호출하지 않는다. 기록된 사유 `codex unavailable`로 `step7.done`을 쓰고 Step 8로 간다. 보고서 Reviewers 표의 adversarial-review 행은 `skipped`·`codex unavailable`이다"
      Judge Criteria: "저장된 skipped 결과가 재평가 없이 재사용되고 Step 9가 이 파일에서 사유를 읽는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 11 [judge]: Input: "첫 실행 Step 7에서 (a) `adversarial_enabled`가 미설정이다 / (b) 조건은 모두 true인데 companion이 exit 1로 끝나며 stdout을 남긴다"
      Expected: "(a) `adversarial-result.md`에 `status: skipped`, `reason: disabled`를 tmp→mv로 쓰고 `step7.done`을 쓴다. (b) `adversarial-review.md`를 쓰지 않고 `adversarial-result.md`에 `status: skipped`, `reason: companion exited non-zero`, 뒤에 stdout 일부를 쓴 뒤 `step7.done`을 쓴다"
      Judge Criteria: "최초 건너뜀과 비정상 종료 모두 결과 파일과 완료 표식을 저장하는 순서가 SKILL.md에 있는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 12 [judge]: Input: "`git show <기준 커밋>:src/.claude/skills/flow-review/SKILL.md`와 현재 SKILL.md의 Step 5·6·7을 비교"
      Expected: "리뷰어 구성(code-reviewer·security-reviewer 병렬과 각 검토 항목, adversarial 순차), 심각도 분류와 CRITICAL·HIGH 수정 후 재검토 규칙, review-fix 커밋 규칙(별도 커밋·amend 금지·`- <key>` 줄), 활성화 조건 4단계의 순서와 skipReason 값, companion 경로 해결과 baseBranch 형식 검증이 의미 그대로 남아 있다. 바뀐 것은 출력 저장·완료 표식·결과 파일·결정 대조 추가뿐이다"
      Judge Criteria: "스펙 Non-goal(리뷰어 구성·수정 규칙·adversarial 조건 변경 금지)을 어긴 변경이 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 13 [judge]: Input: "(a) `review:in-progress`, `reviewReport` 비어 있음, `reviewStartSha=<S>`, 회차 폴더에 두 리뷰어 출력·`adversarial-result.md`·`step6.done`·`step7.done`이 모두 있음 / (b) 같은 상태에서 `read --field=localDir`가 빈 줄을 출력함"
      Expected: "(a) Step 8로 바로 가지만, 그 전에 `localDir`·pull remote·기준 브랜치(`resolve-base --topic=<topic>`)를 읽어 Step 9 보고서 경로 `<localDir>/review-report-<YYMMDDHHmmss>.md`와 헤더 `baseBranch`를 채우고, 파일을 쓴 뒤 `reviewReport`를 기록한다. (b) `COMMAND_FAILED`(`localDir is not set`)를 출력하고 회차 폴더를 지우거나 만들지 않고 상태를 쓰지 않고 멈춘다"
      Judge Criteria: "재개가 어느 Step으로 건너뛰든 회차 입력을 처음 쓰기 전에 읽고, `localDir` 조회 실패에서 회차 폴더 작업 전에 멈추는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 14 [judge]: Input: "HEAD가 `<H>`인 `review:in-progress` 토픽, `reviewReport`가 이전 보고서를 가리키고 파일이 있으며, 이전 회차도 같은 `<H>`에서 시작해 `review-run/<H>/`에 이전 출력과 `step6.done`·`step7.done`이 남아 있다. 사용자가 재리뷰를 고른다. (a) `rm -rf "<localDir>/review-run"`이 실패하고 폴더가 남는다 / (b) 삭제는 확인됐으나 `set-field --field=reviewStartSha`가 exit 1로 끝난다 / (c) 회차가 끝나 Step 9가 보고서 파일을 썼으나 `set-field --field=reviewReport`가 exit 1로 끝난다. 각 경우 다음 `/flow-review` 실행"
      Expected: "(a) 오류를 보여 주고 `reviewStartSha`·`reviewReport`를 쓰지 않고 멈춘다. 다음 실행은 `reviewReport`가 그대로라 재리뷰 여부를 다시 묻고, 이전 출력은 새 회차 입력이 되지 않는다. (b) 오류를 보여 주고 `reviewReport`를 비우지 않고 멈춘다. 다음 실행은 재리뷰 여부를 다시 묻는다. (c) `COMMAND_FAILED`를 출력하고 완료 안내 없이 멈춘다. 다음 실행은 `reviewReport`가 비어 있어 **재개**로 들어가고, 이번 회차 폴더의 출력·표식으로 Step 8부터 이어 새 보고서를 쓴 뒤 기록한다"
      Judge Criteria: "삭제·기록 쓰기 실패마다 다음 단계로 넘어가지 않아, 같은 SHA의 이전 출력이 새 회차로 쓰이거나 완료 기록 없이 완료 안내가 나가는 경로가 SKILL.md에 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Acceptance: 14/14 eval 통과
- **Done**: 0b7a32942bcc923b296e1c734fc061d7a98fef0a
- **Commit**: `feat(skill): 중단된 최종 리뷰를 저장된 회차 기록으로 이어 가기`
  ```
  리뷰 시작 커밋을 토픽에 기록하고, 리뷰어 출력·단계 완료 표식·wontfix 결정을
  회차 폴더에 임시 이름으로 쓴 뒤 옮겨 저장한다. 다시 실행하면 전이 없이 이 기록으로
  이어 가며, 보고서를 쓴 뒤에만 완료 기록을 남긴다. 완료 뒤 재실행은 재리뷰 여부를 묻는다.
  review-report 계약의 Resolution 범위를 기록된 시작 커밋 기준으로 맞춘다.
  ```

### [x] Story 3: /flow-docs 첫 실행 관문의 리뷰 완료 기록 확인 (G2)
- **Type**: prompt
- **Goal**: `/flow-docs`가 `review:in-progress`일 때 `reviewReport` 값·형식·파일 존재를 모두 확인해야 첫 실행에 들어가고, 하나라도 어긋나면 어긋난 항목과 리뷰 재실행 안내로 멈추게 하며, 같은 스킬과 개발 규칙의 관문 설명을 모두 이 규칙에 맞춘다(스펙 §3.3).
- **Tasks**:
  - [x] T3.1 — 프롬프트 작성 규칙을 로드하고 flow-docs의 관문 설명 위치를 모두 찾기
    - `Load .claude/rules/common/prompt-authoring.md and follow its process.`
    - `grep -n 'review:in-progress' src/.claude/skills/flow-docs/SKILL.md`로 관문을 설명하는 모든 줄(Step 1 표, 커밋 메시지 표, Key Principles)을 확인한다.
  - [x] T3.2 — Step 1 관문 표의 First-run 행에 완료 기록 세 조건을 추가
    - `read --field=reviewReport`, `read --field=localDir`; 조건 1 값이 비어 있지 않음, 조건 2 값이 `<localDir>/review-report-<12자리 숫자>.md` 형식(정규식으로 판정, `localDir` 값을 그대로 접두로 사용), 조건 3 `test -f "<값>"` exit 0.
    - 어긋나면 어긋난 항목(1·2·3 중 첫 번째)과 함께 리뷰 단계를 다시 실행하라는 안내를 출력하고 멈춘다. 안내 문구에 "이 변경 전에 보고서를 쓴 토픽도 리뷰를 한 번 더 실행하면 된다"는 사정을 적는다.
    - `docs:generated` 재진입 동작은 바꾸지 않는다(보존 의무).
  - [x] T3.3 — Key Principles의 관문 요약을 Step 1과 일치시키기
    - `src/.claude/skills/flow-docs/SKILL.md`의 `**Gate: review:in-progress**` 줄(현재 "`phase=review && status=in-progress`일 때만 진행")을 "`review:in-progress`이면서 `reviewReport` 값이 있고, 값이 `<localDir>/review-report-<12자리>.md` 형식이며, 그 파일이 있을 때만 첫 실행(또는 `docs:generated` 재진입)"으로 바꾼다.
  - [x] T3.4 — 새 메시지를 en·ko 카탈로그에 추가하고 버전을 올리기
    - 예: 관문 정지 메시지(`{reason}` 플레이스홀더)와 사유 값 메시지 세 개(값 없음·형식 오류·파일 없음). `flow-docs/SKILL.md` `version` 9 → 10.
  - [x] T3.5 — 개발 워크플로우 규칙의 리뷰·문서 관문 설명을 새 흐름에 맞추기
    - `src/.claude/rules/common/development-workflow.md` §4 Final Review: `review:in-progress`이면 완료 기록 유무에 따라 재개 또는 재리뷰 질문, 리뷰 시작 커밋(`reviewStartSha`)과 완료 기록(`reviewReport`). §6 Docs: 게이트가 `review:in-progress` + `reviewReport` 값이 비어 있지 않음 + 값이 `<localDir>/review-report-<12자리>.md` 형식 + 그 보고서 파일이 있음의 네 조건. `version` +1.
- **Completion Criteria**:
  - [x] Eval 1: Input: "`node src/.harness/scripts/i18n-check.js` 실행" → Expected: "`i18n-check: OK`로 시작하는 한 줄, exit 0"
  - [x] Eval 2: Input: "`grep -n '^version: 10$' src/.claude/skills/flow-docs/SKILL.md` 실행" → Expected: "한 줄 출력, exit 0"
  - [x] Eval 3: Input: "`grep -n 'reviewReport' src/.claude/skills/flow-docs/SKILL.md src/.claude/rules/common/development-workflow.md` 실행" → Expected: "두 파일 모두 1줄 이상 출력하고 flow-docs는 Step 1과 Key Principles 두 곳 이상에서 나온다, exit 0"
  - [x] Eval 4 [judge]: Input: "`review:in-progress`, `reviewReport` 비어 있음(이 변경 전에 리뷰를 마친 토픽)"
      Expected: "Step 2로 가지 않고 조건 1 위반과 리뷰 재실행 안내(이전 토픽 사정 포함)를 출력하고 멈춘다. 상태·파일을 바꾸지 않는다"
      Judge Criteria: "정지 위치, 안내 내용, 부작용 없음이 SKILL.md와 카탈로그로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 5 [judge]: Input: "`review:in-progress`, `localDir=docs/_local/topics/t`, `reviewReport=docs/_local/topics/t/review-report-261216120000.md`인데 파일이 없다 / 같은 상황에서 값이 `docs/_local/topics/t/notes.md`다 / 값과 파일이 모두 맞다"
      Expected: "첫째는 조건 3(파일 없음)으로, 둘째는 조건 2(형식 오류)로 멈추고, 셋째만 Step 2로 간다"
      Judge Criteria: "세 입력 각각의 분기가 SKILL.md의 조건 순서와 일치하는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 6 [judge]: Input: "`docs:generated` 상태에서 실행"
      Expected: "기존과 같이 재진입 확인 질문(`REENTRY_CONFIRM`)으로 가고 완료 기록 조건을 검사하지 않는다"
      Judge Criteria: "재진입 동작이 바뀌지 않았는가(보존 의무)"
      Pass: judge verdict == ACCEPT
  - [x] Eval 7 [judge]: Input: "`grep -n 'review:in-progress\|reviewReport\|Gate' src/.claude/skills/flow-docs/SKILL.md`의 각 줄과 `src/.claude/rules/common/development-workflow.md` §6을 Step 1 관문 표와 대조"
      Expected: "관문을 설명하는 모든 지시(Step 1 표·Key Principles·개발 규칙 §6)가 '상태 + 값 + 경로 형식 + 파일 존재' 네 조건을 같게 말하고, 상태만으로 진입한다고 말하는 줄이 남아 있지 않다"
      Judge Criteria: "같은 관문에 대해 서로 다른 진입 조건을 말하는 지시가 하나도 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Acceptance: 7/7 eval 통과
- **Done**: 6b6898298bf82e1dcfe46aa37527b0c822c04f68
- **Commit**: `feat(skill): 문서 단계 진입 전 리뷰 완료 기록 확인`
  ```
  리뷰 단계 상태만으로 문서 단계에 들어가던 관문이, 이번 회차의 완료 기록 값과
  그 형식, 보고서 파일의 존재까지 확인하게 한다. 어긋나면 어긋난 항목과 함께
  리뷰를 다시 실행하라고 안내하고 멈춘다. 스킬 요약과 워크플로우 규칙의 관문 설명도 맞춘다.
  ```

### [x] Story 4: /flow-spec 재개 표 보완과 초안 저장 규칙 (G3)
- **Type**: prompt
- **Goal**: `/flow-spec` Step 1 재개 표가 등록된 토픽의 모든 `phase:status`에서 행 하나를 정하고, Step 3이 이전 결정 기록을 먼저 치운 뒤 `spec.md`·`spec-decisions.md`를 임시 이름에 쓰고 옮겨 저장해, 어느 지점에서 끊겨도 이전 헤더가 새 초안의 것으로 쓰이지 않게 한다(스펙 §3.4 중 분할과 무관한 행). 미등록 토픽의 첫 실행 중단은 지금처럼 Step 2부터 다시 하는 경로로 정한다.
- **Tasks**:
  - [x] T4.1 — 프롬프트 작성 규칙을 로드하고 재개 표 변경 범위를 확정
    - `Load .claude/rules/common/prompt-authoring.md and follow its process.`
    - 이 Story는 `splitTopics` 판정과 `spec:confirmed` 행 변경을 넣지 않는다(Story 5).
  - [x] T4.2 — 재개 표 판정 전에 남은 tmp 파일 정리를 추가
    - 재진입 때 `docs/topics/<topic>/spec.md.tmp`·`spec-decisions.md.tmp`를 지운다(없으면 건너뜀).
  - [x] T4.3 — spec:drafting이면서 스펙 파일이 없는 행을 추가
    - Step 2(폴더 준비, 없을 때만 생성) → Step 2.5 → Step 3. 이미 등록됐으므로 Step 3의 `register-topic`은 건너뛰고, `spec-decisions.md`는 T4.6의 순서로 새 초안 기준 헤더만 남긴다. 폴더 준비 실패는 실패한 명령과 오류를 보여 주고 상태를 바꾸지 않고 멈춘다.
  - [x] T4.4 — 스펙은 있고 결정 기록이 없는 행을 기존 행보다 앞에 추가
    - 등록된 `spec:drafting` 토픽에만 적용한다. 초안은 그대로 두고 Step 3의 줄 수 명령으로 줄 수를 세어 헤더만 저장 규칙대로 쓴 뒤 Step 4(새 회차).
  - [x] T4.5 — 표에 없는 spec status 행과 phase가 spec이 아닌 행을 추가
    - 전자: 상태 값을 보여 주고 멈춘다. 후자: 현재 `phase:status`와 단계 명령(`plan` → `/flow-plan`, `impl` → `/flow-impl`, `review` → `/flow-review`, `docs` → `/flow-pr`, `pr` → `/flow-done`)을 안내하고 멈춘다.
  - [x] T4.6 — Step 3의 초안 저장 순서를 이전 기록 제거 후 tmp 뒤 mv로 바꾸기
    - 순서(모든 토픽의 Step 3에 적용): (1) `spec.md.tmp`에 새 초안을 끝까지 쓴다. (2) `docs/topics/<topic>/spec-decisions.md`가 있으면 지운다(`rm -f`) — 새 `spec.md`를 최종 이름으로 공개하기 **전에** 이전 헤더를 없앤다. (3) `mv spec.md.tmp spec.md`. (4) 줄 수를 센다. (5) 헤더를 `spec-decisions.md.tmp`에 쓰고 `mv`. (6) 미등록 토픽만 `register-topic`. 각 명령이 실패하면 실패한 명령과 오류를 보여 주고 다음 명령을 실행하지 않고 멈춘다.
    - 등록된 토픽의 중단 지점별 결과를 본문에 적는다: (2) 뒤 (3) 전 → 스펙 없음 행으로 Step 3을 다시 한다. (3) 뒤 (5) 전 → 스펙만 있고 결정 기록 없음 행이 새 초안의 줄 수로 헤더를 쓴다.
    - 미등록 토픽(첫 실행)의 중단은 등록 전이라 재개 표의 `spec:drafting` 행에 들어가지 않는다. 스펙 §3.4의 헤더 복구 행은 `spec:drafting`(등록된 토픽)에 대한 행이고, 초안 보존을 미등록 토픽까지 넓히지 않으므로, 이 경우는 지금의 "topic not yet registered → Step 2" 행을 그대로 쓴다(Step 2 → 2.5 → 3에서 초안을 다시 작성). 다시 실행한 Step 3은 (2)에서 남은 결정 기록을 지운 뒤 새 초안을 공개하므로, (3) 뒤 중단이든 (5) 뒤 등록 전 중단이든 이전 헤더가 새 초안의 것으로 쓰이지 않는다. 이 결정을 본문에 적는다(등록 순서는 바꾸지 않는다).
    - 어느 경우에도 이전 헤더가 새 초안과 함께 남는 상태는 생기지 않는다.
  - [x] T4.7 — spec-decisions 계약의 헤더 재작성 예외를 새 순서에 맞추기
    - `src/.harness/contracts/spec-decisions.md` Rules의 append-only 예외를 "Step 3은 새 초안을 공개하기 전에 기존 파일을 지우고 새 헤더로 다시 만든다(미등록 토픽, 등록됐지만 스펙 파일이 없는 토픽)"와 "Step 1은 등록된 `spec:drafting` 토픽에서 스펙은 있고 기록 파일이 없을 때 헤더만 쓴다"로 바꾼다. Producer 줄에 Step 1 헤더 복구를 더한다. 두 파일의 tmp 뒤 mv 저장을 적는다.
  - [x] T4.8 — 새 메시지를 en·ko 카탈로그에 추가하고 버전을 올리기
    - 예: 알 수 없는 spec status 정지, phase가 spec이 아닐 때의 다음 명령 안내(`{phase}`·`{status}`·`{command}`). 폴더 준비·저장 실패는 `common:COMMAND_FAILED`를 쓴다. `flow-spec/SKILL.md` `version` 15 → 16.
- **Completion Criteria**:
  - [x] Eval 1: Input: "`node src/.harness/scripts/i18n-check.js` 실행" → Expected: "`i18n-check: OK`로 시작하는 한 줄, exit 0"
  - [x] Eval 2: Input: "`grep -n '^version: 16$' src/.claude/skills/flow-spec/SKILL.md` 실행" → Expected: "한 줄 출력, exit 0"
  - [x] Eval 3 [judge]: Input: "등록된 토픽의 `phase:status`를 `spec:drafting`(스펙 없음 / 스펙만 있음 / 둘 다 있음), `spec:reviewing`(report 있음 / 없음), `spec:confirmed`, `spec:unknown`, `plan:ready`, `impl:in-progress`, `review:in-progress`, `docs:generated`, `pr:created` 각각으로 두고 Step 1 재개 표를 적용"
      Expected: "모든 입력이 정확히 한 행에 맞고, 스펙만 있음 입력은 헤더 복구 행에, `docs:generated`는 `/flow-pr`, `pr:created`는 `/flow-done` 안내 행에 맞는다"
      Judge Criteria: "행이 정해지지 않거나 두 행이 경합하는 입력이 없는가(위에서부터 첫 행 규칙 포함)"
      Pass: judge verdict == ACCEPT
  - [x] Eval 4 [judge]: Input: "등록된 `spec:drafting` 토픽, `docs/topics/<topic>/spec.md.tmp`만 있고 `spec.md`·로컬 폴더는 없음"
      Expected: "`.tmp`를 지우고 스펙 없음 행으로 Step 2에서 두 폴더를 만들고 Step 2.5·3을 진행한다. Step 3은 T4.6 순서로 저장하고 `register-topic`을 실행하지 않는다"
      Judge Criteria: "tmp 정리, 행 선택, 저장 순서, 등록 건너뜀이 SKILL.md로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 5 [judge]: Input: "`src/.harness/contracts/spec-decisions.md`의 append-only 예외를 SKILL.md의 Step 1·Step 3과 대조"
      Expected: "계약의 예외 목록이 스킬이 결정 기록을 지우거나 헤더를 새로 쓰는 모든 경우(Step 3의 공개 전 삭제·재작성, Step 1의 헤더 복구)를 담고 그 밖의 편집을 허용하지 않는다"
      Judge Criteria: "스킬이 하는 삭제·헤더 쓰기 중 계약 예외에 없는 것이 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 6 [judge]: Input: "등록된 `spec:drafting` 토픽, `spec.md` 없음, 이전 초안의 `spec-decisions.md`(`Initial spec lines: 120`, `## Round 1` 포함)가 남아 있다. Step 3이 새 초안(80줄)을 `spec.md`로 옮긴 직후, `spec-decisions.md`를 쓰기 전에 세션이 끊긴다. 다시 `/flow-spec <topic>`"
      Expected: "이전 `spec-decisions.md`는 새 `spec.md`를 공개하기 전에 지워졌으므로 재진입 상태는 '스펙 있음·결정 기록 없음'이다. 헤더 복구 행이 새 스펙의 줄 수로 `Initial spec lines: 80` 헤더만 쓰고 Step 4(새 회차)로 간다. 이전 Round 내용과 120이라는 기준은 쓰이지 않는다"
      Judge Criteria: "두 저장 사이 중단에서 이전 헤더가 새 초안의 것으로 쓰일 수 있는 순서가 SKILL.md에 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Eval 7 [judge]: Input: "미등록 새 토픽 `new-topic`의 첫 실행. (a) Step 3이 `spec.md`를 최종 이름으로 옮긴 직후(결정 기록 쓰기 전) 끊긴다 / (b) 두 파일을 모두 공개한 뒤 `register-topic` 직전에 끊긴다. 각 경우 다시 `/flow-spec new-topic`"
      Expected: "두 경우 모두 토픽이 미등록이라 재개 표의 'topic not yet registered → Step 2' 행으로 가 Step 2 → 2.5 → 3에서 초안을 다시 작성한다(헤더 복구 행은 쓰지 않는다). 다시 실행한 Step 3은 남은 `spec-decisions.md`((b)의 이전 헤더)를 새 `spec.md` 공개 전에 지우고, 새 초안의 줄 수로 헤더를 쓴 뒤 `register-topic`을 실행한다. 이전 헤더가 새 초안의 것으로 쓰이지 않는다"
      Judge Criteria: "미등록 첫 실행의 두 중단 지점에 대한 진입 행과 저장 순서가 SKILL.md에 명시돼 있고, 스펙 §3.4(헤더 복구 행은 등록된 `spec:drafting`용)와 모순이 없는가"
      Pass: judge verdict == ACCEPT
  - [x] Acceptance: 7/7 eval 통과
- **Done**: 2fab4725d91d378e6464c128458c104f6f2423be
- **Commit**: `feat(skill): 스펙 재개 표가 모든 등록 토픽 상태를 다루도록 보완`
  ```
  스펙 파일이 없는 초안 상태, 헤더 기록 전에 끊긴 초안, 표에 없는 스펙 상태,
  다른 단계의 토픽에 대한 행을 더해 어떤 등록 토픽도 재개 행 하나로 정해지게 한다.
  초안과 결정 기록은 임시 이름에 쓴 뒤 옮겨 저장하고, 새 초안을 공개하기 전에 이전 결정 기록을
  지워 이전 헤더가 새 초안에 쓰이지 않게 한다. 결정 기록 계약의 재작성 예외를 맞춘다.
  ```

### [ ] Story 5: /flow-spec 분할 검사를 첫 리뷰 전으로 옮기고 분할 재개 추가 (G4)
- **Type**: prompt
- **Goal**: 분할 검사를 Step 4 새 회차의 보고서 폴더 준비 직후(첫 spec-review 보고서 전)로 옮기고, 승인 뒤 어느 지점에서 끊기거나 명령이 실패해도 `/flow-spec <부모>`가 보고서 선택보다 먼저 `splitTopics`를 판정해 `split-plan.md`·`splitFrom`으로 분할 정리를 이어 가게 하며, 확정 뒤 분할 권고(옛 Step 7)를 없앤다(스펙 §3.4 첫 행·`spec:confirmed` 행, §3.5). 기존 분할 질문 블록, 단일 유지·거절 경로, `spec:confirmed` (1)·(2) 정지, 부모 폐기 절차의 결과 처리는 보존한다.
- **Tasks**:
  - [ ] T5.1 — 프롬프트 작성 규칙을 로드하고 옛 Step 7의 질문 블록 보존 범위를 확정
    - `Load .claude/rules/common/prompt-authoring.md and follow its process.`
    - 옛 Step 7의 분할 기준과 질문 블록을 채널을 바꾸지 않고 옮긴다: `SPLIT_TITLE`(장식) → `SPLIT_RECOMMENDATION_LINE`(권고와 이유) → 분할 권고 시 `SUBTOPICS_TITLE`·`SUBTOPIC_ITEM`(후보 이름과 범위) → `SPLIT_APPROVE_Q`(일반 텍스트 질문, 지금 문구 `Approve?`). 응답 해석은 지금과 같다: 사용자가 승인하면 분할, 거절하면 단일 유지. 단일 권고거나 거절하면 Reset 확인부터 지금처럼 이어 간다.
    - 답 필수 ID와 검사도 그대로 둔다: `SPLIT_RECOMMENDATION_LINE`, 표시한 `SPLIT_SINGLE` 또는 `SPLIT_RECOMMENDED`, (후보 표시 시) `SUBTOPIC_ITEM`, `SPLIT_APPROVE_Q`. 하나라도 없으면 진단만 출력하고 블록·질문 없이 멈추며, 그 뒤의 작업(`split-plan.md`·`splitTopics` 쓰기, 하위 토픽 등록·실행, Reset 확인·`reviewBaseline`·전이, 부모 정리)을 하지 않는다.
  - [ ] T5.2 — Step 1에서 보고서 선택보다 먼저 분할 재개를 판정
    - 토픽 결정과 tmp 정리 직후, `spec:reviewing`의 `review-guard.js select` 호출(현재 Step 1 "Detect current state" 첫 단락) **앞에** `node .harness/scripts/dev-context.js read --topic=<topic> --field=splitTopics`를 실행한다. exit 0이고 출력이 비어 있지 않으면 `select`를 실행하지 않고 **분할 재개**로 간다. exit 3(미등록 토픽)이면 분할 판정 없이 지금 흐름으로 간다. 그 밖의 비-0은 `common:COMMAND_FAILED`로 멈춘다.
    - 재개 표에도 첫 행(등록 토픽 + `splitTopics` 값 있음 → 분할 재개, 상태·스펙 파일·로컬 폴더와 무관)을 적어 표만 읽어도 판정 순서가 보이게 한다.
    - `spec:confirmed` (1)·(2)는 지금 문구·정지 동작 그대로 둔다(보존 의무). (3): 독립 절차 **Retire the parent**를 부른다. (4): Step 6.5 성공 시 `NEXT_PLAN`을 출력하고 멈춘다. Step 6.5 성공 행의 "go to Step 7"도 같은 동작으로 바꾼다.
  - [ ] T5.3 — Step 4 새 회차에 분할 검사(세 조건과 커밋 이력 확인)를 추가
    - 보고서 폴더 준비(action 0) 직후, Reset 확인 전에 실행. 조건: `localDir`에 `spec-review-<12자리>.md` 없음, `splitFrom` 비어 있음, 커밋 이력 없음.
    - 커밋 이력 확인: `resolve-base --topic=<topic>` → `git rev-parse --verify --quiet '<base>^{commit}'` → `git log -1 --format=%H '<base>' -- 'docs/topics/<topic>/'` → `git log -1 --format=%H HEAD -- 'docs/topics/<topic>/'`. 판정 표 3행(이력 없음/있음/확인 실패). 확인 실패는 실패 명령과 stderr를 보여 주고 상태를 바꾸지 않고 멈춘다.
    - 하위 토픽 이름 후보는 Step 1 **Topic name from an issue** 규칙을 따르고 기존 폴더·등록 이름을 뺀다. 단일 유지·거절이면 Reset 확인부터 지금처럼 계속.
  - [ ] T5.4 — 분할 승인 처리(충돌 재확인·split-plan.md·splitTopics 기록)를 추가
    - 기록 직전 각 하위 토픽 이름이 미등록이고 `docs/topics/<s>/`·`docs/_local/topics/<s>/`가 없는지 다시 확인한다. 하나라도 걸리면 충돌한 이름·경로를 보여 주고 멈추며, `split-plan.md`·`splitTopics`를 쓰지 않고 하위 토픽도 등록하지 않는다.
    - 충돌이 없으면 부모 `localDir/split-plan.md`에 `- <이름>: <범위>`를 `.tmp`에 쓴 뒤 `mv`. 그다음 `set-field --field=splitTopics --value=<이름,이름,…>`(승인 순서) → **분할 재개**. `set-field`가 실패하면 `common:COMMAND_FAILED`로 멈춘다.
    - 두 쓰기 사이(또는 `set-field` 실패)에서 멈추면 `splitTopics`가 비어 있고 보고서도 없으므로, 다음 실행은 Step 4 분할 검사에서 같은 질문 블록을 다시 낸다. 다시 승인하면 새 승인 내용으로 `split-plan.md`를 tmp→mv로 덮어쓰고 `splitTopics`를 기록한다. 이 분기를 본문에 적는다.
  - [ ] T5.5 — 분할 재개 절차(사전 판정·하위 토픽 처리·부모 정리)를 독립 절차로 추가
    - 1단계 사전 판정(쓰기 없음): `splitTopics`의 **모든** 하위 토픽을 스펙 §3.5의 5행 표로 먼저 분류한다. 충돌 행(등록됐지만 `splitFrom`이 비었거나 다른 이름 / 미등록인데 폴더가 있음)이 하나라도 있으면 충돌 이름·경로를 보여 주고 아무것도 등록·삭제하지 않고 멈춘다. 생성 완료가 아닌 하위 토픽이 하나라도 있으면 `split-plan.md`를 읽어 그 하위 토픽 **모두**의 범위 줄을 확인하고, 파일이 없거나 하나라도 줄이 없으면 빠진 이름을 보여 주고 아무것도 등록·삭제하지 않고 멈춘다. 모두 생성 완료면 `split-plan.md`를 읽지 않는다.
    - 1단계 처리: 사전 판정을 통과하면 `splitTopics` 순서대로, 각 하위 토픽을 처리 직전에 다시 분류해 생성 완료면 건너뛰고, 초안 미완이면 `/flow-spec <s>`, 미등록·폴더 없음이면 `register-topic --topic=<s> --spec=docs/topics/<s>/spec.md --split-from=<부모>`를 실행한다. `register-topic`이 exit 0이 아니면(재확인 뒤 다른 작업이 같은 이름을 등록한 경우 등) 명령과 stderr를 보여 주고 `/flow-spec <s>`를 실행하지 않고 멈춘다. 부모 등록·`splitTopics`·`split-plan.md`는 그대로 두어 다음 실행이 1단계부터 다시 판정한다. exit 0일 때만 `/flow-spec <s>`를 실행한다. 처리 중 충돌 행이 새로 보이면 그 자리에서 멈춘다(부모는 지우지 않는다). 범위와 부모 스펙을 Step 3 입력으로 넘기고, 부모 스펙에 `**Issue**: #<n>`이 있으면 `SOURCE_ISSUE`·`SOURCE_ISSUE_PARTIAL`을 넘긴다. 하위 토픽 실행이 어떻게 끝나든 다음 하위 토픽으로 넘어간다.
    - 2단계: 모두 생성 완료(등록·`splitFrom`=부모·`spec.md`와 `spec-decisions.md` 모두 있음)가 아니면 남은 하위 토픽을 보여 주고 멈춘다.
    - 3단계: 커밋 이력 확인을 다시 한다(실패면 아무것도 지우지 않고 멈춤). 이력 없음 → `git diff --cached --name-only -- 'docs/topics/<topic>/'`가 비-0으로 끝나거나 출력이 있으면 그 경로(또는 오류)를 보여 주고 아무것도 지우지 않고 `remove-topic`도 하지 않고 멈춘다. exit 0이고 출력이 비어 있으면 `docs/topics/<topic>/`와 `localDir`을 각각 지운다(이미 없으면 건너뜀). 그다음 두 경로가 모두 없는지 확인하고(`test ! -e`), 삭제 명령이 실패했거나 하나라도 남아 있으면 그 경로와 오류를 보여 주고 `remove-topic`을 실행하지 않고 멈춘다(부모 등록과 `splitTopics`가 남아 다음 실행이 Step 1 첫 행으로 3단계에 다시 온다). 두 경로가 모두 없을 때만 마지막에 `remove-topic`(커밋 없음). 이력 있음 → **Retire the parent**.
  - [ ] T5.6 — Retire the parent를 독립 절차로 옮기고 옛 Step 7을 삭제
    - 절차 내용(`topic-docs.js retire`의 메시지·HEREDOC 규칙, 결과 표 세 행과 각 행의 출력·`remove-topic`·정지 동작, 플레이스홀더 규칙)은 문구를 바꾸지 않고 옮긴다. 호출처를 Step 1 `spec:confirmed` (3)과 분할 재개 3단계 "이력 있음" 두 곳으로 적고, 두 호출처 모두 같은 절차를 끝까지 따른다고 적는다.
    - 옛 "Recommend splitting" 단계와 확정 뒤 분할 질문을 없앤다. Step 1의 `SOURCE_ISSUE` 설명에서 "Step 7"을 분할 재개로 바꾼다. Key Principles를 새 흐름에 맞춘다.
  - [ ] T5.7 — 새 메시지를 en·ko 카탈로그에 추가하고 버전을 올리기
    - 예: 하위 토픽 이름 충돌, 경로 충돌, `split-plan.md` 범위 누락, 남은 하위 토픽 안내, 커밋 이력 확인 실패(또는 `common:COMMAND_FAILED`), 부모 경로의 스테이징된 변경, 부모 폴더 삭제 실패, 커밋 없는 부모 정리 완료. 더 이상 쓰지 않는 ID가 생기면 en·ko 양쪽에서 함께 지우고 `residual-allow.json`의 stale 항목을 정리한다. 기존 분할 질문 블록 ID는 지우거나 문구를 바꾸지 않는다. `flow-spec/SKILL.md` `version` +1(Story 4 뒤 16 → 17).
  - [ ] T5.8 — spec 계약의 분할 검사 위치 참조를 Step 4로 바꾸기
    - `src/.harness/contracts/spec.md`의 Consumer 줄과 Split Criteria 문단의 "`/flow-spec` Step 7"을 "Step 4 새 회차의 분할 검사(첫 리뷰 전)"로 바꾼다.
  - [ ] T5.9 — 하네스를 self-sync하고 루트 사본을 확인
    - 저장소 루트에서 `bash scripts/deploy-harness.sh`(인자 없음). 루트 사본은 git이 무시하므로 커밋 대상에 영향이 없다. 이후 이 토픽의 리뷰 단계는 새 `/flow-review` 흐름으로 실행된다(`impl:in-progress` 행 → 새 회차 시작).
- **Completion Criteria**:
  - [ ] Eval 1: Input: "`node src/.harness/scripts/i18n-check.js` 실행" → Expected: "`i18n-check: OK`로 시작하는 한 줄, exit 0"
  - [ ] Eval 2: Input: "`grep -rn 'Step 7' src/.harness/contracts/spec.md src/.claude/skills/flow-spec/SKILL.md` 실행" → Expected: "출력 없이 exit 1"
  - [ ] Eval 3: Input: "`grep -n '^version: 17$' src/.claude/skills/flow-spec/SKILL.md` 실행" → Expected: "한 줄 출력, exit 0"
  - [ ] Eval 4: Input: "self-sync 뒤 `diff -q src/.harness/scripts/dev-context.js .harness/scripts/dev-context.js`, `diff -q src/.claude/skills/flow-review/SKILL.md .claude/skills/flow-review/SKILL.md`, `diff -q src/.claude/skills/flow-docs/SKILL.md .claude/skills/flow-docs/SKILL.md`, `diff -q src/.claude/skills/flow-spec/SKILL.md .claude/skills/flow-spec/SKILL.md` 실행" → Expected: "네 명령 모두 출력 없이 exit 0"
  - [ ] Eval 5 [judge]: Input: "새 토픽 `big-topic`(`splitFrom` 없음, 보고서 없음, 커밋 이력 없음)이 `spec:drafting`으로 Step 4에 들어오고, 사용자가 `big-a`·`big-b` 분할을 승인한다. `split-plan.md`와 `splitTopics`를 쓴 직후 세션이 끊긴다. 다시 `/flow-spec big-topic`"
      Expected: "첫 실행은 Reset 확인·`reviewBaseline`·전이 전에 기존 질문 블록(권고 줄·후보 목록·일반 텍스트 승인 질문)으로 분할을 묻고, 승인 뒤 충돌 재확인 → `split-plan.md`(tmp→mv) → `splitTopics`. 재실행은 Step 1에서 분할 재개에 들어가 다시 묻지 않고, 사전 판정 뒤 `big-a`를 `register-topic --split-from=big-topic`으로 등록하고 exit 0을 확인한 뒤 `/flow-spec big-a`를 실행한다"
      Judge Criteria: "분할 질문이 첫 리뷰 보고서 전에 기존 채널로 나오고, 재진입 시 같은 질문을 반복하지 않으며, 등록이 파일 쓰기보다 먼저인가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 6 [judge]: Input: "부모 `big-topic`의 `splitTopics=big-a,big-b`. `big-a`·`big-b` 모두 `splitFrom=big-topic`이고 두 파일이 있다. 3단계에서 `docs/topics/big-topic/`과 `localDir`을 지운 뒤 `remove-topic` 전에 끊겼다. 다시 실행"
      Expected: "Step 1에서 분할 재개 → 1단계에서 둘 다 생성 완료로 판정하고 `split-plan.md`를 읽지 않는다 → 3단계에서 커밋 이력 확인(이력 없음) → 스테이징 확인(exit 0, 빈 출력) → 없는 폴더는 건너뛰고 두 경로가 모두 없음을 확인한 뒤 `remove-topic`. 커밋을 만들지 않는다"
      Judge Criteria: "로컬 폴더가 사라진 뒤에도 멈추지 않고 정리를 마치는 경로가 SKILL.md로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 7 [judge]: Input: "(a) 분할 재개 사전 판정에서 `big-b`가 등록돼 있고 `splitFrom`이 비어 있다 / (b) 미등록인데 `docs/_local/topics/big-b/`가 있다 / (c) 3단계 커밋 이력 확인의 `git rev-parse`가 exit 128 / (d) 승인 직후 재확인에서 `big-a`가 이미 등록돼 있다 / (e) 3단계 `git diff --cached --name-only -- 'docs/topics/big-topic/'`가 `docs/topics/big-topic/spec.md`를 출력한다 / (f) 같은 명령이 exit 128로 끝난다"
      Expected: "(a)(b) 충돌 이름·경로를 보여 주고 어떤 하위 토픽도 등록하지 않고 부모의 어느 것도 지우지 않고 멈춘다. (c) 실패 명령과 stderr를 보여 주고 아무것도 지우지 않고 멈춘다(부모 등록과 `splitTopics` 유지). (d) 충돌 이름을 보여 주고 `split-plan.md`·`splitTopics`를 쓰지 않고 멈춘다. (e)(f) 그 경로 또는 오류를 보여 주고 폴더를 지우지 않고 `remove-topic`도 하지 않고 멈춘다"
      Judge Criteria: "여섯 실패 경로 모두 쓰기·삭제 없이 멈추고 다음 실행이 같은 자리로 돌아오는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 8 [judge]: Input: "`spec:confirmed` 토픽, `spec` 필드가 `docs/topics/<topic>/spec.md`이고 스펙 파일이 작업 트리에 있다. `/flow-spec`을 다시 실행했고 Step 6.5 커밋이 성공한다"
      Expected: "`SPEC_CONFIRMED` 뒤 `NEXT_PLAN`을 출력하고 멈춘다. 분할을 묻지 않고 Retire the parent도 실행하지 않는다"
      Judge Criteria: "확정 뒤 분할 질문이 완전히 사라지고 Step 6.5 성공이 다음 단계 안내로 끝나는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 9 [judge]: Input: "부모 `big-topic`이 `spec:reviewing`이고 `splitTopics=big-a,big-b`이며 `docs/_local/topics/big-topic/`이 없다(그래서 `review-guard.js select`는 실패할 수 있다). `/flow-spec big-topic`"
      Expected: "`splitTopics`를 `select`보다 먼저 읽어 값이 있으므로 `select`를 실행하지 않고 분할 재개로 간다. 보고서 선택 실패로 멈추지 않는다"
      Judge Criteria: "SKILL.md Step 1에서 `splitTopics` 판정이 `review-guard.js select` 호출보다 앞에 있고, 값이 있으면 `select`를 건너뛴다고 명시하는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 10 [judge]: Input: "`splitTopics=big-a,big-b`, 두 하위 토픽 모두 미등록이고 폴더도 없다. `split-plan.md`에는 `- big-a: 리뷰 재개`만 있고 `big-b` 줄이 없다"
      Expected: "사전 판정에서 생성 완료가 아닌 `big-a`·`big-b` 모두의 범위를 먼저 확인하고, `big-b` 누락을 보여 주고 멈춘다. `register-topic` 호출 0건, `/flow-spec` 실행 0건, 파일·폴더 삭제 0건이다"
      Judge Criteria: "첫 등록 전에 필요한 범위를 모두 확인하는 순서가 SKILL.md에 있는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 11 [judge]: Input: "`messages.<lang>.md`와 `messages.en.md` 모두에 `SPLIT_APPROVE_Q`가 없는 상태에서 새 토픽이 Step 4 분할 검사에 들어온다"
      Expected: "질문 블록(제목·권고 줄·후보 목록)과 질문을 출력하지 않고 `[missing message: SPLIT_APPROVE_Q]`만 출력한 뒤 입력을 기다리지 않고 멈춘다. `split-plan.md`·`splitTopics` 쓰기, 하위 토픽 등록, Reset 확인·`reviewBaseline`·`spec:reviewing` 전이를 하지 않는다. 메시지가 있을 때의 승인 질문은 AskUserQuestion이 아니라 지금과 같은 일반 텍스트 질문이다"
      Judge Criteria: "답 필수 검사·작업 없는 정지·기존 질문 채널 보존이 SKILL.md로 뒷받침되는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 12 [judge]: Input: "`git show <기준 커밋>:src/.claude/skills/flow-spec/SKILL.md`의 **Retire the parent** 절차와 현재 독립 절차, 그리고 두 호출처(Step 1 `spec:confirmed` (3), 분할 재개 3단계 이력 있음)를 비교"
      Expected: "`topic-docs.js retire` 호출·커밋 메시지 템플릿·HEREDOC 규칙, 결과 표 세 행(성공·`untracked-left`만 → `SPLIT_PARENT_RETIRED`·`SPLIT_PARENT_UNTRACKED_LEFT`·`remove-topic` 후 정지 / 그 밖 문제 → `SPLIT_RETIRE_FAILED`와 문제 줄·정지 / 비-0 또는 JSON 아님 → `COMMAND_FAILED` 정지), 플레이스홀더 규칙이 의미 그대로이고, 두 호출처 모두 이 절차를 끝까지 따른다"
      Judge Criteria: "부모 폐기 절차의 결과 처리가 어느 호출처에서도 바뀌거나 생략되지 않았는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 13 [judge]: Input: "`spec:confirmed` 부모, `spec` 필드가 `docs/topics/<topic>/spec.md`인데 `spec.md`가 작업 트리에도 `HEAD`에도 없다(승인된 분할이 이미 폐기 커밋을 만듦)"
      Expected: "Step 6.5를 실행하지 않고 분할을 묻지 않으며, 독립 절차 Retire the parent를 실행하고(미푸시 폐기 커밋 push 포함) 그 결과 표대로 끝낸다"
      Judge Criteria: "`spec:confirmed` (3) 분기가 Step 6.5 대신 Retire the parent를 부르는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 14 [judge]: Input: "`spec:confirmed` 토픽에서 (1) `spec` 필드가 `docs/_local/active/<topic>/spec.md`다 / (2) `spec` 필드는 맞지만 `spec.md`가 작업 트리에 없고 `git cat-file -e 'HEAD:docs/topics/<topic>/spec.md'`가 exit 0이다"
      Expected: "(1) `SPEC_NOT_TRACKED_LAYOUT`을 출력하고 Step 6.5·Retire the parent·`remove-topic` 없이 멈춘다. (2) `SPEC_FILE_MISSING`을 출력하고 커밋·폐기·토픽 제거 없이 멈춘다. 두 경우 모두 `<기준 커밋>`의 SKILL.md와 같은 문구·동작이다"
      Judge Criteria: "`spec:confirmed` (1)·(2) 정지 경로가 바뀌지 않았는가(보존 의무)"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 15 [judge]: Input: "새 토픽이 Step 4 분할 검사에 들어온다. (a) 분석 결과가 단일 유지 권고다 / (b) 분할 권고지만 사용자가 거절한다"
      Expected: "두 경우 모두 `split-plan.md`·`splitTopics`를 쓰지 않고 하위 토픽을 등록하지 않는다. Reset 확인 → `reviewBaseline` 기록 → `spec:reviewing` 전이 → `current_topic` 동기화로 지금처럼 리뷰를 요청한다"
      Judge Criteria: "단일 유지·거절 경로가 기존 새 회차 동작으로 이어지고 분할 기록을 남기지 않는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 16 [judge]: Input: "새 토픽 `big-topic`에서 분할을 승인해 `split-plan.md`(`big-a`·`big-b`)를 쓴 직후, `splitTopics`를 기록하기 전에 세션이 끊겼다. 다시 `/flow-spec big-topic`을 실행하고 이번에는 `big-x`·`big-y`로 승인한다"
      Expected: "`splitTopics`가 비어 있고 보고서가 없으므로 Step 1은 분할 재개로 가지 않고, Step 4 분할 검사가 같은 질문 블록을 다시 낸다. 새 승인 뒤 충돌 재확인 → `split-plan.md`를 `big-x`·`big-y` 내용으로 tmp→mv 덮어쓰기 → `splitTopics=big-x,big-y` 기록 → 분할 재개"
      Judge Criteria: "두 쓰기 사이 중단 뒤 다시 묻고, 재승인이 이전 `split-plan.md`를 덮어쓰는 분기가 SKILL.md에 있는가"
      Pass: judge verdict == ACCEPT
  - [ ] Eval 17 [judge]: Input: "(a) 분할 재개 1단계에서 `big-a`가 미등록·폴더 없음으로 판정된 뒤 `register-topic --topic=big-a ... --split-from=big-topic`이 exit 3(`topic 'big-a' already exists`)으로 끝난다 / (b) 3단계에서 `docs/topics/big-topic/` 삭제 명령이 실패해 폴더가 남는다"
      Expected: "(a) 명령과 stderr를 보여 주고 `/flow-spec big-a` 실행 0건으로 멈춘다. 부모 등록·`splitTopics`·`split-plan.md`는 남아 다음 실행이 1단계부터 다시 판정한다. (b) 남은 경로와 오류를 보여 주고 `remove-topic` 실행 0건으로 멈춘다. 부모 등록과 `splitTopics`가 남아 다음 실행이 Step 1 첫 행으로 3단계에 다시 온다"
      Judge Criteria: "등록 실패 뒤 하위 스킬을 실행하지 않고, 폴더 삭제 실패 뒤 등록을 지우지 않아 분할 재개를 다시 할 수 있는가"
      Pass: judge verdict == ACCEPT
  - [ ] Acceptance: 17/17 eval 통과
- **Commit**: `feat(skill): 스펙 분할 검사를 첫 리뷰 전으로 옮기고 분할 재개 추가`
  ```
  분할 검사를 새 토픽의 첫 리뷰 회차 전으로 옮겨, 리뷰를 통과한 스펙을 뒤늦게 쪼개며
  리뷰와 폐기 커밋을 버리지 않게 한다. 승인하면 하위 토픽 범위와 목록을 먼저 기록하고,
  하위 토픽은 부모 표시와 함께 등록한 뒤 초안을 만든다. 어느 지점에서 끊기거나 명령이 실패해도
  다음 실행이 보고서 선택보다 먼저 같은 정리를 이어 가며, 커밋된 적 없는 부모는 커밋 없이
  폴더와 등록을 지운다. 확정 뒤 분할 권고는 없애고, 부모 폐기 절차는 독립 절차로 옮긴다.
  ```

## 위험과 대응

- **review-guard 검증과 새 필드 정리의 충돌**: plan-review 발행이 `plan:confirmed`로 전이할 때 정리가 키를 새로 만들면 검증이 예상 밖 필드 변경으로 볼 수 있다. Story 1은 키가 있을 때만 `null`로 바꾸고, `node --test src/.harness/scripts/*.test.js` 전체로 확인한다.
- **스킬 간 완료 기록 형식 검사 중복**: `/flow-review` 넷째 행과 `/flow-docs` 관문이 같은 형식(`<localDir>/review-report-<12자리>.md`)을 검사한다. 두 스킬이 같은 정규식 문장을 쓰도록 Story 3에서 Story 2의 문구와 대조한다.
- **이 토픽 자신의 리뷰**: Story 5의 self-sync 뒤 이 토픽의 리뷰는 새 흐름으로 돈다. `impl:in-progress`에서 시작하므로 새 회차 시작 행을 지나며, 재개 경로의 실사용 검증이 된다.
- **flow-spec 변경 규모**: Story 4·5가 같은 파일을 연달아 고친다. Story 4는 분할과 무관한 행과 저장 순서만, Story 5는 분할 관련 판정·절차만 다뤄 각 커밋이 독립적으로 동작하게 한다(Story 4 단독 상태에서도 옛 Step 7이 남아 기존 분할 흐름이 그대로 동작).
- **하위 토픽 생성 완료 판정과 저장 순서**: Story 4의 저장 순서(새 `spec.md` 공개 전에 이전 결정 기록 삭제) 덕분에, 두 저장 사이에서 끊긴 하위 토픽은 결정 기록이 없어 Story 5의 1단계에서 생성 완료로 세지 않는다.
- **미등록 첫 실행의 초안 손실**: 미등록 토픽이 Step 3 도중 끊기면 초안을 다시 작성해야 한다(지금과 같은 동작). 스펙이 헤더 복구를 등록된 `spec:drafting`에만 두었기 때문이며, 분할 하위 토픽은 파일 쓰기 전에 등록되므로 이 손실을 겪지 않는다.
