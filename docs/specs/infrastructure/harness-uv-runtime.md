# Harness uv Runtime

> 하네스의 Python 스크립트를 프로젝트와 분리된 가상환경에서 실행한다. `src/.harness/runtime/`이 환경 정의와 두 명령(`setup.sh` 설치·복구, `run.sh` 실행)을 담고, 배포와 worktree 준비가 설치를 자동으로 실행한다. 지금 이 환경에서 도는 하네스 기능은 없다. 기존 훅과 스크립트는 여전히 Node로 실행된다.

## Overview

프로젝트마다, worktree마다 `.harness/runtime/.venv`를 따로 둔다. 배포본의 버전과 환경이 짝을 이루고, 한 환경이 깨져도 다른 프로젝트에 영향이 없다. 프로젝트의 Python 환경, `uv.toml`, `PYTHONPATH`는 쓰지 않는다. 설치에는 uv가 필요하고, 실행에는 필요 없다.

| 하려는 일 | 명령 |
|---|---|
| 스크립트 실행 | `bash <프로젝트>/.harness/runtime/run.sh <script> [args...]` |
| 보호용 훅(`PreToolUse`)으로 실행 | `/bin/bash -p <프로젝트>/.harness/runtime/run.sh --guard <script> [args...]` |
| 설치·복구 | `bash '<프로젝트의 절대 경로>/.harness/runtime/setup.sh'` |

세 명령 모두 작업 폴더와 관계없이 동작한다.

## Structure / Schema

| 파일 (`.harness/runtime/`) | 역할 |
|---|---|
| `pyproject.toml`·`uv.lock`·`.python-version` | 환경 정의. Python 3.13, 의존성 없음 |
| `definition.sha256` | 위 세 파일의 SHA-256. 정의를 바꾸는 커밋에서 원본 폴더 `src/.harness/runtime/`으로 가 `shasum -a 256 pyproject.toml uv.lock .python-version > definition.sha256`으로 함께 갱신한다 |
| `setup.sh` | 환경 설치와 복구 |
| `run.sh` | 공통 실행 명령 |
| `.gitignore` | `.venv`를 git에서 뺀다. 설치가 끊겨 `.venv/.gitignore`가 없어도 적용된다 |
| `.venv/` | 설치 결과. 배포·매니페스트·백업에 들어가지 않는다 |
| `.venv/harness-definition` | 설치 기록. 설치한 정의 네 파일과 `.venv/pyvenv.cfg`를 이어 붙인 내용 |

하네스의 Python 파일은 `.harness/runtime/` 아래에 둔다.

## Behavior

### 준비 상태

아래를 모두 만족하면 **준비됨**이다. `run.sh`와 `setup.sh`가 같은 함수를 쓰며 Python을 실행하지 않는다.

1. `.venv`가 링크가 아닌 폴더이고 `.venv/bin/python`이 실행 가능하다.
2. `.venv/harness-definition`이 지금의 `pyproject.toml`·`uv.lock`·`.python-version`·`definition.sha256`·`.venv/pyvenv.cfg`를 이 순서로 이어 붙인 내용과 같다.

정의가 바뀐 뒤 설치하지 못했거나, 배포가 끊겨 파일이 섞였거나, `pyvenv.cfg`를 잃은 환경은 준비 안 됨이다. **시험 실행**은 Python을 시작해 `sys.prefix`가 하네스 `.venv`인지 보는 것이다. `setup.sh`는 항상 하고, `run.sh`는 스크립트가 0과 2가 아닌 코드로 끝난 뒤에만 한다.

`.venv` 안에 설치된 파일을 직접 고친 경우는 찾지 못한다. `.venv`를 지우고 `setup.sh`를 실행한다.

### `setup.sh`

인자는 없다. 성공하면 exit 0, 실패하면 0이 아닌 코드이고 stderr의 마지막 줄이 원인이다(`harness-runtime setup: error: <원인>`). 설치하는 동안 배포가 정의를 바꾸면 exit 0이어도 준비 안 됨으로 남고 `run setup again` 경고가 나온다. 한 번 더 실행한다.

