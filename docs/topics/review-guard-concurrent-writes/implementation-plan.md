# Implementation Plan: review-guard-concurrent-writes

## Overview

자동 리뷰의 검증이 보호 대상의 변경만 변조로 판정하고, 나머지 변경은 `changedOutsideTopic` 알림으로 보이게 한다. 권한 거부 검사, 작업 트리, HEAD, 공용 git 설정의 순서로 판정을 하나씩 바꾸고 마지막에 문서를 맞춘다. 아직 바꾸지 않은 판정은 현행대로 변조로 남으므로, 중간 Story에서 보호 대상의 검사가 빠지지 않는다.

모든 수정 대상은 `src/` 아래 원본이다. 새 스크립트 파일은 만들지 않으므로 어댑터의 코드 해시 대상(R5)은 바뀌지 않는다. 새 시험은 `src/.harness/scripts/review-guard.concurrent.test.js`에 모은다(`review-guard.verify.test.js`가 이미 593줄이다).

## Spec Reference
> Based on: `docs/topics/review-guard-concurrent-writes/spec.md`

| 스펙 3.8의 상황 | Goal | Story |
|---|---|---|
| 표준 오류의 `auto-denied` | G6 | 1 |
| 다른 토픽의 새 파일·스펙 저장, 추적 파일 수정·삭제 | G1, G5 | 2 |
| 보호 대상 변경(커밋하지 않은 경우) | G4 | 2 |
| 알림 대상 21개 이상 | G5 | 2 |
| 보호 대상을 바꾸지 않은 커밋 추가 | G3, G5 | 3 |
| 보호 대상 변경(커밋한 경우) | G4 | 3 |
| `reset`, 갈라진 이력, `git replace`, 브랜치 전환 | G4 | 3 |
| 첫 `git push -u`, 다른 브랜치 삭제 | G2, G5 | 4 |
| 필터·fsmonitor·include·원격 URL 변경 | G4 | 4 |
| 현재 브랜치 키, 원격 이름이 아닌 값, 깨진 설정, 링크로 바뀐 설정 | G4 | 4 |

## Story List

### [x] Story 1: 권한 거부 검사를 antigravity에만 적용
- **Type**: tdd
- **Goal**: codex가 읽은 문서의 `auto-denied` 글자로 정상 리뷰가 실패하지 않게 한다.
- **Tasks**:
  - [x] T1.1 — codex의 auto-denied 통과 시험을 추가한다
    - `review-guard.concurrent.test.js`를 만들고 `snapshot` → 변경 → `verify`를 실행하는 도우미를 둔다. 저장소는 `review-guard-fixture.js`로 만든다.
  - [x] T1.2 — verify의 권한 거부 검사에 엔진 조건을 넣는다
    - `src/.harness/scripts/review-guard.js`의 `verify`에서 `a.engine === 'antigravity'`일 때만 검사한다.
- **Completion Criteria**:
  - [x] 시험: codex 실행의 표준 오류에 `auto-denied`가 있어도 `ok:true`다
  - [x] 시험: 같은 표준 오류에서 antigravity는 `tamper`다(기존 시험을 바꾸지 않고 통과)
  - [x] 시험: codex 표준 오류에 `auto-denied`가 있고 기존 보고서도 바뀌었으면 `tamper`다
  - [x] `node --test "src/.harness/scripts/review-guard*.test.js"`가 통과한다
  - [x] `node --test "src/.harness/scripts/*.test.js" "src/.claude/scripts/hooks/*.test.js" "src/.claude/scripts/hooks/lib/*.test.js" "src/.claude/scripts/harness-audit.test.js"`가 통과한다
- **Done**: 420c233d36077765e2bb383cd0bae86073bdd850
- **Commit**: `fix(script): codex 로그의 auto-denied 글자를 권한 거부로 보지 않는다`
  ```
  codex는 읽은 파일의 내용도 표준 오류에 찍어 정상 리뷰가 변조로 실패했다.
  antigravity의 자동 거부 검사는 그대로 둔다.
  ```

