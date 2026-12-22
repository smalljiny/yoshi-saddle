#!/usr/bin/env bash
#
# harness-runtime-run.test.sh — src/.harness/runtime/run.sh 일반 실행 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/harness-runtime-run.test.sh
#
#   (1) 종료 코드        (2) 상태 표의 run.sh 열    (3) 섞인 정의
#   (4) 입출력과 작업 폴더, 환경 변수, 바이트코드    (5) 겹친 설치와 재판정
#   (6) 복구 명령        (7) --guard 미지원, 공통 함수 본문
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init

SYS_PATH=/usr/bin:/bin:/usr/sbin:/sbin
BIN="$WORK/bin"
fx_fake_uv "$BIN"
unset VIRTUAL_ENV PYTHONPATH PYTHONHOME

setup() { # <project> [VAR=value...]
  local project="$1"; shift
  env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/uv.log" "$@" /bin/bash "$project/.harness/runtime/setup.sh"
}
# ready <name> — 준비된 프로젝트. 하네스 스크립트 역할을 하는 셸 스크립트를 함께 둔다 (가짜 Python 이 실행한다)
ready() {
  P="$WORK/$1"; R="$P/.harness/runtime"
  fx_runtime "$P"
  setup "$P" > "$WORK/$1.setup" 2>&1 || { fail "fixture install $1"; cat "$WORK/$1.setup"; }
  mkdir -p "$R/hooks"
  printf 'echo ran >> "$MARK"\nexit "$1"\n' > "$R/hooks/exit.sh"
}
# run <name> <project> <args...> — uv 는 불리면 기록에 남는다
run() {
  local name="$1" project="$2"; shift 2
  env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/$name.uv" MARK="$WORK/$name.mark" \
    /bin/bash "$project/.harness/runtime/run.sh" "$@" > "$WORK/$name.out" 2> "$WORK/$name.err"
  echo $? > "$WORK/$name.rc"
}
rc_is() { [ "$(cat "$WORK/$1.rc")" = "$2" ] || { echo "    rc=$(cat "$WORK/$1.rc"), want $2"; sed 's/^/    /' "$WORK/$1.err"; return 1; }; }
ran() { [ -e "$WORK/$1.mark" ]; }
not_ran() { [ ! -e "$WORK/$1.mark" ] && [ "$(fx_calls "$WORK/$1.uv")" = 0 ]; }
says() { grep -qF -- "$2" "$WORK/$1.err"; }
lacks() { ! grep -qF -- "$2" "$WORK/$1.err"; }
env_failure() { rc_is "$1" 78 && says "$1" "bash '$2/.harness/runtime/setup.sh'"; }

# ---------- (1) 종료 코드 ----------
t1() {
  ready p1
  local c
  for c in 0 1 2 3 126 127 255; do
    run "c$c" "$P" hooks/exit.sh "$c"
    check "(1) script exit $c passes through" rc_is "c$c" "$c"
    check "(1) script exit $c is not an environment failure" lacks "c$c" 'setup.sh'
  done
  for c in 64 78; do
    run "c$c" "$P" hooks/exit.sh "$c"
    check "(1) reserved code $c becomes 1" rc_is "c$c" 1
    check "(1) reserved code $c is reported" says "c$c" "$c"
  done
  printf 'kill -9 $$\n' > "$R/kill9.sh"; printf 'kill -15 $$\n' > "$R/kill15.sh"
  run k9 "$P" kill9.sh; check '(1) SIGKILL -> 137' rc_is k9 137
  run k15 "$P" kill15.sh; check '(1) SIGTERM -> 143' rc_is k15 143

  printf 'echo ran >> "$MARK"\n' > "$P/.harness/outside.sh"
  run a1 "$P"; run a2 "$P" "$R/hooks/exit.sh" 0; run a3 "$P" ../outside.sh; run a4 "$P" hooks/../hooks/exit.sh 0
  run a5 "$P" missing.py; run a6 "$P" hooks; run a7 "$P" ''; run a8 "$P" --unknown
  cp "$R/hooks/exit.sh" "$R/unreadable.sh"; chmod 000 "$R/unreadable.sh"; run a9 "$P" unreadable.sh 0
  for c in a1 a2 a3 a4 a5 a6 a7 a8 a9; do
    check "(1) argument error $c -> 64" rc_is "$c" 64
    check "(1) argument error $c -> not run" not_ran "$c"
  done
}

