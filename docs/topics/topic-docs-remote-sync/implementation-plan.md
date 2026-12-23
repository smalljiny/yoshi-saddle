# Implementation Plan: topic-docs-remote-sync

## Overview

`topic-docs.js`의 `commit`과 `retire`가 커밋을 만들기 전에 원격 기준 브랜치를 가져와 비교하게 한다. 원격만 앞서 있고 이 토픽 폴더가 같으면 fast-forward한 뒤 커밋하고 push하며, 맞출 수 없으면 커밋을 만들기 전에 멈춘다. Story 1은 스크립트 동작과 시험을, Story 2는 새 결과를 사용자에게 알리는 안내와 규칙 문서를 바꾼다.

## Spec Reference
> Based on: `docs/topics/topic-docs-remote-sync/spec.md`

모든 명령은 저장소 루트에서 실행한다. 수정은 `src/` 아래에만 한다. `docs/specs/` 문서는 구현 뒤 문서 단계에서 갱신하므로 이 계획에 넣지 않는다.

스펙 3.3의 검증 항목은 모두 Story 1의 `topic-docs.test.js`에서 다룬다.

| 스펙 3.3 항목 | 시험 |
|---|---|
| 원격만 앞섬, 토픽 폴더 같음, 변경 있음 | c18(`commit`), x8·x9(`retire`) |
| 겹치는 로컬 변경, `merge.autostash=true` | c19 |
| 같은 경로의 ignored 파일 | c20 |
| 갈라진 이력 | c21, c6(push 거절 뒤 재실행) |
| 가져오기 실패 | c22 |
| 커밋할 변경 없음, 원격만 앞섬 | c23(`commit`), x11(`retire`) |
| 원격이 토픽 폴더의 파일을 추가·수정·삭제 | c24(`commit`, 변경 유무별), x10(`retire`) |
| 빈 메시지 | c25 |
| 앞선 문서 커밋만 있음 | c4(기존) |

## Story List

