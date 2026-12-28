# CI와 루트 사본 어긋남 검사 Spec

**Status**: Draft
**Date**: 2026-12-28
**Author**: @mario
**Issue**: #75

> **Scope**: 하네스 원본 저장소의 PR 검사, 루트 사본이 `src/`와 다를 때의 알림, 배포 매니페스트의 파일 목록. 이슈 #201도 이 스펙에서 마무리한다.

## 1. Overview

### 1.1 Background

- 시험과 카탈로그 검사는 사람이 직접 돌려야 한다. 저장소에 `.github/`가 없어 PR에서 아무것도 실행되지 않는다.
- 루트의 `.claude/`, `.agents/`, `.harness/`, `AGENTS.md`는 `src/`를 복사한 것이고 git이 추적하지 않는다. `src/`가 바뀐 뒤 self-sync(`bash scripts/deploy-harness.sh`)를 잊으면 옛 하네스로 작업하게 되는데 알려 주는 장치가 없다.
- 루트 `CLAUDE.md`는 유일하게 추적되는 사본이다. `src/CLAUDE.md`와 달라진 채 커밋되어도 드러나지 않는다.
- `src/.graphifyinclude`는 배포가 복사하지 않지만 매니페스트에는 적힌다. 2026-12-28에 임시 폴더에서 배포한 뒤 배포 해제를 dry-run으로 돌리자, 사용자가 만들어 둔 같은 이름의 파일을 지울 대상으로 표시했다. 파일 목록을 그대로 쓰는 어긋남 검사도 이 파일을 항상 다르다고 판정한다.
- #201의 간헐 실패는 git이 커밋 뒤 백그라운드로 돌리는 maintenance가 `.git/objects/maintenance.lock`을 만들었다 지우는 동안 `.git`을 복사해서 생긴다. 2026-12-28에 커밋 직후 `cpSync`로 복사하는 스크립트를 6개 동시에 45초 돌린 결과, 기본 설정에서는 1,125회 중 258회 #201과 같은 `ENOENT`로 실패했고 `maintenance.auto=false`에서는 1,224회 중 한 번도 실패하지 않았다. 커밋 `574a24a`(2026-12-24)가 시험 fixture에 이 설정을 넣었다. 같은 설정이 없는 셸 시험의 `cp -R`도 684회 중 1회 같은 이유로 실패했다.

### 1.2 Purpose

PR마다 전체 시험 결과를 보여 주고, 루트 사본이 `src/`와 다르면 세션을 시작할 때 알린다.

### 1.3 Coupling Rationale

어긋남 검사는 매니페스트의 파일 목록을 쓰므로 목록이 먼저 맞아야 한다. 새 검사의 시험은 CI가 실행하고, CI 결과를 믿으려면 알려진 간헐 실패가 없어야 한다. 매니페스트와 간헐 실패의 수정은 각각 몇 줄이다.

## 2. Goals

- **G1**: PR을 열거나 갱신하면, 그리고 `develop`에 push하면 저장소의 모든 시험과 `i18n-check.js`가 macOS에서 실행되고 결과가 GitHub에 표시된다.
- **G2**: 어느 그룹에도 속하지 않은 시험 파일이 있으면 CI가 실패한다.
- **G3**: 루트 `CLAUDE.md`와 `src/CLAUDE.md`가 바이트 단위로 다르면 CI가 실패한다.
- **G4**: 하네스 원본 저장소에서 세션을 시작할 때 루트 사본이 `src/`와 다르면, 다른 파일 수와 예시, 맞추는 명령을 사용자와 모델에게 알린다. 사용자에게는 세션이 시작될 때 보여 주고, Claude Code가 그 시점에 표시하지 않으면 모델이 첫 답변에서 알린다. 같으면 아무것도 더 출력하지 않는다. 파일은 바꾸지 않는다.
- **G5**: 배포 대상 프로젝트의 세션 시작 동작과 출력은 지금과 같다.
- **G6**: 새 매니페스트에는 배포가 복사하는 항목만 들어간다. 배포와 배포 해제는 옛 매니페스트에 `.graphifyinclude`가 있어도 대상의 그 파일을 지우지 않는다.
- **G7**: 커밋 직후 저장소를 복사하는 시험은 git maintenance를 끈 상태로 실행된다.

## 3. Architecture

### 3.1 시험 실행 스크립트

`scripts/run-tests.sh <group>`이 그룹 하나를 실행한다. CI와 로컬이 같은 명령을 쓴다.

