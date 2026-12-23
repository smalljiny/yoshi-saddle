#!/usr/bin/env bash
#
# harness-runtime-guard.test.sh — src/.harness/runtime/run.sh --guard 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/harness-runtime-guard.test.sh
#
#   (1) 스크립트의 종료 코드와 출력    (2) 비정상 종료      (3) 복구 명령 검사 (스크립트 실패)
#   (4) 복구 명령 검사 (환경 실패)      (5) 환경 실패 상태    (6) 실행 중 기록이 사라짐
#   (7) 입력을 파일에 쓰지 않음         (8) 인자 오류와 알림
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init

SYS_PATH=/usr/bin:/bin:/usr/sbin:/sbin
NODE="$(command -v node)" || { echo 'missing tool for test: node' >&2; exit 2; }
BIN="$WORK/bin"
fx_fake_uv "$BIN"

# ready <name> — 준비된 프로젝트. 경로에 공백과 작은따옴표를 넣는다
ready() {
  P="$WORK/it's $1"; R="$P/.harness/runtime"
  fx_runtime "$P"
  env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/$1.uvlog" /bin/bash "$R/setup.sh" > "$WORK/$1.setup" 2>&1 ||
    { fail "fixture install $1"; cat "$WORK/$1.setup"; }
  mkdir -p "$R/hooks" "$P/sub"
  printf 'exit "$1"\n' > "$R/hooks/exit.sh"
  RECOVERY="bash '$WORK/it'\\''s $1/.harness/runtime/setup.sh'"
}
# payload <command> — Claude Code 와 같은 형식의 훅 입력
payload() {
  "$NODE" -e 'process.stdout.write(JSON.stringify({session_id: "s", hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: {command: process.argv[1], description: "d"}}))' "$1"
}
# guard <name> <input-file> <args...>
guard() {
  local name="$1" input="$2"; shift 2
  env PATH="$BIN:$SYS_PATH" FAKE_UV_LOG="$WORK/$name.uv" /bin/bash "$R/run.sh" --guard "$@" \
    < "$input" > "$WORK/$name.out" 2> "$WORK/$name.err"
  echo $? > "$WORK/$name.rc"
}
rc_is() { [ "$(cat "$WORK/$1.rc")" = "$2" ] || { echo "    rc=$(cat "$WORK/$1.rc"), want $2"; sed 's/^/    /' "$WORK/$1.err"; return 1; }; }
silent() { [ ! -s "$WORK/$1.out" ]; }
says() { grep -qF -- "$2" "$WORK/$1.err"; }
lacks() { ! grep -qF -- "$2" "$WORK/$1.err"; }

# ---------- (1) 종료 코드와 출력 ----------
t1() {
  ready p1
  payload 'ls -al' > "$WORK/in1"
  local c
  for c in 0 2; do
    guard "e$c" "$WORK/in1" hooks/exit.sh "$c"
    check "(1) exit $c passes through" rc_is "e$c" "$c"
    printf 'cat > "$2"\ncat "$3"\necho warn >&2\nexit "$1"\n' > "$R/emit.sh"
    printf '{"hookSpecificOutput":{"permissionDecision":"deny"}}' > "$WORK/json1"
    printf 'a\0b\377\n\n\n' > "$WORK/bytes1"
    guard "j$c" "$WORK/in1" emit.sh "$c" "$WORK/seen$c" "$WORK/json1"
    check "(1) exit $c with a JSON answer" rc_is "j$c" "$c"
    check "(1) exit $c: JSON answer is byte-exact" cmp -s "$WORK/json1" "$WORK/j$c.out"
    check "(1) exit $c: script received the input" cmp -s "$WORK/in1" "$WORK/seen$c"
    check "(1) exit $c: stderr passed" says "j$c" warn
    guard "b$c" "$WORK/in1" emit.sh "$c" /dev/null "$WORK/bytes1"
    check "(1) exit $c: NUL and trailing newlines are byte-exact" cmp -s "$WORK/bytes1" "$WORK/b$c.out"
  done
  # 파이프 버퍼보다 큰 입력을 읽지 않고 끝나도 스크립트의 종료 코드를 쓴다
  payload "echo $(head -c 300000 /dev/zero | tr '\0' a)" > "$WORK/big1"
  for c in 0 2; do
    guard "big$c" "$WORK/big1" hooks/exit.sh "$c"
    check "(1) exit $c without reading a large input" rc_is "big$c" "$c"
  done
  guard bigread "$WORK/big1" emit.sh 0 "$WORK/bigseen" /dev/null
  check '(1) large input is complete' cmp -s "$WORK/big1" "$WORK/bigseen"
  # base64 가 실패하면 거부 응답이 사라지므로 허용하지 않는다
  mkdir "$WORK/nobase"; printf '#!/bin/bash\nexit 1\n' > "$WORK/nobase/base64"; chmod +x "$WORK/nobase/base64"
  # 입력이 복구 명령이어도 스크립트가 낸 거부를 허용으로 바꾸지 않는다
  payload "$RECOVERY" > "$WORK/rec1"
  local input
  for c in 0 2; do
    for input in in1 rec1; do
      env PATH="$WORK/nobase:$SYS_PATH" /bin/bash "$R/run.sh" --guard emit.sh "$c" /dev/null "$WORK/json1" \
        < "$WORK/$input" > "$WORK/nob.out" 2> "$WORK/nob.err"
      echo $? > "$WORK/nob.rc"
      check "(1) output cannot be kept, exit $c, $input -> blocked" rc_is nob 2
    done
  done
}

