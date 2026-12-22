# Implementation Plan: harness-uv-runtime

## Overview

하네스 Python 스크립트가 프로젝트와 분리된 환경에서 실행되도록 `src/.harness/runtime/`에 환경 정의, 설치 명령(`setup.sh`), 실행 명령(`run.sh`)을 만들고, 배포·배포 해제·worktree 준비가 그 환경을 설치하거나 지우게 한다. 런타임 자체(Story 1–4)를 먼저 완성해 시험하고, 제외 목록과 배포 해제(Story 5–6)를 갖춘 뒤 배포와 worktree의 자동 설치(Story 7–8)를 켠다. 따라서 어느 Story에서 멈춰도 지울 방법이 없는 `.venv`를 자동으로 만들지 않는다.

## Spec Reference

> Based on: `docs/topics/harness-uv-runtime/spec.md`

종료 코드 표(스펙 3.4), 소유권과 상태 표(3.5), 겹침 규칙(3.3, 3.6)은 이 계획에 다시 적지 않는다. 구현과 시험은 스펙의 해당 절을 기준으로 한다.

## Goal Coverage

| 스펙 목표 | Story |
|---|---|
| G1 격리 | 1(uv 환경 변수와 정의 사본), 2(실행 옵션), 4(실제 uv로 확인) |
| G2 한 가지 실행 방법 | 2, 3 |
| G3 준비 상태 판정 | 1, 2 |
| G4 보호 실행 | 3 |
| G5 자동 설치 | 7(배포), 8(worktree) |
| G6 흔적 없음 | 1(`.gitignore`), 5(배포·매니페스트·백업), 6(배포 해제), 7·8(git 제외, worktree 복사) |

| 스펙 3.6 검증 항목 | Story |
|---|---|
| 가짜 `uv` 시험, 설치 중 정의 변경, 환경 변수 전달 | 1 |
| 실제 uv 시험 | 1(정의 검사), 4(격리) |
| 상태 표 | `setup.sh` 열 1, `run.sh` 열 2, 배포 해제 열 6, 배포 열 7 |
| 일반 실행 | 2 |
| 보호 실행, 복구 명령 검사 | 3 |
| 섞인 정의 | 1(`setup.sh`), 2(`run.sh`), 7(재배포로 복구) |
| 겹침 | 1(설치끼리, `lockf` 없음), 2(일반 실행), 3(보호 실행), 6(설치와 배포 해제) |
| 배포와 해제 | 5(제외), 6(삭제 실패와 재실행), 7(dry-run, 옛 배포본 뒤 재배포) |
| git 제외 | 7(자기 동기화, 외부 배포), 8(worktree) |
| worktree | 8 |
| 기존 배포·worktree 시험 통과 | 5, 6, 7, 8 |

## Implementation Notes

모든 Story에 적용한다.

- **의존 관계**: Story 2는 1, 3은 2, 4는 2·3, 6은 1, 7은 1·5·6, 8은 7, 9는 1–8의 결과를 쓴다. 5는 독립이다. 번호 순서대로 실행한다.
- **원본과 사본**: 고치는 파일은 모두 `src/`, `scripts/`, `docs/` 아래에 있다. 루트의 `.harness/`, `.claude/`, `.agents/`는 git이 무시하는 사본이라 커밋하지 않으며, Story 9에서 한 번 동기화한다. 그 전의 시험은 `src/`의 파일이나 임시 저장소 사본을 쓴다.
- **시험 위치**: 런타임 시험은 저장소 전용인 `scripts/`에 둔다. `src/.harness/runtime/`에 두면 스펙 3.1의 파일 표에 없는 파일이 프로젝트에 배포된다. `provision.sh` 시험은 기존 `provision.test.sh`에 더한다.
- **시험 격리**: 대상은 모두 `mktemp -d` 아래에 만든다. Story 9의 루트 자기 동기화와 그 확인만 예외다. 가짜 `uv`는 `PATH`의 맨 앞에 둔다. 실제 사용자 환경이나 네트워크를 쓰는 시험은 Story 1·4의 `scripts/harness-runtime-uv.test.sh`뿐이다.
- **시험용 우회 금지**: `/usr/bin/lockf`·`/usr/bin/plutil`이 없는 경우와 짧은 잠금 제한 시간은 임시 폴더에 복사한 스크립트의 문자열을 바꿔 시험한다. 제품 스크립트에 시험용 환경 변수를 넣지 않는다.
- **셸**: macOS 기본 `/bin/bash` 3.2에서 동작해야 한다.

## Story List