1. `.harness`·`.harness/runtime`·`.venv` 중 하나라도 링크이면 바꾸지 않고 실패한다. 링크가 가리키는 다른 프로젝트의 환경을 지키기 위해서다.
2. 폴더 잠금을 얻는다. 다른 설치나 배포 해제가 잡고 있으면 최대 300초 기다린다. 기다리는 동안 `.harness/runtime`이 지워지거나 새로 만들어졌으면 실패한다.
3. 준비됨이고 시험 실행이 성공하면 아무것도 바꾸지 않고 끝낸다.
4. 정의를 프로젝트 밖 임시 폴더에 복사하고 이후에는 사본만 쓴다. 체크섬이 맞지 않거나 uv가 없으면 여기서 실패하며 `.venv`는 지우지 않는다.
5. `.venv`를 지우고 `uv sync --frozen --python-preference only-managed`로 설치한 뒤 시험 실행을 한다. 실패하면 한 번만 다시 한다.
6. 설치 기록을 남긴다. 그 전에 끊기면 준비 안 됨으로 남고, 다시 실행하면 처음부터 설치한다.

uv 관리 Python 3.13이 없으면 처음 설치할 때 내려받는다. 프로젝트의 uv 설정은 읽지 않고 사용자·시스템 설정은 읽는다. 환경 변수는 `VIRTUAL_ENV`·`PYTHONPATH`·`PYTHONHOME`과 `UV_*`를 지우되 다음은 남긴다: `UV_CACHE_DIR`, `UV_PYTHON_INSTALL_DIR`, `UV_PYTHON_INSTALL_MIRROR`, `UV_DEFAULT_INDEX`, `UV_INDEX`, `UV_INDEX_*`, `UV_KEYRING_PROVIDER`, `UV_NATIVE_TLS`, `UV_SYSTEM_CERTS`, `UV_HTTP_*`, `UV_OFFLINE`.

### `run.sh`

`<script>`는 `.harness/runtime/` 기준 상대 경로다. 절대 경로, `..`가 든 경로, 없거나 읽을 수 없는 파일은 인자 오류다. Python은 `-E -s`로 실행하므로 `PYTHONPATH`를 읽지 않고, 스크립트와 같은 폴더의 모듈은 import할 수 있다. 작업 폴더와 스크립트가 받는 환경 변수는 그대로다. 실행 중에 설치하거나 네트워크를 쓰지 않는다.

| 상황 | 일반 | `--guard` |
|---|---|---|
| 스크립트 exit 0 | 0 | 0 |
| 스크립트 exit 2 | 2 | 2 |
| 스크립트 실패(그 밖의 코드, 신호 포함) | 스크립트의 코드. 신호는 128+번호. 64·78은 1로 바꾸고 원래 코드를 stderr에 알린다 | 복구 명령이면 0, 아니면 2 |
| 환경 실패(준비 안 됨, 또는 비정상 종료 뒤 다시 확인해 환경이 깨짐) | 복구 명령을 알리고 78 | 복구 명령이면 0, 아니면 2 |
| 인자 오류 | 64 | 2 |

`PreToolUse`에서는 2만 도구 호출을 막는다. 그래서 `--guard`는 검사하지 못한 명령을 모두 막고, 훅 입력의 `tool_input.command`가 복구 명령과 처음부터 끝까지 같을 때만 통과시킨다. 앞뒤에 공백이나 다른 명령이 붙어도 막는다.

`--guard`로 실행할 스크립트는 다음을 지킨다.

- 훅은 `/bin/bash -p`로 등록한다. `-p`가 없으면 상속된 `BASH_ENV`, `SHELLOPTS=noexec`, export된 함수가 `run.sh`보다 먼저 적용돼 검사 없이 0으로 끝날 수 있다. `-p`는 `run.sh`를 여는 bash만 보호하므로, 훅 명령을 실행하는 바깥 셸이 bash나 sh이면 그 셸은 여전히 영향을 받는다.
- 입력은 끝까지 읽혀 메모리에 보관된 뒤 전달되므로, stdin이 닫히지 않으면 시작하지 않는다.
- stdout은 스크립트가 끝난 뒤 한꺼번에 나간다. 백그라운드 프로세스를 남기면서 stdout을 넘기지 않는다. 그 프로세스가 끝날 때까지 훅이 기다린다.
- 0과 2가 아닌 코드로 끝나면 stdout은 버려진다. 이유는 stderr에 쓴다. 0이나 2로 끝나도 stdout을 보관하거나 내보내지 못하면 2다.
- `run.sh` 자체가 시작하지 못하거나, 비어 있거나 첫 줄만 남았거나, KILL·SEGV처럼 잡지 않는 신호로 끝나거나, 훅이 시간을 넘긴 경우는 막지 못한다. `cat`·`cmp`·`base64`는 상속된 `PATH`에서 찾으므로, `PATH` 앞에 같은 이름의 다른 프로그램이 있으면 판정이 틀릴 수 있다.