### [x] Story 1: 커밋 전에 원격 기준 브랜치와 맞추기
- **Type**: infra
- **Goal**: `commit`과 `retire`가 스펙 3.1의 순서와 표대로 커밋 전에 fast-forward하거나 멈추고, 결과 JSON에 `fastForwarded`를 넣는다. 시험(T1.1–T1.4)을 먼저 쓰고 실패를 확인한 뒤 구현(T1.5–T1.6)한다.
- **Tasks**:
  - [x] T1.1 — 다른 클론에서 파일을 삭제해 push하는 시험 도구를 추가한다
    - 파일: `src/.harness/scripts/topic-docs-fixture.js`
    - `pushFromOtherClone(fx, relPath)`은 파일 추가와 수정을 이미 만들 수 있다. 삭제도 만들 수 있게 선택 인자를 더하고, 기존 호출의 동작은 그대로 둔다. 지금은 늘 같은 폴더에 클론해 한 시험에서 두 번 부르면 실패하므로, 여러 번 부를 수 있게 한다(x8이 원격 커밋 2개를 만든다).
  - [x] T1.2 — 기존 시험을 새 동작에 맞게 고친다
    - k1: `check` 출력에 `fastForwarded`가 없다는 단언을 더한다.
    - c5, c8, c10, c13, x4: 조기 반환 결과에 `fastForwarded: 0` 단언을 더한다.
    - 파일: `src/.harness/scripts/topic-docs.test.js`
    - c3, c4: 결과 전체를 비교하는 단언에 `fastForwarded: 0`을 더한다. c4의 "앞선 문서 커밋을 재실행으로 push" 흐름은 유지한다.
    - c6: `rejectPushes(fx, true)`로 `push-rejected`를 만들고 커밋이 남는지 확인한다. 거절을 풀고 `pushFromOtherClone`으로 원격을 바꾼 뒤 재실행하면 `base-diverged`이고 HEAD는 남은 커밋 그대로인지 확인한다.
    - c7은 바꾸지 않는다.
  - [x] T1.3 — commit의 원격 동기화 시험 c18–c28을 추가한다
    - "상태 그대로"는 실행 전후의 HEAD, 인덱스(`git ls-files --stage`), 작업 트리(`git status --porcelain --untracked-files=all`과 관련 파일의 내용)가 모두 같다는 뜻이다. 이를 비교하는 시험 도우미를 만들어 c19–c25, x10, x11에서 함께 쓴다.
    - c18: 무관한 수정과 스테이징이 있는 hub에서 원격만 앞섬. `ok:true`, `pushed:true`, `fastForwarded:1`, `HEAD^`가 원격 커밋과 같고, `git diff`와 `git diff --cached` 출력이 실행 전과 같다.
    - c19: `merge.autostash=true`를 켜고 `README.md`를 양쪽에서 바꾼다. `fast-forward-failed`, `committed:null`, `detail`에 `README.md`가 있고 줄바꿈이 없으며, 상태와 `git stash list`가 그대로다.
    - c20: hub의 `.git/info/exclude`로 무시한 파일과 같은 경로를 원격이 추적한다. c19와 같은 항목을 확인한다.
    - c21: 로컬 문서 커밋 2개와 원격 커밋 1개로 갈라진 이력. 커밋할 변경이 있을 때와 없을 때 모두 `base-diverged`, `detail`은 `ahead 2, behind 1`, 상태 그대로다.
    - c22: 원격 URL을 없는 경로로 바꾼다. 변경이 있어도 `fetch-failed`, `committed:null`, 상태 그대로다.
    - c23: 문서를 push한 뒤 원격만 앞섬. `ok:true`, `committed:null`, `pushed:false`, `fastForwarded:0`, 상태 그대로다.
    - c24: 원격의 추가·수정·삭제와 로컬 변경 유무를 조합한 6개 시험. 모두 `remote-topic-changed`이고 `detail`에 바뀐 파일이 있으며, 상태 그대로다.
    - c25: 원격이 앞서 있고 변경이 있는데 메시지가 비어 있음. 종료 코드 1, 상태 그대로다. 지금 코드에서도 통과하는 회귀 방지 시험이다.
    - c26: 토픽 폴더 밖의 파일에 원격과 같은 내용을 미리 스테이징해 둠. `ok:true`, `fastForwarded:1`이고 그 파일의 인덱스 항목과 내용이 실행 전후로 같다.
    - c27: 원격이 앞서 있고 push가 거절됨(`rejectPushes`). `push-rejected`이고 `committed`에 SHA가 있으며 `fastForwarded:1`이다.
    - c28: 원격만 앞서 있고 hub의 pre-commit 훅이 실패함(c16의 훅 사용). 종료 코드 1이고 `ok:false`, `error`, `fastForwarded:1`을 출력한다. HEAD는 원격 커밋과 같고 새 커밋이 없으며, 문서 내용은 그대로다. 훅을 지우고 재실행하면 커밋과 push가 끝난다.
    - git 오류 문구는 로캘에 따라 달라지므로 문제 코드, 파일 이름, 저장소 상태로만 단언한다.
  - [x] T1.4 — retire의 원격 동기화 시험 x8–x13을 추가하고 새 시험의 실패를 확인한다
    - x8: 무관한 수정과 스테이징이 있고 원격만 두 커밋 앞섬. `fastForwarded:2`이고 한 번에 삭제 커밋과 push가 끝난다. 새 커밋의 부모와 보존 항목은 c18처럼 확인한다.
    - x9: x5처럼 삭제만 스테이징된 상태에서 원격만 앞섬. fast-forward 뒤 삭제 커밋과 push가 끝난다.
    - x10: 원격의 추가·수정·삭제별 3개 시험. `remote-topic-changed`, 상태 그대로다.
    - x11: HEAD에 토픽 폴더가 없고 원격만 앞섬. 미추적 파일이 없으면 `ok:true`, 폴더에 미추적 파일이 있으면 `ok:false`에 `untracked-left`만 보고한다. 둘 다 `fastForwarded:0`이고, 미추적 파일의 내용까지 상태 그대로다.
    - x12: 폴더에 미추적 파일이 있고 원격만 앞섬. 삭제 커밋과 push가 끝나고 `ok:false`에 `untracked-left`만 보고하며 `fastForwarded:1`이다.
    - x13: c28과 같은 조건의 `retire`. 종료 코드 1이고 `ok:false`, `error`, `fastForwarded:1`을 출력하며, HEAD는 원격 커밋과 같다. 훅을 지우고 재실행하면 삭제 커밋과 push가 끝난다.
  - [x] T1.5 — publish()에서 변경 감지와 커밋을 분리하고 원격 비교를 커밋 앞에 넣는다
    - 파일: `src/.harness/scripts/topic-docs.js`
    - `publish()`는 `stage()` 하나 대신 변경 감지 함수와 커밋 함수를 받는다. `commit`의 변경 감지는 `hasChanges(root, paths)`, `retire`는 HEAD 트리에 토픽 폴더의 파일이 있는지다.
    - 순서: 기준 브랜치 확인 → 변경 감지와 메시지 읽기 → fetch → 스펙 3.1 표 → fast-forward → 변경 재확인과 커밋 → `unrelated-local-commits` 검사와 push. fetch는 한 번만 한다.
    - fetch 직후 추적 ref를 `rev-parse`로 한 번만 읽어 커밋 SHA(`<원격 SHA>`)로 고정한다. 앞섬·뒤처짐 계산, 토픽 폴더 비교, fast-forward, push할 커밋 집계에 모두 이 값을 쓴다. worktree들은 추적 ref를 공유하므로, 다른 세션의 fetch가 ref를 옮겨도 비교하지 않은 커밋이 병합되지 않아야 한다. fetch와 `rev-parse` 사이에 ref가 더 새 커밋으로 옮겨진 경우에는 그 커밋을 기준으로 삼는다. 그 값도 실제 원격 기준 브랜치의 커밋이고, 모든 판정이 같은 값을 쓰므로 스펙 3.1의 표가 더 최신 상태에 그대로 적용된다. `FETCH_HEAD`는 쓰지 않는다. 같은 체크아웃의 다른 fetch가 다른 브랜치의 커밋으로 덮어쓸 수 있다(git 실험으로 확인). 실제 원격이 더 앞서 있으면 push가 거절돼 기존 `push-rejected`로 끝난다.
    - 처음에 변경이 없어 메시지를 읽지 않았다면 재확인 단계에서도 커밋하지 않는다.
    - 앞섬·뒤처짐은 `rev-list --left-right --count HEAD...<원격 SHA>`로 센다. push할 커밋 목록은 커밋을 만든 뒤 `<원격 SHA>..HEAD`로 다시 구한다.
    - 토픽 폴더 비교는 사용자 diff 설정의 영향을 받지 않게 `diff-tree -r -z --name-only --no-renames HEAD <원격 SHA> -- docs/topics/<topic>`으로 한다. `remote-topic-changed`는 기존 `uncommitted-changes`처럼 파일마다 문제 하나를 만든다.
    - fast-forward는 `git merge --ff-only --no-autostash --no-overwrite-ignore <원격 SHA>`다. 겹침 판정은 git에 맡기고 별도 검사를 더하지 않는다. 원격과 같은 내용을 미리 스테이징한 파일은 git이 진행하며, 인덱스 항목과 파일 내용이 그대로라 잃는 변경이 없다(git 실험으로 확인). `git diff --cached`가 비는 것은 HEAD에 같은 내용이 들어왔기 때문이다.
    - `base-diverged`의 `detail`은 `ahead <n>, behind <m>` 형식이다.
    - `commit`과 `retire`의 모든 종료 코드 0 결과에 `fastForwarded`를 넣고, 당기지 않았으면 0으로 한다. fast-forward한 뒤 커밋이나 다른 git 명령이 실패하면 지금처럼 종료 코드 1과 `{ok:false,error}`를 내되, 당긴 커밋 수를 `fastForwarded`로 함께 싣는다. 당기기 전에 난 오류의 출력은 바꾸지 않는다. `check`의 출력은 바꾸지 않는다.
    - 기존 문서 확인(`doc-missing`, `outside-topic-dir`)과 `retire`의 `uncommitted-changes` 확인은 지금처럼 `publish()` 앞에 둔다. `untracked-left` 확인은 그 뒤에 둔다.
  - [x] T1.6 — git 오류 전체를 한 줄로 만드는 헬퍼를 추가한다
    - 파일: `src/.harness/scripts/topic-docs-lib.js`
    - `failureText()`는 첫 줄만 써서 겹친 파일 이름이 빠진다. `fast-forward-failed`에만 새 헬퍼를 쓰고 `failureText()`는 그대로 둔다.
  - [x] T1.7 — 스크립트와 시험 파일의 머리 주석을 새 동작에 맞춘다
    - `topic-docs.js` 9행의 push 거절 설명, `publish()` 위 주석, `topic-docs.test.js` 1행의 시험 번호 범위