### [x] Story 1: 환경 정의와 `setup.sh`
- **Type**: infra
- **Goal**: 하네스 환경을 설치하고 복구하는 명령과 그 입력이 되는 정의 파일을 만든다.
- **Tasks**:
  - [x] T1.1 — 가짜 uv를 제공하는 시험 도우미를 작성한다
    - `scripts/harness-runtime-fixture.sh`. 이름이 `.test.sh`로 끝나지 않으며 다른 시험이 source한다.
    - 가짜 `uv`는 받은 인자, 환경 변수, 작업 폴더의 정의 파일을 기록하고 `.venv/pyvenv.cfg`와 `.venv/bin/python`을 만든다. 기존 `.venv`의 다른 파일은 남긴다. 실패, 대기, 중단을 지정할 수 있다.
    - 가짜 Python은 시험 실행에 답하고, 그 밖에는 넘겨받은 스크립트를 실행한다. 시작 실패와 다른 `sys.prefix`를 지정할 수 있다.
  - [x] T1.2 — setup.sh의 실패하는 시험을 작성한다
    - `scripts/harness-runtime-setup.test.sh`. 범위는 아래 완료 기준과 같다.
  - [x] T1.3 — 환경 정의 파일과 체크섬, .gitignore를 추가한다
    - `src/.harness/runtime/`의 `pyproject.toml`, `uv.lock`, `.python-version`, `definition.sha256`, `.gitignore`. 내용은 스펙 3.1을 따른다. `uv.lock`은 `uv lock`으로 만든다.
    - `.gitignore`의 패턴은 끝에 `/`를 붙이지 않은 `.venv`로 한다. `/`가 있으면 링크를 가리지 못한다.
  - [x] T1.4 — 준비 상태 판정과 시험 실행 함수를 setup.sh에 작성한다
    - 스펙 3.2. 인터프리터는 `sys.prefix`를 출력하기만 하고 비교는 셸이 한다.
    - 이어 붙일 파일 중 하나라도 읽지 못하면 준비 안 됨으로 처리한다.
  - [x] T1.5 — 잠금 안에서 도는 설치 과정을 구현한다
    - 스펙 3.3의 설치 과정 1–5, 잠금, uv 설정의 범위, uv 없음, Windows.
    - 자신의 위치는 링크를 풀지 않은 경로로 먼저 구해 `.harness`와 `.harness/runtime`이 링크인지 검사하고, 그 뒤에 실제 경로를 구한다.
    - 잠금은 폴더 자체에 걸고 폴더를 지우거나 잠금 파일을 만들지 않는 `lockf` 옵션을 쓴다. 잠금을 기다린 뒤 `setup.sh`가 사라진 경우도 0이 아닌 코드로 끝난다.
    - 실패할 때 stderr의 마지막 줄은 원인을 한 줄로 적는다. Story 7·8의 경고가 이 줄을 쓴다.
  - [x] T1.6 — 실제 uv로 정의 파일을 검사하는 시험을 작성한다
    - `scripts/harness-runtime-uv.test.sh`. `uv lock --check`와 `shasum -a 256 -c definition.sha256`. uv가 없으면 uv가 필요한 검사만 `SKIP`으로 출력한다.
- **Completion Criteria**:
  - [x] `bash scripts/harness-runtime-setup.test.sh`가 exit 0이며 다음을 포함한다.
    - 스펙 3.5 상태 표의 `setup.sh` 열, 세 경로(`.harness`, `.harness/runtime`, `.venv`)의 링크 거부와 링크 대상 불변
    - 다른 작업 폴더에서 실행, 공백과 작은따옴표가 든 경로
    - 설치 실패와 시험 실행 실패에서 `.venv`를 지우고 한 번만 다시 시도, 성공·실패 뒤 사본 폴더가 남지 않음
    - 네 파일(환경 정의 세 파일과 `definition.sha256`) 각각이 새 버전이거나 없는 경우를 기존 설치 유무마다 확인: uv 호출 0회, 기존 `.venv` 유지, 재실행 결과 동일
    - 설치 중 정의를 바꾼 경우, 바꿨다가 되돌린 경우, 일부만 바꾼 경우의 기록이 uv가 받은 정의와 같음. 이어서 `setup.sh`를 다시 실행해 준비 판정을 확인한다: 되돌려 사본과 같으면 준비됨(uv 호출 0회), 완결된 다른 정의이면 준비 안 됨(uv를 불러 다시 설치), 일부만 바뀌었으면 준비 안 됨(uv 호출 0회로 실패)
    - 스펙 3.3이 남기기로 한 환경 변수만 `uv`에 전달됨
    - 겹친 두 설치의 순서, 잠금 시간 초과, `lockf`가 없을 때 macOS와 Linux의 동작
    - uv 없음과 Windows에서 0이 아닌 코드와 안내
  - [x] uv가 설치된 환경에서 `bash scripts/harness-runtime-uv.test.sh`가 exit 0이고 출력에 `SKIP`이 없다.
  - [x] `bash -n src/.harness/runtime/setup.sh`가 exit 0이다.
  - [x] 실패한 모든 시험에서 stderr의 마지막 줄이 원인을 적은 한 줄이다(설치 시험이 확인).
- **Done**: f378c5e79c1e3b22edec32235c70c77d3b8287b6
- **Commit**: `feat(harness): 하네스 전용 Python 환경 정의와 설치 명령을 추가한다`