# ---------- (2) 비정상 종료 ----------
t2() {
  ready p2
  payload 'ls' > "$WORK/in2"; payload "$RECOVERY" > "$WORK/rec2"
  printf 'cat > /dev/null\necho "{}"\nexit 1\n' > "$R/read-fail.sh"
  printf 'echo "{}"\nkill -9 $$\n' > "$R/killed.sh"
  local s
  for s in 'read-fail.sh' 'killed.sh' 'hooks/exit.sh 1' 'hooks/exit.sh 64' 'hooks/exit.sh 78' 'hooks/exit.sh 255'; do
    guard x "$WORK/in2" $s
    check "(2) $s -> blocked" rc_is x 2
    check "(2) $s -> output dropped" silent x
    check "(2) $s -> script failure is reported" says x 'guard script'
    check "(2) $s -> no repair command" lacks x 'setup.sh'
    guard y "$WORK/rec2" $s
    check "(2) $s -> repair command allowed" rc_is y 0
    check "(2) $s -> output dropped for the repair command" silent y
  done

  # stderr 를 읽는 쪽이 먼저 닫히거나 신호를 받아도 2로 끝난다
  for s in 'hooks/exit.sh 1' missing.py; do
    { sleep 0.2; env PATH="$SYS_PATH" /bin/bash "$R/run.sh" --guard $s < "$WORK/in2" 2>&1 > /dev/null; echo $? > "$WORK/pipe.rc"; } | :
    : > "$WORK/pipe.err"
    check "(2) $s with a closed stderr pipe -> blocked" rc_is pipe 2
  done
  printf 'echo $PPID > "$1"\nsleep 0.5\n' > "$R/slow.sh"
  for s in HUP INT QUIT TERM ABRT ALRM USR1 USR2 XCPU XFSZ VTALRM PROF; do
    # 배경 작업은 INT 와 QUIT 를 무시한 채 시작하므로 perl 로 되돌린 뒤 자기 PID 를 남긴다
    (/usr/bin/perl -e '$SIG{INT} = $SIG{QUIT} = "DEFAULT"; open F, ">", shift; print F $$; close F; exec @ARGV' "$WORK/pid-$s" \
      /bin/bash "$R/run.sh" --guard slow.sh "$WORK/started-$s" < "$WORK/in2" > /dev/null 2> "$WORK/sig$s.err"
      echo $? > "$WORK/sig$s.rc") &
    fx_wait_for "$WORK/started-$s" || fail "(2) $s: script did not start"
    kill -"$s" "$(cat "$WORK/pid-$s")"; wait
    check "(2) SIG$s while the script runs -> blocked" rc_is "sig$s" 2
  done

  # 덮어쓰는 도중에 끊겨 잘린 run.sh 는 허용으로 끝나지 않는다. 빈 파일과 첫 줄만 남은 파일은 막을 수 없어 뺀다
  local n total passed=''
  total="$(wc -l < "$R/run.sh")"
  cp "$R/run.sh" "$WORK/run-full.sh"
  n=2
  while [ "$n" -lt "$total" ]; do
    head -n "$n" "$WORK/run-full.sh" > "$R/run.sh"
    guard cut "$WORK/in2" hooks/exit.sh 2
    [ "$(cat "$WORK/cut.rc")" = 2 ] || passed="$passed $n"
    n=$((n + 1))
  done
  cp "$WORK/run-full.sh" "$R/run.sh"
  [ -z "$passed" ] || echo "    not blocked when cut after line:$passed"
  check '(2) run.sh cut after line 2 or later -> blocked' test -z "$passed"

  # 문서가 안내하는 bash -p 호출은 상속된 bash 설정의 영향을 받지 않는다. 가짜 Python 도 bash 라 그 설정을
  # 읽으므로, 스크립트를 실행하기 전에 run.sh 가 스스로 막는 경우(없는 스크립트)로 확인한다.
  echo 'exit 0' > "$WORK/bashenv"
  for s in SHELLOPTS=noexec "BASH_ENV=$WORK/bashenv" 'BASH_FUNC_exit%%=() { builtin exit 0; }'; do
    env PATH="$SYS_PATH" "$s" /bin/bash -p "$R/run.sh" --guard missing.py < "$WORK/in2" > "$WORK/priv.out" 2> "$WORK/priv.err"
    echo $? > "$WORK/priv.rc"
    check "(2) bash -p with ${s%%=*} -> blocked" rc_is priv 2
  done
}

