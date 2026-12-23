#!/usr/bin/env bash
#
# deploy-harness-runtime.test.sh — 배포의 하네스 Python 환경 소유권 확인과 설치 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/deploy-harness-runtime.test.sh
#
#   (1) 상태 표의 배포 열 (외부)        (2) 자기 동기화              (3) 링크인 .harness, .harness/runtime
#   (3b) 접근할 수 없는 폴더, 폴더인 setup.sh
#   (4) 매니페스트 기록 뒤 설치         (5) 설치 실패와 uv 없음      (6) 섞이거나 바뀐 정의
#   (7) 옛 배포본으로 되돌린 뒤 재배포  (8) dry-run                  (9) 끊긴 설치와 git status
# 저장소 사본에서 실행한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init
unset LANG_JS_ROOT LANG_JS_HOME

BIN="$WORK/bin"
fx_fake_uv "$BIN"
WARNING='[deploy-harness] warning: runtime setup failed: '
# uv 가 없는 PATH, rsync 가 없는 PATH
NOUV="$WORK/nouv"; mkdir "$NOUV"
ln -s "$(command -v node)" "$NOUV/node"
NORSYNC="$WORK/norsync"; mkdir "$NORSYNC"
for tool in "$BIN/uv" "$NOUV/node" /usr/bin/* /bin/*; do
  [ "${tool##*/}" = rsync ] || [ -e "$NORSYNC/${tool##*/}" ] || ln -s "$tool" "$NORSYNC/${tool##*/}"
done

copy_repo() { mkdir -p "$1"; cp -R "$FX_REPO/scripts" "$FX_REPO/src" "$1/"; rm -rf "${1:?}/src/.harness/runtime/.venv"; }
REPO="$WORK/repo"; copy_repo "$REPO"

# deploy <name> <repo> [args...] — PATH 는 DEPLOY_PATH 로 바꾼다
deploy() {
  local name="$1" repo="$2"; shift 2
  PATH="${DEPLOY_PATH:-$BIN:$PATH}" FAKE_UV_LOG="$WORK/$name.uv" \
    bash "$repo/scripts/deploy-harness.sh" "$@" > "$WORK/$name.out" 2>&1
  echo $? > "$WORK/$name.rc"
}
external() { local name="$1" target="$2"; shift 2; deploy "$name" "$REPO" --skip-gitignore "$@" "$target"; }
show() { sed 's/^/    /' "$WORK/$1.out"; return 1; }
ok() { [ "$(cat "$WORK/$1.rc")" = 0 ] || show "$1"; }
failed() { [ "$(cat "$WORK/$1.rc")" != 0 ] || show "$1"; }
says() { grep -qF -- "$2" "$WORK/$1.out" || show "$1"; }
silent() { ! grep -qF -- "$2" "$WORK/$1.out" || show "$1"; }
calls() { [ "$(fx_calls "$WORK/$1.uv")" = "$2" ] || { echo "    uv calls: $(fx_calls "$WORK/$1.uv")"; return 1; }; }
warned() { [ "$(grep -cF -- "$WARNING" "$WORK/$1.out")" = 1 ] && grep -F -- "$WARNING" "$WORK/$1.out" | grep -F -- "$2" | grep -qF -- "to repair it, run: bash '" || show "$1"; }
ready() {
  local rt="$1/.harness/runtime"
  (cd "$rt" && cat $FX_DEFS .venv/pyvenv.cfg | cmp -s - .venv/harness-definition)
}
gone() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
# tree <dir> — 큰 폴더의 전후 비교용. 파일마다 프로세스를 띄우지 않는다
tree() { (cd "$1" && find . | LC_ALL=C sort && find . -type l -exec readlink {} \; && find . -type f -exec shasum -a 256 {} + | LC_ALL=C sort); }

# ---------- (1) 외부 배포의 상태 표 ----------
t1() {
  local state T V expect before kind
  T="$WORK/p1"; V="$T/.harness/runtime/.venv"; mkdir "$T"
  external d1-absent "$T"
  check '(1) absent -> exit 0' ok d1-absent
  check '(1) absent -> installed' ready "$T"
  check '(1) absent -> no warning' silent d1-absent warning:
  for state in ready partial no-record no-pyvenv broken; do
    expect=1
    case "$state" in
      ready) expect=0; : > "$V/kept" ;;
      partial) rm -rf "${V:?}"; mkdir "$V"; : > "$V/partial" ;;
      no-record) rm "${V:?}/harness-definition" ;;
      no-pyvenv) rm "${V:?}/pyvenv.cfg" ;;
      broken) : > "$V/fake-broken" ;;
    esac
    external "d1-$state" "$T"
    check "(1) $state -> exit 0" ok "d1-$state"
    check "(1) $state -> uv calls $expect" calls "d1-$state" "$expect"
    check "(1) $state -> ready" ready "$T"
    [ "$state" != ready ] || check '(1) ready -> environment untouched' test -e "$V/kept"
  done
  check '(1) backups have no .venv' test -z "$(find "$T/.harness-backups" -name .venv)"

  mv "$V" "$WORK/out1"; ln -s "$WORK/out1" "$V"; before="$(tree "$WORK/out1")"
  external d1-link "$T"
  check '(1) link -> exit 0' ok d1-link
  check '(1) link -> warning' warned d1-link 'is a symbolic link'
  check '(1) link -> link kept' test "$(readlink "$V")" = "$WORK/out1"
  check '(1) link -> linked folder unchanged' test "$before" = "$(tree "$WORK/out1")"

  # setup.sh 가 없어도 매니페스트에 기록돼 있으면 하네스의 것이다
  rm "${V:?}" "${T:?}/.harness/runtime/setup.sh"; mkdir "$V"
  external d1-listed "$T"
  check '(1) setup.sh only in the manifest -> exit 0' ok d1-listed
  check '(1) setup.sh only in the manifest -> installed' ready "$T"

  for kind in folder link; do
    T="$WORK/p1-$kind"; V="$T/.harness/runtime/.venv"; mkdir -p "$T/.harness/runtime"
    if [ "$kind" = folder ]; then mkdir "$V"; else mkdir "$WORK/mine"; ln -s "$WORK/mine" "$V"; fi
    echo mine > "$V/mine"; before="$(tree "$T")"
    external "d1-foreign-$kind" "$T"
    check "(1) foreign $kind -> failure" failed "d1-foreign-$kind"
    check "(1) foreign $kind -> nothing changed" test "$before" = "$(tree "$T")"
    check "(1) foreign $kind -> content kept" grep -qx mine "$V/mine"
    check "(1) foreign $kind -> how to go on" says "d1-foreign-$kind" "rm -rf '$V'"
    check "(1) foreign $kind -> older version explained" says "d1-foreign-$kind" 'older harness version'
  done
}