### [x] Story 2: `run.sh` 일반 실행
- **Type**: infra
- **Goal**: 하네스 Python 스크립트를 하네스 환경에서 실행하고 환경 실패와 스크립트 실패를 종료 코드로 구분한다.
- **Tasks**:
  - [x] T2.1 — 일반 실행의 실패하는 시험을 작성한다
    - `scripts/harness-runtime-run.test.sh`
  - [x] T2.2 — 인자 검사와 준비 상태 판정을 구현한다
    - `src/.harness/runtime/run.sh`. 스펙 3.4의 인자 규칙.
    - `--guard`는 이 Story에서는 지원하지 않는 인자로 보고 스펙 3.4의 보호 실행 인자 오류와 같은 코드(2)로 막는다.
    - 판정과 시험 실행 함수는 `setup.sh`의 것과 같은 본문을 쓴다. 공유 파일을 새로 만들지 않고, 두 본문이 같은지를 시험으로 확인한다.
  - [x] T2.3 — 자식 프로세스 실행과 비정상 종료 뒤의 재판정을 구현한다
    - `<script>`는 절대 경로로 넘겨 호출자의 작업 폴더를 유지한다. `exec`를 쓰면 재판정할 수 없으므로 쓰지 않는다.
    - 종료 코드는 스펙 3.4 표의 "일반" 열, 입출력은 입출력 표의 "일반" 열을 따른다.
  - [x] T2.4 — 스펙 3.3 형식의 복구 명령을 만드는 함수를 작성한다
- **Completion Criteria**:
  - [x] `bash scripts/harness-runtime-run.test.sh`가 exit 0이며 다음을 포함한다.
    - 스펙 3.4 종료 코드 표의 "일반" 열 전체: 0, 2, 그 밖의 코드, 신호, 스크립트가 낸 64와 78, 인자 오류
    - 스펙 3.5 상태 표의 `run.sh` 열
    - 네 파일(환경 정의 세 파일과 `definition.sha256`) 각각이 새 버전이거나 없는 경우를 기존 설치가 있을 때와 없을 때 모두 확인: exit 78, 스크립트와 `uv` 호출 0회
    - 준비 안 됨일 때 스크립트와 `uv`를 부르지 않음
    - stdin이 스크립트에 그대로 전달되고, stdout과 stderr가 섞이지 않고 스크립트가 끝나기 전에도 바로 전달됨
    - 하위 폴더에서 실행할 때 작업 폴더 유지, 스크립트의 자식 프로세스가 받는 환경 변수 불변
    - 실행 뒤 `.venv` 밖에 `__pycache__`가 없음
    - 설치의 첫 점검 중 실행 성공, 기록이 지워진 뒤 환경 실패, 실행 중 기록이 지워지고 exit 1이면 78, 재판정 전에 설치가 끝났으면 1, 두 경우 모두 exit 2는 2
    - 공백과 작은따옴표가 든 프로젝트 경로의 복구 명령을 그대로 실행하면 `setup.sh`가 실행됨
    - `--guard`를 준 실행은 스크립트를 부르지 않고 exit 2
    - `run.sh`와 `setup.sh`의 판정·시험 실행 함수 본문이 같음
  - [x] `bash -n src/.harness/runtime/run.sh`가 exit 0이다.
- **Done**: cbecb1d59a3af067f548dfb275a8bb45bf71e119
- **Commit**: `feat(harness): 하네스 Python 스크립트의 공통 실행 명령을 추가한다`

### [x] Story 3: `run.sh --guard` 보호 실행
- **Type**: infra
- **Goal**: 보호용 훅이 실행되지 못하거나 실패하면 정확한 복구 명령만 통과시키고 나머지를 막는다.
- **Tasks**:
  - [x] T3.1 — 보호 실행과 복구 명령 검사의 실패하는 시험을 작성한다
    - `scripts/harness-runtime-guard.test.sh`
  - [x] T3.2 — 입력 보관과 출력 보류를 구현한다
    - `src/.harness/runtime/run.sh`. 스펙 3.4 입출력 표의 `--guard` 열.
    - bash 3.2의 here-string과 heredoc은 임시 파일을 만들므로 보관한 입력은 파이프로 넘긴다.
    - 스크립트가 입력을 읽지 않고 끝나도 파이프를 쓰는 쪽의 실패가 아니라 스크립트의 종료 코드를 쓴다.
    - stdout은 `base64`로 바꿔 변수에 보관하고 돌려줄 때 되돌린다. bash 변수에 그대로 담으면 NUL과 끝 개행이 사라진다. 종료 코드는 파이프의 마지막 명령이 아니라 스크립트의 것을 쓴다.
  - [x] T3.3 — plutil을 쓰는 복구 명령 검사를 구현한다
    - 스펙 3.4의 복구 명령 검사. 값 끝의 개행이 명령 치환에서 사라져 통과하지 않도록 끝 표시를 붙여 보존한 뒤 비교한다. NUL은 bash 변수에 담을 수 없지만 `plutil`이 `\u0000`이 든 JSON을 오류로 거부하므로(2026-12-22 macOS에서 확인) 비교에 이르지 않고 막힌다.
  - [x] T3.4 — 막는 이유와 복구 명령 안내를 구현한다
