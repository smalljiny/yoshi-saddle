#!/usr/bin/env bash
#
# run.sh — 하네스 Python 스크립트를 하네스 전용 환경에서 실행한다.
#
# 사용법: bash <path>/.harness/runtime/run.sh <script> [args...]
#   <script>  .harness/runtime/ 기준 상대 경로. 절대 경로와 .. 는 거부한다.
#
# 종료 코드: 스크립트의 코드를 그대로 쓴다(신호는 128+번호). 예약 코드는 둘이다.
#   64  인자 오류        78  환경 실패 (stderr 에 복구 명령을 알린다)
# 스크립트가 64나 78로 실패하면 1로 바꾼다. 실행 중에는 설치하거나 네트워크를 쓰지 않는다.
#
# 스크립트를 실행하는 동안 살아 있는 변수에는 HR_ 를 붙인다. bash 는 호출자가 export 한 변수와 이름이
# 같으면 새 값도 export 하므로, 접두가 없으면 스크립트가 받는 환경 변수가 바뀔 수 있다.

set -uo pipefail

note() { printf 'harness-runtime run: %s\n' "$*" >&2; }

# 준비 상태 판정: Python 을 실행하지 않는다. setup.sh 의 같은 이름 함수와 본문이 같아야 한다 (시험이 확인한다).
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

# 시험 실행: 인터프리터는 sys.prefix 를 출력하기만 하고 비교는 셸이 한다. setup.sh 와 본문이 같아야 한다.
runtime_probe() {
  local venv="$1/.venv" expected actual
  expected="$(cd -P -- "$venv" && pwd -P)" || return 1
  actual="$("$venv/bin/python" -E -s -B -c \
    'import os, sys; sys.stdout.buffer.write(os.fsencode(sys.prefix))' </dev/null)" || return 1
  [ -n "$actual" ] || return 1
  actual="$(cd -P -- "$actual" && pwd -P)" || return 1
  [ "$actual" = "$expected" ]
}

# 그대로 복사해 실행할 수 있는 복구 명령. 프로젝트 루트의 실제 경로를 작은따옴표로 감싼다.
recovery_command() {
  local path="$HR_PROJECT_DIR/.harness/runtime/setup.sh" quote="'\\''"
  printf "bash '%s'" "${path//\'/$quote}"
}

report_environment_failure() {
  note 'the harness Python environment is not ready; repair it with this command:'
  printf '%s\n' "$(recovery_command)" >&2
}

# <script> 인자를 검사하고 문제를 설명한다. 문제가 없으면 아무것도 출력하지 않는다.
script_problem() {
  case "$1" in
    '') echo 'a script path is required' ;;
    /*) echo "the script path must be relative to .harness/runtime: $1" ;;
    *)
      case "/$1/" in
        */../*) echo "the script path must not contain ..: $1" ;;
        *)
          # 읽지 못하는 파일을 넘기면 Python 이 2로 끝나 스크립트의 거부와 구분되지 않는다.
          [ -f "$HR_DIR/$1" ] && [ -r "$HR_DIR/$1" ] ||
            echo "script not found or not readable in .harness/runtime: $1"
          ;;
      esac
      ;;
  esac
}

environment_works() { runtime_ready "$HR_DIR" && runtime_probe "$HR_DIR" 2>/dev/null; }

main() {
  if [ "${1:-}" = --guard ]; then
    note '--guard is not supported'
    exit 2
  fi
  HR_LOGICAL_DIR="$(CDPATH='' cd -L -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -L)" &&
    HR_DIR="$(cd -P -- "$HR_LOGICAL_DIR" && pwd -P)" &&
    HR_PROJECT_DIR="$(cd -L -- "$HR_LOGICAL_DIR/../.." && pwd -P)" || {
    note 'cannot find the folder of run.sh'
    exit 78
  }
  HR_PROBLEM="$(script_problem "${1:-}")"
  if [ -n "$HR_PROBLEM" ]; then
    note "$HR_PROBLEM"
    note 'usage: run.sh <script> [args...]'
    exit 64
  fi
  HR_SCRIPT="$HR_DIR/$1"
  shift

  if ! runtime_ready "$HR_DIR"; then
    report_environment_failure
    exit 78
  fi
  HR_CODE=0
  "$HR_DIR/.venv/bin/python" -E -s -X pycache_prefix="$HR_DIR/.venv/pycache" "$HR_SCRIPT" "$@" || HR_CODE=$?
  case "$HR_CODE" in 0|2) exit "$HR_CODE" ;; esac

  # 비정상 종료 뒤에만 환경을 다시 확인해, 환경 때문에 실패한 것을 스크립트 실패와 구분한다.
  if ! environment_works; then
    report_environment_failure
    exit 78
  fi
  case "$HR_CODE" in
    64|78)
      note "the script exited with the reserved code $HR_CODE; reporting 1"
      exit 1
      ;;
  esac
  exit "$HR_CODE"
}

main "$@"; exit