### 배포·배포 해제·worktree

대상에 `.harness/runtime/setup.sh`가 있거나 매니페스트에 기록돼 있으면 `.venv`는 하네스의 것이다. 둘 다 아니면 배포와 배포 해제가 건드리지 않는다.

| `.venv` 상태 | `run.sh` | `setup.sh` | 배포 | 배포 해제 `--apply` |
|---|---|---|---|---|
| 없음 | 환경 실패 | 설치 | 복사 뒤 설치 | 나머지를 해제 |
| 준비됨 | 실행 | 그대로 둠 | 정의가 같으면 그대로, 바뀌면 다시 설치 | `.venv`를 지우고 해제 |
| 준비 안 됨 | 환경 실패 | 다시 설치 | 복사 뒤 다시 설치 | `.venv`를 지우고 해제 |
| 준비됨이지만 Python이 시작하지 못함 | 실행 뒤 환경 실패 | 다시 설치 | 복사 뒤 다시 설치 | `.venv`를 지우고 해제 |
| 링크 | 환경 실패 | 링크를 두고 실패 | 복사하고 설치 실패를 경고 | 링크를 남기고 나머지를 해제 |
| 하네스의 것이 아님 | 없음 | 없음 | 아무것도 바꾸지 않고 중단 | 남기고 나머지를 해제 |

- **배포**: 파일을 바꾸기 전에 `.harness`와 `.harness/runtime`이 링크가 아니고 접근할 수 있는지, `setup.sh`가 폴더가 아닌지, `.venv`가 하네스의 것인지 확인한다. 이어서 하네스 파일의 다른 상위 폴더도 링크이면 중단한다([`deploy-manifest.md`](deploy-manifest.md)의 "상위 폴더 링크 검사"). 매니페스트를 기록한 뒤 `setup.sh`를 실행한다. 설치 실패는 배포의 종료 코드를 바꾸지 않고 `[deploy-harness] warning: runtime setup failed: <원인>; to repair it, run: <복구 명령>` 한 줄로 알린다.
- **신뢰할 수 없는 대상**: 대상에 이미 `setup.sh`와 `.venv`가 있으면 설치가 준비 상태를 확인하려고 그 `.venv/bin/python`을 실행한다. 출처를 믿을 수 없는 저장소에는 `.harness/runtime/.venv`를 지우고 배포한다.
- **배포 해제**: `setup.sh`와 같은 잠금을 얻고 `.venv`를 가장 먼저 지운다. 지우지 못하면 매니페스트를 남기고 멈추므로 같은 명령으로 이어 간다. `.harness`나 `.harness/runtime`이 링크이거나, `.harness/runtime`에 접근할 수 없거나, `setup.sh`가 파일이 아니라 폴더이거나, 매니페스트의 파일 목록이 비었거나 읽을 수 없으면 아무것도 지우지 않는다. 하네스 파일의 다른 상위 폴더가 링크일 때도 같다. 이 검사들은 잠금을 얻은 뒤 다시 한다. 백업하는 실행은 `.harness-backups`가 링크이거나(잠금을 얻은 뒤 다시 검사) 백업 폴더를 만들 수 없을 때도 아무것도 지우지 않는다([`deploy-manifest.md`](deploy-manifest.md)의 "백업 폴더"). 배포가 끊겨 매니페스트에 없는 `setup.sh`가 남아 있으면 함께 지운다. `.venv`만 링크이면 표대로 링크를 남기고 진행한다.
- **worktree**: [`../worktree-provisioning.md`](../worktree-provisioning.md)의 1b·3·7단계.

### 복구

