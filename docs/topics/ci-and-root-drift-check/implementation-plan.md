# Implementation Plan: ci-and-root-drift-check

## Overview

PR과 `develop` push마다 macOS에서 전체 시험을 돌리고, 하네스 원본 저장소에서 루트 사본이 `src/`와 다르면 세션을 시작할 때 알린다. 어긋남 검사가 쓰는 매니페스트 파일 목록을 먼저 바로잡고(Story 1), 검사 스크립트(Story 2)와 세션 시작 알림(Story 3)을 만든다. 그다음 간헐 실패를 막고(Story 4), 시험 실행 스크립트(Story 5)와 이를 부르는 워크플로우(Story 6)를 추가한다.

## Spec Reference
> Based on: `docs/topics/ci-and-root-drift-check/spec.md`

공통 규칙:

- 하네스 컴포넌트는 `src/`에서만 고친다. 루트의 `.claude/`, `.agents/`, `.harness/`, `AGENTS.md`는 고치지 않는다. `scripts/`와 `.github/`는 직접 고친다.
- 셸 스크립트는 bash 3.2에서 동작해야 하고 도구에 넘기는 glob은 따옴표로 감싼다. 새 주석은 한국어, 스크립트 출력은 영어로 쓴다.
- 완료 기준의 명령은 따로 적지 않으면 저장소 루트에서 실행한다.
- Story 1과 2는 `scripts/`와 배포 도구를 바꾸므로 유형이 `infra`지만, 시험을 먼저 쓰고 실패를 확인한 뒤 구현한다. 실패를 확인한 명령과 결과를 Story 보고서에 적는다.
- `docs/specs/`의 참조 문서 갱신은 이 계획에 넣지 않는다. 구현 뒤의 문서 단계에서 한다.

| Story | 선행 Story | 스펙 목표 |
|---|---|---|
| 1. 매니페스트 파일 목록 | 없음 | G6 |
| 2. 어긋남 검사 | 1 | G4 |
| 3. 세션 시작 알림 | 2 | G4, G5 |
| 4. git maintenance 끄기 | 없음 | G7 |
| 5. 시험 실행 스크립트 | 2 | G1, G2 |
| 6. 워크플로우 | 4, 5 | G1, G2, G3 |

## Story List

### [x] Story 1: 매니페스트를 배포가 복사하는 항목으로 한정한다
- **Type**: infra
- **Goal**: 새 매니페스트에 배포하는 다섯 항목만 기록하고, 옛 매니페스트의 `.graphifyinclude` 때문에 대상의 파일이 지워지지 않게 한다.
- **Tasks**:
  - [x] T1.1 — Add failing tests for list-src items and the .graphifyinclude skip
    - `src/.harness/scripts/deploy-manifest.test.js`
    - `list-src`: 다섯 항목(`AGENTS.md`, `CLAUDE.md`, `.claude`, `.agents`, `.harness`)과 그 밖의 최상위 파일·폴더(`.graphifyinclude`, `extra/a.md`)가 함께 있으면 다섯 항목 아래의 파일만 출력한다. 항목 일부가 없는 `src/`는 지금처럼 있는 것만 출력한다.
    - `read-files`: `.graphifyinclude`만 건너뛰고 stderr에 알린다. 예전에 배포한 다른 최상위 항목(`.codex/skills/spec-review/SKILL.md`)은 그대로 출력한다.
    - 다섯 항목 밖의 경로를 fixture로 쓰는 기존 `list-src` 시험 세 개(`a/b/c.md`, `real.md`, `pkg/.claude/…`)는 `.claude/` 아래로 옮긴다. 검증하는 내용(구분자, 링크, 깊이와 무관한 제외)은 유지한다.
  - [x] T1.2 — Add failing deploy and undeploy tests for old manifests
    - `scripts/deploy-harness.test.sh`: 새 케이스 두 개와 머리말 설명을 추가한다.
      - `deploy-manifest.js`의 항목 목록과 `deploy-harness.sh`의 `ITEMS`를 각각 뽑아 정렬한 뒤 비교한다. 케이스 (j)처럼 뽑은 목록이 비어 있으면 실패로 본다.
      - `.graphifyinclude`가 기록된 옛 매니페스트와 사용자의 `.graphifyinclude`가 있는 대상에 배포하면 파일 내용이 그대로이고, 새 매니페스트에는 그 항목이 없다.
    - `scripts/undeploy-harness.test.sh`: 같은 상태의 대상에서 dry-run은 `.graphifyinclude`를 지울 대상으로 표시하지 않고, `--apply` 뒤에도 파일 내용이 그대로다.
  - [x] T1.3 — Limit list-src to the five deployed items
    - `src/.harness/scripts/deploy-manifest.js`: 항목 상수를 두고 `src/`의 최상위에서 이 이름만 고른다. 하위 순회, 링크 건너뛰기, `EXCLUDE_PATTERNS` 적용, 정렬은 바꾸지 않는다.
    - 상수 옆 주석에 `deploy-harness.sh`의 `ITEMS`와 같아야 하며 시험이 확인한다고 적는다.
  - [x] T1.4 — Skip .graphifyinclude in read-files with a separate rule
    - `EXCLUDE_PATTERNS`와 `list-excludes`의 출력은 바꾸지 않는다. 구분자를 정규화한 경로가 `.graphifyinclude`와 정확히 같을 때만 건너뛴다.
  - [x] T1.5 — Update the comments that describe the file list
    - `scripts/deploy-harness.sh`의 "src/ 의 현재 모든 파일" 설명과 `deploy-manifest.js`의 관련 주석을 새 동작에 맞춘다.