# ---------- (2) 자기 동기화 ----------
t2() {
  local R="$WORK/self2" before
  copy_repo "$R"
  mkdir -p "$R/.harness/runtime/.venv"; echo mine > "$R/.harness/runtime/.venv/mine"; before="$(tree "$R")"
  deploy d2-foreign "$R"
  check '(2) self-sync, foreign .venv -> failure' failed d2-foreign
  check '(2) self-sync, foreign .venv -> nothing changed' test "$before" = "$(tree "$R")"
  check '(2) self-sync, foreign .venv -> how to go on' says d2-foreign "rm -rf '$R/.harness/runtime/.venv'"
  rm -rf "${R:?}/.harness/runtime/.venv"
  deploy d2 "$R"
  check '(2) self-sync -> exit 0' ok d2
  check '(2) self-sync -> installed' ready "$R"
  check '(2) self-sync -> nothing in src/' gone "$R/src/.harness/runtime/.venv"
  deploy d2-again "$R"
  check '(2) self-sync again -> no uv call' calls d2-again 0
}

# ---------- (3) 링크 ----------
t3() {
  local link tool T out before
  for link in .harness .harness/runtime; do
    for tool in rsync cp; do
      if [ "$tool" = rsync ] && ! command -v rsync > /dev/null 2>&1; then echo 'SKIP (3) rsync is not installed'; continue; fi
      T="$WORK/p3-$tool-$(basename "$link")"; out="$T-out"
      fx_runtime "$T"; mkdir "$T/.harness/runtime/.venv"; echo other > "$T/.harness/runtime/.venv/other"
      mv "$T/$link" "$out"; ln -s "$out" "$T/$link"; before="$(tree "$T")$(tree "$out")"
      if [ "$tool" = cp ]; then DEPLOY_PATH="$NORSYNC" external d3 "$T"; else external d3 "$T"; fi
      check "(3) $tool, $link link -> copy tool" says d3 "copy tool: $tool"
      check "(3) $tool, $link link -> failure" failed d3
      check "(3) $tool, $link link -> reason" says d3 'is a symbolic link; nothing was changed'
      check "(3) $tool, $link link -> no backup" gone "$T/.harness-backups"
      check "(3) $tool, $link link -> nothing changed" test "$before" = "$(tree "$T")$(tree "$out")"
    done
  done
}

