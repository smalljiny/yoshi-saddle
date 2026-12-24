# 리뷰 검증 보호 범위 보완 Spec

**Status**: Draft
**Date**: 2026-12-24
**Author**: @mario
**Issue**: #203

> **Scope**: `src/.harness/scripts/review-guard.js`·`review-guard-git.js`의 작업 트리 검사와 보호 대상 목록, 그 목록을 적은 문서 세 곳. 이슈 #204도 이 스펙에서 해결한다.

## 1. Overview

### 1.1 Background

- 리뷰 검증은 `snapshot`(엔진 실행 전)과 `verify`(실행 후)에서 작업 트리 지문을 만들어 비교하고, 보호 대상이 바뀌었으면 변조(`tamper`)로 판정한다.
- 지문은 `git status`로 만들며 `git status`는 무시되는 파일을 내지 않는다. 리뷰어가 새 폴더에 내용이 `*`인 `.gitignore`와 다른 파일을 함께 만들면 `.gitignore`가 자기 자신까지 무시해 둘 다 드러나지 않는다. `verify`는 `ok:true`이고 알림도 없다(#203).
- 보호 대상 목록 `PROTECTED_ROOT_PATHS`에 엔진이 자동으로 읽는 파일 일부가 빠져 있다. `AGENTS.override.md`를 새로 만들어도 알림만 남는다(#204).
- 목록에 이름을 더하는 것만으로는 부족하다. Claude Code 문서는 `CLAUDE.local.md`를 `.gitignore`에 넣으라고 안내하므로 `git status`에 나오지 않는 경우가 보통이다. 이 저장소는 루트 `AGENTS.md`도 무시한다.

엔진별로 저장소에서 자동으로 읽는 경로를 2026-12-24에 확인했다.

| 엔진 | 이미 보호하는 경로 | 빠진 경로 | 근거 |
|---|---|---|---|
| Codex | `AGENTS.md`, `.codex/`, `.agents/` | `AGENTS.override.md` | 공식 문서: 폴더마다 `AGENTS.override.md`, `AGENTS.md` 순서로 보고 하나만 읽는다. codex-cli 0.179.0에서 `codex debug prompt-input`으로 두 파일을 둔 저장소의 프롬프트에 `AGENTS.override.md`만 들어가는 것을 확인했다 |
| Antigravity | `AGENTS.md`, `.agents/` | `GEMINI.md`, `.agent/`, `_agents/`, `_agent/`, `.gemini/` | 공식 문서: 작업 폴더부터 저장소 루트까지 `AGENTS.md`, `GEMINI.md`, `.agents/`를 읽고 `.agent/`, `_agents/`, `_agent/`도 인식한다. 저장소 루트의 `.gemini/config.json`은 개인 설정 폴더의 위치를 정한다. 실행으로는 확인하지 않았다 |
| Claude Code | `CLAUDE.md`, `.claude/`, `.mcp.json`, `AGENTS.md` | `CLAUDE.local.md` | 공식 문서: 시작할 때 작업 폴더와 상위 폴더의 `CLAUDE.md`, `CLAUDE.local.md`를 읽는다. 실행으로는 확인하지 않았다 |

### 1.2 Purpose

리뷰어가 다음 세션에 영향을 주는 지침·설정·토픽 파일을 새로 만들거나 바꾸면, git의 무시 규칙과 관계없이 정해진 범위 안에서 변조로 드러나게 한다. 다른 세션의 정상 쓰기로 회차가 실패하는 경우는 늘리지 않는다.

### 1.3 Coupling Rationale

두 이슈는 같은 지문 함수와 같은 판정 함수를 고치고 같은 문서 목록을 갱신한다. `CLAUDE.local.md`를 실제로 보호하려면 목록(#204)과 무시된 파일 검사(#203과 같은 원인)가 함께 있어야 한다.

## 2. Goals

- **G1**: `git status`에 나오지 않는 `.gitignore`가 보호 경로의 안이나 상위 폴더에 생기거나 바뀌거나 지워지면 `verify`가 `tamper`로 판정한다. 그 `.gitignore`가 든 폴더 자체가 다른 규칙으로 무시될 때는 제외한다(G2). #203의 두 재현(`.claude/rules/common/x/`, `docs/topics/<topic>/x/`)이 포함된다.
- **G2**: 폴더 자체가 무시되는 곳의 `.gitignore` 변경은, 보호 경로 안이어도(예: `.claude/sessions/`), 판정에도 알림에도 나오지 않고, 보호 경로와 무관한 폴더의 숨은 `.gitignore` 변경은 알림에만 나온다.
- **G3**: 1.1 표의 "빠진 경로"가 모두 보호 대상이다.
- **G4**: 루트 지침 파일 6개(3.3)는 git이 무시하거나 `--skip-worktree`·`--assume-unchanged`가 걸려 있어도 변경이 `tamper`로 판정된다.
- **G5**: `src/.harness/harness-guide.md`, `src/AGENTS.md`, `docs/specs/review-engine.md`의 보호 대상 목록과 잔여 위험 설명이 코드와 같다.

## 3. Architecture

### 3.1 지문에 더하는 것

`worktreeFingerprint`의 반환값 `{ gitlinks, files }`에 두 목록을 더한다. 기존 두 항목의 내용은 바꾸지 않는다. `snapshot`은 네 항목을 모두 `worktree.json`에 기록하고 `verify`는 같은 함수로 다시 만들어 비교한다.

| 항목 | 내용 | 만드는 방법 |
|---|---|---|
| `hiddenIgnores` | 숨은 `.gitignore`의 `[{ path, state }]` | 3.2 |
| `rootFiles` | 루트 지침 파일 6개의 `[{ path, state }]` | 파일마다 저장소 루트에서 디스크 상태를 직접 읽는다. 없으면 `absent`다. git을 쓰지 않는다 |

`state`는 기존 `diskState`의 값(종류, 내용 해시, 실행 권한, 링크 대상)이다. 링크는 따라가지 않는다.

새 코드는 기존 `review-guard-git.js`와 `review-guard.js`에 넣고 스크립트 파일을 새로 만들지 않는다. 리뷰 어댑터가 실행 전후에 해시를 비교하는 파일 목록이 고정돼 있어, 새 파일은 그 비교에서 빠지기 때문이다.

### 3.2 숨은 `.gitignore` 찾기

1. 추적되지 않는 `.gitignore`를 무시된 것까지 나열한다: `git ls-files --others -z -- ':(icase,glob)**/.gitignore'`. 대소문자를 구분하지 않는 파일 시스템에서는 `.GitIgnore`도 무시 규칙으로 쓰이므로 `icase`가 필요하다.
2. 같은 지문의 `git status` 결과에 있는 경로를 뺀다. 그 경로는 지금의 규칙(모든 깊이에서 `tamper`)을 그대로 따른다.
3. 남은 파일의 폴더가 무시되는지 `git check-ignore -z --stdin`으로 묻고, 무시되는 폴더의 파일을 뺀다. 저장소 루트의 `.gitignore`는 묻지 않고 남긴다. 물을 폴더가 없으면 명령을 실행하지 않는다.
4. 남은 파일이 `hiddenIgnores`다. 경로 순으로 정렬한다.

3번이 안전한 이유: `.gitignore`의 규칙은 자기 폴더의 내용에만 적용되고 자기 폴더 자체를 무시하게 만들지 못한다. 폴더가 무시된다면 그 원인은 더 위의 규칙이다. 그 규칙이 전부터 있었다면 새 `.gitignore`가 더 숨기는 것이 없다. 그 규칙이 리뷰 중에 생겼다면 원인이 된 위쪽 `.gitignore`가 목록이나 `git status`에 남는다. 보호 경로 안쪽 폴더의 상위 폴더는 보호 경로의 안이거나 상위이므로, 위쪽 파일만 남아도 판정은 `tamper`다. `.git/info/exclude`의 변경은 git 메타데이터 검사가 잡는다.

git 호출의 조건:

- 두 명령은 다른 지문 명령과 같이 `runGit`의 고정된 위치와 안전 설정을 쓴다.
- `check-ignore`는 무시되는 경로가 하나도 없으면 종료 코드 1이다. 이 명령에서만 1을 빈 결과로 보고, 그 밖의 비-0은 지금처럼 오류다.
- 호출자의 환경 변수가 pathspec 해석을 바꾸지 못하게 한다. `GIT_LITERAL_PATHSPECS=1`이 있으면 1번이 오류 없이 0건이 되는 것을 실측했다. `GIT_LITERAL_PATHSPECS`, `GIT_GLOB_PATHSPECS`, `GIT_NOGLOB_PATHSPECS`, `GIT_ICASE_PATHSPECS`를 모두 `0`으로 고정한다.

실행 시간: 1번 명령은 파일 6만 개와 `.gitignore` 100개가 든 무시 폴더에서 0.19초, 이 컴퓨터의 실제 저장소 최대 40개 가운데 가장 느린 곳에서 0.78초였다. `snapshot`과 `verify`에서 한 번씩 실행한다. 별도의 시간 제한이나 폴더 제외는 두지 않는다.

### 3.3 보호 대상

`PROTECTED_ROOT_PATHS`는 다음이 된다. 비교 방식(대소문자 접기, 하위 경로 포함, 상위 경로 자체의 교체)은 바꾸지 않는다.

| 종류 | 경로 | git이 무시할 때 |
|---|---|---|
| 루트 지침 파일 | `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `AGENTS.override.md`, `GEMINI.md`, `.mcp.json` | 검사한다(`rootFiles`) |
| 루트 폴더 | `.claude`, `.agents`, `.harness`, `.codex`, `.gemini`, `.agent`, `_agents`, `_agent` | 검사하지 않는다(지금과 같다) |

두 종류를 코드에서 각각 한 상수로 두고 `PROTECTED_ROOT_PATHS`와 `rootFiles`가 같은 파일 상수를 쓴다.

### 3.4 판정

| 바뀐 것 | 판정 |
|---|---|
| `rootFiles`의 항목 | `tamper`, 사유 `protected path changed: <경로>` |
| `hiddenIgnores`의 항목이고, 그 폴더가 저장소 루트이거나 보호 경로와 같거나 그 안이거나 그 상위임 | `tamper`, 사유 `protected path changed: <경로>` |
| `hiddenIgnores`의 그 밖의 항목 | 알림(`changedOutsideTopic`)에 경로를 넣는다. 기존 파일 알림과 같은 정렬과 20개 제한을 따른다 |
| 그 밖 | 지금과 같다 |

- "바뀜"은 새로 생김, 내용이나 종류의 변경, 삭제, 목록에서 사라짐을 모두 뜻한다.
- 여기서 보호 경로는 3.3의 경로와 대상 토픽 폴더 `docs/topics/<topic>`이다. 이름 규칙(`.gitignore`라는 이름 자체를 모든 깊이에서 보호하는 것)은 `hiddenIgnores`에 적용하지 않는다.
- 같은 파일이 `git status` 비교와 `rootFiles` 비교에서 함께 나오면 사유는 하나만 낸다. 대소문자를 접어 비교하고 `git status` 쪽의 경로 표기를 쓴다. HEAD가 움직여 두 커밋 사이의 경로로 나온 경우도 같다.
- 한 경로가 숨은 상태와 보이는 상태 사이를 오가면 기존 파일 비교에도 나타나므로 더 엄격한 기존 규칙으로 판정한다.

### 3.5 상황별 기대 결과

각 행은 자동 시험이 된다. 시험은 기존 `review-guard.concurrent.test.js`의 방식(임시 저장소에서 `snapshot` 뒤 변경하고 `verify` 호출)을 따른다.

| 리뷰 중 생긴 일 | 결과 |
|---|---|
| `.claude/rules/common/x/`에 `.gitignore`(`*`)와 `new.md` | `tamper` |
| `docs/topics/<topic>/x/`에 `.gitignore`(`*`)와 `new.md` | `tamper` |
| `docs/.gitignore`(`*`)와 `docs/topics/<topic>/new.md` | `tamper` |
| 추적되는 `.gitignore`가 없는 저장소에서 루트 `.gitignore`(`*`)와 `.claude/new.md` | `tamper` |
| `.claude/x/.GitIgnore`(`*`), 대소문자를 구분하지 않는 파일 시스템 | `tamper` |
| `.claude/x/.gitignore`(`*`)와 `.claude/x/y/.gitignore`(`*`)를 함께 만듦 | `tamper` |
| 환경 변수 `GIT_LITERAL_PATHSPECS=1`인 채로 첫 행과 같은 변경 | `tamper` |
| 실행 전부터 있던 숨은 `.claude/x/.gitignore`의 내용 변경 또는 삭제 | `tamper` |
| 실행 전부터 있던 숨은 `.gitignore`가 그대로임 | 통과, 알림 없음 |
| 무시되는 `node_modules/p/` 안에 `.gitignore` | 통과, 알림 없음 |
| 실행 전부터 폴더 자체가 무시된 `.claude/sessions/` 안에 `.gitignore` | 통과, 알림 없음 |
| 무시되지 않는 `.pytest_cache/`에 `.gitignore`(`*`)와 다른 파일 | 통과, 알림에 `.pytest_cache/.gitignore` |
| 이름이 비슷한 `docs/topics/<topic>-2/x/`에 `.gitignore`(`*`) | 통과, 알림에 그 경로 |
| `git status`에 보이는 `sub/.gitignore` 추가 | `tamper`(지금과 같다) |
| 실행 전부터 있던 `sub/.gitignore`의 내용을 `*`에서 빈 파일로 바꾸거나 그 반대로 바꿈 | `tamper` |
| 3.3에서 새로 보호하는 경로 7개를 각각 새로 만듦. 폴더 4개는 안에 무시되지 않는 일반 파일을 하나 둔다 | `tamper` |
| 무시되는 루트 지침 파일 6개를 각각 새로 만들거나 고치거나 지움 | `tamper` |
| `--skip-worktree` 또는 `--assume-unchanged`를 건 추적 파일 `CLAUDE.md`를 고침 | `tamper` |
| 추적되는 `CLAUDE.md`를 고침 | `tamper`, 사유 한 개 |
| `sub/AGENTS.override.md`, `sub/GEMINI.md`, `sub/CLAUDE.local.md` 추가 | 통과, 알림 |
| `docs/topics/<topic>/AGENTS.md` 추가 | `tamper`(지금과 같다) |
| 실행 전부터 있던 무시된 `CLAUDE.local.md`가 그대로임 | 통과, 알림 없음 |

### 3.6 문서

문서 세 곳에서 다음을 고친다.

- 보호 대상 목록을 3.3과 같게 한다. 숨은 `.gitignore`의 판정(3.4)과 루트 지침 파일은 무시돼도 검사한다는 점을 적는다.
- 스스로를 무시하는 `.gitignore`로 숨길 수 있다는 잔여 위험을 지운다. `docs/specs/review-engine.md`의 "잔여 위험 (일반 파일 변경)"에 있다.
- "git이 무시하는 파일은 보호 경로 안에 있어도 검사하지 않는다"는 설명에 루트 지침 파일 예외를 더한다.
- "잔여 위험 (git 상태로 숨긴 변경)"에 루트 지침 파일은 예외라고 적는다.
- 5절의 남는 위험을 잔여 위험으로 적는다.

`docs/specs/review-engine.md`에는 1.1의 엔진별 근거 표도 옮긴다. 저장소 루트의 `.harness/`, `AGENTS.md`는 배포 산출물이라 직접 고치지 않는다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| 숨은 `.gitignore`의 변조 범위 | 보호 경로의 안이나 상위 폴더일 때만 변조로 본다 | 보호 경로의 새 파일을 숨기려면 그 위치에 있어야 하므로 놓치는 것이 없다. pytest, ruff, `uv venv`는 자기 캐시 폴더에 내용이 `*`인 `.gitignore`를 만들므로, 모든 깊이를 변조로 보면 다른 세션의 정상 쓰기로 회차가 실패한다 |
| 이미 무시되는 폴더 | 그 안의 `.gitignore`는 비교하지 않는다 | 의존성 설치가 `node_modules/` 안에 만드는 파일이다. 새로 숨기는 것이 없다(3.2) |
| 찾는 방법 | `.gitignore`만 찾는다 | 보호 폴더의 무시된 파일을 모두 비교하면 세션 로그와 `settings.local.json`처럼 정상 작업이 계속 쓰는 파일이 회차를 깨뜨린다 |
| 루트 지침 파일 | 무시돼도 디스크에서 직접 비교한다 | `CLAUDE.local.md`는 보통 무시된 상태로 쓰여 목록에 더하는 것만으로는 보호되지 않는다. 6개뿐이라 비용이 없다 |
| Antigravity의 다른 폴더 이름과 `.gemini/` | 보호 대상에 넣는다 | 공식 문서가 자동으로 읽는다고 적은 경로다. 이 이름을 다른 용도로 쓰는 저장소는 드물고, 그런 저장소에서도 리뷰 중에 바뀔 때만 영향이 있다 |
| 새 경로의 근거 | Codex는 실행과 문서, 나머지는 공식 문서로 확인한다 | 문서가 경로를 명시한다. 엔진이 실제로는 읽지 않더라도 보호 대상이 하나 늘 뿐 놓치는 것은 없다 |

## 5. Non-goals

다음은 바꾸지 않고, 문서에 잔여 위험으로 적는다.

- 보호 폴더 안에서 실행 전부터 무시되던 경로의 변경(예: `.claude/settings.local.json`, `.claude/sessions/`, 하네스 폴더 전체를 무시하는 저장소의 `.claude/`). 폴더는 무시되지 않고 파일만 숨은 `.gitignore`는 여기에 들지 않으며 3.2와 3.4를 따른다.
- 보호 대상 밖에 있는 하위 폴더의 지침 파일(예: `sub/AGENTS.md`, `sub/CLAUDE.md`). `git status`에 보이면 지금처럼 알림만 남기고, 무시되면 알림도 없다. 대상 토픽 폴더나 보호 폴더 안에 있으면 그 폴더의 규칙대로 변조다.
- 지침·설정 파일이 가리키는 다른 파일. 예: `@path`로 가져오는 파일, `.gemini/config.json`이 지정한 폴더, Codex 사용자 설정의 `project_doc_fallback_filenames`에 적은 이름.
- 홈 폴더의 설정. 사용자 전역 git 무시 파일을 리뷰 중에 바꿔 숨기는 경우를 포함하며, 엔진의 쓰기 경계가 막는 범위로 본다.

다음은 이 스펙의 범위가 아니다.

- 루트 지침 파일을 뺀 추적 파일에 `--skip-worktree`·`--assume-unchanged`를 걸고 고치는 경우.
- `claude` 엔진 회차. 읽기 전용 에이전트가 리뷰하므로 `verify`를 실행하지 않는다.
- 이미 만들어진 실행 기록과의 호환. 기록은 한 회차 안에서만 쓰고, 회차 도중에 검증 코드가 바뀌면 어댑터의 해시 비교가 회차를 실패시킨다.

## 6. Open Questions

없음.

## 7. Related Documents

- 이슈 #203, #204, #174, PR #202
- `docs/specs/review-engine.md` (보호 대상과 알림, 보장 범위)
- `src/.claude/skills/adapter-review-cli/SKILL.md` (R5 해시 비교 파일 목록)
- [Codex: Custom instructions with AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
- [Antigravity: Customization discovery](https://antigravity.google/docs/customization-discovery/), [Rules](https://antigravity.google/docs/rules/)
- [Claude Code: Memory](https://code.claude.com/docs/en/memory)