| 그룹 | 내용 |
|---|---|
| `harness` | `src/.harness/scripts/`의 Node 시험 |
| `hooks` | `src/.claude/scripts/` 아래의 Node 시험, 상태줄 시험, `i18n-check.js`, 어긋남 검사의 시험 |
| `deploy` | 배포와 배포 해제 시험 |
| `runtime` | 하네스 Python 환경 시험, 런타임 배포 시험, `verify-deploy-parity.sh` |
| `worktree` | worktree 프로비저닝과 제거 시험 |

- `scripts/run-tests.sh --check`는 git이 추적하는 시험 파일(`*.test.js`, `*.test.mjs`, `*.test.sh`, `verify-deploy-parity.sh`)이 정확히 한 그룹에 속하는지 확인한다. 빠지거나 겹친 파일이 있으면 이름을 출력하고 실패한다.
- 그룹 안의 시험이 하나 실패해도 나머지를 끝까지 돌리고, 하나라도 실패했으면 0이 아닌 코드로 끝난다.
- 알 수 없는 그룹이면 사용법을 출력하고 실패한다.

### 3.2 워크플로우

`.github/workflows/ci.yml` 하나를 둔다.

- **트리거**: `pull_request`(모든 base)와 `develop` push. `pull_request_target`은 쓰지 않는다.
- **권한**: `contents: read`. 비밀 값을 쓰지 않는다. 체크아웃은 `persist-credentials: false`로 한다.
- **러너**: `macos-26`. 이미지의 `/bin/bash` 3.2와 Node 24를 쓴다. 시험 전에 도구 버전을 출력하고, `bash`가 3.2가 아니거나 Node의 주 버전이 24가 아니면 실패한다.
- **job**: 그룹마다 하나씩 동시에 실행하고, 하나가 실패해도 나머지를 멈추지 않는다. 별도 job 하나가 `run-tests.sh --check`와 `cmp CLAUDE.md src/CLAUDE.md`를 실행한다. `cmp`가 실패하면 self-sync 명령을 안내한다.
- **uv**: `runtime` job만 uv를 설치한다. 이 job의 출력에 `SKIP `으로 시작하는 줄이 있으면 실패로 처리한다. 시험 이름에 `SKIP`이 들어간 `PASS` 줄은 해당하지 않는다. uv가 없으면 실제 uv 시험이 건너뛴 채 통과하기 때문이다.
- **작업 트리 확인**: 시험 뒤 `git status --porcelain`에 출력이 있으면 실패한다.
- **액션**: `actions/checkout`과 `astral-sh/setup-uv`만 쓰고 전체 커밋 SHA로 고정한다. 옆에 버전을 주석으로 적는다.
- **시간 제한**: job마다 20분. 같은 PR에 새 커밋이 오면 앞선 실행을 취소한다. `develop` 실행은 취소하지 않는다.
- 실패한 시험을 자동으로 다시 돌리지 않는다.

### 3.3 어긋남 검사

`scripts/check-root-drift.mjs`가 `src/`와 저장소 루트를 비교한다. `scripts/`는 배포되지 않고 복사본도 없어, 루트 사본이 낡아도 검사 자체는 항상 최신이다.

`src/`의 파일 목록은 `deploy-manifest.js list-src`로, 이전 배포의 목록은 `read-files`로 얻는다. 헬퍼는 `src/`의 것을 쓴다.

| 종류 | 조건 |
|---|---|
| `changed` | 두 파일의 내용이나 실행 권한이 다르다. 루트의 그 경로가 일반 파일이 아니거나, 경로 중간의 폴더가 링크이거나 폴더가 아닌 경우도 포함한다 |
| `missing` | `src/`에 있고 루트의 그 경로에 아무것도 없다 |
| `leftover` | 이전 매니페스트에 있고 `src/`에 없는데, 루트의 그 경로에 파일이나 링크가 있다 |