# ---------- (3b) 소유권을 판정할 수 없는 상태 ----------
t3b() {
  local case tool T before reason locked
  for case in harness-locked runtime-locked setup-dir setup-dir-full; do
    for tool in rsync cp; do
      if [ "$tool" = rsync ] && ! command -v rsync > /dev/null 2>&1; then echo 'SKIP (3b) rsync is not installed'; continue; fi
      T="$WORK/p3b-$tool-$case"; locked=''; reason='is not accessible; nothing was changed'
      mkdir -p "$T/.harness/runtime/.venv"; echo mine > "$T/.harness/runtime/.venv/mine"
      case "$case" in
        harness-locked) locked="$T/.harness" ;;
        runtime-locked) locked="$T/.harness/runtime" ;;
        setup-dir*) mkdir "$T/.harness/runtime/setup.sh"; reason='is a directory; nothing was changed' ;;
      esac
      [ "$case" != setup-dir-full ] || : > "$T/.harness/runtime/setup.sh/file"
      before="$(tree "$T")"
      [ -z "$locked" ] || chmod 400 "$locked"
      if [ "$tool" = cp ]; then DEPLOY_PATH="$NORSYNC" external "d3b-$tool-$case" "$T"; else external "d3b-$tool-$case" "$T"; fi
      [ -z "$locked" ] || chmod 755 "$locked"
      check "(3b) $tool, $case -> failure" failed "d3b-$tool-$case"
      check "(3b) $tool, $case -> reason" says "d3b-$tool-$case" "$reason"
      check "(3b) $tool, $case -> uv not called" calls "d3b-$tool-$case" 0
      check "(3b) $tool, $case -> nothing changed" test "$before" = "$(tree "$T")"
    done
  done
}

# ---------- (4) 매니페스트 기록 뒤 설치 ----------
t4() {
  local R="$WORK/repo4" T
  copy_repo "$R"
  printf '#!/bin/bash\necho x >> "$REC4/calls"\ncp "$(dirname "$0")/../.deploy-manifest.json" "$REC4/manifest"\n' > "$R/src/.harness/runtime/setup.sh"
  export REC4="$WORK/rec4"; mkdir "$REC4"
  T="$WORK/p4"; mkdir "$T"
  deploy d4 "$R" --skip-gitignore "$T"
  check '(4) deploy -> exit 0' ok d4
  check '(4) setup runs once' test "$(grep -c x "$REC4/calls")" = 1
  check '(4) new manifest exists when setup runs' cmp -s "$REC4/manifest" "$T/.harness/.deploy-manifest.json"
  check '(4) manifest lists setup.sh' grep -qF '".harness/runtime/setup.sh"' "$REC4/manifest"
  T="$WORK/p4b"; mkdir -p "$T/.harness/.deploy-manifest.json/x"; rm "$REC4/calls"
  deploy d4b "$R" --skip-gitignore "$T"
  check '(4) manifest cannot be written -> failure' failed d4b
  check '(4) manifest cannot be written -> setup not called' gone "$REC4/calls"
}

# ---------- (5) 설치 실패, uv 없음 ----------
t5() {
  local T="$WORK/it's p5" command
  mkdir "$T"
  FAKE_UV_FAIL=2 external d5 "$T"
  check '(5) setup fails -> exit 0' ok d5
  check '(5) setup fails -> one warning with reason and command' warned d5 'uv sync failed'
  check '(5) setup fails -> deploy finished' says d5 '[deploy-harness] done'
  DEPLOY_PATH="$NOUV:/usr/bin:/bin" external d5-nouv "$T"
  check '(5) no uv -> exit 0' ok d5-nouv
  check '(5) no uv -> one warning with reason and command' warned d5-nouv 'uv is not installed'
  command="$(sed -n 's/.*to repair it, run: //p' "$WORK/d5-nouv.out")"
  check '(5) the repair command works' env PATH="$BIN:$PATH" FAKE_UV_LOG="$WORK/fix5.uv" bash -c "$command"
  check '(5) repaired' ready "$T"
}