- **Completion Criteria**:
  - [x] `bash scripts/harness-runtime-guard.test.sh`가 exit 0이며 다음을 포함한다.
    - 스펙 3.4 종료 코드 표의 `--guard` 열 전체
    - 스펙 3.6의 보호 실행 항목 전체. JSON 거부 응답과, NUL과 끝 개행이 든 출력의 stdout은 바이트 단위로 같음
    - 스펙 3.6의 복구 명령 검사 항목 전체를 환경 실패와 스크립트 실패 양쪽에서 확인
    - 상대 경로로 쓴 복구 명령, 문자열이 아닌 필드, 복구 명령 뒤에 `\u0000`을 붙인 값, `plutil` 없음은 환경 실패와 스크립트 실패 모두에서 exit 2
    - 준비 안 됨, 정의 불일치, 시작하지 못하는 Python, 다른 `sys.prefix`마다 복구 명령만 통과
    - 실행 중 기록만 지워지고 exit 1이면 복구 명령 검사, exit 2면 2
    - 보관한 입력이 파일을 거치지 않음: 스크립트가 실행 중에 자신의 stdin이 파이프이고 `TMPDIR`과 작업 폴더에 새 파일이 없음을 기록하며, `run.sh`에 `mktemp`, `<<`, `<<<`가 없음. bash 3.2의 here-string은 만들자마자 이름을 지운 파일로 입력을 넘기므로 폴더 목록만으로는 잡지 못한다
    - 환경 실패에서는 이유와 복구 명령을, 스크립트 실패에서는 이유를 stderr에 알림
  - [x] `bash scripts/harness-runtime-run.test.sh`가 exit 0이다. Story 2의 `--guard` 미지원 사례는 이 Story에서 지운다.
- **Done**: 30db9ae8dc9092ea4155fd0587104b6cce4c60ce
- **Commit**: `feat(harness): 보호용 훅을 위한 실행 모드를 추가한다`

### [x] Story 4: 실제 uv로 격리 확인
- **Type**: infra
- **Goal**: 프로젝트 종류와 uv 설정에 관계없이 같은 환경이 설치되고 실행되는지 실제 uv로 확인한다.
- **Tasks**:
  - [x] T4.1 — Node, Python, 혼합 프로젝트 모양의 격리 시험을 추가한다
    - `scripts/harness-runtime-uv.test.sh`. 사용자 uv 설정은 임시 폴더의 `XDG_CONFIG_HOME`으로 바꿔 실제 설정을 건드리지 않는다.
    - 활성화된 가상환경, 프로젝트를 가리키는 `PYTHONPATH`와 `PYTHONHOME`, 프로젝트의 `json.py`를 함께 둔다.
  - [x] T4.2 — 하네스 값과 충돌하는 uv 설정 시험을 추가한다
    - 프로젝트 `uv.toml`, 사용자 uv 설정, `UV_*` 변수를 하나씩 충돌시킨다.
  - [x] T4.3 — 시험이 드러낸 setup.sh와 run.sh의 결함을 고친다
    - 결함이 없으면 고치지 않는다. 고치면 가짜 `uv` 시험에도 사례를 더한다.
- **Completion Criteria**:
  - [x] uv가 설치된 환경에서 `bash scripts/harness-runtime-uv.test.sh`가 exit 0이고 출력에 `SKIP`이 없으며 다음을 포함한다.
    - 세 프로젝트 모양에서 `sys.prefix`가 하네스 `.venv`이고 Python이 3.13이며 표준 `json`이 로드됨
    - 충돌 설정마다 설치 위치, Python 버전, 설치된 패키지가 기준 설치와 같음
    - 설치와 실행 전후로 프로젝트의 `package.json`, `pyproject.toml`, lock 파일이 바이트 단위로 같음
  - [x] 시험이 `PATH`에서 uv를 뺀 채 자신을 실행한 경우 `SKIP`을 출력하고 exit 0임을 확인한다.
  - [x] `bash scripts/harness-runtime-setup.test.sh`, `bash scripts/harness-runtime-run.test.sh`, `bash scripts/harness-runtime-guard.test.sh`가 각각 exit 0이다.
- **Done**: 4c9db3d6632393ecdd7bf948a7c9d6e62153115e
- **Commit**: `test(harness): 실제 uv로 하네스 환경의 격리를 확인한다`

### [x] Story 5: 배포 복사와 매니페스트에서 `.venv` 제외
- **Type**: infra
- **Goal**: 가상환경이 배포 복사, 백업, 매니페스트에 들어가지 않게 한다.
- **Tasks**:
  - [x] T5.1 — 제외 목록과 두 복사 경로의 실패하는 시험을 작성한다
    - `src/.harness/scripts/deploy-manifest.test.js`: `list-excludes`의 고정 목록, `list-src`, `read-files`
    - `scripts/verify-deploy-parity.sh`: S3·S4의 입력에 원본 `src/.harness/runtime/.venv`와 대상 `.harness/runtime/.venv`를 더한다. 대상에는 `.harness/runtime/setup.sh`도 두어 Story 7의 소유권 확인을 통과하게 한다.
  - [x] T5.2 — 세 제외 목록에 .harness/runtime/.venv를 추가한다
    - `src/.harness/scripts/deploy-manifest.js`의 `EXCLUDE_PATTERNS`, `scripts/deploy-harness.sh`의 `COMMON_RSYNC_OPTS`와 `apply_excludes`
    - 끝에 `/`를 붙이지 않는다. 붙이면 링크인 `.venv`가 제외되지 않는다.
    - cp 경로는 배포와 백업 모두 `.harness/runtime/.venv`를 뺀 항목만 골라 임시 stage에 복사하고, 완성된 결과만 대상이나 백업 폴더로 옮긴다. 복사한 뒤 지우면 중간에 끊겼을 때 `.venv`가 남는다. `.harness`나 `.harness/runtime`이 링크이면 안을 고르지 않고 링크만 복사한다. 대상에는 `apply_excludes`를 호출하지 않는다.
    - `apply_excludes`는 `.harness`나 `.harness/runtime`이 링크이면 그 링크를 거쳐 지우지 않는다. 기존 `.claude` 링크 처리와 같은 이유다.