# ---------- (3), (4) 복구 명령 검사 ----------
# matrix <label> <args...> — 실패하는 실행에서 복구 명령만 통과하는지 확인한다
matrix() {
  local label="$1" n="m$1" file raw; shift
  local dir="$WORK/$n"; mkdir "$dir"
  raw="$("$NODE" -e 'process.stdout.write(JSON.stringify(process.argv[1]))' "$RECOVERY")"
  allow() { guard "$n" "$dir/in" $ARGS; check "($label) allowed: $1" rc_is "$n" 0; check "($label) allowed: $1, no output" silent "$n"; }
  block() { guard "$n" "$dir/in" $ARGS; check "($label) blocked: $1" rc_is "$n" 2; }
  ARGS="$*"

  payload "$RECOVERY" > "$dir/in"; allow 'exact command'
  (cd "$P/sub" && guard "$n" "$dir/in" $ARGS); check "($label) allowed: from a subfolder" rc_is "$n" 0
  printf ' { "tool_name" : "Bash",\n "x": null, "tool_input" : { "z": null, "command" : %s } }\n' "$raw" > "$dir/in"; allow 'other spacing and key order'
  "$NODE" -e 'const e = [...process.argv[1]].map(c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")).join(""); process.stdout.write(`{"tool_input":{"command":"${e}"}}`)' "$RECOVERY" > "$dir/in"; allow 'unicode escapes'

  payload 'ls' > "$dir/in"; block 'other command'
  payload "$RECOVERY; ls" > "$dir/in"; block 'followed by a command'
  payload "$RECOVERY && ls" > "$dir/in"; block 'followed by && command'
  payload "$RECOVERY extra" > "$dir/in"; block 'argument'
  payload "$RECOVERY " > "$dir/in"; block 'trailing space'
  payload " $RECOVERY" > "$dir/in"; block 'leading space'
  payload "$RECOVERY"$'\n' > "$dir/in"; block 'trailing newline'
  payload "$RECOVERY"$'\n\n' > "$dir/in"; block 'trailing newlines'
  payload $'\n'"$RECOVERY" > "$dir/in"; block 'leading newline'
  payload "$RECOVERY"$'\n'ls > "$dir/in"; block 'second line'
  payload "${RECOVERY}x" > "$dir/in"; block 'one more character'
  printf '{"tool_input":{"command":%s\\u0000"}}' "${raw%\"}" > "$dir/in"; block 'trailing NUL'
  payload 'bash .harness/runtime/setup.sh' > "$dir/in"; block 'relative path'
  payload "bash '.harness/runtime/setup.sh'" > "$dir/in"; block 'quoted relative path'
  payload "bash \"$R/setup.sh\"" > "$dir/in"; block 'other quoting'
  printf '{"tool_input":{"command":"ls","description":%s}}' "$raw" > "$dir/in"; block 'in the description'
  printf '{"command":%s,"tool_input":{"command":"ls"}}' "$raw" > "$dir/in"; block 'at the top level'
  printf '{"command":%s}' "$raw" > "$dir/in"; block 'field missing'
  printf '{"tool_input":{"command":[%s]}}' "$raw" > "$dir/in"; block 'array'
  printf '{"tool_input":{"command":{"a":%s}}}' "$raw" > "$dir/in"; block 'object'
  printf '{"tool_input":{"command":{%s:1}}}' "$raw" > "$dir/in"; block 'object whose key is the command'
  printf '{"tool_input":{"command":1}}' > "$dir/in"; block 'number'
  printf '{"tool_input":{"command":null}}' > "$dir/in"; block 'null'
  printf '{"tool_input":{"command":%s}' "$raw" > "$dir/in"; block 'broken JSON'
  : > "$dir/in"; block 'empty input'

  payload "$RECOVERY" > "$dir/in"
  sed 's#/usr/bin/plutil#/nonexistent/plutil#g' "$FX_SRC/run.sh" > "$R/run.sh"
  block 'plutil is missing'
  cp "$FX_SRC/run.sh" "$R/run.sh"
}
t3() { ready p3; matrix 3 hooks/exit.sh 1; }
t4() { ready p4; mv "$R/.venv" "$WORK/moved4"; matrix 4 hooks/exit.sh 0; }