- **Completion Criteria**:
  - [x] T1.5 구현 전에 실행한 `node --test src/.harness/scripts/topic-docs.test.js`에서 c25를 뺀 새 시험(c18–c24, c26–c28, x8–x13)이 실패한 결과가 Story 보고에 있다
  - [x] 구현 뒤 `node --test src/.harness/scripts/topic-docs.test.js`가 종료 코드 0이고, 출력에 c1–c28, k1–k6, x1–x13이 모두 있으며 건너뛴 시험이 없다
  - [x] `LC_ALL=C node --test src/.harness/scripts/topic-docs.test.js`도 종료 코드 0이다
  - [x] `node --test src/.harness/scripts/topic-lifecycle.e2e.test.js`가 종료 코드 0이다(`check` 출력이 그대로임을 함께 확인한다)
  - [x] `grep -n -e '--ff-only' src/.harness/scripts/topic-docs.js`가 찾은 실행 코드 줄에 `--no-autostash`와 `--no-overwrite-ignore`가 함께 있다
  - [x] c19–c25, x10, x11이 HEAD·인덱스·작업 트리를 실행 전후로 비교하는 도우미를 쓴다
  - [x] `fastForwarded` 계약을 시험이 확인한다: 커밋 전에 끝난 결과는 0(c5·c8·c10·c13·x4에 단언 추가, c19–c24, x10, x11), fast-forward 뒤의 결과는 당긴 커밋 수(c18, c26, x8, x9), push가 거절돼도 그 수를 유지(c27), push에 성공하고 `untracked-left`를 보고해도 그 수를 유지(x12). fast-forward 뒤 커밋이 실패한 종료 코드 1 결과도 그 수를 싣는다(c28, x13). x8은 원격이 두 커밋 앞서게 하여 `fastForwarded:2`를 단언한다
  - [x] 선택 인자 없는 `pushFromOtherClone(fx)`의 추가 동작은 c18이, 같은 경로를 바꾸는 `pushFromOtherClone(fx, relPath)`의 수정 동작은 c19가 확인한다
  - [x] `failureText()`의 본문은 `git diff`에 나타나지 않고, 종료 코드 형식을 확인하는 c16이 그대로 통과한다. c22는 `fetch-failed`의 `detail`이 한 줄이고 `(exit code <n>)`으로 끝나는지 확인한다
  - [x] `topic-docs.js`에서 추적 ref를 읽는 곳은 fetch 직후의 `rev-parse` 한 곳뿐이고, `rev-list`, `diff-tree`, `merge` 호출은 모두 고정한 SHA를 받는다(코드 확인)
  - [x] `topic-docs.js`의 `fetch` 호출은 한 곳뿐이고 반복문이나 두 번 불리는 함수 안에 있지 않다. 따라서 `commit`과 `retire`는 한 실행에 한 번만 가져온다(코드 확인)
  - [x] fetch와 push는 모두 기존 `resolveRemote(root)`가 돌려준 원격을 쓰고, `origin`을 직접 적은 곳이 없다(코드 확인)
  - [x] 처음 변경 감지에서 변경이 없었으면 재확인 단계가 커밋 함수를 부르지 않는다(코드 확인)
  - [x] 새 git 오류 헬퍼는 `fast-forward-failed`에만 쓰인다. `check`의 출력에는 `fastForwarded`가 없다(k1에 단언 추가)
  - [x] T1.7의 머리 주석 세 곳이 새 처리 순서와 시험 번호 범위(c1–c28, k1–k6, x1–x13)에 맞는다
  - [x] c4의 재실행 push 흐름이 유지되고, c7의 시험 본문은 `git diff`에 나타나지 않는다
  - [x] `git status --porcelain -- src scripts`에 나온 파일이 `src/.harness/scripts/`의 `topic-docs.js`, `topic-docs-lib.js`, `topic-docs-fixture.js`, `topic-docs.test.js`뿐이다