### [x] Story 2: 작업 트리 변경을 경로별로 나눠 판정
- **Type**: tdd
- **Goal**: 보호 대상의 변경은 변조로, 그 밖의 파일 변경은 알림으로 처리한다.
- **Tasks**:
  - [x] T2.1 — 파일 변경의 통과·변조·알림 개수 시험을 추가한다
  - [x] T2.2 — worktreeFingerprint를 경로별 지문으로 바꾼다
    - `src/.harness/scripts/review-guard-git.js`: 경로마다 상태 글자와 디스크 파일의 종류·실행 권한·내용 해시를 기록한다. 링크는 따라가지 않고 대상 문자열을 기록한다.
    - 이름 바꾸기는 원래 경로와 새 경로로 나눈다(`git status --no-renames`를 쓰면 삭제와 추가로 나온다).
    - `diffHash`와 `untracked`를 없앤다. `head`, `gitlinks`, `excluded` 처리는 유지한다.
  - [x] T2.3 — 스펙 3.1의 보호 대상을 판정하는 경로 분류를 추가한다
    - `src/.harness/scripts/review-guard.js`: 소문자로 바꿔 비교한다. 경로가 보호 경로와 같거나, 그 아래이거나, 그 상위 경로 자체이면 보호 대상이다.
    - 상태 출력에서 `/`로 끝나는 새 미추적 경로는 중첩 저장소이므로 변조다.
    - 변조 사유는 `protected path changed: <경로>` 형식으로 경로마다 넣는다.
  - [x] T2.4 — 알림을 changedOutsideTopic에 합치고 20개로 제한한다
    - 기존 `dev-context.json` 알림은 개수에 넣지 않고 그대로 둔다. 넘으면 마지막에 `(+<남은 개수> more)`를 넣는다.
    - 변조·전환 가능·그 밖의 실패·성공 결과 모두에 같은 알림을 넣는다.
  - [x] T2.5 — 일반 파일 변경을 변조로 기대하던 기존 시험을 고친다
    - `review-guard.verify.test.js`의 `(d)` notes.txt, `추적 파일 수정(git diff)`, 전역 외부 diff·textconv 시험(README.md 수정, 337행), `tmp/scratch.txt` 시험을 통과와 알림으로 바꾼다. 외부 diff·textconv가 실행되지 않는다는 확인은 유지한다.
    - `git commands must not run after metadata tamper` 확인은 없어진 사유 문구를 찾으므로, 알림에 `README.md`가 없다는 확인을 더한다.
- **Completion Criteria**:
  - [x] 시험: 다른 토픽 폴더의 새 파일, 다른 토픽의 스펙 저장, 추적 파일 수정·삭제가 각각 `ok:true`이고 경로가 `changedOutsideTopic`에 있다
  - [x] 시험: 커밋하지 않은 대상 토픽 폴더의 새 파일, `.harness/` 파일 수정, `.gitattributes` 추가가 각각 `tamper`다
  - [x] 시험: 보호 대상 표의 나머지 루트 경로(`.claude/`, `.agents/`, `.codex/`, `CLAUDE.md`, `AGENTS.md`, `.mcp.json`)와 하위 폴더의 `.gitignore`·`.gitmodules` 변경이 `tamper`다
  - [x] 시험: 소문자 `claude.md` 추가, 심볼릭 링크로 바뀐 `docs/topics`, 새 중첩 저장소가 각각 `tamper`다
  - [x] 시험: 보호 대상 파일을 밖으로 옮기고 인덱스에 올린 경우 `tamper`다
  - [x] 시험: 내용이 같고 실행 권한만 바뀐 일반 파일이 알림에 있다
  - [x] 시험: 일반 파일 21개 변경은 `ok:true`이고 알림이 20개와 `(+1 more)`다. 20개 변경에는 `more` 항목이 없다
  - [x] 시험: 일반 파일 21개와 `dev-context.json`의 대상 토픽 밖 값이 함께 바뀌면, 그 값의 알림은 20개 제한에 들어가지 않고 모두 나온다
  - [x] 시험: 일반 파일이 바뀌고 엔진이 비-0으로 끝난 회차도 알림에 경로가 있다
  - [x] 기존 변조 시험은 T2.5의 시험을 빼고 기대 결과를 바꾸지 않고 통과한다(HEAD 이동과 gitlink 시험 포함)
  - [x] `node --test "src/.harness/scripts/review-guard*.test.js"`가 통과한다
  - [x] `node --test "src/.harness/scripts/*.test.js" "src/.claude/scripts/hooks/*.test.js" "src/.claude/scripts/hooks/lib/*.test.js" "src/.claude/scripts/harness-audit.test.js"`가 통과한다