- **Completion Criteria**:
  - [x] `node --test "src/.harness/scripts/deploy-manifest.test.js"`가 exit 0이다.
  - [x] `bash scripts/deploy-harness.test.sh`가 exit 0이다. (j)가 rsync와 매니페스트의 제외 목록이 같음을 확인한다.
  - [x] rsync가 있는 macOS에서 `bash scripts/verify-deploy-parity.sh`가 exit 0이고 모든 parity가 `PASS`다. S3은 rsync와 cp 모두에서 원본 `.venv`를 복사하지 않고, 대상 `.venv`의 내용을 유지하고, 백업과 매니페스트에 `.venv`가 없음을 확인한다.
  - [x] `scripts/deploy-harness.test.sh`가 다음도 확인한다.
    - 원본과 대상의 `.venv`가 각각 다른 폴더를 가리키는 링크일 때, rsync와 cp 배포 모두 원본 링크를 복사하지 않고, 대상 링크와 두 링크가 가리키는 폴더가 그대로이며, 백업과 매니페스트에 `.venv`가 없음
    - `apply_excludes`를 스크립트에서 추출해 직접 불렀을 때, `.harness`가 링크인 경우와 `.harness/runtime`이 링크인 경우 모두 링크가 가리키는 폴더의 `.venv` 내용이 그대로임
    - 대상에 `.venv`가 있을 때 cp 배포와 cp 백업의 복사를 각각 중간에 실패시키면, 임시 stage와 백업 폴더에 `.venv`가 없고 대상의 `.venv`가 그대로임. `.venv`가 폴더인 경우와 링크인 경우를 모두 확인
- **Done**: 1da4da7c53e91f63e46397bef2f302a8307f1c82
- **Commit**: `feat(harness): 배포 복사와 매니페스트에서 가상환경을 제외한다`

### [x] Story 6: 배포 해제가 가상환경을 지움
- **Type**: infra
- **Goal**: 배포 해제가 설치와 겹쳐도 하네스의 `.venv`를 남기지 않고 하네스의 것이 아닌 `.venv`는 보존한다.
- **Tasks**:
  - [x] T6.1 — 배포 해제의 실패하는 시험을 작성한다
    - `scripts/undeploy-harness.test.sh`를 새로 만든다. 저장소 사본에서 실행하고, `undeploy-harness.sh`가 읽는 루트 `.harness` 헬퍼는 기존 배포 시험 (i)처럼 `src/.harness`를 복사해 둔다.
  - [x] T6.2 — 링크 검사와 소유권 판정을 추가한다
    - `scripts/undeploy-harness.sh`. 스펙 3.5의 소유권과 배포 해제.
  - [x] T6.3 — 설치와 같은 잠금 안에서 삭제하도록 바꾼다
    - 잠금 전에 매니페스트와 `setup.sh`의 존재를 읽어 잠금이 필요한지만 정한다. 이 결과로 지우지 않는다.
    - 잠금을 얻은 뒤 매니페스트, 링크 여부, 소유권을 다시 읽어 지울 대상을 정하고, 매니페스트를 지울 때까지 잠금을 유지한다. 그 사이 매니페스트가 사라졌으면 아무것도 지우지 않고 중단한다. 잠금 조건은 스펙 3.5, `lockf`가 없을 때는 스펙 3.3을 따른다.
    - Windows(Git Bash)에는 `lockf`가 없고 `setup.sh`도 설치하지 않으므로 경고하고 잠금 없이 진행해 지금의 배포 해제를 유지한다.
  - [x] T6.4 — .venv를 가장 먼저 지우고 실패하면 멈추게 한다
    - 소유권이 하네스에 있으면 매니페스트에 `setup.sh`가 없어도 잠금을 풀기 전에 `.harness/runtime/setup.sh`를 기존 백업 설정(`--no-backup` 포함)에 따라 백업하고 지운다. 배포가 파일 복사와 매니페스트 기록 사이에 끊기면 이 상태가 된다. 남겨 두면 해제를 기다리던 설치가 Story 1의 존재 확인을 통과해 `.venv`를 다시 만든다.
    - dry-run의 빈 폴더 예측에도 지울 `.venv`를 반영한다.
