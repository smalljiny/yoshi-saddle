#!/usr/bin/env bash
#
# setup.sh — 하네스 전용 Python 환경(.venv)을 설치하고 복구한다.
#
# 사용법: bash <path>/.harness/runtime/setup.sh   (인자 없음, 작업 폴더와 무관)
#
# 이미 준비된 환경이면 아무것도 바꾸지 않는다. 실패하면 0이 아닌 코드로 끝나고 stderr 의 마지막 줄에
# 원인을 한 줄로 적는다. 배포와 worktree 준비의 경고가 그 줄을 쓴다.

set -uo pipefail

LOCK_TIMEOUT=300

note() { printf 'harness-runtime setup: %s\n' "$*" >&2; }
# 안내는 note 로 먼저 쓰고, 원인은 항상 die 로 마지막에 한 줄만 쓴다.
die() { note "error: $*"; exit 1; }

# 준비 상태 판정: Python 을 실행하지 않는다. run.sh 의 같은 이름 함수와 본문이 같아야 한다 (시험이 확인한다).
runtime_ready() {
  local dir="$1" venv="$1/.venv" file
  [ ! -L "$venv" ] && [ -d "$venv" ] || return 1
  [ -f "$venv/bin/python" ] && [ -x "$venv/bin/python" ] || return 1
  for file in "$dir/pyproject.toml" "$dir/uv.lock" "$dir/.python-version" "$dir/definition.sha256" \
    "$venv/pyvenv.cfg" "$venv/harness-definition"; do
    [ -f "$file" ] && [ -r "$file" ] || return 1
  done
  cat "$dir/pyproject.toml" "$dir/uv.lock" "$dir/.python-version" "$dir/definition.sha256" "$venv/pyvenv.cfg" |
    cmp -s - "$venv/harness-definition"
}

# 시험 실행: 인터프리터는 sys.prefix 를 출력하기만 하고 비교는 셸이 한다. run.sh 와 본문이 같아야 한다.
runtime_probe() {
  local venv="$1/.venv" expected actual
  expected="$(cd -P -- "$venv" && pwd -P)" || return 1
  actual="$("$venv/bin/python" -E -s -B -c \
    'import os, sys; sys.stdout.buffer.write(os.fsencode(sys.prefix))' </dev/null)" || return 1
  [ -n "$actual" ] || return 1
  actual="$(cd -P -- "$actual" && pwd -P)" || return 1
  [ "$actual" = "$expected" ]
}

# 링크가 가리키는 다른 프로젝트의 환경을 바꾸지 않는다. 링크를 풀지 않은 경로로 검사한다.
refuse_links() {
  local path
  for path in "$(dirname -- "$LOGICAL_DIR")" "$LOGICAL_DIR" "$LOGICAL_DIR/.venv"; do
    [ ! -L "$path" ] || die "$path is a symbolic link; remove the link and run setup again"
  done
}

# 폴더 자체를 잠근다. 잠금 파일을 만들지 않고, 이 셸(과 자식 uv)이 끝나면 풀린다.
acquire_lock() {
  local code=0
  if [ ! -x /usr/bin/lockf ]; then
    [ "$PLATFORM" != Darwin ] || die '/usr/bin/lockf is missing, so the setup cannot be locked'
    note 'warning: lockf is missing; continuing without a lock, so overlapping setups are not protected'
    return 0
  fi
  exec 9<"$RUNTIME_DIR" || die "cannot open $RUNTIME_DIR"
  /usr/bin/lockf -s -t "$LOCK_TIMEOUT" 9 || code=$?
  case "$code" in
    0) ;;
    75) die "another setup or undeploy kept the lock on $RUNTIME_DIR for $LOCK_TIMEOUT seconds" ;;
    *) die "cannot lock $RUNTIME_DIR (lockf exit $code)" ;;
  esac
  # 기다리는 동안 배포 해제와 재배포가 폴더를 새로 만들었으면 이 잠금은 지금의 폴더를 보호하지 않는다.
  [ -d "$RUNTIME_DIR" ] || die "setup.sh was removed from $RUNTIME_DIR while waiting for the lock"
  [ "$(/usr/bin/stat -f '%d:%i' <&9)" = "$(/usr/bin/stat -f '%d:%i' "$RUNTIME_DIR")" ] ||
    die "$RUNTIME_DIR was replaced while waiting for the lock; run setup again"
}

# 환경 정의의 사본을 프로젝트 밖에 만든다. 이후에는 사본만 쓴다.
copy_definition() {
  local base file parent
  base="$(CDPATH='' cd -P -- "${TMPDIR:-/tmp}" 2>/dev/null && pwd -P)" || base=/tmp
  # 임시 폴더가 프로젝트 안이면 uv 가 프로젝트의 uv.toml 을 읽게 된다. 대소문자만 다른 경로도 잡도록
  # 문자열이 아니라 같은 폴더인지로 비교한다.
  parent="$base"
  while [ "$parent" != / ]; do
    if [ "$parent" -ef "$PROJECT_DIR" ]; then base=/tmp; break; fi
    parent="$(dirname -- "$parent")"
  done
  COPY_DIR="$(mktemp -d "$base/harness-runtime.XXXXXX")" || die "cannot create a temporary folder in $base"
  for file in pyproject.toml uv.lock .python-version definition.sha256; do
    [ ! -f "$RUNTIME_DIR/$file" ] || cp "$RUNTIME_DIR/$file" "$COPY_DIR/$file" || return 1
  done
}

# 사본이 완결된 정의인지 본다. 체크섬 파일의 줄이 빠진 경우도 잡도록 전체를 비교한다.
definition_complete() (
  cd -- "$COPY_DIR" || exit 1
  for file in pyproject.toml uv.lock .python-version definition.sha256; do
    [ -f "$file" ] || exit 1
  done
  shasum -a 256 pyproject.toml uv.lock .python-version | cmp -s - definition.sha256
)