| 증상 | 할 일 |
|---|---|
| `run.sh`가 78로 끝나거나, 보호용 훅이 `blocked: …`와 함께 복구 명령을 알리거나, 배포·worktree 준비가 설치 실패를 경고함 | 출력된 복구 명령을 그대로 실행한다. 원인이 아래 행에 있으면 그것부터 해결한다 |
| `uv is not installed or not on PATH` | uv를 설치한 뒤(macOS: `brew install uv`) 복구 명령을 실행한다 |
| `uv sync failed` | 복구 명령을 실행해 uv의 출력에서 원인(네트워크, 인증 등)을 확인하고 해결한 뒤 다시 실행한다 |
| `the environment definition … is incomplete or mixed` | 하네스를 다시 배포한다. 하네스 저장소에서 `bash scripts/deploy-harness.sh <프로젝트>`, 대상이 하네스 저장소 자신이면 인자 없이 실행한다. 보호용 훅이 배포 명령도 막으므로 자기 터미널에서 실행한다 |
| `….venv is a symbolic link` | 링크를 치우고 복구 명령을 실행한다 |
| `….harness`나 `….harness/runtime is a symbolic link` | 링크를 치우면 `setup.sh`도 그 경로에서 사라지므로 복구 명령을 쓸 수 없다. 링크를 치우고 하네스를 다시 배포한다. 설치도 배포가 한다. main의 링크를 복사한 worktree이면 main을 먼저 이렇게 고치고, worktree를 제거한 뒤 다시 준비한다 |
| 배포가 `… was not created by this harness`로 멈춤 | 아래 "옛 버전으로 되돌린 뒤" |

**옛 버전으로 되돌린 뒤**: 이 기능이 없는 옛 하네스를 배포하면 `setup.sh`는 지워지고 `.harness/runtime/.venv`는 남는다. 이 폴더는 하네스의 것이 아닌 상태로 다뤄지므로 새 버전을 다시 배포하면 멈춘다. 다시 만들 수 있는 폴더이니 `.harness/runtime/.venv`를 지우고 배포한다. 직접 만든 환경이면 다른 곳으로 옮긴다.

**부모 프로젝트가 uv workspace일 때**: `members = ["**"]`처럼 하네스 폴더까지 포함하면 프로젝트의 `uv lock`이 `Nested workspaces are not supported`로 실패한다. 하네스 설치에는 영향이 없다. 프로젝트의 `pyproject.toml`에서 하네스 폴더를 뺀다.

```toml
[tool.uv.workspace]
members = ["**"]
exclude = [".harness/runtime"]
```

### 테스트

| 명령 | 대상 |
|---|---|
| `bash scripts/harness-runtime-setup.test.sh` | `setup.sh` (가짜 uv) |
| `bash scripts/harness-runtime-run.test.sh` | `run.sh` 일반 실행 |
| `bash scripts/harness-runtime-guard.test.sh` | `run.sh --guard` |
| `bash scripts/harness-runtime-uv.test.sh` | 실제 uv로 프로젝트와의 격리 확인. uv가 없으면 건너뛴다 |
| `bash scripts/deploy-harness-runtime.test.sh` | 배포의 소유권 확인과 설치 |
| `bash scripts/undeploy-harness.test.sh` | 배포 해제와 잠금 |

## Constraints

- macOS만 보장한다. macOS 26.6과 uv 0.13.9에서 확인했으며 더 오래된 macOS는 확인하지 않았다. 잠금은 `/usr/bin/lockf`, 복구 명령 판정은 `/usr/bin/plutil`을 쓴다.
- Linux는 막지 않지만 검증하지 않았다. `lockf`가 없으면 경고하고 잠금 없이 진행하며, `plutil`이 없으면 `--guard`가 복구 명령도 막는다.
- Windows(Git Bash)에서는 `setup.sh`가 지원하지 않는다고 알리고 실패한다. 배포와 배포 해제는 계속된다.
- 배포끼리, 또는 배포와 배포 해제를 동시에 실행하는 경우는 보호하지 않는다. 잠금은 환경의 설치와 삭제에만 쓴다.
- 하네스 스크립트는 종료 코드 64와 78을 쓰지 않는다. `run.sh`의 예약 코드다.

## Decisions