# ---------- (5) 환경 실패 상태 ----------
t5() {
  local state
  for state in absent no-record definition-mixed definition-missing pyvenv-lost fake-broken fake-foreign; do
    ready "p5-$state"
    case "$state" in
      absent) mv "$R/.venv" "$WORK/moved5" ;;
      no-record) rm "${R:?}/.venv/harness-definition" ;;
      definition-mixed) echo '# newer' >> "$R/pyproject.toml" ;;
      definition-missing) rm "${R:?}/definition.sha256" ;;
      pyvenv-lost) rm "${R:?}/.venv/pyvenv.cfg" ;;
      *) : > "$R/.venv/$state" ;;
    esac
    printf 'echo ran > "$1"\nexit 1\n' > "$R/mark.sh"
    payload 'ls' > "$WORK/in5"; payload "$RECOVERY" > "$WORK/rec5"
    guard "a$state" "$WORK/in5" mark.sh "$WORK/mark-$state"
    check "(5) $state -> blocked" rc_is "a$state" 2
    check "(5) $state -> reason" says "a$state" 'environment is not ready'
    check "(5) $state -> repair command shown" says "a$state" "$RECOVERY"
    case "$state" in fake-*) ;; *) check "(5) $state -> script not run" test ! -e "$WORK/mark-$state" ;; esac
    guard "b$state" "$WORK/rec5" mark.sh /dev/null
    check "(5) $state -> repair command allowed" rc_is "b$state" 0
    check "(5) $state -> no uv call" test "$(fx_calls "$WORK/a$state.uv")$(fx_calls "$WORK/b$state.uv")" = 00
  done
}

# ---------- (6) 실행 중 기록이 사라짐 ----------
t6() {
  ready p6
  payload 'ls' > "$WORK/in6"; payload "$RECOVERY" > "$WORK/rec6"
  printf 'mv "$1/.venv/harness-definition" "$2"\nexit "$3"\n' > "$R/lose.sh"
  local kept="$WORK/record6" c n input
  for c in 1:in6:2 1:rec6:0 2:in6:2 2:rec6:2; do
    IFS=: read -r c input n <<< "$c"
    guard l "$WORK/$input" lose.sh "$R" "$kept" "$c"
    check "(6) record lost, exit $c, $input -> $n" rc_is l "$n"
    [ "$c" != 1 ] || [ "$input" != in6 ] || check '(6) record lost, exit 1 -> environment failure' says l "$RECOVERY"
    mv "$kept" "$R/.venv/harness-definition"
  done
}

# ---------- (7) 입력을 파일에 쓰지 않음 ----------
t7() {
  ready p7
  payload 'secret-token' > "$WORK/in7"
  mkdir "$WORK/tmp7"
  printf '{ [ -p /dev/stdin ] && echo pipe; ls -A "$TMPDIR"; ls -A .; } > "$1"\n' > "$R/look.sh"
  (cd "$P/sub" && TMPDIR="$WORK/tmp7" guard f "$WORK/in7" look.sh "$WORK/look7")
  check '(7) ran' rc_is f 0
  check '(7) stdin is a pipe and no file appears' test "$(cat "$WORK/look7")" = pipe
  check '(7) no temporary file syntax in run.sh' test -z "$(grep -nE 'mktemp|<<' "$FX_SRC/run.sh")"
}

# ---------- (8) 인자 오류와 알림 ----------
t8() {
  ready p8
  payload "$RECOVERY" > "$WORK/in8"
  local a
  for a in '' /abs.py ../setup.sh missing.py; do
    guard a "$WORK/in8" $a
    check "(8) argument error '$a' -> 2" rc_is a 2
  done
  printf 'printf "%%s|" "$@"\n' > "$R/args.sh"
  guard args "$WORK/in8" args.sh 'a b' '' c
  check '(8) script arguments' test "$(cat "$WORK/args.out")" = 'a b||c|'
}

fx_parallel t1 t2 t3 t4 t5 t6 t7 t8
fx_finish