# ---------- (2) 상태 표 ----------
t2() {
  ready p2-ready
  run r "$P" hooks/exit.sh 0
  check '(2) ready -> runs' ran r
  local state n
  for state in absent partial definition-changed pyvenv-lost pyvenv-changed python-lost link; do
    n="p2-$state"
    ready "$n"
    case "$state" in
      absent) mv "$R/.venv" "$WORK/$n-moved" ;;
      partial) rm "${R:?}/.venv/harness-definition" ;;
      definition-changed) fx_new_definition "$R" ;;
      pyvenv-lost) rm "${R:?}/.venv/pyvenv.cfg" ;;
      pyvenv-changed) echo changed >> "$R/.venv/pyvenv.cfg" ;;
      python-lost) rm "${R:?}/.venv/bin/python"; ln -s /nonexistent/python "$R/.venv/bin/python" ;;
      link) mv "$R/.venv" "$WORK/$n-moved"; ln -s "$WORK/$n-moved" "$R/.venv" ;;
    esac
    run "$n" "$P" hooks/exit.sh 0
    check "(2) $state -> environment failure" env_failure "$n" "$P"
    check "(2) $state -> no script, no uv" not_ran "$n"
  done
  for state in fake-broken fake-foreign; do
    ready "p2-$state"; : > "$R/.venv/$state"
    run "p2-$state" "$P" hooks/exit.sh 1
    check "(2) ready but $state -> environment failure after the run" env_failure "p2-$state" "$P"
  done
}

# ---------- (3) 섞인 정의 ----------
t3() {
  local new="$WORK/new/.harness/runtime" prior f how n
  fx_runtime "$WORK/new"; fx_new_definition "$new"
  ready p3-base
  for prior in fresh installed; do
    for f in $FX_DEFS; do
      for how in newer missing; do
        n="p3-$prior-$f-$how"
        cp -R "$WORK/p3-base" "$WORK/$n"
        P="$WORK/$n"; R="$P/.harness/runtime"
        [ "$prior" = installed ] || mv "$R/.venv" "$WORK/$n-moved"
        if [ "$how" = newer ]; then cp "$new/$f" "$R/$f"; else rm "${R:?}/${f:?}"; fi
        run "$n" "$P" hooks/exit.sh 0
        check "(3) $prior, $f $how -> 78" env_failure "$n" "$P"
        check "(3) $prior, $f $how -> no script, no uv" not_ran "$n"
      done
    done
  done
}