- **Completion Criteria**:
  - [x] `bash scripts/undeploy-harness.test.sh`가 exit 0이며 다음을 포함한다.
    - 스펙 3.5 상태 표의 배포 해제 열. 하네스의 것이 아닌 `.venv`와 링크 대상은 내용이 그대로임
    - `setup.sh`가 없고 매니페스트에만 기록된 경우에도 잠금을 얻고 `.venv`를 지움
    - 잠금을 기다리는 동안 매니페스트의 내용이 바뀌면 바뀐 내용으로 지우고, 매니페스트가 사라지면 아무것도 지우지 않고 0이 아닌 코드
    - `setup.sh`는 있고 매니페스트에는 없는 경우: 해제가 성공하고, 해제를 기다리던 설치가 0이 아닌 코드로 끝나며, `setup.sh`와 `.venv`가 남지 않고, 백업의 `setup.sh`가 지우기 전 내용과 같음
    - `.harness`나 `.harness/runtime`이 링크이거나 매니페스트가 없으면 아무것도 지우지 않고 0이 아닌 코드
    - `.venv` 삭제가 실패하면 매니페스트와 다른 파일이 남고, 원인을 없앤 뒤 재실행으로 끝남
    - `.venv` 안의 링크가 가리키는 파일은 남음
    - 진행 중인 설치를 기다림, 해제를 기다리던 설치가 `.venv`를 다시 만들지 않고 실패함, 잠금 시간 초과 때 아무것도 지우지 않음
    - 소유권이 하네스에 있고 `.harness/runtime`이 실제 폴더이면 `.venv`가 없어도 잠금을 얻고, 소유권이 없으면 잠그지 않고 나머지를 해제함
    - `lockf`가 없을 때 macOS는 실패, Linux와 Windows는 경고 후 진행
    - dry-run은 잠그지 않고 아무것도 바꾸지 않으며 지울 경로를 출력함. `.venv`가 마지막 항목인 `.harness/runtime`을 지울 빈 폴더로 예측함
    - 백업에 `.venv`가 없음
  - [x] `bash scripts/deploy-harness.test.sh`가 exit 0이다. 기존 배포 해제 시험 (i)을 포함한다.
- **Done**: 4bdc4a5788cf96b11788084b9219af100ec8dd60
- **Commit**: `feat(harness): 배포 해제가 하네스 가상환경을 지운다`

### [x] Story 7: 배포가 소유권을 확인하고 환경을 설치함
- **Type**: infra
- **Goal**: 자기 동기화와 외부 배포가 남의 `.venv`를 건드리지 않고 하네스 환경을 설치한다.
- **Tasks**:
  - [x] T7.1 — 배포 시험이 가짜 uv를 쓰게 한다
    - `scripts/deploy-harness.test.sh`의 `run_deploy`와 `scripts/verify-deploy-parity.sh`. 가짜 `uv`를 `PATH` 맨 앞에 두며, rsync를 숨기는 shim도 그 `uv`를 고르게 한다.
    - parity의 트리 비교에서 `.harness/runtime/.venv`를 뺀다. `pyvenv.cfg` 같은 설치 결과는 경로에 따라 다르다. S3의 대상 `.venv`에는 설치 기록이 없으므로 가짜 `uv`가 불린다. `setup.sh`는 uv를 부르기 전에 `.venv`를 지우므로, 시험용 `setup.sh`가 불린 시점의 대상 `.venv`를 복사해 두고 S3은 이 기록을 배포 전과 비교해 복사·백업 단계의 보존을 설치 결과와 따로 확인한다.
  - [x] T7.2 — 소유권과 설치 연동의 실패하는 시험을 작성한다
    - `scripts/deploy-harness-runtime.test.sh`를 새로 만든다.
  - [x] T7.3 — 파일을 바꾸기 전에 링크와 소유권을 확인한다
    - `scripts/deploy-harness.sh`. 대상 폴더 생성, 백업, 옛 파일 정리보다 앞에 둔다.
    - 중단 메시지에 스펙 3.5의 옛 버전으로 되돌리기 절차를 넣는다.
    - dry-run에서 충돌을 찾으면 이유를 알리고 실제 배포와 같은 0이 아닌 코드로 끝낸다.
  - [x] T7.4 — 매니페스트 기록 뒤 대상의 setup.sh를 실행한다
    - 실패하면 `[deploy-harness] warning: runtime setup failed`로 시작하는 한 줄에 `setup.sh`의 마지막 stderr 줄과 복구 명령을 넣는다. Story 8이 이 접두를 읽는다.
    - dry-run은 실행할 명령만 알린다.