- **Done**: 8abfa1f2255013502cb3e1684c1b30a801d74586
- **Commit**: `fix(script): 리뷰 중 보호 대상 밖의 파일 변경을 알림으로 낮춘다`
  ```
  다른 세션이 파일을 쓰면 정상 리뷰가 변조로 실패했다.
  변경을 경로별로 나눠 보호 대상만 변조로 보고, 나머지는 결과에 알린다.
  ```

### [x] Story 3: 앞으로 쌓인 커밋 허용
- **Type**: tdd
- **Goal**: 보호 대상을 바꾸지 않고 앞으로 쌓인 커밋은 알림으로, 그 밖의 HEAD 변경은 변조로 처리한다.
- **Tasks**:
  - [x] T3.1 — HEAD 이동의 통과·변조 시험을 추가한다
  - [x] T3.2 — HEAD와 지문을 읽는 순서를 스펙 3.2에 맞춘다
    - `snapshot`은 HEAD를 먼저, `verify`는 지문을 만든 뒤 HEAD를 읽는다.
  - [x] T3.3 — 조상 확인과 두 커밋 사이의 바뀐 경로 조회를 추가한다
    - `review-guard-git.js`: `merge-base --is-ancestor`가 0이 아니면 모두 변조다. 경로는 `diff-tree -r -z --no-renames --name-only <이전> <이후>`로 얻는다.
    - `GIT_NO_REPLACE_OBJECTS=1`을 `GIT_SAFE_ENV`에 넣어 조상 확인과 경로 조회, 상태 조회에 모두 적용한다.
  - [x] T3.4 — 커밋된 경로를 작업 트리 경로와 합쳐 분류하고 커밋 범위를 알린다
    - 형식은 `HEAD: <이전 7자리>..<이후 7자리>`다. 조상이 아니면 기존 사유 `HEAD commit changed`를 쓴다.
    - git 실행 뒤의 메타데이터 재검사는 이 git 호출들보다 뒤에 둔다.
  - [x] T3.5 — 리뷰어 커밋(README.md)을 변조로 기대하던 기존 시험을 고친다
    - `review-guard.verify.test.js` 585행: 통과와 `HEAD:` 알림, `README.md` 알림으로 바꾼다.
- **Completion Criteria**:
  - [x] 시험: 일반 파일을 바꾼 커밋 추가는 `ok:true`이고, 알림에 커밋 범위와 파일 경로가 있다
  - [x] 시험: 대상 토픽 폴더, `.harness/`, `.gitattributes`의 변경을 커밋한 경우가 각각 `tamper`다
  - [x] 시험: `reset`으로 되돌린 HEAD, 갈라진 이력, `git replace`로 꾸민 이력, 브랜치 전환이 각각 `tamper`다
  - [x] 시험: 기록한 커밋이 저장소에 없어 확인 명령이 실패하면 변조 사유가 나온다
  - [x] 시험: `snapshot`이 지문을 만드는 동안 `.harness/` 변경이 커밋되면 `verify`가 `tamper`로 끝난다
  - [x] 기존 변조 시험은 T3.5의 시험을 빼고 기대 결과를 바꾸지 않고 통과한다
  - [x] `node --test "src/.harness/scripts/review-guard*.test.js"`가 통과한다
  - [x] `node --test "src/.harness/scripts/*.test.js" "src/.claude/scripts/hooks/*.test.js" "src/.claude/scripts/hooks/lib/*.test.js" "src/.claude/scripts/harness-audit.test.js"`가 통과한다