- **Completion Criteria**:
  - [x] `(cd src && node --test .harness/scripts/deploy-manifest.test.js)`가 종료 코드 0으로 끝난다.
  - [x] `bash scripts/deploy-harness.test.sh`가 종료 코드 0으로 끝나고, 출력에 항목 목록 비교와 옛 매니페스트 배포의 `PASS` 줄이 있다.
  - [x] `bash scripts/undeploy-harness.test.sh`가 종료 코드 0으로 끝나고, 출력에 옛 매니페스트 해제(dry-run, `--apply`)의 `PASS` 줄이 있다.
  - [x] 기존 케이스 (j)가 수정 없이 통과한다. `EXCLUDE_PATTERNS`에 `.graphifyinclude`를 넣지 않았다.
  - [x] `node src/.harness/scripts/deploy-manifest.js list-src src | grep -vE '^(AGENTS\.md|CLAUDE\.md|\.(claude|agents|harness)/)'`가 출력 없이 종료 코드 1로 끝난다.
  - [x] `bash scripts/verify-deploy-parity.sh`가 종료 코드 0으로 끝난다.
- **Done**: dd3dd9c2bcf40ce4f3f26f2e72b80dcd4ebc89d8
- **Commit**: `fix(script): 매니페스트에 배포가 복사하는 항목만 기록한다`
  ```
  src/.graphifyinclude는 복사하지 않는데도 매니페스트에 적혀, 배포 해제가
  사용자가 만든 같은 이름의 파일을 지울 수 있었다. 옛 매니페스트에 남은
  항목도 건너뛰어 배포와 배포 해제가 그 파일을 지우지 않게 한다.
  ```

