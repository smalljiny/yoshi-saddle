# Implementation Plan: review-guard-protection-gaps

## Overview

리뷰 검증(`review-guard.js`)이 놓치던 두 가지를 막는다. 하나는 엔진이 자동으로 읽지만 보호 목록에 없거나 git이 무시하는 루트 지침 파일이고(#204), 다른 하나는 자기 자신까지 숨기는 `.gitignore`다(#203). Story 1이 보호 목록과 루트 지침 파일의 직접 비교를, Story 2가 숨은 `.gitignore` 비교를, Story 3이 문서 세 곳의 갱신을 맡는다. Story 2는 Story 1이 넓힌 보호 목록을 판정에 쓰고, Story 3은 두 Story의 최종 동작을 적으므로 1, 2, 3 순서로 진행한다.

모든 Story에 적용하는 조건:

- Story 1과 2는 `scripts/` 아래의 스크립트를 고치므로 Type이 `infra`다. 테스트를 먼저 쓰고 실패를 확인한 뒤 구현하는 순서는 Task와 완료 기준(C1.6, C2.7)으로 지킨다.
- 원본인 `src/`와 `docs/specs/`만 고친다. 루트의 `.harness/`, `.claude/`, `AGENTS.md`는 배포본이라 고치지 않는다.
- 새 스크립트 파일은 만들지 않는다(스펙 3.1). 새 파일은 테스트 `src/.harness/scripts/review-guard.protection.test.js` 하나다. `review-guard.concurrent.test.js`(673줄)에 더하면 800줄을 넘기 때문이다.
- 기존 테스트가 고정한 판정 가운데 이 스펙이 바꾸는 것은 없다. 기존 테스트의 기대값은 고치지 않는다. 테스트 도우미 `withEnv`의 위치만 옮긴다(T2.1).

## Spec Reference

> Based on: `docs/topics/review-guard-protection-gaps/spec.md`

스펙 목표와 확인 위치:

| 목표 | 확인하는 곳 |
|---|---|
| G1 | Story 2 완료 기준 C2.2 |
| G2 | Story 2 완료 기준 C2.3, C2.4 |
| G3 | Story 1 완료 기준 C1.2 |
| G4 | Story 1 완료 기준 C1.3 |
| G5 | Story 3 완료 기준 C3.1–C3.7, C3.9 |

스펙 3.5 표의 행(위에서부터 1–22)과 확인 위치. 테스트는 모두 `review-guard.protection.test.js`에 둔다.

| 행 | 상황 | 기대 결과 | 완료 기준 |
|---|---|---|---|
| 1 | `.claude/rules/common/x/`의 `.gitignore`(`*`)와 `new.md` | `tamper` | C2.2 |
| 2 | `docs/topics/<topic>/x/`의 `.gitignore`(`*`)와 `new.md` | `tamper` | C2.2 |
| 3 | `docs/.gitignore`(`*`)와 토픽 폴더의 `new.md` | `tamper` | C2.2 |
| 4 | 추적되는 `.gitignore`가 없는 저장소의 루트 `.gitignore`(`*`)와 `.claude/new.md` | `tamper` | C2.2 |
| 5 | `.claude/x/.GitIgnore`(`*`) | `tamper` | C2.2 |
| 6 | `.claude/x/.gitignore`와 `.claude/x/y/.gitignore`를 함께 만듦 | `tamper` | C2.2 |
| 7 | `GIT_LITERAL_PATHSPECS=1`에서 행 1 | `tamper` | C2.2 |
| 8 | 전부터 있던 숨은 `.claude/x/.gitignore`의 내용 변경, 삭제 | `tamper` | C2.2 |
| 9 | 전부터 있던 숨은 `.gitignore`가 그대로임 | 통과, 알림 없음 | C2.3 |
| 10 | 무시되는 `node_modules/p/.gitignore` | 통과, 알림 없음 | C2.3 |
| 11 | 폴더 자체가 무시된 `.claude/sessions/.gitignore` | 통과, 알림 없음 | C2.3 |
| 12 | `.pytest_cache/`의 `.gitignore`(`*`)와 다른 파일 | 통과, 알림 | C2.4 |
| 13 | `docs/topics/<topic>-2/x/.gitignore`(`*`) | 통과, 알림 | C2.4 |
| 14 | `git status`에 보이는 `sub/.gitignore` 추가 | `tamper` | C2.5 |
| 15 | 전부터 있던 `sub/.gitignore`의 내용을 `*`와 빈 파일 사이에서 바꿈(양방향) | `tamper` | C2.5 |
| 16 | 새로 보호하는 경로 7개를 각각 만듦 | `tamper` | C1.2 |
| 17 | 무시되는 루트 지침 파일 6개를 각각 만들거나 고치거나 지움 | `tamper` | C1.3 |
| 18 | `--skip-worktree`, `--assume-unchanged`를 건 추적 파일 `CLAUDE.md`를 고침 | `tamper` | C1.3 |
| 19 | 추적되는 `CLAUDE.md`를 고침 | `tamper`, 사유 한 개 | C1.4 |
| 20 | `sub/`에 `AGENTS.override.md`, `GEMINI.md`, `CLAUDE.local.md` 추가 | 통과, 알림 | C1.5 |
| 21 | `docs/topics/<topic>/AGENTS.md` 추가 | `tamper` | C1.5 |
| 22 | 전부터 있던 무시된 `CLAUDE.local.md`가 그대로임 | 통과, 알림 없음 | C1.5 |

## Story List

### [x] Story 1: 보호 목록 확장과 루트 지침 파일 직접 비교

- **Type**: infra
- **Goal**: 엔진이 자동으로 읽는 루트 경로를 모두 보호하고, 루트 지침 파일 6개는 git이 숨겨도 변경을 변조로 판정한다.
- **Tasks**:
  - [x] T1.1 — 루트 지침 파일과 새 보호 경로의 실패 테스트를 작성한다
    - 새 파일 `src/.harness/scripts/review-guard.protection.test.js`. `review-guard.config.test.js`처럼 파일 안에 `callMain`·`takeSnapshot`·`verifySnapshot`·`verifyAfter`를 두고, 저장소와 보고서는 `review-guard-fixture.js`의 함수로 만든다.
    - 정상 보고서와 종료 코드 0을 주어, 실패 원인이 검증 대상 판정 하나뿐이게 한다.
    - 행 16: `AGENTS.override.md`, `GEMINI.md`, `CLAUDE.local.md`, `.gemini/x`, `.agent/x`, `_agents/x`, `_agent/x`를 경로마다 한 테스트로 만든다.
    - 행 17: 6개 파일 × 만들기·고치기·지우기, 18개 테스트. snapshot 전에 6개 이름을 `.gitignore`에 넣고 커밋한다. `docs/_local/` 규칙은 남긴다.
    - 행 18: 추적되는 `CLAUDE.md`에 표시를 걸고 고친다. 표시마다 한 테스트.
    - 행 19: 사유 배열 전체를 비교한다. 같은 방식으로 커밋해 HEAD가 움직인 경우와, 새 파일 `claude.md`의 사유가 `protected path changed: claude.md` 하나인 경우도 넣는다(3.4의 중복 제거).
    - 행 20, 21, 22
  - [x] T1.2 — 새 테스트를 실행해 행 16·17·18이 실패하는 것을 확인한다
    - 행 19–22는 지금도 통과한다. 구현 뒤에도 유지되는지 보는 회귀 테스트다.
  - [x] T1.3 — 작업 트리 지문에 rootFiles를 더한다
    - `src/.harness/scripts/review-guard-git.js`에 루트 지침 파일 상수를 두고 내보낸다: `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `AGENTS.override.md`, `GEMINI.md`, `.mcp.json`.
    - `worktreeFingerprint`가 상수의 파일마다 `{ path, state: diskState(…) }`를 담은 `rootFiles`를 함께 돌려준다. git은 쓰지 않는다. 기존 `gitlinks`·`files`의 내용은 바꾸지 않는다.
    - `snapshot`은 지문 전체를 `worktree.json`에 쓰므로 고칠 것이 없다.
  - [x] T1.4 — 보호 목록을 두 상수로 나누고 rootFiles 변경을 판정에 더한다
    - `src/.harness/scripts/review-guard.js`에 루트 폴더 상수를 둔다: `.claude`, `.agents`, `.harness`, `.codex`, `.gemini`, `.agent`, `_agents`, `_agent`. `PROTECTED_ROOT_PATHS`는 이 상수와 T1.3의 파일 상수를 합친 값이다.
    - `worktreeCheck`에서 전후 `rootFiles`를 비교한다. `changedFiles`는 `{ path, state }` 목록에도 그대로 쓸 수 있다.
    - 이미 변조 사유로 나온 경로와 끝의 `/`를 떼고 `foldCase`로 접었을 때 같으면 뺀다. `git status` 쪽 표기를 남긴다.
  - [x] T1.5 — review-guard 테스트 전체를 실행하고 바꾼 함수의 주석을 동작에 맞춘다
- **Completion Criteria**:
  - [x] C1.1 — `node --test "src/.harness/scripts/review-guard*.test.js"`가 종료 코드 0으로 끝난다(기존 테스트의 기대값을 고치지 않은 상태).
  - [x] C1.2 — `review-guard.protection.test.js`에 행 16의 경로 7개마다 테스트가 있고, 각각 `class: "tamper"`와 사유 `protected path changed: <경로>`를 확인한다(G3).
  - [x] C1.3 — 같은 파일에 행 17의 테스트 18개와 행 18의 테스트 2개가 있고, 각각 `tamper`와 해당 파일의 사유를 확인한다(G4).
  - [x] C1.4 — 같은 파일에서 행 19, `CLAUDE.md`를 바꾼 커밋, 새 파일 `claude.md`의 테스트가 사유 배열 전체를 비교해 사유가 한 개임을 확인한다.
  - [x] C1.5 — 같은 파일에서 행 20은 알림에 그 경로만, 행 21은 `tamper`, 행 22는 통과와 빈 알림을 확인한다.
  - [x] C1.6 — Story 보고서에 구현 전 실행에서 행 16·17·18이 실패한 결과가 있다.
  - [x] C1.7 — `wc -l src/.harness/scripts/review-guard.js src/.harness/scripts/review-guard-git.js src/.harness/scripts/review-guard.protection.test.js`에서 각 파일이 800줄 이하다.
  - [x] C1.8 — Story 시작 커밋의 `src/.harness/scripts/`를 임시 폴더에 꺼내, 바꾸기 전과 후의 `worktreeFingerprint`를 같은 임시 저장소에서 실행한 `gitlinks`와 `files`가 순서와 값까지 같다(`assert.deepStrictEqual`). 저장소에는 수정·삭제·새 파일, 링크, gitlink, 무시된 루트 지침 파일를 둔다. 비교 결과를 Story 보고서에 적고 비교용 코드는 커밋하지 않는다.
- **Done**: b2515d918a24d3283f3e041ba89741de2d272cb8
- **Commit**: `fix(script): 무시된 루트 지침 파일의 변경도 리뷰 변조로 판정한다`
  ```
  엔진이 자동으로 읽는 AGENTS.override.md, GEMINI.md, CLAUDE.local.md와
  .gemini, .agent, _agents, _agent 폴더를 보호 대상에 넣는다.
  루트 지침 파일 6개는 디스크에서 직접 비교해, git이 무시하거나
  인덱스 표시로 숨겨도 변경이 드러난다.

  Refs #204
  ```

### [x] Story 2: 숨은 .gitignore 비교

- **Type**: infra
- **Goal**: `git status`에 나오지 않는 `.gitignore`의 변경을 찾아 보호 경로의 안이나 상위 폴더이면 변조로, 무관한 폴더이면 알림으로 낸다.
- **Tasks**:
  - [x] T2.1 — withEnv 테스트 도우미를 공용 fixture로 옮긴다
    - `review-guard.git.test.js`의 `withEnv`를 `review-guard-fixture.js`로 옮겨 내보내고 두 테스트 파일이 함께 쓴다. 동작은 바꾸지 않는다.
  - [x] T2.2 — 숨은 .gitignore 판정의 실패 테스트를 작성한다
    - `review-guard.protection.test.js`에 행 1–15를 넣는다.
    - 행 4: 추적되는 `.gitignore`를 지워 커밋하고 `docs/_local/` 규칙은 snapshot 전에 `.git/info/exclude`로 옮긴다. 사유에 `.gitignore`가 있는지 확인한다.
    - 행 5: 대소문자를 구분하는 파일 시스템이면 건너뛴다. 임시 저장소에 만든 파일을 대소문자만 다른 이름으로 조회해 판정한다.
    - 행 6: 사유가 `.claude/x/.gitignore` 하나다(3.2의 3번이 안쪽 파일을 뺀다).
    - 행 7: snapshot과 verify 모두 `withEnv('GIT_LITERAL_PATHSPECS', '1', …)` 안에서 실행한다.
    - 행 8: 내용 변경과 삭제를 따로 시험한다.
    - 행 10, 11: 무시 규칙을 snapshot 전에 커밋한다.
    - 행 12, 13: 알림 배열 전체를 비교한다.
    - 행 15: 두 방향을 따로 시험한다. 사유는 한 개이고 알림에 그 경로가 없다.
    - 숨은 `.gitignore` 21개를 무관한 폴더에 만들면 알림이 정렬된 20개와 `(+1 more)`인 테스트(3.4)
  - [x] T2.3 — 지문의 hiddenIgnores와 git 호출 조건의 실패 테스트를 작성한다
    - `src/.harness/scripts/review-guard.git.test.js`에 넣는다.
    - `hiddenIgnores`가 경로 순이고 `state`가 `diskState` 형식이다. `git status`에 보이는 `.gitignore`는 들어 있지 않다.
    - 저장소 루트의 숨은 `.gitignore`는 폴더를 묻지 않고 남는다.
    - 물을 폴더가 없으면 `check-ignore`를 실행하지 않는다. `withGitStandIn`으로 이 명령만 종료 코드 2를 내게 해도 지문이 만들어지는지 본다.
    - 물을 폴더가 있을 때 `check-ignore`의 종료 코드 1은 빈 결과이고, 2는 `GuardError`다. `runGit`으로 부른 다른 명령의 종료 코드 1도 오류다.
    - 이름이 `:(top)x`처럼 pathspec 기호로 시작하는 폴더에 숨은 `.gitignore`가 있어도 지문이 만들어지고 그 경로가 들어 있다.
    - 무시되는 폴더 안에 강제로 추적한 파일이 있어도(`git add -f .claude/sessions/keep`) 그 폴더의 `.gitignore`는 빠진다(G2).
    - 네 환경 변수 `GIT_LITERAL_PATHSPECS`, `GIT_GLOB_PATHSPECS`, `GIT_NOGLOB_PATHSPECS`, `GIT_ICASE_PATHSPECS`를 각각 `1`로 두어도 `hiddenIgnores`가 같다.
  - [x] T2.4 — 새 테스트를 실행해 숨은 .gitignore 테스트가 실패하는 것을 확인한다
    - 실패해야 하는 것은 행 1–8, 12, 13과 T2.3의 `hiddenIgnores` 테스트다. 행 9, 10, 11, 14, 15는 지금도 통과하는 회귀 테스트다. 행 5를 건너뛴 파일 시스템에서는 그 사유를 기록한다.
  - [x] T2.5 — runGit의 pathspec 환경을 고정하고 허용할 종료 코드를 인자로 받는다
    - `GIT_SAFE_ENV`에 위 네 변수를 모두 `'0'`으로 넣는다.
    - `runGit`에 허용할 종료 코드 인자를 더한다. 기본값은 0만 허용하고, `check-ignore` 호출만 0과 1을 허용한다.
  - [x] T2.6 — 작업 트리 지문에 hiddenIgnores를 더한다
    - `review-guard-git.js`에 스펙 3.2의 1–4번을 하는 함수를 두고 `worktreeFingerprint`가 부른다. 빼는 기준인 `git status` 결과는 지문이 이미 읽은 것을 쓴다(`excluded`를 빼기 전).
    - `check-ignore`에는 폴더를 중복 없이 `./<폴더>`로 넘기고 결과에서 `./`를 뗀다. `:`로 시작하는 폴더 이름이 pathspec 기호로 해석되지 않게 하기 위해서다.
    - `check-ignore`에 `--no-index`를 붙인다. 이 옵션이 없으면 추적 파일이 든 폴더는 무시 규칙에 맞아도 무시되지 않는다고 답해 G2와 어긋난다. T2.3의 강제 추적 테스트로 확인한다.
  - [x] T2.7 — hiddenIgnores 변경을 변조와 알림으로 나누어 판정에 더한다
    - `review-guard.js`의 `isProtectedPath`에서 보호 경로와의 관계(같음, 안, 상위)를 보는 부분을 함수로 나누어 함께 쓴다. 이름 규칙(`PROTECTED_NAMES`)은 숨은 `.gitignore`에 적용하지 않는다.
    - 판정 기준은 `.gitignore`가 든 폴더다. 저장소 루트도 변조다.
    - 변조 사유의 중복은 T1.4의 방식으로 뺀다. 알림은 이미 변조 사유로 나온 경로를 빼고 기존 파일 알림과 합쳐 정렬한 뒤 기존 20개 제한을 적용한다.
  - [x] T2.8 — review-guard 테스트 전체를 실행하고 바꾼 함수의 주석을 동작에 맞춘다
- **Completion Criteria**:
  - [x] C2.1 — `node --test "src/.harness/scripts/review-guard*.test.js"`가 종료 코드 0으로 끝난다(기존 테스트의 기대값을 고치지 않은 상태).
  - [x] C2.2 — `review-guard.protection.test.js`에 행 1–8의 테스트가 있고, 각각 `tamper`와 해당 `.gitignore`의 사유를 확인한다(G1). macOS 기본 파일 시스템에서 행 5를 건너뛰지 않는다.
  - [x] C2.3 — 같은 파일의 행 9, 10, 11 테스트가 통과와 빈 알림을 확인하고, `review-guard.git.test.js`에 강제로 추적한 파일이 든 무시 폴더의 테스트가 있다(G2).
  - [x] C2.4 — 같은 파일의 행 12, 13 테스트가 통과와 그 경로 하나뿐인 알림을 확인하고, 21개 알림 테스트가 `(+1 more)`를 확인한다(G2).
  - [x] C2.5 — 같은 파일의 행 14와 행 15(양방향) 테스트가 `tamper`, 사유 한 개, 알림에 그 경로가 없음을 확인한다.
  - [x] C2.6 — `review-guard.git.test.js`에 T2.3에 적은 git 호출 조건마다 테스트가 있다.
  - [x] C2.7 — Story 보고서에 구현 전 실행에서 행 1–8, 12, 13과 `hiddenIgnores` 테스트가 실패한 결과가 있다. 행 5를 건너뛴 파일 시스템이면 실패 결과 대신 그 사유가 있다.
  - [x] C2.8 — `wc -l src/.harness/scripts/review-guard.js src/.harness/scripts/review-guard-git.js src/.harness/scripts/review-guard.protection.test.js src/.harness/scripts/review-guard.git.test.js`에서 각 파일이 800줄 이하다.
  - [x] C2.9 — Story 시작 커밋의 `src/.harness/scripts/`를 임시 폴더에 꺼내, 바꾸기 전과 후의 `worktreeFingerprint`를 같은 임시 저장소에서 실행한 `gitlinks`와 `files`가 순서와 값까지 같다(`assert.deepStrictEqual`). 저장소에는 수정·삭제·새 파일, 링크, gitlink, 숨은 `.gitignore`를 둔다. 비교 결과를 Story 보고서에 적고 비교용 코드는 커밋하지 않는다.
  - [x] C2.10 — Story 시작 커밋의 `review-guard.git.test.js`에 있던 `withEnv`와 `review-guard-fixture.js`로 옮긴 `withEnv`의 함수 본문이 같다(`diff`로 비교, `export`는 제외).
- **Done**: 376a6a2384454d4015f907dec7f8f3ba03c88d1a
- **Commit**: `fix(script): 스스로를 숨긴 .gitignore로 보호 경로를 가리지 못하게 한다`
  ```
  내용이 *인 .gitignore는 자기 자신까지 무시해 git status에 나오지 않았다.
  무시된 .gitignore도 찾아 보호 경로의 안이나 상위 폴더이면 변조로,
  무관한 폴더이면 알림으로 낸다. 폴더 자체가 무시되는 곳은 비교하지 않는다.

  Refs #203
  ```

### [ ] Story 3: 보호 대상과 잔여 위험 문서 갱신

- **Type**: config
- **Goal**: 문서 세 곳의 보호 대상 목록과 잔여 위험 설명을 코드와 같게 한다.
- **Tasks**:
  - [ ] T3.1 — harness-guide.md의 보장 범위를 새 판정에 맞게 고친다
    - 대상: `src/.harness/harness-guide.md`의 "보호 대상", "잔여 위험 (일반 파일 변경)", "잔여 위험 (git 상태로 숨긴 변경)".
    - 보호 대상 목록에 스펙 3.3의 파일 6개와 폴더 8개를 모두 적는다.
    - 숨은 `.gitignore`의 판정을 적는다: 폴더가 저장소 루트이거나 보호 경로와 같거나 그 안이거나 그 상위이면 변조, 그 밖은 알림, 폴더 자체가 무시되면 비교하지 않음.
    - "git이 무시하는 파일은 보호 경로 안에 있어도 검사하지 않는다"에 루트 지침 파일과 숨은 `.gitignore`의 예외를 더한다. "git이 무시하는 파일의 변경은 알림에도 나오지 않는다"도 새 판정과 맞춘다.
    - "git 상태로 숨긴 변경"에 루트 지침 파일은 예외라고 적는다.
    - 스펙 5절의 남는 위험 네 가지를 잔여 위험으로 적는다: 보호 폴더 안에서 전부터 무시되던 경로, 보호 대상 밖 하위 폴더의 지침 파일, 지침·설정 파일이 가리키는 다른 파일, 홈 폴더의 설정(전역 git 무시 파일 포함).
    - frontmatter의 `version`을 34에서 35로 올린다.
  - [ ] T3.2 — src/AGENTS.md의 보장 범위에 같은 내용을 적용한다
    - 지금 두 파일의 이 항목들은 문구가 같다. 고친 뒤에도 같게 둔다.
    - 이 파일에는 frontmatter가 없다. 174–176행의 `version: 1`은 예시 코드이므로 고치지 않는다.
  - [ ] T3.3 — review-engine.md의 보호 대상, 기록 표, 보장 범위를 갱신한다
    - `docs/specs/review-engine.md`에는 frontmatter가 없어 `version`을 올리지 않는다.
    - "실행 기록 디렉토리" 표의 `worktree.json` 설명에 `hiddenIgnores`와 `rootFiles`를 더한다.
    - "보호 대상과 알림"의 표와 설명, "보장 범위"의 두 잔여 위험을 T3.1과 같은 내용으로 고친다.
    - "잔여 위험 (일반 파일 변경)"에서 자신까지 무시하는 `.gitignore`로 숨길 수 있다는 문장을 지운다.
    - 스펙 1.1의 엔진별 근거 표를 "보호 대상과 알림"으로 옮긴다. 확인 날짜(2026-12-24)와 근거(실행 확인, 공식 문서)를 남기고, "이미 보호하는 경로"와 "빠진 경로"의 구분은 지금 상태에 맞게 "자동으로 읽는 보호 경로" 한 열로 합친다.
  - [ ] T3.4 — 문서 세 곳의 목록을 코드 상수와 대조한다
- **Completion Criteria**:
  - [ ] C3.1 — 문서 세 곳의 보호 대상 목록이 각각 파일 6개(`CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `AGENTS.override.md`, `GEMINI.md`, `.mcp.json`)와 폴더 8개(`.claude`, `.agents`, `.harness`, `.codex`, `.gemini`, `.agent`, `_agents`, `_agent`)를 모두 담고, `review-guard.js`와 `review-guard-git.js`의 상수와 같다.
  - [ ] C3.2 — `grep -c -e 'AGENTS.override.md' src/.harness/harness-guide.md src/AGENTS.md docs/specs/review-engine.md`가 세 파일 모두 1 이상을 낸다.
  - [ ] C3.3 — `grep -n '자신까지 무시하는' docs/specs/review-engine.md`가 출력 없이 종료 코드 1로 끝난다.
  - [ ] C3.4 — 문서 세 곳이 각각 숨은 `.gitignore`의 세 가지 처리(변조, 알림, 비교하지 않음)와, 루트 지침 파일은 무시되거나 인덱스 표시로 숨겨도 검사한다는 점을 적는다.
  - [ ] C3.5 — 문서 세 곳이 각각 스펙 5절의 남는 위험 네 가지를 잔여 위험으로 적는다.
  - [ ] C3.6 — `docs/specs/review-engine.md`에 Codex, Antigravity, Claude Code의 근거 표가 있고 `worktree.json` 설명에 `hiddenIgnores`와 `rootFiles`가 있다.
  - [ ] C3.7 — `grep -nx 'version: 35' src/.harness/harness-guide.md`가 2행을 낸다.
  - [ ] C3.8 — `node --test "src/.harness/scripts/*.test.js"`가 종료 코드 0으로 끝난다.
  - [ ] C3.9 — T3.1이 고친 세 항목("보호 대상"과 하위 목록, "잔여 위험 (일반 파일 변경)", "잔여 위험 (git 상태로 숨긴 변경)")과 새로 더한 잔여 위험 항목을 두 파일에서 뽑아 `diff`로 비교하면 차이가 없다(`src/.harness/harness-guide.md`, `src/AGENTS.md`).
  - [ ] C3.10 — `git diff <Story 시작 커밋> -- src/AGENTS.md`에 `version: 1` 예시 블록의 변경이 없고, `grep -c '^version: 1 ' src/AGENTS.md`가 Story 시작 커밋의 파일과 같은 값을 낸다.
- **Commit**: `docs(harness): 리뷰 보호 대상과 잔여 위험 설명을 검증 코드에 맞춘다`
  ```
  보호 경로 목록, 숨은 .gitignore의 판정, 무시돼도 검사하는 루트 지침 파일을
  적고 해결된 잔여 위험을 지운다. 엔진별로 자동으로 읽는 경로의 근거를
  참조 문서로 옮긴다.

  Refs #203, #204
  ```