- **Done**: 290b721276a97aeedbe486a38e5d2d1197836025
- **Commit**: `fix(script): 토픽 문서를 커밋하기 전에 원격 기준 브랜치와 맞춘다`
  ```
  원격이 앞서 있으면 커밋만 남고 push가 거절돼 이력을 손으로 정리해야 했다.
  원격만 앞서면 fast-forward한 뒤 커밋하고, 이력이 갈라졌거나 원격이 같은
  토픽 폴더를 바꿨으면 커밋하기 전에 멈춘다.
  ```

### [ ] Story 2: 새 결과의 안내와 규칙 문서
- **Type**: config
- **Goal**: 기준 브랜치를 옮긴 경우와 커밋 전에 멈춘 경우를 스펙 커밋, 계획 커밋, 스펙 커밋 확인, 분할 부모 폐기에서 모두 알리고, 규칙 문서를 새 동작에 맞춘다. Story 1이 추가한 `fastForwarded`와 문제 코드를 사용하므로 Story 1 다음에 한다.
- **Tasks**:
  - [ ] T2.1 — 공통 메시지 카탈로그에 새 안내 4개를 en과 ko로 추가한다
    - 파일: `src/.harness/i18n/en/common.md`, `src/.harness/i18n/ko/common.md`
    - 두 스킬이 같은 문구를 쓰므로 공통 카탈로그에 둔다. 다시 실행할 명령은 `{rerun_command}`로 받는다.

    | ID | 내용 | 플레이스홀더 |
    |---|---|---|
    | `TOPIC_DOC_FAST_FORWARDED` | 원격 커밋을 당겨 로컬 기준 브랜치를 옮겼다 | `{base_branch}`, `{count}` |
    | `TOPIC_DOC_FETCH_FAILED` | 원격 기준 브랜치를 가져오지 못했고 커밋하지 않았다. 네트워크, 원격 주소와 접근 권한, 원격에 기준 브랜치가 있는지 확인한 뒤 다시 실행한다 | `{base_branch}`, `{rerun_command}` |
    | `TOPIC_DOC_FAST_FORWARD_FAILED` | 원격 커밋을 당기지 못했고 커밋하지 않았다. 위에 나온 로컬 변경을 정리하고 다시 실행한다 | `{base_branch}`, `{rerun_command}` |
    | `TOPIC_DOC_REMOTE_TOPIC_CHANGED` | 원격에서 이 토픽 폴더가 바뀌었고 커밋하지 않았다. 원격의 변경을 확인하고 직접 맞춘 뒤 다시 실행한다 | `{topic}`, `{base_branch}`, `{rerun_command}` |
  - [ ] T2.2 — flow-spec의 스펙 커밋과 부모 폐기 결과 표에 새 결과를 연결한다
    - 파일: `src/.claude/skills/flow-spec/SKILL.md`(Step 6.5, Retire the parent, Key Principles의 커밋 항목), `version` 20 → 21
    - 출력 JSON의 `fastForwarded`가 1 이상이면 종료 코드와 `ok` 값에 무관하게 `TOPIC_DOC_FAST_FORWARDED`를 먼저 출력한다.
    - `base-diverged`에는 `push-rejected`와 같은 `SPEC_COMMIT_PUSH_REJECTED`를, `fetch-failed`, `fast-forward-failed`, `remote-topic-changed`에는 새 안내를 출력한다. `remote-topic-changed`가 여러 개여도 안내는 한 번만 출력한다.
    - 두 단계의 Placeholders 문장에 `{count}`는 `fastForwarded`, `{rerun_command}`는 `/flow-spec <topic>`이라고 적는다. 부모 폐기에서 `<topic>`은 부모 토픽이다.
    - 스크립트가 커밋 전에 원격과 맞춘다는 설명을 넣는다. 모델이 직접 rebase·merge·pull하지 않는다는 지시는 유지한다.
  - [ ] T2.3 — flow-plan의 계획 커밋과 스펙 커밋 확인에 새 결과를 연결한다
    - 파일: `src/.claude/skills/flow-plan/SKILL.md`(Step 2.1, Step 9, Key Principles의 커밋 항목), `version` 9 → 10
    - Step 9는 T2.2와 같은 규칙을 쓰되, `base-diverged`에는 `PLAN_COMMIT_PUSH_REJECTED`를 쓰고 `{rerun_command}`는 `/flow-plan <topic>`이다.
    - Step 2.1의 "`ok:true`이면 아무것도 출력하지 않는다"에 `fastForwarded`가 1 이상이면 `TOPIC_DOC_FAST_FORWARDED`만 출력한다는 예외를 넣는다. 종료 코드 1이면 이 안내를 먼저 출력하고 지금처럼 `COMMAND_FAILED`로 멈춘다. 실패 안내는 지금처럼 Step 9의 것을 함께 쓴다.
  - [ ] T2.4 — git-workflow.md의 토픽 문서 커밋 규칙을 새 순서로 고친다
    - 파일: `src/.harness/rules/git-workflow.md`("Topic Document Commits"), `version` 9 → 10
    - 커밋 전에 원격을 확인하는 순서, 자동 fast-forward 조건, 커밋 전에 멈추는 네 경우(`fetch-failed`, `base-diverged`, `remote-topic-changed`, `fast-forward-failed`)를 적는다.
    - `push-rejected`는 가져온 뒤 push하기 전에 원격이 또 바뀐 경우 등에 생기며 커밋이 로컬에 남는다고 고친다. rebase와 merge 커밋을 자동으로 하지 않는다는 규칙과 `unrelated-local-commits` 규칙은 유지한다.