### [x] Story 2: 루트 사본과 src/를 비교하는 검사를 추가한다
- **Type**: infra
- **Goal**: `scripts/check-root-drift.mjs`가 루트 사본과 `src/`의 차이를 찾아 정해진 출력과 종료 코드로 알린다.
- **Tasks**:
  - [x] T2.1 — Add failing tests for drift kinds, unchecked items, and exit codes
    - 새 파일 `scripts/check-root-drift.test.mjs`(`node:test`). 시험마다 임시 저장소를 만들고 검사 스크립트, `src/.harness/scripts/deploy-manifest.js`, 같은 폴더의 `package.json`을 복사해 실행한다. 실제 저장소의 루트 사본은 읽지 않는다(CI에는 없다).
    - `changed`: 내용 차이, 실행 권한 차이, 루트 경로가 폴더, 같은 내용을 가리키는 링크, 상위 폴더가 링크, 상위 폴더 자리에 일반 파일. 루트 `CLAUDE.md`만 다른 경우도 넣는다.
    - `missing`: 루트의 파일이 없음, 상위 폴더부터 없음.
    - `leftover`: 이전 매니페스트에만 있는 경로에 파일이 있음, 링크(끊어진 링크 포함)가 있음. 그 경로에 폴더가 있거나 아무것도 없으면 `leftover`가 아니다.
    - 알리지 않는 것: `src/`에도 이전 매니페스트에도 없는 루트 파일. `src/`에 있지만 매니페스트에 없는 경로는 비교한다.
    - 매니페스트 문제: 파일 없음, JSON 손상, `files`가 배열이 아님, 문자열이 아닌 항목, 절대 경로, `..`, `read-files`가 거르는 제어 문자. 각각 `leftover`만 확인하지 못한 항목으로 남고 `changed`와 `missing`은 계속 비교한다. 제외 규칙에 걸리는 항목(`.claude/sessions/a.jsonl`, `.graphifyinclude`)만 있으면 정상이다.
    - 의심 경로 판정이 `read-files`와 같은지 같은 입력 표로 두 스크립트를 실행해 확인한다.
    - `src/`의 하위 폴더를 읽지 못하면 비교하지 않고 코드 2, 확인하지 못한 항목은 `src/` 목록 하나다. `src/`의 파일, 루트의 파일, 루트의 상위 폴더를 읽지 못하면 그 경로만 남기고 나머지를 비교한다.
    - 종료 코드: 0, 1(확인하지 못한 항목이 함께 있는 경우 포함), 2(확인하지 못한 항목만 있는 경우, 예상하지 못한 오류).
    - 출력 한도: 다른 파일 6개 이상이면 이름 5개, 확인하지 못한 항목 4개 이상이면 3개. 전체 개수는 그대로 나온다.
  - [x] T2.2 — Implement file lists and manifest validation
    - 저장소 루트는 스크립트 위치의 상위 폴더로 정한다. 헬퍼는 `src/.harness/scripts/deploy-manifest.js`를 `process.execPath`로 실행한다. 헬퍼의 stdout과 stderr는 모두 파이프로 받는다. 상속하면 훅이 시간 제한으로 검사를 끝낸 뒤에도 헬퍼가 파이프를 잡고 있을 수 있다.
    - 매니페스트를 먼저 직접 확인하고, 통과한 때에만 `read-files`를 부른다. 의심 경로 조건은 `read-files`와 같게 `\`를 `/`로 바꾼 뒤 판정한다. `read-files` 실행이 실패해도 `leftover`를 확인하지 못한 항목으로 남긴다.
  - [x] T2.3 — Implement the comparison without following links
    - 루트 경로를 저장소 루트부터 한 단계씩 `lstat`으로 판정한다. 상위가 링크이거나 폴더가 아니면 `src/` 경로는 `changed`다. `ENOENT`만 `missing`이고 그 밖의 오류는 확인하지 못한 항목이다.
    - 두 파일은 내용과 실행 권한 비트(`mode & 0o111`)를 비교한다.
    - 일반 파일이 아닌 경로를 표시한다. 링크인 `leftover`도 포함한다.
  - [x] T2.4 — Implement text output, --json output, and exit codes
    - 출력은 영어다. 다른 파일은 종류별 개수와 이름을, 확인하지 못한 항목은 개수와 이름·이유를 적는다. 일반 파일이 아닌 경로에는 그 사실을 적고, self-sync로 바뀌지 않으면 직접 확인하라고 안내한다.
    - 이름은 모든 종류를 합쳐 최대 5개다. 일반 파일이 아닌 경로를 먼저 보여 준다. 확인하지 못한 항목은 매니페스트를 맨 앞에 둔다. 그래야 개수 제한에 걸려도 훅이 매니페스트 문제를 알 수 있다.
    - `--json`은 아래 모양의 한 줄이다. `path`는 저장소 루트 기준이고, 매니페스트는 `.harness/.deploy-manifest.json`, `src/` 목록은 `src/`로 적는다.
      ```json
      {"drift":{"total":2,"changed":1,"missing":1,"leftover":0,"examples":[{"kind":"changed","path":"CLAUDE.md","notRegular":false}]},"unchecked":{"total":1,"examples":[{"path":".harness/.deploy-manifest.json","reason":"..."}]}}
      ```
- **Completion Criteria**:
  - [x] `node --test scripts/check-root-drift.test.mjs`가 종료 코드 0으로 끝나고, T2.1의 모든 경우에 시험이 있다.
  - [x] 저장소의 `scripts/`와 `src/`를 임시 폴더에 복사해 가짜 `uv`(`scripts/harness-runtime-fixture.sh`의 `fx_fake_uv`)로 self-sync한 뒤 검사하면 출력이 차이 없음이고 종료 코드 0이다. 사본의 `CLAUDE.md`를 고치면 1, 매니페스트만 지우면 2다.
  - [x] 검사 앞뒤로 `git status --porcelain --ignored` 출력이 같다(검사는 파일을 바꾸지 않는다).
  - [x] `(cd src && node --test .harness/scripts/deploy-manifest.test.js)`가 종료 코드 0으로 끝난다.
- **Done**: e34c37a874cd8a36e1ac90cb761aaa3d60210988
- **Commit**: `feat(script): 루트 사본이 src/와 다른지 검사한다`
  ```
  루트의 하네스 사본은 추적되지 않아, src/를 바꾼 뒤 맞추는 일을 잊어도
  드러나지 않았다. 내용과 실행 권한을 비교해 다른 파일, 없는 파일, 남은
  옛 파일을 알린다. 파일은 바꾸지 않는다.
  ```

### [x] Story 3: 세션을 시작할 때 루트 사본의 차이를 알린다
- **Type**: tdd
- **Goal**: 하네스 원본 저장소에서만 어긋남 검사를 실행해 결과를 사용자와 모델에게 알리고, 배포 대상의 동작은 그대로 둔다.
- **Tasks**:
  - [x] T3.1 — Check SessionStart systemMessage display in a real session
    - **실행 주체**: 메인 세션이 fixture를 준비하고, 사용자가 대화형 `claude`를 띄워 화면을 확인한다. 서브에이전트와 `claude -p`로는 확인할 수 없다. 이 확인이 끝난 뒤 T3.2부터 구현을 맡긴다.
    - 저장소 밖의 새 임시 폴더에 `.claude/settings.json`(SessionStart 훅 하나)과, 아래 두 값을 스펙 3.4의 JSON 객체 하나로 출력하는 훅을 둔다.
      - `systemMessage`: 화면 확인용 고유 문자열
      - `additionalContext`: 모델 확인용 다른 고유 문자열과, 첫 답변에서 알림을 사용자에게 전하라는 문장
    - 확인할 것: (a) 첫 입력 전에 화면에 `systemMessage`가 보이는가, (b) 모델이 `additionalContext`의 고유 문자열을 아는가, (c) 관계없는 첫 질문의 답변에서 알림을 전하는가. (b)는 (c) 다음에 묻는다.
    - (b)가 아니면 `systemMessage`를 뺀 객체로 새 세션에서 (b)와 (c)를 다시 확인한다.

      | 결과 | 구현할 방식 |
      |---|---|
      | (a) 예, (b) 예 | 두 필드를 함께 쓰고, 첫 답변에서 전하라는 문장은 넣지 않는다 |
      | (a) 아니오, (b) 예 | 두 필드를 함께 쓰고, `additionalContext`에 그 문장을 넣는다 |
      | 함께 쓰면 (b) 아니오 | `systemMessage`를 빼고, 토픽 복원 내용·알림·그 문장을 `additionalContext`로만 전한다 |

    - 고른 방식에서 알림이 전달되지 않거나 확인을 하지 못했으면 구현을 시작하지 않고 사용자에게 알린다.
    - 기록: 확인한 날짜, `claude --version`, (a)–(c) 결과, 고른 방식을 Story 보고서에 적는다. 날짜, 버전, 결과는 `session-start.js`의 출력 코드 옆 주석에도 한두 줄로 남긴다.
  - [x] T3.2 — Add failing hook tests with a stub drift checker
    - `src/.claude/scripts/hooks/session-start.test.js`: 임시 저장소에 `scripts/deploy-harness.sh`, 종료 코드와 출력을 정할 수 있는 `scripts/check-root-drift.mjs` stub, `src/.claude/`를 둔다.
    - 세 경로 가운데 하나씩 빠진 세 경우: stub을 부르지 않고 출력이 지금과 바이트 단위로 같다.
    - 코드 0: 토픽이 있으면 지금과 같은 평문이고, 없으면 출력이 없다.
    - 코드 1: 개수, 파일 예시, `bash scripts/deploy-harness.sh`, 루트에서 직접 고친 내용이 사라진다는 경고가 있다. 확인하지 못한 항목이 있으면 개수와 이유가, 일반 파일이 아닌 경로가 있으면 직접 확인하라는 안내가 있다.
    - 코드 2: 확인하지 못한 항목과 이유가 있다. 이유가 매니페스트일 때만 `bash scripts/deploy-harness.sh`가 있다.
    - 다른 종료 코드, 해석할 수 없는 출력, 5초 초과: 검사하지 못했다는 한 줄이 있다.
    - 알림이 있는 모든 경우: stdout 전체가 JSON 객체 하나이고 토픽 복원 네 줄이 `additionalContext`에 있으며, 종료 코드는 0이고 엔진 감지 호출이 지금과 같다. `systemMessage`와 첫 답변 문장의 유무는 T3.1에서 고른 방식과 같다.
    - 기존 시험은 고치지 않는다.
  - [x] T3.3 — Add the SessionStart output builder to hook-io
    - `src/.claude/scripts/hooks/lib/hook-io.js`에 T3.1에서 고른 객체를 만드는 함수를 두고 `hook-io.test.js`에 키 구조와 길이 제한 시험을 추가한다. 고르지 않은 방식의 코드와 전환 옵션은 넣지 않는다. 기존 `contextOutput`으로 충분하면 새 함수를 만들지 않는다.
  - [x] T3.4 — Run the drift check from session-start and report the result
    - `src/.claude/scripts/hooks/session-start.js`: 토픽 복원 줄을 배열에 모으고, 검사를 `--json`으로 실행한 뒤 출력 형식을 정한다. 알릴 것이 없으면 지금과 같은 평문을 낸다. 엔진 감지는 그 뒤에 그대로 한다.
    - 검사는 `process.execPath`, 프로젝트 루트의 `cwd`, 5초 제한, `SIGKILL`로 실행하고 stderr는 버린다. 오류는 훅 밖으로 던지지 않는다.
    - 길이 제한에 걸려도 알림이 잘리지 않게 `additionalContext`에서 알림을 토픽 복원 내용보다 앞에 둔다.
  - [x] T3.5 — Update the SessionStart row in the harness guide and AGENTS.md
    - `src/.harness/harness-guide.md`의 자동화 훅 표에서 SessionStart 행에, 하네스 원본 저장소에서는 루트 사본의 차이도 알린다고 적고 `version`을 36에서 37로 올린다.
    - `src/AGENTS.md`의 같은 행을 똑같이 고친다.
- **Completion Criteria**:
  - [x] Story 보고서에 T3.1의 날짜, Claude Code 버전, (a)–(c) 결과, 고른 방식이 있고 `session-start.js`의 주석과 구현이 이와 같다.
  - [x] `(cd src && node --test .claude/scripts/hooks/session-start.test.js .claude/scripts/hooks/lib/hook-io.test.js .claude/scripts/harness-audit.test.js)`가 종료 코드 0으로 끝난다.
  - [x] `session-start.test.js`의 기존 시험은 `git diff`에서 바뀌지 않았고 모두 통과한다(배포 대상의 동작 유지).
  - [x] `diff <(grep -F '| 세션 시작 | SessionStart |' src/.harness/harness-guide.md) <(grep -F '| 세션 시작 | SessionStart |' src/AGENTS.md)`가 출력 없이 종료 코드 0으로 끝나고, `grep -c '^version: 37$' src/.harness/harness-guide.md`가 1을 출력한다.
  - [x] `(cd src && node .harness/scripts/i18n-check.js)`가 종료 코드 0으로 끝난다.
- **Done**: 9a94c38dc6f8db34353cd0c099e9a523471f7380
- **Commit**: `feat(hook): 세션 시작 때 루트 사본이 src/와 다르면 알린다`
  ```
  루트 사본이 낡으면 옛 하네스로 작업하게 되므로, 하네스 원본 저장소에서
  다른 파일의 수와 예시, 맞추는 명령을 보여 준다. 배포 대상 프로젝트의
  동작과 출력은 바뀌지 않는다.
  ```

### [x] Story 4: worktree 시험에서 git maintenance를 끈다
- **Type**: infra
- **Goal**: 커밋 직후 저장소를 복사하는 시험이 백그라운드 maintenance 때문에 간헐적으로 실패하지 않게 한다.
- **Tasks**:
  - [x] T4.1 — Disable git maintenance in both worktree test helpers
    - `src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`와 `teardown.test.sh`의 `git_q`에 `-c maintenance.auto=false`를 넣고, 이유를 주석 한 줄로 적는다.
    - 2026-12-28 기준으로 두 파일의 `commit`은 모두 `git_q`를 거친다. `git_q`를 거치지 않는 호출은 `add`, `branch`, `config`, `status`, `rm`, `checkout`과 조회뿐이며 maintenance를 시작하지 않으므로 바꾸지 않는다.
    - `src/.harness/scripts/review-guard-fixture.js`에는 이미 같은 설정이 있으므로 바꾸지 않는다.
  - [x] T4.2 — Verify that no fixture commit bypasses the setting
- **Completion Criteria**:
  - [x] `grep -c 'maintenance.auto=false' <파일>`이 두 파일에서 각각 1 이상이다.
  - [x] `grep -nE 'git .*(commit|merge|rebase|fetch|pull) ' src/.claude/skills/wf-worktree-context/scripts/provision.test.sh src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh`의 결과에서, 주석과 설명 문자열을 뺀 모든 줄이 `git_q`를 쓴다.
  - [x] `bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`와 `bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh`가 각각 종료 코드 0으로 끝난다.
- **Done**: c4f9f5cf6c880c43d5e2e6ddacb695b3c4353fb8
- **Commit**: `test(skill): worktree 시험의 git maintenance를 끈다`
  ```
  커밋 뒤 백그라운드로 도는 maintenance가 .git/objects/maintenance.lock을
  만들었다 지우는 동안 저장소를 복사하면 시험이 간헐적으로 실패한다.
  ```

### [x] Story 5: 그룹별 시험 실행 스크립트를 추가한다
- **Type**: infra
- **Goal**: CI와 로컬이 같은 명령으로 그룹별 시험을 실행하고, 그룹에서 빠지거나 겹친 시험 파일을 찾아낸다.
- **Tasks**:
  - [x] T5.1 — Add scripts/run-tests.sh with the five test groups
    - 그룹의 시험 파일 목록은 한 함수에만 둔다. 실행과 `--check`가 같은 함수를 쓴다.

      | 그룹 | 시험 파일 | 함께 실행 |
      |---|---|---|
      | `harness` | `src/.harness/scripts/*.test.js` | |
      | `hooks` | `src/.claude/scripts/` 아래의 모든 깊이의 `*.test.js`, `src/.claude/scripts/status-line.test.sh`, `scripts/check-root-drift.test.mjs` | `i18n-check.js` |
      | `deploy` | `scripts/deploy-harness.test.sh`, `scripts/undeploy-harness.test.sh` | |
      | `runtime` | `scripts/harness-runtime-*.test.sh`, `scripts/deploy-harness-runtime.test.sh`, `scripts/verify-deploy-parity.sh` | |
      | `worktree` | `src/.claude/skills/wf-worktree-context/scripts/`의 `provision.test.sh`, `teardown.test.sh` | |

    - `src/` 아래의 Node 시험과 `i18n-check.js`는 `src/`를 작업 폴더로 실행한다.
    - 시험의 출력은 접두사나 들여쓰기 없이 그대로 내보낸다. 워크플로우가 `SKIP `으로 시작하는 줄을 찾기 때문이다.
    - 하나가 실패해도 나머지를 끝까지 실행한다. 끝에 실패한 시험의 이름을 출력하고 0이 아닌 코드로 끝난다.
    - 인자가 없거나 알 수 없는 그룹이면 사용법을 stderr에 출력하고 0이 아닌 코드로 끝난다. 어느 폴더에서 불러도 저장소 루트를 기준으로 동작한다.
  - [x] T5.2 — Add --check for missing and duplicated test files
    - `git ls-files`로 추적되는 `*.test.js`, `*.test.mjs`, `*.test.sh`, `verify-deploy-parity.sh`를 얻어 그룹마다 속한 횟수를 센다. 0번이면 빠진 파일, 2번 이상이면 겹친 파일로 이름을 출력하고 실패한다.
    - `git ls-files`가 실패하거나 결과가 비어 있으면 실패한다.
  - [x] T5.3 — Verify failure handling and --check in a temporary clone
    - 새 시험 파일은 만들지 않는다. 임시 clone에서 아래 완료 기준의 실패 경우를 만들어 확인하고 Story 보고서에 명령과 결과를 적는다.
- **Completion Criteria**:
  - [x] `/bin/bash -n scripts/run-tests.sh`와 `/bin/bash scripts/run-tests.sh --check`가 종료 코드 0으로 끝난다.
  - [x] `harness`, `hooks`, `deploy`, `runtime`, `worktree`를 각각 `/bin/bash scripts/run-tests.sh <group>`으로 실행하면 종료 코드 0으로 끝나고, 실행 뒤 `git status --porcelain`이 실행 전과 같다.
  - [x] 임시 clone에 어느 그룹에도 없는 `src/.claude/skills/x.test.sh`를 추가해 추적하면 `--check`가 그 이름을 출력하고 0이 아닌 코드로 끝난다.
  - [x] 임시 clone에서 `scripts/deploy-harness.test.sh`를 `runtime` 그룹에도 넣으면 `--check`가 그 이름을 출력하고 0이 아닌 코드로 끝난다.
  - [x] 임시 clone에서 `deploy` 그룹의 첫 시험이 바로 실패하게 바꾸면 두 번째 시험도 실행되고, 그룹은 0이 아닌 코드로 끝난다. `hooks` 그룹의 Node 시험을 실패하게 바꿔도 상태줄 시험, 어긋남 검사의 시험, `i18n-check.js`가 실행된다.
  - [x] `bash scripts/run-tests.sh`와 `bash scripts/run-tests.sh nope`가 사용법을 출력하고 0이 아닌 코드로 끝난다.
- **Done**: ea45b3f9c5e3f26891cff4bf1fb9f11e5a553584
- **Commit**: `feat(script): 시험을 그룹별로 실행하는 스크립트를 추가한다`
  ```
  시험마다 실행 방법과 작업 폴더가 달라 빠뜨리기 쉬웠다. 추적하는 시험
  파일이 정확히 한 그룹에 속하는지도 확인한다.
  ```

### [ ] Story 6: PR과 develop push에서 시험을 실행하는 워크플로우를 추가한다
- **Type**: infra
- **Goal**: GitHub이 PR과 `develop` push마다 모든 시험 그룹, 그룹 누락 검사, `CLAUDE.md` 비교를 macOS에서 실행한다.
- **Tasks**:
  - [ ] T6.1 — Add .github/workflows/ci.yml with triggers and permissions
    - 트리거: base를 제한하지 않은 `pull_request`와 `develop` push. 권한: `contents: read`.
    - 동시 실행: PR은 PR 번호로 묶어 앞선 실행을 취소한다. `develop` push는 실행마다 다른 묶음(`github.run_id`)을 쓴다. 같은 묶음을 쓰면 취소를 꺼도 대기 중인 실행이 새 실행으로 바뀐다.
    - 모든 job: `runs-on: macos-26`, `timeout-minutes: 20`, 셸은 `bash`(GitHub이 `pipefail`을 켠다).
    - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`을 `persist-credentials: false`로 쓴다.
  - [ ] T6.2 — Add the test matrix job for the five groups
    - `fail-fast: false`. 시험 전에 `bash`, Node, git 버전을 출력하고 `bash`가 3.2가 아니거나 Node의 주 버전이 24가 아니면 실패한다.
    - `runtime`만 `astral-sh/setup-uv@36300bab3f61b84e19f32b6bd26b7897f3c7e951 # v10.4.2`로 uv를 설치하고 uv 버전을 출력한다.
    - `bash scripts/run-tests.sh <group>`을 실행한다. `runtime`은 stdout과 stderr를 `$RUNNER_TEMP`의 로그에도 남기고, `^SKIP `에 맞는 줄이 있으면 그 줄을 출력하고 실패한다.
    - 시험이 실패해도 작업 트리를 확인한다. `git status --porcelain`에 출력이 있으면 그 내용을 보여 주고 실패한다.
  - [ ] T6.3 — Add the checks job for group coverage and CLAUDE.md
    - `bash scripts/run-tests.sh --check`와 `cmp CLAUDE.md src/CLAUDE.md`를 실행한다. 앞 단계가 실패해도 `cmp` 결과를 볼 수 있게 한다.
    - `cmp`가 실패하면 `bash scripts/deploy-harness.sh`를 실행하고 `CLAUDE.md`를 커밋하라고 영어로 안내한다.
  - [ ] T6.4 — Verify the workflow file and its shell steps locally
    - 버전 확인, `SKIP ` 검사, `cmp` 안내의 셸 코드를 `/bin/bash`에서 통과와 실패 입력으로 한 번씩 실행하고 결과를 Story 보고서에 적는다.
- **Completion Criteria**:
  - [ ] `ruby -ryaml -e 'YAML.load_file(".github/workflows/ci.yml")'`이 종료 코드 0으로 끝난다.
  - [ ] `grep -nE 'uses:' .github/workflows/ci.yml`에 `actions/checkout`과 `astral-sh/setup-uv`만 있고, 모두 T6.1과 T6.2의 40자 SHA와 버전 주석을 쓴다.
  - [ ] `grep -nE 'pull_request_target|secrets\.|macos-latest|continue-on-error|retry' .github/workflows/ci.yml`이 출력 없이 종료 코드 1로 끝난다.
  - [ ] 파일에 `permissions: contents: read`, 모든 checkout의 `persist-credentials: false`, 모든 job의 `timeout-minutes: 20`, `fail-fast: false`가 있고, matrix의 그룹이 `run-tests.sh`의 다섯 그룹과 같다.
  - [ ] `SKIP ` 검사에 `SKIP uv is not installed`가 든 로그를 주면 실패하고, `PASS (5) without uv -> SKIP is printed`만 든 로그를 주면 통과한다.
  - [ ] 버전 확인은 `bash` 3.2와 Node 24에서 통과하고, `bash` 5나 Node 22를 입력으로 주면 실패한다. `CLAUDE.md` 비교는 두 파일이 같으면 통과하고, 다르면 맞추는 방법을 출력하며 실패한다. `SKIP ` 검사를 포함한 세 가지의 명령과 결과가 Story 보고서에 있다.
  - [ ] `cmp CLAUDE.md src/CLAUDE.md`와 `bash scripts/run-tests.sh --check`가 종료 코드 0으로 끝난다.
- **Commit**: `ci(harness): PR과 develop push에서 전체 시험을 실행한다`
  ```
  시험을 사람이 직접 돌려야 해서 PR에서 결과를 볼 수 없었다. macOS에서
  그룹별로 동시에 실행하고, 그룹에서 빠진 시험과 CLAUDE.md 사본의 차이도
  확인한다.
  ```

## Post-PR Checks

브랜치를 push하고 PR을 연 뒤에만 확인할 수 있어 Story의 완료 기준에 넣지 않는다.

- [ ] 첫 PR 실행에서 다섯 그룹과 별도 검사 job이 모두 통과한다. 러너의 `bash`가 3.2이고 Node가 24인 것도 이때 확인한다.
- [ ] job마다 걸린 시간을 보고 20분 제한이 충분한지 확인한다(스펙 6).
- [ ] `runtime` job에서 uv가 설치되고 `SKIP `으로 시작하는 줄이 없다.
- [ ] 이슈 #201에 원인과 스펙 1.1의 측정 결과(기본 설정 1,125회 중 258회 실패, `maintenance.auto=false` 1,224회 중 0회, 셸 시험의 `cp -R` 684회 중 1회)를 남기고, PR 본문의 `Closes #201`로 닫는다.
- [ ] 병합 뒤 `develop` push 실행이 시작되고 통과한다.
- [ ] 병합 뒤 원본 저장소에서 self-sync를 한 번 실행한다. 그 전까지는 루트의 훅이 옛것이라 알림이 나오지 않는다(스펙 6).

## Risks

| 위험 | 대응 |
|---|---|
| `systemMessage`의 세션 시작 표시는 문서로 확인되지 않는다 | Story 3을 시작할 때 실제 세션에서 확인하고, 결과마다 정해 둔 방식으로 구현한다 |
| 러너가 로컬보다 느려 20분을 넘는다 | 첫 PR 실행에서 시간을 확인한다. 재시도나 시험 단축은 이 계획에 넣지 않는다 |
| 러너 이미지의 `bash`나 Node 버전이 다르다 | 시험 전에 버전을 확인해 원인을 바로 알 수 있게 실패한다 |
| 의심 경로 조건이 `read-files`와 검사 스크립트 두 곳에 있다 | 같은 입력으로 두 스크립트의 판정을 비교하는 시험을 둔다 |