# 설치 출력에 깨진 글자가 있거나, 설치 중에 프로세스 그룹 전체가 신호를 받아도 원인을 알린다
t5b() {
  local R="$WORK/repo5b" T="$WORK/p5b" signal tries
  copy_repo "$R"; mkdir "$T"
  printf '#!/bin/bash\nprintf "uv: \\377\\376 bad\\n" >&2\necho "harness-runtime setup: error: broken text" >&2\nexit 1\n' > "$R/src/.harness/runtime/setup.sh"
  LC_ALL=en_US.UTF-8 deploy d5-bytes "$R" --skip-gitignore "$T"
  check '(5) invalid bytes in the setup output -> exit 0' ok d5-bytes
  check '(5) invalid bytes in the setup output -> warning with reason' warned d5-bytes 'broken text'

  # setup.sh 는 tee 가 도는 것을 출력으로 확인한 뒤 그룹 전체에 신호를 보낸다
  cat > "$R/src/.harness/runtime/setup.sh" <<'SETUP'
#!/bin/bash
trap 'sleep 0.5; echo "harness-runtime setup: error: interrupted" >&2; echo end >&2; : > "$MARK5/$SIG5"; exit 130' "$SIG5"
echo setup-started
until grep -q setup-started "$OUT5"; do sleep 0.05; done
kill -s "$SIG5" 0
sleep 5
SETUP
  export MARK5="$WORK/mark5"; mkdir "$MARK5"
  for signal in INT HUP; do
    PATH="$BIN:$PATH" SIG5="$signal" OUT5="$WORK/d5-$signal.out" \
      perl -e '$SIG{INT} = $SIG{HUP} = "DEFAULT"; setpgrp(0, 0); exec @ARGV' \
      bash "$R/scripts/deploy-harness.sh" --skip-gitignore "$T" > "$WORK/d5-$signal.out" 2>&1
    echo $? > "$WORK/d5-$signal.rc"
    tries=0
    until [ -e "$MARK5/$signal" ] || [ "$tries" -ge 100 ]; do sleep 0.05; tries=$((tries + 1)); done
    check "(5) SIG$signal to the group -> setup.sh finishes its cleanup" test -e "$MARK5/$signal"
  done
  check '(5) SIGINT to the group -> exit 0' ok d5-INT
  check '(5) SIGINT to the group -> warning with reason' warned d5-INT 'interrupted'
}

# ---------- (6) 섞이거나 바뀐 정의 ----------
t6() {
  local f T R
  for f in $FX_DEFS; do
    T="$WORK/p6-$f"; fx_runtime "$T"; printf '\n# other version\n' >> "$T/.harness/runtime/$f"
    PATH="$BIN:$PATH" FAKE_UV_LOG="$WORK/s6-$f.uv" bash "$T/.harness/runtime/setup.sh" > /dev/null 2>&1
    check "(6) mixed $f -> not installed before the deploy" gone "$T/.harness/runtime/.venv"
    external "d6-$f" "$T"
    check "(6) mixed $f -> exit 0" ok "d6-$f"
    check "(6) mixed $f -> installed" ready "$T"
  done
  R="$WORK/repo6"; copy_repo "$R"; fx_new_definition "$R/src/.harness/runtime"
  deploy d6-same "$REPO" --skip-gitignore "$T"
  check '(6) same definition -> no uv call' calls d6-same 0
  deploy d6-new "$R" --skip-gitignore "$T"
  check '(6) new definition -> installed again' calls d6-new 1
  check '(6) new definition -> ready' ready "$T"
}