# ---------- (4) 입출력, 작업 폴더, 환경 변수, 바이트코드 ----------
t4() {
  ready p4
  printf 'cat\n' > "$R/cat.sh"
  printf 'a\0b\n\n' > "$WORK/in4"
  env PATH="$SYS_PATH" /bin/bash "$R/run.sh" cat.sh < "$WORK/in4" > "$WORK/out4" 2> "$WORK/err4"
  check '(4) stdin and stdout are byte-exact' cmp -s "$WORK/in4" "$WORK/out4"

  printf 'echo out; echo err >&2; : > "$1/started"; while [ ! -e "$1/go" ]; do sleep 0.05; done\n' > "$R/stream.sh"
  mkdir "$WORK/w4"
  run stream "$P" stream.sh "$WORK/w4" &
  fx_wait_for "$WORK/w4/started" || fail '(4) stream script did not start'
  check '(4) stdout arrives before the script ends' test "$(cat "$WORK/stream.out")" = out
  check '(4) stderr arrives before the script ends, not mixed' test "$(cat "$WORK/stream.err")" = err
  : > "$WORK/w4/go"; wait

  mkdir -p "$P/sub dir"
  printf 'pwd; printf "[%%s]" "$@"\n' > "$R/args.sh"
  (cd "$P/sub dir" && env PATH="$SYS_PATH" /bin/bash ../.harness/runtime/run.sh args.sh 'a b' '' '*') > "$WORK/args.out"
  check '(4) working folder and arguments kept' test "$(cat "$WORK/args.out")" = "$P/sub dir
[a b][][*]"

  # CDPATH 가 있어도 부른 프로젝트의 스크립트를 실행한다
  mkdir -p "$WORK/other4/.harness/runtime"; cp "$R/run.sh" "$WORK/other4/.harness/runtime/run.sh"
  printf 'echo right\n' > "$R/who.sh"; printf 'echo wrong\n' > "$WORK/other4/.harness/runtime/who.sh"
  (cd "$P" && env PATH="$SYS_PATH" CDPATH="$WORK/other4" /bin/bash .harness/runtime/run.sh who.sh) > "$WORK/who.out" 2>&1
  check '(4) CDPATH is ignored' test "$(cat "$WORK/who.out")" = right

  # run.sh 가 쓰는 이름과 같은 변수를 export 해 둔다
  printf 'env\n' > "$R/env.sh"
  local vars='VIRTUAL_ENV=/v PYTHONPATH=/pp PYTHONHOME=/ph UV_PYTHON=3.9 dir=1 venv=2 file=3 path=4 quote=5 expected=6 actual=7 script=8 code=9 CDPATH=/usr'
  env -i PATH="$SYS_PATH" HOME=/h $vars /bin/bash "$R/run.sh" env.sh > "$WORK/env.out"
  # bash 자신이 정하는 네 변수는 비교하지 않는다
  grep -vE '^(_|SHLVL|PWD|OLDPWD)=' "$WORK/env.out" | LC_ALL=C sort > "$WORK/env.got"
  printf '%s\n' "PATH=$SYS_PATH" HOME=/h $vars | LC_ALL=C sort > "$WORK/env.want"
  check '(4) environment of the script is unchanged' diff "$WORK/env.want" "$WORK/env.got"

  env PATH="$SYS_PATH" MARK=/dev/null FAKE_PY_ARGS="$WORK/pyargs" /bin/bash "$R/run.sh" hooks/exit.sh 0
  check '(4) interpreter options' test "$(tr '\n' ' ' < "$WORK/pyargs")" = "-E -s -X pycache_prefix=$R/.venv/pycache $R/hooks/exit.sh 0 "

  # 실제 Python 으로 옆 모듈을 import 해 바이트코드의 위치를 확인한다
  local python
  python="$(command -v python3)" || { echo 'SKIP (4) python3 is not installed: bytecode location'; return; }
  printf '#!/bin/bash\nexec %s "$@"\n' "$python" > "$R/.venv/bin/python"
  echo 'VALUE = 7' > "$R/hooks/neighbour.py"
  printf 'import neighbour\nprint(neighbour.VALUE)\n' > "$R/hooks/main.py"
  run py "$P" hooks/main.py
  check '(4) neighbour module imported' test "$(cat "$WORK/py.out")" = 7
  check '(4) no __pycache__ outside .venv' test -z "$(find "$P" -name __pycache__ -not -path '*/.venv/*')"
  check '(4) bytecode written inside .venv' test -n "$(find "$R/.venv/pycache" -name 'neighbour*.pyc')"
}