- **Completion Criteria**:
  - [x] `bash scripts/deploy-harness-runtime.test.sh`가 exit 0이며 다음을 포함한다.
    - 스펙 3.5 상태 표의 배포 열을 외부 배포에서, 소유권 중단과 설치를 자기 동기화에서도 확인
    - 소유권 중단은 대상의 모든 파일을 바꾸지 않고 되돌리기 절차를 출력함
    - `.harness`가 링크인 경우와 `.harness/runtime`이 링크인 경우, rsync와 cp 배포 모두 복사 전에 0이 아닌 코드로 끝나며 백업이 생기지 않고 대상과 링크가 가리키는 폴더가 그대로임
    - 설치가 불린 시점에 새 매니페스트가 있고 `.harness/runtime/setup.sh`가 기록돼 있음. 매니페스트 기록이 실패하면 설치를 부르지 않음
    - 설치 실패와 uv 없음에서 배포가 exit 0이고 경고 한 줄에 원인과 복구 명령이 있음
    - 네 파일 각각이 섞인 정의를 재배포하면 설치됨
    - 정의가 같으면 준비된 환경에서 `uv` 호출이 0회, 바뀌면 다시 설치
    - 런타임 배포, 옛 배포본 배포, 재배포를 이어서 하면 재배포가 중단되고 `.venv`를 지우면 완료됨
    - dry-run은 대상과 `.venv`를 바꾸지 않고 `uv`를 부르지 않으며, 충돌 때 0이 아닌 코드로 끝남. 충돌이 없으면 실행할 `setup.sh` 명령을 자기 동기화와 외부 배포에서 모두 출력함
    - `.venv/.gitignore`가 생기기 전에 끊긴 설치를 자기 동기화와 외부 배포에서 만들어도 `git status --porcelain --untracked-files=all`에 `.venv` 아래 파일이 없고, 대상에 `.venv` 규칙이 든 `.harness/runtime/.gitignore`가 있음
  - [x] `bash scripts/deploy-harness.test.sh`가 exit 0이다.
  - [x] rsync가 있는 macOS에서 `bash scripts/verify-deploy-parity.sh`가 exit 0이고 모든 parity가 `PASS`다. S3은 rsync와 cp 모두에서 설치가 처음 불린 시점의 대상 `.venv`가 배포 전과 같고, 원본의 `.venv`가 복사되지 않았으며, 백업과 매니페스트에 `.venv`가 없음을 확인한다.
  - [x] `bash scripts/undeploy-harness.test.sh`가 exit 0이다.
- **Done**: 3df752d0d8eb7cf9113830337d44efa2d46b9507
- **Commit**: `feat(harness): 배포할 때 하네스 Python 환경을 설치한다`

### [x] Story 8: worktree 준비가 환경을 설치함
- **Type**: infra
- **Goal**: 새 worktree가 자기 하네스 환경을 갖고 설치 실패가 사용자에게 보이게 한다.
- **Tasks**:
  - [x] T8.1 — worktree의 실패하는 시험을 작성하고 가짜 uv를 쓰게 한다
    - `src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`. 이 파일은 프로젝트에 배포되므로 `scripts/`의 도우미를 쓰지 않고 가짜 `uv`를 직접 만든다.
    - 원본 저장소 사례는 `git archive HEAD`로 만들므로 Story 7이 커밋된 뒤에 실행해야 새 배포 스크립트를 시험한다.
  - [x] T8.2 — .harness 복사에서 .venv를 뺀다
    - `src/.claude/skills/wf-worktree-context/scripts/provision.sh` 3단계. `.harness/runtime/.venv`를 뺀 항목만 골라 worktree 루트의 임시 폴더에 복사한 뒤, 이름을 바꿔 `.harness`로 옮긴다. 같은 폴더 안이라 볼륨이 갈리지 않아 이름 바꾸기가 한 번에 끝난다. 최종 위치에 바로 복사하면, 끊긴 실행을 다시 할 때 `.harness`가 있다고 보고 건너뛰어 불완전한 사본이 남는다. 시작할 때 이전 실행이 남긴 임시 사본을 지운다.
    - 복사는 worktree에 `.harness`가 아예 없을 때만 한다. 지금의 `-e` 검사는 끊어진 링크를 없는 것으로 보므로 링크 여부도 함께 검사한다.
    - `.harness`나 `.harness/runtime`이 링크로 복사되면 그 링크를 거쳐 아무것도 지우지 않는다.
  - [x] T8.3 — .harness가 준비된 뒤 setup.sh를 실행한다
    - 실행 조건은 스펙 3.5. 생성물을 만드는 7단계에 두고, 실패하면 `[7] WARN `으로 시작하는 한 줄에 원인과 복구 명령을 넣는다.
  - [x] T8.4 — worktree 시작 안내가 배포의 설치 경고도 보여 주게 한다
    - `src/.claude/skills/flow-worktree/SKILL.md` S3은 성공한 준비의 로그를 지우고 `[7] WARN ` 줄만 남긴다. `INSTALL_WARN` 추출에 Story 7의 `[deploy-harness] warning: runtime setup failed` 접두를 더하고 값 설명을 고친다. `version`을 1 올린다.
  - [x] T8.5 — worktree 스킬의 준비 표에 런타임 환경을 추가한다
    - `src/.claude/skills/wf-worktree-context/SKILL.md`. 새 문장은 영어로 쓰고 `version`을 1 올린다.