# ---------- (7) 옛 배포본으로 되돌리기 ----------
t7() {
  local R="$WORK/repo7" T="$WORK/p7"
  copy_repo "$R"; mkdir "$T"
  # 런타임이 없던 배포본: 파일과, 배포 스크립트의 두 호출을 뺀다
  rm -rf "${R:?}/src/.harness/runtime"
  sed -e '/^check_runtime_ownership$/d' -e '/^run_runtime_setup$/d' "$REPO/scripts/deploy-harness.sh" > "$R/scripts/deploy-harness.sh"
  external d7-new "$T"
  deploy d7-old "$R" --skip-gitignore "$T"
  check '(7) older version -> exit 0' ok d7-old
  check '(7) older version -> setup.sh removed, .venv left' test ! -e "$T/.harness/runtime/setup.sh" -a -d "$T/.harness/runtime/.venv"
  external d7-again "$T"
  check '(7) redeploy -> stopped' failed d7-again
  check '(7) redeploy -> older version explained' says d7-again 'older harness version'
  rm -rf "${T:?}/.harness/runtime/.venv"
  external d7-last "$T"
  check '(7) .venv deleted -> exit 0' ok d7-last
  check '(7) .venv deleted -> installed' ready "$T"
}

# ---------- (8) dry-run ----------
t8() {
  local T="$WORK/p8" R="$WORK/self8" before
  mkdir "$T"; external d8-pre "$T"; rm "${T:?}/.harness/runtime/.venv/harness-definition"
  before="$(tree "$T")"
  external d8 "$T" --dry-run
  check '(8) external -> exit 0' ok d8
  check '(8) external -> command shown' says d8 "would run: bash '$T/.harness/runtime/setup.sh'"
  check '(8) external -> nothing changed' test "$before" = "$(tree "$T")"
  check '(8) external -> no uv call' calls d8 0
  copy_repo "$R"; before="$(tree "$R")"
  deploy d8-self "$R" --dry-run
  check '(8) self-sync -> exit 0' ok d8-self
  check '(8) self-sync -> command shown' says d8-self "would run: bash '$R/.harness/runtime/setup.sh'"
  check '(8) self-sync -> nothing changed' test "$before" = "$(tree "$R")"
  check '(8) self-sync -> no uv call' calls d8-self 0
  T="$WORK/p8-foreign"; mkdir -p "$T/.harness/runtime/.venv"
  external d8-foreign "$T" --dry-run; external d8-real "$T"
  check '(8) conflict -> failure' failed d8-foreign
  check '(8) conflict -> same exit code as a real deploy' cmp -s "$WORK/d8-foreign.rc" "$WORK/d8-real.rc"
  check '(8) conflict -> reason' says d8-foreign 'was not created by this harness'
  echo '{broken' > "$T/.harness/.deploy-manifest.json"; before="$(tree "$T")"
  external d8-broken "$T"
  check '(8) conflict, broken manifest -> failure' failed d8-broken
  check '(8) conflict, broken manifest -> unreadable manifest reported' says d8-broken 'failed to parse manifest'
  check '(8) conflict, broken manifest -> nothing changed' test "$before" = "$(tree "$T")"
}

# ---------- (9) 끊긴 설치와 git status ----------
t9() {
  local mode T
  for mode in self external; do
    T="$WORK/p9-$mode"
    if [ "$mode" = self ]; then copy_repo "$T"; else mkdir "$T"; fi
    git -C "$T" init -q
    if [ "$mode" = self ]; then FAKE_UV_ABORT=1 deploy "d9-$mode" "$T"; else FAKE_UV_ABORT=1 external "d9-$mode" "$T"; fi
    check "(9) $mode, killed setup -> exit 0" ok "d9-$mode"
    check "(9) $mode, killed setup -> warning" warned "d9-$mode" 'exit code'
    check "(9) $mode -> partial .venv without .gitignore" test -e "$T/.harness/runtime/.venv/partial-file" -a ! -e "$T/.harness/runtime/.venv/.gitignore"
    git -C "$T" status --porcelain --untracked-files=all > "$WORK/status9-$mode"
    check "(9) $mode -> runtime files are visible to git" grep -qF '.harness/runtime/setup.sh' "$WORK/status9-$mode"
    check "(9) $mode -> .venv is not" test "$(grep -cF 'runtime/.venv' "$WORK/status9-$mode")" = 0
    check "(9) $mode -> .gitignore has the rule" grep -qE '^/?\.venv/?$' "$T/.harness/runtime/.gitignore"
  done
}

fx_parallel t1 t2 t3 t3b t4 t5 t5b t6 t7 t8 t9
fx_finish