# uv 가 읽는 환경 변수를 정리한다. 캐시·네트워크·인증·저장소 관련 변수만 남긴다.
clean_environment() {
  local name
  unset VIRTUAL_ENV PYTHONPATH PYTHONHOME
  for name in ${!UV_@}; do
    case "$name" in
      UV_CACHE_DIR|UV_PYTHON_INSTALL_DIR|UV_PYTHON_INSTALL_MIRROR|UV_DEFAULT_INDEX|UV_INDEX|UV_KEYRING_PROVIDER) ;;
      UV_NATIVE_TLS|UV_SYSTEM_CERTS|UV_OFFLINE) ;;
      UV_INDEX_*|UV_HTTP_*) ;;
      *) unset "$name" ;;
    esac
  done
  # uv 는 사본 폴더에서 실행하므로 상대 경로를 호출한 폴더 기준으로 바꾼다. 그대로 두면 Python 이
  # 사본 안에 설치됐다가 사본과 함께 지워진다.
  for name in UV_CACHE_DIR UV_PYTHON_INSTALL_DIR; do
    case "${!name:-/}" in /*) ;; *) export "$name=$PWD/${!name}" ;; esac
  done
  export UV_PROJECT_ENVIRONMENT="$RUNTIME_DIR/.venv"
}

# uv 를 부르기 전에 항상 .venv 를 지운다. pyvenv.cfg 를 잃은 .venv 의 Python 은 공용 Python 으로 돌아서,
# uv 가 그 위에 동기화하면 다른 프로젝트도 쓰는 공용 Python 의 패키지를 지운다. uv 는 이 판정을 캐시하므로
# pyvenv.cfg 가 있는지만 봐서는 막지 못한다.
install_environment() {
  local attempt cause=''
  for attempt in 1 2; do
    rm -rf -- "${RUNTIME_DIR:?}/.venv" || die "cannot remove $RUNTIME_DIR/.venv"
    if ! (cd -- "$COPY_DIR" && uv sync --frozen --python-preference only-managed) </dev/null >&2; then
      cause='uv sync failed; if the uv output is not shown above, run setup.sh again to see it'
    elif ! runtime_probe "$RUNTIME_DIR"; then
      cause='the installed Python does not start in the harness environment'
    else
      return 0
    fi
    [ "$attempt" -eq 2 ] || note "warning: $cause; trying once more"
  done
  die "$cause"
}

# 이름을 바꿔 남기므로 끊겨도 불완전한 기록이 생기지 않는다.
write_record() {
  local venv="$RUNTIME_DIR/.venv" temp="$RUNTIME_DIR/.venv/harness-definition.tmp"
  (cd -- "$COPY_DIR" && cat pyproject.toml uv.lock .python-version definition.sha256 "$venv/pyvenv.cfg") > "$temp" &&
    mv -f -- "$temp" "$venv/harness-definition"
}

main() {
  [ "$#" -eq 0 ] || die "setup.sh takes no arguments (got: $1)"
  PLATFORM="$(uname -s)"
  case "$PLATFORM" in
    MINGW*|MSYS*|CYGWIN*) die 'the harness Python environment does not support Windows' ;;
  esac

  LOGICAL_DIR="$(CDPATH='' cd -L -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -L)" || die 'cannot find the folder of setup.sh'
  refuse_links
  RUNTIME_DIR="$(cd -P -- "$LOGICAL_DIR" && pwd -P)" || die "cannot open $LOGICAL_DIR"
  PROJECT_DIR="$(cd -P -- "$RUNTIME_DIR/../.." && pwd -P)" || die "cannot find the project folder of $RUNTIME_DIR"
  COPY_DIR=''
  trap '[ -z "$COPY_DIR" ] || rm -rf -- "$COPY_DIR"' EXIT
  trap 'note "error: interrupted by SIGHUP"; exit 129' HUP
  trap 'note "error: interrupted by SIGINT"; exit 130' INT
  trap 'note "error: interrupted by SIGTERM"; exit 143' TERM

  acquire_lock
  [ -f "$RUNTIME_DIR/setup.sh" ] || die "setup.sh was removed from $RUNTIME_DIR while waiting for the lock"
  refuse_links
  if runtime_ready "$RUNTIME_DIR" && runtime_probe "$RUNTIME_DIR"; then
    return 0
  fi

  [ ! -d "$RUNTIME_DIR/.venv" ] || rm -rf -- "${RUNTIME_DIR:?}/.venv/harness-definition" || die "cannot remove the old install record in $RUNTIME_DIR/.venv"
  copy_definition || die "cannot copy the environment definition in $RUNTIME_DIR"
  if ! definition_complete; then
    note 'deploy the harness again to restore the definition files.'
    note 'guarded hooks also block the deploy command, so run it in your own terminal.'
    die "the environment definition in $RUNTIME_DIR is incomplete or mixed from two versions"
  fi
  if ! command -v uv >/dev/null 2>&1; then
    note 'install uv first: https://docs.astral.sh/uv/getting-started/installation/ (macOS: brew install uv)'
    die 'uv is not installed or not on PATH'
  fi

  clean_environment
  install_environment
  write_record || die "cannot write the install record in $RUNTIME_DIR/.venv"
  runtime_ready "$RUNTIME_DIR" ||
    note 'warning: the environment definition changed during the setup; run setup again'
  return 0
}

# 배포가 실행 중인 이 파일을 덮어써도 되도록, 전체를 읽은 뒤에 시작하고 바로 끝낸다.
main "$@"; exit