- 비교 대상에는 루트 `CLAUDE.md`도 들어간다. CI가 같은 파일을 검사하지만, 커밋하기 전의 차이는 세션 시작에서 먼저 알 수 있다.
- 루트 경로는 링크를 따라가지 않고 판정한다. 링크가 같은 내용의 파일을 가리켜도 `changed`다. self-sync가 만든 사본은 모두 일반 파일이기 때문이다. 일반 파일이 아닌 경로는 출력에 그 사실을 표시하고, self-sync로 바뀌지 않으면 직접 확인하라고 안내한다.
- `src/`에도 이전 매니페스트에도 없는 루트 파일은 사용자가 만든 것으로 보고 알리지 않는다. `src/`에 있는 경로는 매니페스트에 있는지와 관계없이 항상 비교한다.
- `read-files`는 매니페스트가 없거나 손상되어도 빈 목록과 종료 코드 0을 낸다. 그래서 검사 스크립트가 먼저 `.harness/.deploy-manifest.json`이 있고, JSON으로 읽히고, `files`가 배열인지, 모든 항목이 올바른 경로인지 확인한다. 문자열이 아니거나, `read-files`가 의심스러운 경로로 거르는 항목(절대 경로, `..` 포함, 제어 문자 포함)은 손상된 항목이다. 제외 규칙에 걸리는 경로는 정상이며 비교에서만 빠진다. 확인 조건을 하나라도 어기면 `changed`와 `missing`만 비교하고, `leftover`를 확인하지 못한 항목으로 남긴다.
- `list-src`가 실패하면 비교를 하지 않고 코드 2로 끝난다. `src/`의 하위 폴더 하나를 읽지 못한 경우도 `list-src` 전체가 실패하므로 같다. 확인하지 못한 항목은 `src/` 목록 하나다.
- 목록을 얻은 뒤에 `src/`의 파일, 루트의 파일이나 상위 폴더를 읽지 못하면 그 경로만 확인하지 못한 항목으로 남기고 나머지를 계속 비교한다. 루트에 경로가 없는 것(`ENOENT`)만 `missing`이다.

| 종료 코드 | 조건 |
|---|---|
| 0 | 다른 파일이 없고, 확인하지 못한 항목도 없다 |
| 1 | 다른 파일이 하나 이상 있다. 확인하지 못한 항목이 함께 있어도 1이다 |
| 2 | 다른 파일은 찾지 못했지만 확인하지 못한 항목이 있다. 예상하지 못한 오류로 끝난 경우도 2다 |

- 다른 파일은 종류별 개수와 이름을 최대 5개 출력한다. 확인하지 못한 항목은 개수와, 이름과 이유를 최대 3개 출력한다. `--json`은 같은 결과를 JSON 한 줄로 낸다.
- 커밋과 시각은 비교하지 않는다. 비교 대상 298개 파일로 시제품을 돌렸을 때 약 0.2초가 걸렸다.

### 3.4 세션 시작 훅

`session-start.js`는 프로젝트 루트에 `scripts/deploy-harness.sh`, `scripts/check-root-drift.mjs`, `src/.claude/`가 모두 있을 때만 검사를 실행한다. 하나라도 없으면 지금과 똑같이 동작한다.

| 종료 코드 | 훅의 동작 |
|---|---|
| 0 | 아무것도 더 출력하지 않는다 |
| 1 | 개수, 파일 예시, `bash scripts/deploy-harness.sh`를 알린다. 루트에서 직접 고친 내용은 이 명령으로 사라진다고 덧붙인다. 확인하지 못한 항목이 있으면 그 개수와 이유도 알린다 |
| 2 | 확인하지 못한 항목과 이유를 알린다. 이유가 매니페스트이면 이를 다시 만드는 `bash scripts/deploy-harness.sh`도 알린다 |
| 그 밖의 코드, 출력을 해석할 수 없음, 5초 초과 | 검사하지 못했다는 한 줄을 알린다 |

어느 경우에도 훅은 종료 코드 0으로 끝나고, 토픽 복원 출력과 리뷰 엔진 감지는 그대로 한다. 알릴 것이 있을 때만 표준 출력을 아래 JSON 객체 하나로 바꾼다. 토픽 복원 내용도 `additionalContext`에 함께 넣는다. 문구는 기존 스크립트 출력처럼 영어로 쓴다.

```json
{
  "systemMessage": "<사용자에게 보일 알림>",
  "hookSpecificOutput": {
    "hookEventName": "SessionStart",
    "additionalContext": "<토픽 복원 내용과 알림>"
  }
}
```

`systemMessage`가 세션을 시작할 때 화면에 표시되지 않는 것으로 확인되면, `additionalContext`에 첫 답변에서 이 알림을 사용자에게 전하라는 문장을 더한다. 표시되면 이 문장을 넣지 않는다.

### 3.5 매니페스트 파일 목록