| Decision | Rationale |
|---|---|
| 환경을 프로젝트와 worktree마다 둔다 | 배포본과 환경의 버전이 짝을 이룬다. 60KB라 중복 부담이 없고, 공유하면 버전별 정리가 필요하다 |
| `uv run` 대신 가상환경의 Python을 직접 실행한다 | `uv run`은 환경이 없으면 새로 만들어 누락을 가린다. 직접 실행이 더 빠르다 |
| 격리 옵션은 `-I`가 아니라 `-E -s`다 | `-I`는 스크립트 폴더의 모듈 import까지 막는다 |
| uv를 부르기 전에 항상 `.venv`를 지운다 | `pyvenv.cfg`를 잃은 `.venv` 위에 동기화하면 uv가 공용 Python의 패키지를 지운다(실제 uv로 재현) |
| 정의의 사본으로 설치한다 | 설치 중에 배포가 정의를 바꿔도 기록이 실제로 설치한 정의를 가리킨다. 프로젝트의 uv 설정도 읽지 않는다 |
| 체크섬으로 완결된 정의를 판정한다 | `uv sync --frozen`은 `pyproject.toml`과 `uv.lock`이 어긋나도 성공한다 |
| `--locked`가 아니라 `--frozen`을 쓴다 | `--locked`는 사용자 설정에 따라 잠금을 다시 계산하려다 실패한다 |
| 환경이 깨졌을 때 보호용 훅은 복구 명령만 허용한다 | 위험해 보이는 명령만 막으면 따옴표나 변수로 나눈 명령을 놓친다 |
| 설치 실패는 배포를 실패시키지 않는다 | 이 환경에 의존하는 기능이 아직 없고, uv가 없는 프로젝트의 배포를 막지 않는다 |
| 하네스의 것이 아닌 `.venv`는 인수하지 않는다 | 인수하면 설치나 배포 해제가 사용자의 환경을 지울 수 있다 |
| 복구 명령은 `setup.sh`의 절대 경로를 쓴 한 형식이다 | 훅의 작업 폴더가 프로젝트 루트라는 보장이 없다. 상대 경로를 허용하면 다른 폴더의 같은 이름 파일도 통과한다 |
| 훅 입력은 macOS 기본 도구 `plutil`로 한 필드만 읽는다 | 고정 문자열 검색은 필드를 구분하지 못한다. Python과 Node 없이 동작해야 한다 |
| `run.sh`의 시험 실행은 스크립트가 비정상 종료한 뒤에만 한다 | 매 실행 전에 시험하면 모든 훅이 느려진다 |
| 설치 기록에 `definition.sha256`과 `pyvenv.cfg`를 넣고, 시험 실행에서 `sys.prefix`를 비교한다 | 기록 비교는 Python을 실행하지 않아 매번 할 수 있고, 스크립트가 기본 환경에서 시작되는 것을 막는다 |
| 설치와 배포 해제가 같은 폴더 잠금을 쓴다 | 겹친 설치가 서로의 결과를 덮어쓰지 않고, 해제한 폴더에 환경이 다시 생기지 않는다. `lockf`는 프로세스가 죽으면 풀린다 |
| `.venv`를 배포하는 `.gitignore`로 git에서 뺀다 | uv가 만드는 `.venv/.gitignore`는 설치가 끊기면 없을 수 있다 |
| uv 관리 Python 3.13만 쓴다 | 시스템이나 Homebrew의 Python이 바뀌어도 환경이 깨지지 않고, 프로젝트마다 같은 버전을 쓴다 |
| 의존성을 두지 않는다 | 옮긴 스크립트가 필요로 할 때 추가한다 |
| macOS만 보장한다 | Windows 지원은 동결돼 있다. Linux는 막지 않지만 검증하지 않는다 |

## Related Files

- `src/.harness/runtime/` — 환경 정의와 명령
- `scripts/deploy-harness.sh`, `scripts/undeploy-harness.sh` — 배포와 배포 해제 연동
- `src/.claude/skills/wf-worktree-context/scripts/provision.sh` — worktree 연동
- [`deploy-manifest.md`](deploy-manifest.md) — 배포 흐름과 제외 목록
- [`../cross-platform-support.md`](../cross-platform-support.md) — 플랫폼 지원 범위