- **Completion Criteria**:
  - [x] `bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`가 exit 0이고 출력에 `SKIP harness-source cases`가 없으며 다음을 포함한다.
    - 원본 저장소: 소유권 중단 때 0이 아닌 코드와 완료 표식 없음, `.venv`를 치운 뒤 재실행으로 완료, 첫 실행에서 `setup.sh` 호출 1회
    - 다른 프로젝트: `.venv`를 뺀 복사, git이 추적하는 `.harness`, 이미 복사된 `.harness`에서 설치
    - 복사 중간과 이름을 바꾸기 직전에 각각 끊기면 worktree에 `.harness`가 없고 임시 사본에도 `.venv`가 없으며, 다시 실행하면 main의 `.venv`가 복사되지 않은 채 완료되며 임시 사본이 남지 않음. main의 `.venv`는 그대로임
    - main의 `.harness/runtime`이 링크이면 링크가 가리키는 폴더의 `.venv` 내용이 그대로이고, 설치 실패를 경고한 뒤 exit 0
    - worktree의 `.harness`가 끊어진 링크이면 복사와 설치를 하지 않고 링크를 그대로 둠
    - `.harness`가 링크이거나 `setup.sh`가 없는 옛 버전이면 실행하지 않음. main의 `.venv`는 내용이 그대로임
    - 두 경로에서 uv가 없을 때 exit 0과 원인·복구 명령이 든 경고
    - `.venv/.gitignore`가 생기기 전에 끊긴 설치에서도 worktree의 `git status`에 `.venv` 아래 파일이 없고, worktree에 `.venv` 규칙이 든 `.harness/runtime/.gitignore`가 있음
  - [x] 같은 시험이 `flow-worktree/SKILL.md`의 `INSTALL_WARN` 추출 줄을 읽어 두 경고 접두를 모두 고르는지 확인하고, 이 저장소에서 실행한 출력에 이 사례의 통과가 있다. 하네스 원본 저장소에서 그 파일이나 추출 줄을 읽지 못하면 실패로 처리하고, 배포된 프로젝트에 그 파일이 없을 때만 이 사례를 `SKIP`한다.
  - [x] `node src/.harness/scripts/i18n-check.js`와 `node --test "src/.harness/scripts/i18n-check.test.js"`가 각각 exit 0이다.
  - [x] `git diff HEAD -- src/.claude/skills/wf-worktree-context/SKILL.md src/.claude/skills/flow-worktree/SKILL.md`에서 두 파일의 `version`이 각각 1 올랐다.
- **Done**: 89a097adf6fb4411295972a3dc590a63eb7eb8b6
- **Commit**: `feat(skill): worktree를 준비할 때 하네스 Python 환경을 설치한다`

### [ ] Story 9: 참조 문서와 루트 동기화
- **Type**: config
- **Goal**: 실행·복구·되돌리기 방법을 참조 문서에 남기고 이 저장소의 루트 사본에 환경을 설치한다.
- **Tasks**:
  - [ ] T9.1 — 런타임 참조 문서를 작성한다
    - `docs/specs/infrastructure/harness-uv-runtime.md`. 실행 방법, 종료 코드, 준비 상태, 복구 명령, 지원 플랫폼을 구현 기준으로 적는다.
    - 스펙이 참조 문서에 적도록 한 두 안내를 넣는다: 옛 버전으로 되돌린 뒤 `.venv` 정리(3.5), 부모 uv workspace의 `exclude`(5장).
  - [ ] T9.2 — 기존 참조 문서에서 달라진 내용을 고친다
    - `docs/specs/README.md`의 목록, `docs/specs/infrastructure/deploy-manifest.md`의 제외 목록과 배포 흐름, `docs/specs/worktree-provisioning.md`의 `.harness` 복사와 설치
  - [ ] T9.3 — 구현 중인 체크아웃에서 자기 동기화를 실행하고 확인한다
    - `bash scripts/deploy-harness.sh`. 루트 사본은 git이 무시하므로 커밋에 들어가지 않는다. 동기화가 바꾼 추적 파일이 있으면 원인을 확인하고 이 커밋에 섞지 않는다.
- **Completion Criteria**:
  - [ ] `grep -n -e 'members' -e 'exclude' -e '.harness/runtime/.venv' docs/specs/infrastructure/harness-uv-runtime.md`가 exit 0이고 T9.1의 두 안내가 출력에 있다.
  - [ ] 참조 문서의 실행 방법, 종료 코드, 준비 상태, 복구 명령, 지원 플랫폼을 스펙 3.2–3.4와 `setup.sh`·`run.sh`에 항목별로 대조해 다른 곳이 없다. 문서에 적은 실행 명령의 형식은 Story 2의 시험이 쓰는 호출 형식과 같다.
  - [ ] `grep -n 'infrastructure/harness-uv-runtime.md' docs/specs/README.md`가 exit 0이다.
  - [ ] `grep -n '.harness/runtime/.venv' docs/specs/infrastructure/deploy-manifest.md docs/specs/worktree-provisioning.md`가 두 파일의 줄을 모두 출력한다.
  - [ ] uv가 설치된 환경에서 자기 동기화가 exit 0이고 설치 경고가 없으며, 이어서 실행한 `bash .harness/runtime/setup.sh`가 exit 0이다.
  - [ ] `git status --porcelain --untracked-files=all`에 `.harness/` 아래 파일이 없다.
- **Commit**: `docs(docs): 하네스 Python 환경의 실행과 복구 방법을 적는다`
