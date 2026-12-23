#!/usr/bin/env bash
#
# harness-runtime-setup.test.sh — src/.harness/runtime/setup.sh 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/harness-runtime-setup.test.sh
#
#   (1) 상태 표의 setup.sh 열          (2) 링크 거부            (3) 작업 폴더와 경로 문자
#   (4) 실패와 재시도, 사본 정리        (5) 섞인 정의            (6) 설치 중 정의 변경
#   (7) uv 에 전달되는 환경 변수         (8) 겹친 설치와 잠금     (9) uv 없음, Windows, 인자
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init

SYS_PATH=/usr/bin:/bin:/usr/sbin:/sbin
BIN="$WORK/bin"
fx_fake_uv "$BIN"
unset VIRTUAL_ENV PYTHONPATH PYTHONHOME

# setup <name> <project> [VAR=value...] — 출력 <name>.out/.err, 종료 코드 <name>.rc, uv 기록 <name>.log
setup() {
  local name="$1" project="$2"; shift 2
  (cd "$WORK" && env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/$name.log" "$@" \
    /bin/bash "$project/.harness/runtime/setup.sh") > "$WORK/$name.out" 2> "$WORK/$name.err"
  echo $? > "$WORK/$name.rc"
}
rc() { cat "$WORK/$1.rc"; }
ok() { [ "$(rc "$1")" = 0 ] || { sed 's/^/    /' "$WORK/$1.err"; return 1; }; }
# 실패했고 stderr 의 마지막 줄이 원인 한 줄이다
failed_with() {
  [ "$(rc "$1")" != 0 ] || return 1
  tail -n 1 "$WORK/$1.err" | grep -q "^harness-runtime setup: error: .*$2" || { sed 's/^/    /' "$WORK/$1.err"; return 1; }
}
ncalls() {
  local n
  n="$(fx_calls "$WORK/$1.log")"
  [ "$n" = "$2" ] || { echo "    uv calls: $n, want $2"; return 1; }
}
record_matches() { # <record> <definition dir> <venv>
  (cd "$2" && cat pyproject.toml uv.lock .python-version definition.sha256 "$3/pyvenv.cfg") | cmp -s - "$1"
}
ready() { record_matches "$1/.harness/runtime/.venv/harness-definition" "$1/.harness/runtime" "$1/.harness/runtime/.venv"; }
no_temp() { [ -z "$(ls -A "$TMPDIR")" ] || { ls -A "$TMPDIR" | sed 's/^/    left: /'; return 1; }; }
absent() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
lacks() { ! grep -q "$1" "$2"; }
installed() { # <name> — 준비된 프로젝트를 만든다
  fx_runtime "$WORK/$1"
  setup "$1-pre" "$WORK/$1"
  ok "$1-pre" || fail "fixture install $1"
}

NEW="$WORK/new/.harness/runtime"; fx_runtime "$WORK/new"; fx_new_definition "$NEW"

# ---------- (1) 상태 표 ----------
t1() {
P="$WORK/p1"; RT="$P/.harness/runtime"
fx_runtime "$P"
setup s1a "$P"
check '(1) absent -> installed' ok s1a
check '(1) absent -> one uv call' ncalls s1a 1
check '(1) absent -> ready' ready "$P"
check '(1) uv arguments' test "$(tr '\n' ' ' < "$WORK/s1a.log/call-1/args")" = 'sync --frozen --python-preference only-managed '
check '(1) install location' grep -qxF "UV_PROJECT_ENVIRONMENT=$RT/.venv" "$WORK/s1a.log/call-1/env"
case "$(cat "$WORK/s1a.log/call-1/cwd")/" in "$P"/*) fail '(1) uv runs outside the project' ;; *) pass '(1) uv runs outside the project' ;; esac
check '(1) copy removed after success' no_temp

before="$(fx_tree "$P")"
setup s1b "$P"
check '(1) ready -> exit 0' ok s1b
check '(1) ready -> no uv call' ncalls s1b 0
check '(1) ready -> nothing changed' test "$before" = "$(fx_tree "$P")"

for state in no-record definition-changed pyvenv-lost pyvenv-changed python-lost; do
  installed "p1-$state"; R="$WORK/p1-$state/.harness/runtime"
  case "$state" in
    no-record) rm "${R:?}/.venv/harness-definition" ;;
    definition-changed) fx_new_definition "$R" ;;
    pyvenv-lost) rm "${R:?}/.venv/pyvenv.cfg" ;;
    pyvenv-changed) echo changed >> "$R/.venv/pyvenv.cfg" ;;
    python-lost) rm "${R:?}/.venv/bin/python" ;;
  esac
  setup "s1-$state" "$WORK/p1-$state"
  check "(1) $state -> reinstalled" ok "s1-$state"
  check "(1) $state -> one uv call" ncalls "s1-$state" 1
  check "(1) $state -> .venv removed before uv" absent "$WORK/s1-$state.log/call-1/venv-present"
  check "(1) $state -> ready" ready "$WORK/p1-$state"
done

for state in venv-is-a-file record-is-a-folder; do
  installed "p1-$state"; R="$WORK/p1-$state/.harness/runtime"
  case "$state" in
    venv-is-a-file) mv "$R/.venv" "$WORK/$state-moved"; echo x > "$R/.venv" ;;
    record-is-a-folder) rm "${R:?}/.venv/harness-definition"; mkdir "$R/.venv/harness-definition" ;;
  esac
  setup "s1-$state" "$WORK/p1-$state"
  check "(1) $state -> reinstalled" ok "s1-$state"
  check "(1) $state -> ready" ready "$WORK/p1-$state"
done

for flag in fake-broken fake-foreign; do
  installed "p1-$flag"; R="$WORK/p1-$flag/.harness/runtime"
  : > "$R/.venv/$flag"
  setup "s1-$flag" "$WORK/p1-$flag"
  check "(1) ready but $flag -> reinstalled" ok "s1-$flag"
  check "(1) ready but $flag -> one uv call" ncalls "s1-$flag" 1
  check "(1) ready but $flag -> .venv removed before uv" absent "$WORK/s1-$flag.log/call-1/venv-present"
  check "(1) ready but $flag -> ready" ready "$WORK/p1-$flag"
  check "(1) ready but $flag -> flag gone" absent "$R/.venv/$flag"
done
}

# ---------- (2) 링크 거부 ----------
t2() {
for link in .harness .harness/runtime .harness/runtime/.venv; do
  name="p2-$(printf '%s' "$link" | tr -d './')"
  installed "$name"
  P="$WORK/$name"; OUTSIDE="$WORK/$name-outside"
  mv "$P/$link" "$OUTSIDE"
  ln -s "$OUTSIDE" "$P/$link"
  # 준비 안 됨으로 만들어, 거부하지 않으면 설치가 일어나게 한다
  find "$OUTSIDE" -name harness-definition -delete
  before="$(fx_tree "$OUTSIDE")"
  setup "s2-$name" "$P"
  check "(2) $link link -> refused" failed_with "s2-$name" 'symbolic link'
  check "(2) $link link -> no uv call" ncalls "s2-$name" 0
  check "(2) $link link -> target unchanged" test "$before" = "$(fx_tree "$OUTSIDE")"
  check "(2) $link link -> link kept" test -L "$P/$link"
done
}

# ---------- (3) 작업 폴더와 경로 ----------
t3() {
P="$WORK/it's a project"
fx_runtime "$P"; mkdir -p "$P/sub"
(cd "$P/sub" && env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/s3.log" /bin/bash ../.harness/runtime/setup.sh) > "$WORK/s3.out" 2> "$WORK/s3.err"
echo $? > "$WORK/s3.rc"
check '(3) relative path from a subfolder, quoted path' ok s3
check '(3) ready' ready "$P"
check '(3) nothing in the subfolder' test -z "$(ls -A "$P/sub")"
(cd "$P/.harness/runtime" && env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/s3b.log" /bin/bash setup.sh) > "$WORK/s3b.out" 2> "$WORK/s3b.err"
echo $? > "$WORK/s3b.rc"
check '(3) from the runtime folder' ok s3b
check '(3) from the runtime folder -> no uv call' ncalls s3b 0
}

# ---------- (4) 실패와 재시도 ----------
t4() {
fx_runtime "$WORK/p4a"
setup s4a "$WORK/p4a" FAKE_UV_FAIL=1
check '(4) uv fails once -> retried' ok s4a
check '(4) uv fails once -> two calls' ncalls s4a 2
check '(4) uv fails once -> .venv removed before the retry' absent "$WORK/p4a/.harness/runtime/.venv/failed-call-1"
check '(4) uv fails once -> ready' ready "$WORK/p4a"
fx_runtime "$WORK/p4b"
setup s4b "$WORK/p4b" FAKE_UV_FAIL=9
check '(4) uv keeps failing -> failure' failed_with s4b 'uv sync failed.*run setup.sh again'
check '(4) uv keeps failing -> two calls only' ncalls s4b 2
check '(4) uv keeps failing -> no record' absent "$WORK/p4b/.harness/runtime/.venv/harness-definition"
check '(4) uv output is shown' grep -q 'fake uv: call 2 failed' "$WORK/s4b.err"
for mode in broken foreign; do
  fx_runtime "$WORK/p4-$mode"
  setup "s4-$mode" "$WORK/p4-$mode" FAKE_UV_PYTHON=$mode
  check "(4) $mode Python -> failure" failed_with "s4-$mode" 'Python'
  check "(4) $mode Python -> two calls only" ncalls "s4-$mode" 2
  check "(4) $mode Python -> no record" absent "$WORK/p4-$mode/.harness/runtime/.venv/harness-definition"
done
check '(4) copies removed after failures' no_temp

# 신호로 끊긴 설치: 원인 한 줄을 남기고 사본을 지운다
for sig in INT TERM HUP; do
  P="$WORK/p4-$sig"; W="$WORK/w4-$sig"; fx_runtime "$P"; mkdir "$W"
  # 배경 작업은 INT 를 무시한 채 시작하므로 perl 로 되돌린 뒤 자기 PID 를 남긴다
  (cd "$WORK" && PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/s4-$sig.log" FAKE_UV_WAIT="$W" \
    /usr/bin/perl -e '$SIG{INT} = "DEFAULT"; open F, ">", shift; print F $$; close F; exec @ARGV' "$W/pid" \
    /bin/bash "$P/.harness/runtime/setup.sh" 2> "$WORK/s4-$sig.err"; echo $? > "$WORK/s4-$sig.rc") &
  fx_wait_for "$W/started" || fail "(4) $sig: uv did not start"
  kill -"$sig" "$(cat "$W/pid")"; : > "$W/go"; wait
  check "(4) $sig -> failure with a cause" failed_with "s4-$sig" "interrupted by SIG$sig"
  check "(4) $sig -> copy removed" no_temp
done

# 임시 폴더가 프로젝트 안이면 (대소문자만 다르게 적어도) 사본을 밖에 만든다
P="$WORK/P4tmp"; fx_runtime "$P"; mkdir "$P/tmp"
setup s4t "$P" TMPDIR="$WORK/p4TMP/tmp"
check '(4) TMPDIR inside the project -> installed' ok s4t
check '(4) TMPDIR inside the project -> copy is outside' grep -q '^/\(private/\)\{0,1\}tmp/harness-runtime\.' "$WORK/s4t.log/call-1/cwd"
# CDPATH 에서 찾은 상대 경로는 cd 가 경로를 한 번 더 출력한다
fx_runtime "$WORK/p4cd"; mkdir "$WORK/cdtmp"
setup s4cd "$WORK/p4cd" CDPATH="$WORK" TMPDIR=cdtmp
check '(4) relative TMPDIR with CDPATH -> installed' ok s4cd
check '(4) relative TMPDIR with CDPATH -> copy is in TMPDIR' grep -q '/cdtmp/harness-runtime\.' "$WORK/s4cd.log/call-1/cwd"
fx_runtime "$WORK/p4c"
setup s4c "$WORK/p4c" FAKE_UV_ABORT=1
check '(4) killed install -> non-zero' test "$(rc s4c)" != 0
check '(4) killed install -> partial .venv' test -f "$WORK/p4c/.harness/runtime/.venv/partial-file"
setup s4d "$WORK/p4c"
check '(4) killed install -> next run completes' ok s4d
check '(4) killed install -> ready' ready "$WORK/p4c"
# 강제 종료는 사본을 지울 기회가 없다. 뒤의 사본 검사를 위해 새 임시 폴더를 쓴다
TMPDIR="$WORK/tmp2"; mkdir "$TMPDIR"
}

# ---------- (5) 섞인 정의 ----------
t5() {
venv_tree() { fx_tree "$1/.venv" | grep -v harness-definition; }
for prior in fresh installed; do
  for f in $FX_DEFS; do
    for how in newer missing; do
      name="p5-$prior-$f-$how"; P="$WORK/$name"; R="$P/.harness/runtime"
      if [ "$prior" = installed ]; then installed "$name"; else fx_runtime "$P"; fi
      if [ "$how" = newer ]; then cp "$NEW/$f" "$R/$f"; else rm "${R:?}/${f:?}"; fi
      before="$(venv_tree "$R")"
      good=1
      for run in 1 2; do
        setup "$name-$run" "$P"
        failed_with "$name-$run" 'definition' && ncalls "$name-$run" 0 || good=0
        [ "$before" = "$(venv_tree "$R")" ] || good=0
        absent "$R/.venv/harness-definition" || good=0
      done
      grep -q 'own terminal' "$WORK/$name-2.err" || good=0
      check "(5) $prior, $f $how -> no uv call, .venv kept, same on rerun" test "$good" = 1
    done
  done
done
check '(5) copies removed' no_temp
}

# ---------- (6) 설치 중 정의 변경 ----------
t6() {
for change in replaced restored partial; do
  P="$WORK/p6-$change"; R="$P/.harness/runtime"; W="$WORK/w6-$change"
  fx_runtime "$P"; mkdir "$W"
  setup "s6-$change" "$P" FAKE_UV_WAIT="$W" &
  fx_wait_for "$W/started" || fail "(6) $change: uv did not start"
  case "$change" in
    replaced) fx_new_definition "$R" ;;
    restored) fx_new_definition "$R"; for f in $FX_DEFS; do cp "$FX_SRC/$f" "$R/$f"; done ;;
    partial) cp "$NEW/pyproject.toml" "$R/pyproject.toml" ;;
  esac
  : > "$W/go"; wait
  check "(6) $change -> install finishes" ok "s6-$change"
  check "(6) $change -> record equals what uv received" \
    record_matches "$R/.venv/harness-definition" "$WORK/s6-$change.log/call-1" "$R/.venv"
  setup "s6-$change-again" "$P"
  case "$change" in
    replaced) check '(6) replaced -> next run reinstalls' ncalls s6-replaced-again 1
              check '(6) replaced -> next run ready' ready "$P" ;;
    restored) check '(6) restored -> already ready' ok s6-restored-again
              check '(6) restored -> no uv call' ncalls s6-restored-again 0 ;;
    partial)  check '(6) partial -> next run fails' failed_with s6-partial-again 'definition'
              check '(6) partial -> no uv call' ncalls s6-partial-again 0 ;;
  esac
done
}

# ---------- (7) 환경 변수 ----------
t7() {
KEEP='UV_PYTHON_INSTALL_MIRROR UV_DEFAULT_INDEX UV_INDEX UV_INDEX_CORP_USERNAME UV_KEYRING_PROVIDER UV_NATIVE_TLS UV_SYSTEM_CERTS UV_HTTP_TIMEOUT UV_OFFLINE HTTPS_PROXY SSL_CERT_FILE'
DROP='VIRTUAL_ENV PYTHONPATH PYTHONHOME UV_PYTHON UV_PROJECT UV_PYTHON_PREFERENCE UV_PYTHON_DOWNLOADS UV_SYSTEM_PYTHON UV_NO_SYNC UV_NO_CONFIG UV_CONFIG_FILE UV_LOCKED UV_EXCLUDE_NEWER UV_WORKING_DIRECTORY'
args=()
for v in $KEEP $DROP; do args+=("$v=test-$v"); done
fx_runtime "$WORK/p7"
setup s7 "$WORK/p7" "${args[@]}" UV_PROJECT_ENVIRONMENT=/elsewhere
check '(7) installed' ok s7
E="$WORK/s7.log/call-1/env"
for v in $KEEP; do check "(7) $v kept" grep -qxF "$v=test-$v" "$E"; done
for v in $DROP; do check "(7) $v removed" lacks "^$v=" "$E"; done
# 상대 경로는 호출한 폴더 기준이다. 그대로 두면 uv 가 곧 지워질 사본 폴더에 Python 을 설치한다
fx_runtime "$WORK/p7r"
setup s7r "$WORK/p7r" UV_PYTHON_INSTALL_DIR=.python UV_CACHE_DIR=cache/uv
check '(7) relative UV_PYTHON_INSTALL_DIR resolved' grep -qxF "UV_PYTHON_INSTALL_DIR=$WORK/.python" "$WORK/s7r.log/call-1/env"
check '(7) relative UV_CACHE_DIR resolved' grep -qxF "UV_CACHE_DIR=$WORK/cache/uv" "$WORK/s7r.log/call-1/env"
check '(7) UV_PROJECT_ENVIRONMENT overridden' grep -qxF "UV_PROJECT_ENVIRONMENT=$WORK/p7/.harness/runtime/.venv" "$E"
}

# ---------- (8) 겹친 설치와 잠금 ----------
t8() {
P="$WORK/p8"; W="$WORK/w8"; fx_runtime "$P"; mkdir "$W"
setup s8a "$P" FAKE_UV_WAIT="$W" & first=$!
fx_wait_for "$W/started" || fail '(8) first install did not start'
setup s8b "$P" & second=$!
sleep 0.5
check '(8) second install waits' kill -0 "$second"
check '(8) second install has not called uv' ncalls s8b 0
: > "$W/go"; wait "$first" "$second"
check '(8) first install' ok s8a
check '(8) second install' ok s8b
check '(8) second install finds a ready environment' ncalls s8b 0
check '(8) no lock file left' test -z "$(ls -A "$P/.harness/runtime" | grep -i lock | grep -vx uv.lock)"

P="$WORK/p8t"; fx_runtime "$P"
sed 's/^LOCK_TIMEOUT=300$/LOCK_TIMEOUT=1/' "$FX_SRC/setup.sh" > "$P/.harness/runtime/setup.sh"
check '(8) timeout constant replaced' grep -qx 'LOCK_TIMEOUT=1' "$P/.harness/runtime/setup.sh"
/usr/bin/lockf -k "$P/.harness/runtime" sleep 4 & holder=$!
sleep 0.3
setup s8t "$P"
check '(8) lock timeout -> failure' failed_with s8t 'for 1 seconds'
check '(8) lock timeout -> no uv call' ncalls s8t 0
check '(8) lock timeout -> nothing created' absent "$P/.harness/runtime/.venv"
wait "$holder"

# 잠금을 기다리는 동안 배포가 해제되거나 폴더가 바뀐 경우
for how in removed replaced; do
  P="$WORK/p8-$how"; R="$P/.harness/runtime"; fx_runtime "$P"
  /usr/bin/lockf -k "$R" sleep 1.5 & holder=$!
  sleep 0.3
  setup "s8-$how" "$P" & waiter=$!
  sleep 0.5
  case "$how" in
    removed) rm "${R:?}/setup.sh"; cause='setup.sh' ;;
    replaced) mv "$R" "$P/old-runtime"; fx_runtime "$P"; cause='replaced' ;;
  esac
  wait "$holder" "$waiter"
  check "(8) $how while waiting -> failure" failed_with "s8-$how" "$cause"
  check "(8) $how while waiting -> nothing created" absent "$R/.venv"
done

# 잠금을 기다리는 동안 .venv 가 링크로 바뀐 경우
P="$WORK/p8-link"; R="$P/.harness/runtime"; fx_runtime "$P"; mkdir "$WORK/p8-outside"
/usr/bin/lockf -k "$R" sleep 1 & holder=$!
sleep 0.3
setup s8-link "$P" & waiter=$!
sleep 0.4; ln -s "$WORK/p8-outside" "$R/.venv"
wait "$holder" "$waiter"
check '(8) .venv became a link while waiting -> refused' failed_with s8-link 'symbolic link'
check '(8) .venv became a link while waiting -> target unchanged' test -z "$(ls -A "$WORK/p8-outside")"

for os in Darwin Linux; do
  P="$WORK/p8-$os"; fx_runtime "$P"
  sed 's#/usr/bin/lockf#/nonexistent/lockf#g' "$FX_SRC/setup.sh" > "$P/.harness/runtime/setup.sh"
  mkdir -p "$WORK/bin-$os"; cp "$BIN/uv" "$WORK/bin-$os/uv"
  printf '#!/bin/bash\necho %s\n' "$os" > "$WORK/bin-$os/uname"; chmod +x "$WORK/bin-$os/uname"
  setup "s8-$os" "$P" PATH="$WORK/bin-$os:$SYS_PATH"
done
check '(8) no lockf on macOS -> failure' failed_with s8-Darwin 'lockf'
check '(8) no lockf on macOS -> no uv call' ncalls s8-Darwin 0
check '(8) no lockf on Linux -> installs' ok s8-Linux
check '(8) no lockf on Linux -> warning' grep -q 'warning: .*lockf' "$WORK/s8-Linux.err"
}

# ---------- (9) uv 없음, Windows, 인자 ----------
t9() {
fx_runtime "$WORK/p9"
setup s9a "$WORK/p9" PATH="$SYS_PATH"
check '(9) no uv -> failure' failed_with s9a 'uv is not installed'
check '(9) no uv -> install guide' grep -q 'https://docs.astral.sh/uv/' "$WORK/s9a.err"
check '(9) no uv -> no .venv' absent "$WORK/p9/.harness/runtime/.venv"
installed p9r
setup s9r "$WORK/p9r" PATH="$SYS_PATH"
check '(9) no uv but ready -> exit 0' ok s9r
mkdir "$WORK/bin-win"; cp "$BIN/uv" "$WORK/bin-win/uv"
printf '#!/bin/bash\necho MINGW64_NT-10.0-26100\n' > "$WORK/bin-win/uname"; chmod +x "$WORK/bin-win/uname"
setup s9w "$WORK/p9" PATH="$WORK/bin-win:$SYS_PATH"
check '(9) Windows -> failure' failed_with s9w 'Windows'
check '(9) Windows -> no uv call' ncalls s9w 0
env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/s9x.log" /bin/bash "$WORK/p9/.harness/runtime/setup.sh" extra > "$WORK/s9x.out" 2> "$WORK/s9x.err"
echo $? > "$WORK/s9x.rc"
check '(9) argument -> failure' failed_with s9x 'argument'
}

fx_parallel t1 t2 t3 t4 t5 t6 t7 t8 t9
fx_finish