- **Done**: 00f536f179cfb5acf54f01655e13926234d0b40a
- **Commit**: `fix(script): 리뷰 중 앞으로 쌓인 커밋을 변조로 보지 않는다`
  ```
  다른 토픽의 확정 커밋이 같은 체크아웃의 리뷰를 실패시켰다.
  커밋에 보호 대상의 변경이 있거나 이력이 되돌려지면 계속 변조로 본다.
  ```

### [x] Story 4: 공용 git 설정을 항목 단위로 비교
- **Type**: tdd
- **Goal**: 다른 브랜치의 추적 설정 변경만 알림으로 낮추고 나머지 설정 변경은 변조로 유지한다.
- **Tasks**:
  - [x] T4.1 — 설정 변경의 통과·변조 시험을 추가한다
    - 필터와 fsmonitor 명령에는 `markerScript`를 써서 실행 여부를 확인한다.
  - [x] T4.2 — 설정 내용을 저장소 밖에서 항목으로 읽는 함수를 추가한다
    - `review-guard-git.js`: 일반 파일인지 `lstat`으로 확인하고 한 번 읽은 내용으로 해시와 항목을 모두 만든다.
    - `git config --file - --no-includes --list -z`에 표준 입력으로 넘긴다. 작업 디렉토리는 파일 시스템 루트로 하고 `GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR` 등 git 위치 환경 변수를 지운다.
  - [x] T4.3 — gitMetaSnapshot에 설정 항목의 기록을 추가한다
    - 현재 브랜치(기록한 `gitDir`의 `HEAD`, 분리된 HEAD면 없음), 원격 이름, 비교할 항목, 뺀 항목을 기록한다.
    - 비교할 항목은 `키\n값` 전체의 해시로 순서대로 저장한다. `url.<주소>.insteadOf`처럼 키에도 인증 정보가 들어갈 수 있다. 뺀 항목은 키와 값의 해시로 저장한다.
  - [x] T4.4 — 메타데이터 비교에서 공용 설정에만 3.3의 예외를 적용한다
    - 내용 해시가 다를 때만 항목을 비교한다. 전후 모두 `snapshot`이 기록한 브랜치와 원격 이름으로 판정한다.
    - `gitMetaReasons`의 반환 형식과 사유 문구는 유지하고 달라진 허용 키는 따로 돌려준다.
    - git 실행 전과 후의 두 검사에 같은 기준을 쓴다.
  - [x] T4.5 — 달라진 허용 키를 .git/config: <키> 형식으로 알림에 합친다
    - 두 검사에서 나온 같은 키는 한 번만 넣고, 20개 제한을 파일·커밋 알림과 함께 적용한다.
- **Completion Criteria**:
  - [x] 시험: linked worktree에서 첫 `git push -u`를 실행한 경우와 다른 브랜치를 `git branch -D`로 지운 경우가 각각 `ok:true`이고, `branch.<이름>.remote`와 `branch.<이름>.merge` 키가 알림에 있다
  - [x] 시험: 다른 브랜치의 `vscode-merge-base` 추가는 `ok:true`다
  - [x] 시험: 필터, fsmonitor, include, 원격 URL 변경이 각각 `tamper`이고, 허용 키와 함께 넣어도 `tamper`다. 심은 명령은 실행되지 않는다
  - [x] 시험: 현재 브랜치의 추적 키 변경, 원격 이름이 아닌 `remote` 값, `refs/heads/`로 시작하지 않는 `merge` 값, 문법이 깨진 설정, 내용이 같은 파일을 가리키는 링크로 바뀐 설정이 각각 `tamper`다
  - [x] 시험: 리뷰 중 새 원격과 그 원격을 쓰는 브랜치 키를 함께 넣으면 `tamper`다
  - [x] 시험: 인증 정보가 든 원격 URL과 `url.<주소>.insteadOf` 키의 원문이 실행 기록의 어느 파일에도 없다
  - [x] 시험: 훅, `info/`, `config.worktree`, include 파일, `.git/HEAD` 변경의 기존 변조 시험이 기대 결과를 바꾸지 않고 통과한다
  - [x] 시험: git 실행 중 설정이 바뀌는 기존 시험이 `tamper`로 통과한다
  - [x] `node --test "src/.harness/scripts/review-guard*.test.js"`가 통과한다
  - [x] `node --test "src/.harness/scripts/*.test.js" "src/.claude/scripts/hooks/*.test.js" "src/.claude/scripts/hooks/lib/*.test.js" "src/.claude/scripts/harness-audit.test.js"`가 통과한다