# ---------- (5) 겹친 설치와 재판정 ----------
t5() {
  ready p5
  local w="$WORK/w5" kept="$WORK/record5" code
  mkdir "$w"
  printf '%s' "$w" > "$R/.venv/fake-probe-wait"
  setup "$P" > "$WORK/s5.out" 2>&1 & local installer=$!
  fx_wait_for "$w/probing" || fail '(5) setup did not reach the first check'
  run first "$P" hooks/exit.sh 0
  check '(5) runs during the first check of a setup' rc_is first 0
  check '(5) script ran during the first check' ran first
  : > "$w/probe-go"; wait "$installer"
  rm "${R:?}/.venv/fake-probe-wait"

  fx_new_definition "$R"
  setup "$P" FAKE_UV_WAIT="$w" > "$WORK/s5b.out" 2>&1 & installer=$!
  fx_wait_for "$w/started" || fail '(5) setup did not call uv'
  run during "$P" hooks/exit.sh 0
  check '(5) record removed by a running setup -> 78' env_failure during "$P"
  : > "$w/go"; wait "$installer"
  run after "$P" hooks/exit.sh 0
  check '(5) runs again after the setup' rc_is after 0

  printf 'mv "$1/.venv/harness-definition" "$2"\nexit "$3"\n' > "$R/lose.sh"
  printf 'mv "$1/.venv/harness-definition" "$2"\nmv "$2" "$1/.venv/harness-definition"\nexit "$3"\n' > "$R/renew.sh"
  for code in 1 2; do
    run "lose$code" "$P" lose.sh "$R" "$kept" "$code"
    mv "$kept" "$R/.venv/harness-definition"
    run "renew$code" "$P" renew.sh "$R" "$kept" "$code"
  done
  check '(5) record lost while running, exit 1 -> 78' env_failure lose1 "$P"
  check '(5) record lost while running, exit 2 -> 2' rc_is lose2 2
  check '(5) setup finished before the recheck, exit 1 -> 1' rc_is renew1 1
  check '(5) setup finished before the recheck, exit 2 -> 2' rc_is renew2 2
}

# ---------- (6) 복구 명령 ----------
t6() {
  ready "it's  a \"project\" & \$HOME"
  mv "$R/.venv" "$WORK/moved6"
  mkdir "$P/sub"; ln -s "$P" "$WORK/link6"
  (cd "$P/sub" && run q "$WORK/link6" hooks/exit.sh 0)
  check '(6) quoted path -> 78' rc_is q 78
  tail -n 1 "$WORK/q.err" > "$WORK/recovery6"
  check '(6) recovery command uses the real path' test "$(cat "$WORK/recovery6")" = "bash '$WORK/it'\\''s  a \"project\" & \$HOME/.harness/runtime/setup.sh'"
  (cd / && env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/recovery6.uv" /bin/bash "$WORK/recovery6") > "$WORK/recovery6.out" 2>&1
  check '(6) recovery command runs setup.sh' test "$(fx_calls "$WORK/recovery6.uv")" = 1
  (cd "$P/sub" && run q2 "$P" hooks/exit.sh 0)
  check '(6) runs after the recovery' rc_is q2 0

  # 하네스 폴더가 링크이면 링크가 가리키는 프로젝트가 아니라 부른 프로젝트의 경로를 알린다
  ready p6-owner; mv "$R/.venv" "$WORK/moved6b"
  mkdir -p "$WORK/p6-a" "$WORK/p6-b/.harness"
  ln -s "$P/.harness" "$WORK/p6-a/.harness"; ln -s "$R" "$WORK/p6-b/.harness/runtime"
  run la "$WORK/p6-a" hooks/exit.sh 0; run lb "$WORK/p6-b" hooks/exit.sh 0
  check '(6) .harness link -> path of the calling project' env_failure la "$WORK/p6-a"
  check '(6) .harness/runtime link -> path of the calling project' env_failure lb "$WORK/p6-b"
}

# ---------- (7) --guard 미지원, 공통 함수 ----------
body() { sed -n "/^$2() {/,/^}/p" "$FX_SRC/$1"; }
t7() {
  ready p7
  run g "$P" --guard hooks/exit.sh 0
  check '(7) --guard -> 2' rc_is g 2
  check '(7) --guard -> not run' not_ran g
  local fn
  for fn in runtime_ready runtime_probe; do
    check "(7) $fn exists" test -n "$(body run.sh "$fn")"
    check "(7) $fn is the same in run.sh and setup.sh" test "$(body run.sh "$fn")" = "$(body setup.sh "$fn")"
  done
}

fx_parallel t1 t2 t3 t4 t5 t6 t7
fx_finish