- `list-src`는 배포가 복사하는 다섯 항목(`AGENTS.md`, `CLAUDE.md`, `.claude`, `.agents`, `.harness`)만 나열한다. 시험이 이 목록과 `deploy-harness.sh`의 `ITEMS`가 같은지 확인한다.
- `read-files`는 `.graphifyinclude`를 건너뛴다. 옛 매니페스트에 이 항목이 남아 있으면 다음 배포가 이를 옛 파일로 보고 사용자의 파일을 지울 수 있다. 다섯 항목 전체로 거르지는 않는다. 예전에 배포한 다른 최상위 항목을 정리하지 못하게 되기 때문이다. 이 예외는 `EXCLUDE_PATTERNS`와 따로 둔다. 그 목록은 배포 스크립트의 rsync 제외 옵션과 같아야 하며 기존 시험이 이를 확인한다.

### 3.6 간헐 실패

`provision.test.sh`와 `teardown.test.sh`의 git 호출에 `maintenance.auto=false`를 넣는다. `review-guard` 시험은 이미 고쳐져 있어 바꾸지 않는다. 1.1의 측정 결과를 #201에 남기고 PR로 닫는다.

## 4. Decisions

| Item | Decision | Rationale |
|------|----------|-----------|
| CI 범위 | 시험 전부, macOS만 | 기준 플랫폼이 macOS다. 공개 저장소는 표준 러너가 무료다. 배포와 worktree 스크립트도 자주 바뀐다 |
| 러너 라벨 | `macos-latest` 대신 `macos-26` | OS가 예고 없이 바뀌어 관계없는 PR이 실패하는 일을 막는다 |
| Node 설치 | 이미지의 Node 24를 쓰고 버전만 확인 | 외부 액션을 하나 줄인다 |
| 병합 차단 | 결과만 표시 | 확정 문서를 `develop`에 직접 push하는 흐름을 유지한다 |
| 어긋남 처리 | 알리기만 한다 | 자동으로 맞추면 `src/`의 미완성 변경이 진행 중인 세션에 적용된다 |
| 비교 기준 | 파일 내용과 실행 권한 | 커밋으로 비교하면 `src/`를 바꾸지 않은 커밋에도 다르다고 나온다 |
| 검사 위치 | CI는 추적되는 `CLAUDE.md`만, 세션 시작은 `CLAUDE.md`를 포함한 전체 사본 | 추적하지 않는 사본은 CI가 볼 수 없다. 커밋 전의 `CLAUDE.md` 차이는 세션 시작에서 알 수 있다 |
| 검사 스크립트 위치 | `src/`가 아닌 `scripts/` | 배포 대상에는 필요 없고, 루트 사본이 낡아도 최신 검사를 쓴다 |
| 자동 재시도 | 넣지 않는다 | 재시도로 통과하면 실제 경쟁 상태가 가려진다 |

## 5. Non-goals

- Linux와 Windows에서의 CI 실행.
- 브랜치 보호 규칙과 필수 검사 설정.
- 배포된 프로젝트가 원본보다 뒤처졌는지 감지하는 일(#165).
- 결정 기록의 위치. #115에서 이미 정했다.
- 린트, 커버리지 측정 등 새 검사 도구 도입.
- 시험을 빠르게 만드는 일.

## 6. Open Questions

- GitHub 러너에서 시험이 얼마나 걸리는지 모른다. 로컬에서 여섯 묶음을 동시에 돌렸을 때 가장 긴 `provision.test.sh`가 223초였다. 첫 실행에서 20분 제한이 충분한지 확인한다.
- 공식 문서는 `systemMessage`를 사용자에게 보이는 공통 필드로 설명하지만, 세션 시작 훅에서도 보이는지와 `additionalContext`와 한 객체에 함께 쓸 수 있는지는 명시하지 않는다. 구현할 때 실제 세션에서 확인하고, 결과에 따라 3.4의 두 방식 중 하나를 고른다. 두 필드를 함께 쓸 수 없으면 `systemMessage`를 빼고, 토픽 복원 내용과 첫 답변에서 알리라는 문장을 `additionalContext`로만 전한다.
- 새 훅은 self-sync를 한 번 해야 루트에 적용된다. 병합 뒤 첫 self-sync까지는 알림이 나오지 않는다.

## 7. Related Documents

- `docs/specs/infrastructure/src-layout.md`: `src/`와 루트의 관계, self-sync
- `docs/specs/infrastructure/deploy-manifest.md`: 매니페스트와 헬퍼 명령
- `docs/specs/hook-command-paths.md`: 훅의 경로와 입출력
- `docs/specs/codex/session-detection.md`: 세션 시작 훅의 엔진 감지
- `docs/specs/cross-platform-support.md`: 플랫폼별 지원과 검증 방법