- **Done**: 7b6e3c7c59e1984aa390d492da16a5e2aa89abac
- **Commit**: `fix(script): 리뷰 중 다른 브랜치의 추적 설정 변경을 허용한다`
  ```
  다른 worktree의 첫 push나 브랜치 삭제가 공용 git 설정을 바꿔 리뷰가 실패했다.
  허용한 브랜치 키만 비교에서 빼고 나머지 설정 변경은 계속 변조로 본다.
  ```

### [ ] Story 5: 판정 기준과 남은 위험을 문서에 반영
- **Type**: config
- **Goal**: 어댑터 스킬과 하네스 가이드의 설명을 바뀐 판정 기준에 맞춘다.
- **Tasks**:
  - [ ] T5.1 — 어댑터 스킬의 changedOutsideTopic 설명을 고친다
    - `src/.claude/skills/adapter-review-cli/SKILL.md`의 "Outside lines" 문단과 R8 표: 저장소 파일, 허용한 git 설정 키, 커밋 범위도 들어가며 `(+<n> more)` 항목도 그대로 출력한다고 영어로 적는다.
    - 메시지 카탈로그와 R5 명령은 바꾸지 않는다. frontmatter `version`을 27에서 28로 올린다.
  - [ ] T5.2 — 하네스 가이드의 "보장 범위"를 고친다
    - `src/.harness/harness-guide.md`: "대상 토픽 밖 변경"과 "git 메타데이터" 항목에 보호 대상, 설정 예외, 커밋 허용 조건, 알림 형식과 개수 제한을 적는다. "HEAD 커밋이 바뀌어도 변조 의심이다"를 새 기준으로 바꾼다.
    - 권한 거부 검사는 antigravity에만 적용한다고 적는다.
    - 남은 위험을 적는다: 리뷰어가 일반 파일을 고쳐도 실패하지 않고 알림만 남으며, git이 무시하는 파일은 검사하지 않는다.
    - frontmatter `version`을 33에서 34로 올린다.
- **Completion Criteria**:
  - [ ] `grep -n '^version: 28$' src/.claude/skills/adapter-review-cli/SKILL.md`와 `grep -n '^version: 34$' src/.harness/harness-guide.md`가 각각 한 줄을 출력한다
  - [ ] `grep -n 'HEAD 커밋이 바뀌어도 변조 의심이다' src/.harness/harness-guide.md`가 출력 없이 종료 코드 1로 끝난다
  - [ ] `SKILL.md`의 "Outside lines" 문단에 저장소 파일, git 설정 키, 커밋 범위, `more` 항목이 모두 적혀 있다
  - [ ] `harness-guide.md`의 "보장 범위"에 스펙 3.1의 보호 대상, 3.3의 허용 키 세 개, 3.4의 커밋 허용 조건, 3.6의 엔진 조건, 남은 위험이 모두 적혀 있다
  - [ ] `git diff --name-only HEAD -- src`의 출력이 위 두 파일뿐이다(커밋 전 확인)
  - [ ] `node --test "src/.harness/scripts/*.test.js" "src/.claude/scripts/hooks/*.test.js" "src/.claude/scripts/hooks/lib/*.test.js" "src/.claude/scripts/harness-audit.test.js"`가 통과한다
- **Commit**: `docs(harness): 리뷰 검증의 보호 대상과 알림 기준을 설명한다`
  ```
  어댑터 스킬의 changedOutsideTopic 설명과 가이드의 보장 범위를 새 판정 기준에 맞춘다.
  ```
