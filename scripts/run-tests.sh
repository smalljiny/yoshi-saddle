#!/usr/bin/env bash
#
# run-tests.sh — 시험을 그룹별로 실행한다. CI와 로컬이 같은 명령을 쓴다.
#
# Usage:
#   bash scripts/run-tests.sh <group>   그룹 하나를 실행 (harness, hooks, deploy, runtime, worktree)
#   bash scripts/run-tests.sh --check   추적되는 시험 파일이 정확히 한 그룹에 속하고 CI의 matrix에 모든 그룹이 있는지 확인
#
# 시험 하나가 실패해도 나머지를 끝까지 실행하고, 끝에 실패한 시험의 이름을 출력한다.
# 시험의 출력은 고치지 않고 내보낸다. CI가 'SKIP '으로 시작하는 줄을 찾는다.
# 종료 코드: 실패가 하나라도 있거나 인자가 잘못되면 1, 아니면 0.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
# Node 시험 안에서 부르면 이 변수가 넘어와 node --test 가 시험을 돌리지 않고 통과한다.
unset NODE_TEST_CONTEXT

GROUPS_ALL='harness hooks deploy runtime worktree'
WORKFLOW=.github/workflows/ci.yml

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

usage() {
  echo "Usage: bash scripts/run-tests.sh <group> | --check" >&2
  echo "Groups: $GROUPS_ALL" >&2
}

# 그룹의 시험 파일을 저장소 루트 기준 경로로 한 줄에 하나씩 출력한다. 실행과 --check 가 함께 쓴다.
group_files() {
  case "$1" in
    harness)
      printf '%s\n' src/.harness/scripts/*.test.js
      ;;
    hooks)
      find src/.claude/scripts -name '*.test.js' | LC_ALL=C sort || return 1
      echo src/.claude/scripts/status-line.test.sh
      echo scripts/check-root-drift.test.mjs
      echo scripts/check-skill-versions.test.mjs
      echo scripts/run-tests.test.sh
      ;;
    deploy)
      echo scripts/deploy-harness.test.sh
      echo scripts/undeploy-harness.test.sh
      ;;
    runtime)
      printf '%s\n' scripts/harness-runtime-*.test.sh
      echo scripts/deploy-harness-runtime.test.sh
      echo scripts/verify-deploy-parity.sh
      ;;
    worktree)
      echo src/.claude/skills/wf-worktree-context/scripts/provision.test.sh
      echo src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh
      ;;
  esac
}

# src/ 아래의 Node 파일은 src/ 를 작업 폴더로, 나머지는 저장소 루트에서 실행한다.
run_file() {
  case "$1" in
    src/*.test.js) (cd src && node --test "${1#src/}") ;;
    src/*.js) (cd src && node "${1#src/}") ;;
    *.test.mjs) node --test "$1" ;;
    *) bash "$1" ;;
  esac
}

# node --test 는 있는 파일의 이름도 glob 으로 풀어 다른 파일을 실행할 수 있다.
has_glob() {
  case "$1" in
    *[]['{}()*?!+@\']*) return 0 ;;
    *) return 1 ;;
  esac
}

run_group() {
  local files file failed='' IFS=$'\n'
  if ! files="$(group_files "$1")" || [ -z "$files" ]; then
    echo "Could not list the test files of group $1" >&2
    return 1
  fi
  if [ "$1" = hooks ]; then
    files="$files"$'\n'src/.harness/scripts/i18n-check.js
  fi
  # 이름의 [ ] 나 * 를 다른 파일로 풀지 않는다. 목록을 만드는 group_files 는 glob 을 쓰므로 그 뒤에 끈다.
  set -f
  # here-string 은 임시 파일을 만들지 못하면 반복을 건너뛰고 통과하므로 쓰지 않는다.
  for file in $files; do
    echo "==> $file"
    # node --test 는 없는 파일을 glob 으로 해석해 시험 0개로 통과하므로 먼저 확인한다.
    if [ ! -f "$file" ]; then
      echo "No such test file: $file" >&2
      failed="$failed  $file"$'\n'
    elif has_glob "$file"; then
      echo "Rename this test file, node --test would read its name as a glob: $file" >&2
      failed="$failed  $file"$'\n'
    elif ! run_file "$file" < /dev/null; then
      failed="$failed  $file"$'\n'
    fi
  done
  if [ -n "$failed" ]; then
    printf '\nFailed in group %s:\n%s' "$1" "$failed"
    return 1
  fi
  printf '\nAll tests passed in group %s\n' "$1"
}

check_groups() {
  local tracked listed group file count matrix status=0
  # 그룹 목록은 워크플로우의 matrix 에도 있다. 다르면 그 그룹의 시험이 CI 에서 조용히 빠진다.
  matrix="$(sed -n 's/^ *group: \[\(.*\)\]$/\1/p' "$WORKFLOW" | tr -d ',')"
  if [ "$matrix" != "$GROUPS_ALL" ]; then
    echo "The group matrix in $WORKFLOW must list exactly: $GROUPS_ALL (found: ${matrix:-none})"
    status=1
  fi
  if ! tracked="$(git -c core.quotePath=false ls-files -- \
    ':(glob)**/*.test.js' ':(glob)**/*.test.mjs' ':(glob)**/*.test.sh' ':(glob)**/verify-deploy-parity.sh')" \
    || [ -z "$tracked" ]; then
    echo 'Could not list the tracked test files with git ls-files' >&2
    return 1
  fi
  listed="$(for group in $GROUPS_ALL; do group_files "$group"; done)"
  local IFS=$'\n'
  set -f
  for file in $tracked; do
    count="$(printf '%s\n' "$listed" | grep -cxF -- "$file")"
    case "$count" in
      1) ;;
      0)
        echo "Not in any group: $file"
        status=1
        ;;
      *)
        echo "Listed ${count:-an unknown number of} times: $file"
        status=1
        ;;
    esac
  done
  [ "$status" -ne 0 ] || echo 'Every tracked test file belongs to exactly one group, and the CI matrix lists every group'
  return "$status"
}

if [ "$#" -ne 1 ]; then
  usage
  exit 1
fi
case "$1" in
  --check) check_groups ;;
  harness | hooks | deploy | runtime | worktree) run_group "$1" ;;
  *)
    usage
    exit 1
    ;;
esac
