#!/usr/bin/env bash
#
# run-tests.test.sh — run-tests.sh 의 파일 선택과 --check 판정 시험
#
# Usage: bash scripts/run-tests.test.sh
#
# 임시 저장소에 스크립트를 복사해 실행한다. 실제 저장소의 시험은 돌리지 않는다.

set -uo pipefail
unset CDPATH
unset $(git rev-parse --local-env-vars)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 1
WORK="$(mktemp -d)" && [ -n "$WORK" ] || exit 1
trap 'rm -rf "$WORK"' EXIT
FAILED=0

# expect <이름> <기대 종료 코드> <출력에 있어야 할 줄> <인자...>
expect() {
  local name="$1" want="$2" line="$3" got=0
  shift 3
  bash "$WORK/scripts/run-tests.sh" "$@" > "$WORK/out" 2>&1 || got=$?
  if [ "$got" -eq "$want" ] && grep -qxF -- "$line" "$WORK/out"; then
    echo "PASS $name"
  else
    echo "FAIL $name (exit $got, expected $want and the line: $line)"
    cat "$WORK/out"
    FAILED=1
  fi
}

HARNESS="$WORK/src/.harness/scripts"
mkdir -p "$WORK/scripts" "$HARNESS" "$WORK/.github/workflows" || exit 1
cp "$SCRIPT_DIR/run-tests.sh" "$WORK/scripts/" || exit 1
cp "$SCRIPT_DIR/../.github/workflows/ci.yml" "$WORK/.github/workflows/" || exit 1
git -C "$WORK" init -q || exit 1

echo 'process.stdout.write("RAN plain\n")' > "$HARNESS/a.test.js"
expect '그룹의 시험을 실행한다' 0 'All tests passed in group harness' harness
git -C "$WORK" add src || exit 1
expect '모든 파일이 한 그룹에 있다' 0 \
  'Every tracked test file belongs to exactly one group, and the CI matrix lists every group' --check

# 이름의 [a] 를 glob 으로 풀면 a.test.js 가 대신 실행되고 이 시험은 조용히 빠진다.
for name in '[a]' 'a*' 'a?' '{a,b}' '@(a)' '!(b)' '+(a)' 'a\b'; do
  echo '' > "$HARNESS/$name.test.js"
  expect "glob 문자가 든 이름은 실패로 알린다: $name" 1 "  src/.harness/scripts/$name.test.js" harness
  rm "$HARNESS/$name.test.js"
done

echo '' > "$WORK/a.test.js"
echo '' > "$WORK/[a].test.js"
git -C "$WORK" add -- ':(literal)[a].test.js' || exit 1
expect '--check 도 glob 문자가 든 이름을 그대로 알린다' 1 'Not in any group: [a].test.js' --check
git -C "$WORK" rm -q --cached -- ':(literal)[a].test.js' || exit 1

sed 's/group: \[harness, /group: [/' "$SCRIPT_DIR/../.github/workflows/ci.yml" > "$WORK/.github/workflows/ci.yml"
expect 'matrix 에서 그룹이 빠지면 실패한다' 1 \
  'The group matrix in .github/workflows/ci.yml must list exactly: harness hooks deploy runtime worktree (found: hooks deploy runtime worktree)' --check

exit "$FAILED"
