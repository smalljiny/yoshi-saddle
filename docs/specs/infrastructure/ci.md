# 시험 그룹과 CI

> 저장소의 모든 시험을 다섯 그룹으로 나눠 `scripts/run-tests.sh`로 실행하고, GitHub Actions가 PR과 `develop` push에서 같은 명령을 macOS로 돌린다.

## Overview

CI와 로컬이 같은 스크립트를 쓴다. 시험 파일은 정확히 한 그룹에 속해야 하며, 빠진 파일이 있으면 CI가 실패한다. CI는 결과를 표시하기만 하고 병합을 막지 않는다.

루트의 추적되는 사본 `CLAUDE.md`도 CI가 `src/CLAUDE.md`와 비교한다. git이 추적하지 않는 나머지 사본은 CI가 볼 수 없어 세션 시작 때 검사한다([`root-drift-check.md`](root-drift-check.md)).

## Structure / Schema

| 파일 | 역할 |
|---|---|
| `scripts/run-tests.sh` | 그룹 하나를 실행하거나(`<group>`) 그룹 구성을 확인한다(`--check`) |
| `.github/workflows/ci.yml` | 그룹별 job과 `checks` job |

### 그룹

| 그룹 | 내용 |
|---|---|
| `harness` | `src/.harness/scripts/`의 Node 시험 |
| `hooks` | `src/.claude/scripts/` 아래의 Node 시험, 상태줄 시험, `scripts/check-root-drift.test.mjs`, `scripts/check-skill-versions.test.mjs`, `scripts/run-tests.test.sh`, `i18n-check.js` |
| `deploy` | `deploy-harness.test.sh`, `undeploy-harness.test.sh` |
| `runtime` | `harness-runtime-*.test.sh`, `deploy-harness-runtime.test.sh`, `verify-deploy-parity.sh` |
| `worktree` | `provision.test.sh`, `teardown.test.sh` |

## Behavior

### `run-tests.sh <group>`

- 시험 하나가 실패해도 나머지를 끝까지 실행하고, 끝에 실패한 시험의 이름을 출력한다.
- 실패가 하나라도 있거나, 목록에 있는 파일이 없거나, 파일 이름에 glob 문자(`[`, `*`, `?` 등)가 있거나, 그룹 이름이 잘못되면 종료 코드 1이다.
- 이름에 glob 문자가 있는 파일은 실행하지 않는다. `node --test`가 이름을 glob으로 풀어 다른 파일을 실행하고 통과할 수 있기 때문이다.
- 시험의 출력은 고치지 않고 내보낸다. CI가 `SKIP `으로 시작하는 줄을 찾기 때문이다.

### `run-tests.sh --check`

다음을 모두 만족하지 않으면 종료 코드 1이다.

- git이 추적하는 시험 파일(`*.test.js`, `*.test.mjs`, `*.test.sh`, `verify-deploy-parity.sh`)이 정확히 한 그룹에 속한다. 어긋난 파일은 이름을 출력한다.
- `ci.yml`의 `group: [...]` 줄이 스크립트의 그룹 목록과 순서까지 같다.

### 워크플로우

| 항목 | 값 |
|---|---|
| 트리거 | `pull_request`(모든 base), `develop` push |
| 권한 | `contents: read`. 비밀 값을 쓰지 않고, 체크아웃은 `persist-credentials: false` |
| 러너 | `macos-26`. 이미지의 bash 3.2와 Node 24를 쓴다 |
| 시간 제한 | job마다 20분 |
| 동시 실행 | 같은 PR에 새 커밋이 오면 앞선 실행을 취소한다. `develop` 실행은 취소하지 않는다 |
| 외부 액션 | `actions/checkout`, `astral-sh/setup-uv`. 전체 커밋 SHA로 고정하고 버전을 주석으로 적는다 |

그룹별 job은 동시에 실행되고, 하나가 실패해도 나머지를 멈추지 않는다. 단계는 다음과 같다.

1. 도구 버전을 출력하고, bash가 3.2가 아니거나 Node의 주 버전이 24가 아니면 실패한다.
2. `runtime` 그룹만 uv를 설치한다. 시험이 uv 캐시를 임시 폴더에 두므로 액션의 캐시는 끈다.
3. `run-tests.sh <group>`을 실행한다.
4. `runtime` 그룹의 출력에 `SKIP `으로 시작하는 줄이 있으면 실패한다. uv가 없으면 실제 uv 시험을 건너뛴 채 통과하기 때문이다.
5. `git status --porcelain`에 출력이 있으면 실패한다.

`checks` job은 다음을 실행한다. 앞 단계가 실패해도 나머지를 실행한다.

- `run-tests.sh --check`
- `node scripts/check-skill-versions.mjs --offline`: `stack-*` 스킬의 출처 표 형식을 검사한다([`skill-source-check.md`](../skill-source-check.md)). 새 버전이 나왔는지와 확인한 지 90일이 넘었는지는 PR과 무관하게 바뀌므로 검사하지 않는다.
- `cmp CLAUDE.md src/CLAUDE.md`: 두 파일이 다르면 `bash scripts/deploy-harness.sh`를 실행하고 `CLAUDE.md`를 커밋하라고 안내한다.

### 새 시험을 추가할 때

- `src/.harness/scripts/`, `src/.claude/scripts/` 아래, `scripts/harness-runtime-*.test.sh`에 맞는 파일은 자동으로 그룹에 들어간다. 그 밖의 파일은 `run-tests.sh`의 `group_files`에 적는다.
- 그룹을 추가하면 `ci.yml`의 matrix에도 적는다.
- 커밋한 직후 저장소를 복사하는 시험은 git 호출에 `maintenance.auto=false`를 넣는다. 커밋 뒤 백그라운드 maintenance가 `.git/objects/maintenance.lock`을 만들었다 지우면 복사가 간헐적으로 실패한다.

## Constraints

- macOS에서만 실행한다. Linux와 Windows는 CI로 확인하지 않는다.
- 브랜치 보호와 필수 검사를 설정하지 않는다. CI가 실패해도 병합할 수 있다.
- `runtime` 외 그룹에서 건너뛴 시험은 실패로 처리하지 않는다. 로그에서 직접 확인한다.
- `--check`는 matrix의 `group` 줄만 읽는다. `exclude`로 뺀 그룹은 찾지 못한다.
- `run-tests.test.sh`는 두 그룹에 겹친 파일의 판정을 확인하지 않는다.
- 실패한 시험을 자동으로 다시 돌리지 않는다.