- **Completion Criteria**:
  - [ ] `node src/.harness/scripts/i18n-check.js`가 종료 코드 0이고 `i18n-check: OK`로 시작하는 줄을 출력한다
  - [ ] `node --test src/.harness/scripts/i18n-check.test.js`가 종료 코드 0이다
  - [ ] `grep -n 'TOPIC_DOC_FAST_FORWARDED' src/.claude/skills/flow-spec/SKILL.md src/.claude/skills/flow-plan/SKILL.md`로 찾은 문장이 아래 네 위치에 각각 있고, 모두 `fastForwarded`가 1 이상이면 출력하고 0이면 출력하지 않는다고 적혀 있다
    - `flow-spec` Step 6.5: `ok` 값과 무관하게 출력한다
    - `flow-spec` Retire the parent: `ok` 값과 무관하게 출력하며, `untracked-left`만 있는 성공 결과에서도 출력한다
    - `flow-plan` Step 9: `ok` 값과 무관하게 출력한다
    - `flow-plan` Step 2.1: `ok:true`이면 이 안내만 출력하고 Step 2.5로 계속한다. `ok:false`이면 이 안내(1 이상일 때), `SPEC_NOT_COMMITTED`(`PLAN_COMMIT_FAILED` 대신), Step 9의 문제 줄과 문제별 안내를 차례로 출력하고 멈춘다
  - [ ] 위 네 위치의 종료 코드 1 분기도 JSON의 `fastForwarded`가 1 이상이면 `TOPIC_DOC_FAST_FORWARDED`를 먼저 출력한 뒤 `COMMAND_FAILED`를 출력하고 멈춘다고 적혀 있다. 필드가 없으면 이동 안내를 출력하지 않는다
  - [ ] 위 네 위치 모두 `TOPIC_DOC_FAST_FORWARDED`를 그 위치의 성공·실패 안내보다 먼저 출력한다고 적혀 있다
  - [ ] `remote-topic-changed`가 여러 개이면 파일별 문제 줄은 모두 출력하고 `TOPIC_DOC_REMOTE_TOPIC_CHANGED`는 한 번만 출력한다는 문장이 `flow-spec` Step 6.5와 Retire the parent, `flow-plan` Step 9에 있다(Step 2.1은 Step 9의 규칙을 함께 쓴다)
  - [ ] 네 위치 모두에서 `fetch-failed`는 `TOPIC_DOC_FETCH_FAILED`로, `fast-forward-failed`는 `TOPIC_DOC_FAST_FORWARD_FAILED`로 이어지고, 재실행 명령은 그 위치의 명령(`/flow-spec <topic>` 또는 `/flow-plan <topic>`)이다
  - [ ] 세 결과 표의 Placeholders 문장이 `{count}`, `{rerun_command}`와 새 안내가 쓰는 `{topic}`, `{base_branch}`의 값을 정한다
  - [ ] `grep -nE 'fetch-failed|base-diverged|fast-forward-failed|remote-topic-changed' src/.claude/skills/flow-spec/SKILL.md`에서 네 코드가 Step 6.5와 Retire the parent의 결과 표에 모두 있다
  - [ ] 같은 명령을 `src/.claude/skills/flow-plan/SKILL.md`에 실행하면 네 코드가 Step 9 결과 표에 있고, Step 2.1은 그 안내를 함께 쓴다고 적혀 있다
  - [ ] 세 결과 표의 기존 분기(성공 안내, `branch-mismatch`, `push-rejected`, `outside-topic-dir`, `untracked-left`, 종료 코드 1)와 멈춤·`remove-topic` 조건이 `git diff`에서 지워지거나 바뀌지 않고 새 조건만 더해졌다
  - [ ] `base-diverged`와 `push-rejected`는 모두 기존 메시지로 이어진다. `flow-spec` Step 6.5와 Retire the parent는 `SPEC_COMMIT_PUSH_REJECTED`, `flow-plan` Step 9와 이를 함께 쓰는 Step 2.1은 `PLAN_COMMIT_PUSH_REJECTED`다. `fastForwarded`가 1 이상이면서 `push-rejected`인 경우에도 `TOPIC_DOC_FAST_FORWARDED`가 먼저 나온다
  - [ ] 두 스킬의 `templates/messages.en.md`와 `templates/messages.ko.md`는 바뀌지 않았다
  - [ ] 두 스킬에 모델이 직접 rebase·merge·pull하지 않는다는 지시가 남아 있다
  - [ ] `grep -nE 'fetch-failed|base-diverged|remote-topic-changed|fast-forward-failed|push-rejected|unrelated-local-commits' src/.harness/rules/git-workflow.md`에 여섯 코드가 모두 있고, push하지 않은 로컬 커밋이 `docs/topics/` 밖을 바꿨으면 push하지 않고 멈춘다는 규칙과 rebase와 merge 커밋을 자동으로 하지 않는다는 규칙이 남아 있다
  - [ ] `grep -n '^version:' src/.claude/skills/flow-spec/SKILL.md src/.claude/skills/flow-plan/SKILL.md src/.harness/rules/git-workflow.md`가 차례로 21, 10, 10이다
- **Commit**: `feat(skill): 토픽 문서 커밋의 원격 동기화 결과를 안내한다`
  ```
  기준 브랜치를 옮긴 사실과, 로컬 변경이 겹치거나 원격이 같은 토픽 폴더를
  바꿔 커밋 전에 멈췄을 때의 해결 방법을 알린다. 토픽 문서 커밋 규칙도
  새 처리 순서에 맞춘다.
  ```
