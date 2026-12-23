#!/usr/bin/env bash
{ # 파일 전체를 묶는다. 이 줄 뒤에서 잘린 파일은 구문 오류(2)로 끝난다. 빈 파일과 첫 줄만 남은 파일은 0이다.
#
# run.sh — 하네스 Python 스크립트를 하네스 전용 환경에서 실행한다.
#
# 사용법: bash <path>/.harness/runtime/run.sh [--guard] <script> [args...]
#   --guard   보호용 훅(PreToolUse)으로 실행한다. 0(허용)이나 2(막음)로만 끝난다. bash -p 로 부른다:
#             상속된 BASH_ENV·SHELLOPTS·함수가 이 파일보다 먼저 적용되는 것을 막는다.
#   <script>  .harness/runtime/ 기준 상대 경로. 절대 경로와 .. 는 거부한다.
#
# 종료 코드: 스크립트의 코드를 그대로 쓴다(신호는 128+번호). 예약 코드는 둘이다.
#   64  인자 오류        78  환경 실패 (stderr 에 복구 명령을 알린다)
# 스크립트가 64나 78로 실패하면 1로 바꾼다. 실행 중에는 설치하거나 네트워크를 쓰지 않는다.
# --guard 는 스크립트의 0과 2만 그대로 쓴다. 그 밖의 실패와 환경 실패는 훅 입력의 명령이 복구 명령과
# 정확히 같을 때만 0이고, 나머지는 2다. 훅 입력은 파일에 쓰지 않는다.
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

# 훅 입력의 tool_input.command 가 복구 명령과 처음부터 끝까지 같은지 본다. 명령 치환은 끝의 개행을
# 지우므로 끝 표시(x)를 붙여 비교한다. plutil 이 없거나 해석하지 못하면 아니다.
is_recovery_request() {
  local value
  [ -x /usr/bin/plutil ] || return 1
  value="$(printf '%s' "$HR_INPUT" | /usr/bin/plutil -extract tool_input.command raw -expect string -n -o - - 2>/dev/null && printf x)" ||
    return 1
  [ "$value" = "$(recovery_command)x" ]
}

# 보관한 스크립트의 stdout 을 내보낸다. 내보내지 못하면 거부 응답이 사라진 것이므로 막는다.
emit_output() { printf '%s' "$HR_ENCODED" | base64 --decode || exit 2; }

# 종료 코드는 main 의 EXIT trap 을 거친다: HR_ALLOWED=1 로 exit 0 한 경우만 허용이다.
guard() {
  HR_INPUT="$(cat)" || { note 'blocked: cannot read the hook input'; exit 2; }
  HR_REASON=environment
  if runtime_ready "$HR_DIR"; then
    # stdout 은 base64 로 보관한다. bash 변수에 그대로 담으면 NUL 과 끝 개행이 사라진다.
    # 마지막 줄은 스크립트와 base64 의 종료 코드다.
    HR_RESULT="$(
      printf '%s' "$HR_INPUT" 2>/dev/null |
        "$HR_DIR/.venv/bin/python" -E -s -X pycache_prefix="$HR_DIR/.venv/pycache" "$HR_SCRIPT" "${@:2}" |
        base64
      printf '\n%s %s' "${PIPESTATUS[1]}" "${PIPESTATUS[2]}"
    )"
    HR_CODE="${HR_RESULT##*$'\n'}"
    HR_ENCODED="${HR_RESULT%$'\n'*}"
    case "$HR_CODE" in
      '0 0') emit_output; HR_ALLOWED=1; exit 0 ;;
      '2 0') emit_output; exit 2 ;;
      '0 '*|'2 '*)
        note "blocked: the output of the guard script $1 could not be kept"
        exit 2
        ;;
    esac
    if environment_works; then HR_REASON=script; fi
  fi

  if is_recovery_request; then HR_ALLOWED=1; exit 0; fi
  if [ "$HR_REASON" = script ]; then
    note "blocked: the guard script $1 failed (exit ${HR_CODE%% *}), so the command was not checked"
  else
    note 'blocked: the command was not checked, and only the exact repair command is allowed'
    report_environment_failure
  fi
  exit 2
}

environment_works() { runtime_ready "$HR_DIR" && runtime_probe "$HR_DIR" 2>/dev/null; }

main() {
  HR_GUARD=0
  HR_ALLOWED=0
  if [ "${1:-}" = --guard ]; then
    HR_GUARD=1
    shift
    # 예상하지 못한 오류를 포함해, 허용으로 정한 경우가 아니면 모두 막는다.
    trap '[ "$HR_ALLOWED" = 1 ] || exit 2' EXIT
    # bash 3.2 에서는 신호로 끝날 때 EXIT trap 이 종료 코드를 바꾸지 못한다. KILL 과 여기에 없는 신호(SEGV 등)는 막지 못한다.
    trap 'exit 2' HUP INT QUIT TERM PIPE ABRT ALRM USR1 USR2 XCPU XFSZ VTALRM PROF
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
    note 'usage: run.sh [--guard] <script> [args...]'
    exit 64
  fi
  HR_SCRIPT="$HR_DIR/$1"
  if [ "$HR_GUARD" = 1 ]; then guard "$@"; fi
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
}
