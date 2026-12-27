#!/usr/bin/env bash
#
# deploy-harness-runtime.test.sh — 배포의 하네스 Python 환경 소유권 확인과 설치, 상위 폴더 링크 검사 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/deploy-harness-runtime.test.sh
#
#   (1) 상태 표의 배포 열 (외부)        (2) 자기 동기화              (3) 링크인 .harness, .harness/runtime
#   (3b) 접근할 수 없는 폴더, 폴더인 setup.sh
#   (4) 매니페스트 기록 뒤 설치         (5) 설치 실패와 uv 없음      (6) 섞이거나 바뀐 정의
#   (7) 옛 배포본으로 되돌린 뒤 재배포  (8) dry-run                  (9) 끊긴 설치와 git status
#   (10) 하네스 파일의 상위 폴더인 링크   (11) CDPATH 와 상대 경로 (verify-deploy-parity.sh 포함)
#   (12) 백업 폴더: 미리 놓인 링크, 만들 수 없는 경우, 빈 폴더와 임시 파일 정리
#   (13) .gitignore 의 하네스 블록 상태: 손상, 판정 실패, 최신, 갱신
#   (14) 빈 폴더 삭제의 dry-run 예고와 실제 결과
# 저장소 사본에서 실행한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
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
  check '(7) older script has neither runtime call' \
    test "$(grep -cE '^[[:space:]]*(check_runtime_ownership|run_runtime_setup)([[:space:]]|$)' "$R/scripts/deploy-harness.sh")" = 0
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

# ---------- (10) 하네스 파일의 상위 폴더인 링크 ----------
if command -v rsync > /dev/null 2>&1; then TOOLS10='rsync cp'; else TOOLS10=cp; echo 'SKIP (10) rsync is not installed'; fi
manifest10() { # <files...>
  printf '%s\n' "$@" > "$T.files"
  node "$REPO/src/.harness/scripts/deploy-manifest.js" write "$T/.harness/.deploy-manifest.json" "$T.files" --commit=c --branch=b
}
# plain <name> [files...] — 이번 설치 목록에 없는 옛 파일이 있는 대상. T 를 정하고 OUT 에 바깥 폴더를 만든다
plain() {
  local rel
  T="$WORK/$1"; OUT="$T-out"; shift
  [ "$#" -gt 0 ] || set -- .claude/rules/old.md .agents/skills/old/SKILL.md .harness/rules/old.md
  mkdir -p "$T/.claude/rules" "$T/.harness" "$OUT"
  for rel in "$@"; do mkdir -p "$T/$(dirname "$rel")"; echo "$rel" > "$T/$rel"; done
  manifest10 "$@"
}
# move_out <rel> [dest] — 폴더를 옮기고 그 자리에 링크를 둔다. 링크를 거치면 같은 이름의 파일이 있다
move_out() { local dest="${2:-$OUT/$(basename "$1")}"; mv "$T/$1" "$dest"; ln -s "$dest" "$T/$1"; }
code() { [ "$(cat "$WORK/$1.rc")" = "$2" ] || { echo "    exit code: $(cat "$WORK/$1.rc")"; show "$1"; }; }
once() { [ "$(grep -cF -- "$2" "$WORK/$1.out")" = 1 ] || show "$1"; }
# message <name> — 오류 메시지의 첫 줄부터 끝까지
message() { sed -n '/^deploy-harness: /,$p' "$WORK/$1.out"; }
# links <name> <rel...> — 메시지의 링크 목록이 대상 T 아래의 이 경로들과 순서까지 같다
links() {
  local name="$1" rel; shift
  for rel in "$@"; do printf '  %s/%s\n' "$T" "$rel"; done > "$WORK/$name.want"
  message "$name" | grep '^  ' | cmp -s "$WORK/$name.want" - || show "$name"
}
# only <name> <message> — 오류 메시지가 이것뿐이다
only() { [ "$(message "$1")" = "deploy-harness: $2" ] || show "$1"; }
# run10 <name> <tool> <mode>
run10() {
  local path=''
  [ "$2" != cp ] || path="${PATH10:+$PATH10:}$NORSYNC"
  [ "$2" != rsync ] || path="${PATH10:+$PATH10:}$BIN:$PATH"
  if [ "$3" = dry-run ]; then DEPLOY_PATH="$path" external "$1" "$T" --dry-run; else DEPLOY_PATH="$path" external "$1" "$T"; fi
}
# both <label> <확인 함수> [인자...] — 두 복사 도구의 dry-run 과 실제 실행이 모두 종료 코드 1이고 아무것도 바꾸지 않는다
both() {
  local label="$1" verify="$2" tool mode name before; shift 2
  before="$(tree "$T"; tree "$OUT")"
  for tool in $TOOLS10; do
    for mode in dry-run real; do
      name="d10-$label-$tool-$mode"
      run10 "$name" "$tool" "$mode"
      check "(10) $label, $tool, $mode -> copy tool" says "$name" "copy tool: $tool"
      check "(10) $label, $tool, $mode -> exit 1" code "$name" 1
      check "(10) $label, $tool, $mode -> message" "$verify" "$name" "$@"
      check "(10) $label, $tool, $mode -> no backup" gone "$T/.harness-backups"
      check "(10) $label, $tool, $mode -> nothing changed" test "$before" = "$(tree "$T"; tree "$OUT")"
    done
    check "(10) $label, $tool -> dry-run gives the same message" \
      test "$(message "d10-$label-$tool-dry-run")" = "$(message "d10-$label-$tool-real")"
  done
}
t10() {
  plain p10-top; move_out .claude; both top links .claude
  plain p10-middle; move_out .harness/rules; both middle links .harness/rules
  plain p10-dangling; rm -r "${T:?}/.claude/rules"; ln -s "$WORK/nowhere" "$T/.claude/rules"; both dangling links .claude/rules
  plain p10-inside; move_out .claude/rules "$T/shared"; both inside links .claude/rules
}
t10b() {
  plain p10-two; move_out .claude/rules; move_out .agents; both two-links links .agents .claude/rules
  check '(10) message says nothing was changed' says d10-two-links-cp-real 'these folders are symbolic links; nothing was changed:'
  check '(10) message says what to do next' says d10-two-links-cp-real 'Remove the links and deploy again.'
  plain p10-spelling .claude/rules/a.md .claude//rules/b.md ./.claude/rules/c.md
  move_out .claude/rules; both spelling links .claude/rules
  # 서로 다른 링크는 같은 곳을 가리켜도 각각 알린다
  plain p10-same .claude/rules/old.md .agents/old.md
  rm -r "${T:?}/.claude/rules" "${T:?}/.agents"; echo a > "$OUT/old.md"
  ln -s "$OUT" "$T/.claude/rules"; ln -s "$OUT" "$T/.agents"; both same-target links .agents .claude/rules
  plain p10-nested; move_out .claude/rules "$OUT/deep"; move_out .claude; both nested links .claude
}
t10c() {
  local R="$WORK/self10" mode before
  : > "$WORK/case-probe10"
  if [ -e "$WORK/CASE-PROBE10" ]; then
    # 이번 설치 목록의 표기는 .claude/rules 다
    plain p10-case .claude/Rules/old.md; move_out .claude/rules; both case links .claude/Rules
  else
    echo 'SKIP (10) case: the volume is case-sensitive'
  fi
  # 링크의 식별자를 읽지 못해도 빠짐없이 알린다
  mkdir "$WORK/nostat"; printf '#!/bin/bash\necho "stat: failed" >&2\nexit 1\n' > "$WORK/nostat/stat"; chmod +x "$WORK/nostat/stat"
  plain p10-nostat; move_out .claude/rules; move_out .agents
  PATH10="$WORK/nostat" both nostat links .agents .claude/rules
  # 이번에는 설치하지 않는 파일의 상위 폴더
  plain p10-codex .codex/skills/old/SKILL.md; move_out .codex; both codex links .codex

  copy_repo "$R"; mkdir -p "$R/.claude" "$WORK/self10-out"; echo mine > "$WORK/self10-out/mine"
  ln -s "$WORK/self10-out" "$R/.claude/rules"; before="$(tree "$R"; tree "$WORK/self10-out")"; T="$R"
  for mode in dry-run real; do
    if [ "$mode" = dry-run ]; then deploy "d10-self-$mode" "$R" --dry-run; else deploy "d10-self-$mode" "$R"; fi
    check "(10) self-sync, $mode -> mode" says "d10-self-$mode" 'mode: self-sync'
    check "(10) self-sync, $mode -> exit 1" code "d10-self-$mode" 1
    check "(10) self-sync, $mode -> link listed" links "d10-self-$mode" .claude/rules
    check "(10) self-sync, $mode -> nothing changed" test "$before" = "$(tree "$R"; tree "$WORK/self10-out")"
  done
}
# 이전 매니페스트의 상태와 기존 검사의 순서
t10d() {
  local case text tool mode name foreign
  plain p10-nomanifest; rm "${T:?}/.harness/.deploy-manifest.json"; move_out .claude/rules; both no-manifest links .claude/rules
  plain p10-broken; echo '{broken' > "$T/.harness/.deploy-manifest.json"; move_out .claude/rules; both broken-manifest links .claude/rules
  plain p10-owned .claude/rules/old.md .harness/runtime/setup.sh
  rm "${T:?}/.harness/runtime/setup.sh"; mkdir "$T/.harness/runtime/.venv"; move_out .claude; both owned-venv links .claude

  # 기존 검사가 먼저 중단하면 그 메시지만 낸다
  for case in foreign-venv foreign-venv-broken harness-link runtime-link setup-dir setup-dir-link; do
    plain "p10-$case"; mkdir "$T/.harness/runtime"; move_out .claude
    text="$T/.harness/runtime/setup.sh is a directory; nothing was changed. Move it and deploy again."
    foreign="$T/.harness/runtime/.venv was not created by this harness; nothing was changed.
Move or delete it, then deploy again.
If an older harness version was deployed over a newer one, this folder is left over from the newer one.
It can be rebuilt, so delete it: rm -rf '$T/.harness/runtime/.venv'"
    case "$case" in
      foreign-venv) mkdir "$T/.harness/runtime/.venv"; text="$foreign" ;;
      foreign-venv-broken) mkdir "$T/.harness/runtime/.venv"; echo '{broken' > "$T/.harness/.deploy-manifest.json"; text="$foreign" ;;
      harness-link) move_out .harness; text="$T/.harness is a symbolic link; nothing was changed. Remove the link and deploy again." ;;
      runtime-link) move_out .harness/runtime; text="$T/.harness/runtime is a symbolic link; nothing was changed. Remove the link and deploy again." ;;
      setup-dir) mkdir "$T/.harness/runtime/setup.sh" ;;
      setup-dir-link) mkdir "$OUT/dir"; ln -s "$OUT/dir" "$T/.harness/runtime/setup.sh" ;;
    esac
    both "$case" only "$text"
  done
  for tool in $TOOLS10; do
    for mode in dry-run real; do
      name="$tool-$mode"
      check "(10) no manifest, $name -> reported once" once "d10-no-manifest-$name" 'no previous manifest; skipping cleanup'
      check "(10) broken manifest, $name -> one parse warning" once "d10-broken-manifest-$name" 'failed to parse manifest JSON'
      check "(10) broken manifest, $name -> reported once" once "d10-broken-manifest-$name" 'previous manifest unreadable or empty; skipping cleanup'
      check "(10) foreign .venv, broken manifest, $name -> one parse warning" once "d10-foreign-venv-broken-$name" 'failed to parse manifest JSON'
      for case in foreign-venv harness-link runtime-link setup-dir setup-dir-link; do
        check "(10) $case, $name -> .claude is not mentioned" silent "d10-$case-$name" .claude
      done
    done
  done
}
# 하네스와 관계없는 폴더 링크는 막지 않는다
t10e() {
  local tool
  for tool in $TOOLS10; do
    plain "p10-unrelated-$tool"; mkdir "$T/.claude/skills"; echo mine > "$OUT/mine"; ln -s "$OUT" "$T/.claude/skills/my-skill"
    run10 "d10-unrelated-$tool" "$tool" real
    check "(10) unrelated folder link, $tool -> exit 0" ok "d10-unrelated-$tool"
    check "(10) unrelated folder link, $tool -> link kept" test "$(readlink "$T/.claude/skills/my-skill")" = "$OUT"
    check "(10) unrelated folder link, $tool -> outside folder kept" grep -qx mine "$OUT/mine"
    check "(10) unrelated folder link, $tool -> old file removed" gone "$T/.claude/rules/old.md"
  done
}

# ---------- (12) 백업 폴더 ----------
FIXED_TIME=20200102030405
mkdir "$WORK/datebin" "$WORK/mktempbin12" "$WORK/rmdirbin12"
# 시각을 고정하는 가짜 date. 옛 백업 이름을 미리 알아야 하는 호출의 PATH 앞에만 넣는다.
cat > "$WORK/datebin/date" <<EOF_DATE
#!/bin/bash
if [ "\$#" = 1 ] && [ "\$1" = '+%Y%m%d%H%M%S' ]; then echo $FIXED_TIME; exit 0; fi
exec /bin/date "\$@"
EOF_DATE
# 만든 경로를 MKTEMP_LOG 에 적는 mktemp. 인자에 MKTEMP_FAIL 이 들어 있으면 실패한다.
cat > "$WORK/mktempbin12/mktemp" <<'EOF_MKTEMP'
#!/bin/bash
if [ -n "${MKTEMP_FAIL:-}" ]; then
  case "$*" in *"$MKTEMP_FAIL"*) echo 'mktemp: failed' >&2; exit 1 ;; esac
fi
out="$(/usr/bin/mktemp "$@")" || exit $?
[ -z "${MKTEMP_LOG:-}" ] || printf '%s\n' "$out" >> "$MKTEMP_LOG"
printf '%s\n' "$out"
EOF_MKTEMP
# .harness-backups 와 그 아래 경로에서만 실패하는 rmdir
cat > "$WORK/rmdirbin12/rmdir" <<'EOF_RMDIR'
#!/bin/bash
for a in "$@"; do
  case "$a" in */.harness-backups|*/.harness-backups/*) : > "$RMDIR_MARK"; exit 9 ;; esac
done
exec /bin/rmdir "$@"
EOF_RMDIR
chmod +x "$WORK/datebin/date" "$WORK/mktempbin12/mktemp" "$WORK/rmdirbin12/rmdir"
# run12 <name> <tool> <repo> [배포 인자...] — run10 처럼 도구별 PATH 를 정하고 deploy 를 직접 부른다.
# external 을 거치지 않아 저장소 사본과 --skip-gitignore 를 호출마다 고른다. mktemp 가 만든 경로는 <name>.mktemp 에 남는다.
run12() {
  local name="$1" tool="$2" repo="$3" path; shift 3
  if [ "$tool" = cp ]; then path="$NORSYNC"; else path="$BIN:$PATH"; fi
  DEPLOY_PATH="$WORK/mktempbin12:${PATH10:+$PATH10:}$path" MKTEMP_LOG="$WORK/$name.mktemp" deploy "$name" "$repo" "$@"
  check "(12) $name -> copy tool" says "$name" "copy tool: $tool"
}
# backup_of <name> — 출력의 backup: 줄이 알린 경로
backup_of() { sed -n 's/^\[deploy-harness\] backup: //p' "$WORK/$1.out"; }
# new_backup <name> — 알린 경로가 대상 T 안에서 고정 시각 뒤에 접미사가 붙은 실제 폴더다
new_backup() {
  local b; b="$(backup_of "$1")"
  case "$b" in "$T/.harness-backups/harness-deploy-$FIXED_TIME."?*) ;; *) show "$1"; return 1 ;; esac
  { [ -d "$b" ] && [ ! -L "$b" ]; } || show "$1"
}
# kept_in_backup <name> <rel> <원본 사본> — 알린 폴더의 백업이 원본과 내용이 같다
kept_in_backup() { cmp -s "$3" "$(backup_of "$1")/$2" || show "$1"; }
mode_of() { /usr/bin/stat -f %Lp "$1"; }
# temps_gone <name> — 이 실행이 mktemp 로 만든 경로 중 백업 폴더가 아닌 것은 하나도 남지 않았다
temps_gone() {
  local p
  [ -s "$WORK/$1.mktemp" ] || { echo '    no mktemp record'; return 1; }
  while IFS= read -r p; do
    case "$p" in */.harness-backups/*) continue ;; esac
    gone "$p" || { echo "    left: $p"; return 1; }
  done < "$WORK/$1.mktemp"
}
# stage_after_backup <name> — mktemp 기록에서 백업 폴더 다음에 만든 경로가 있다
stage_after_backup() { awk '/\/\.harness-backups\// { b = NR } END { exit !(b && NR > b) }' "$WORK/$1.mktemp"; }
dest_state() { if [ -d "$1" ]; then tree "$1"; else echo absent; fi; }

# 옛 이름(harness-deploy-<시각>)의 자리에 링크가 미리 있어도 따라가지 않는다. 성공한 실행은 실제 경로를 알린다
t12() {
  local tool old before before_old name
  for tool in $TOOLS10; do
    plain "p12-oldlink-$tool"; old="$T/.harness-backups/harness-deploy-$FIXED_TIME"; name="d12-oldlink-$tool"
    mkdir "$T/.harness-backups"; echo keep > "$OUT/keep"; ln -s "$OUT" "$old"
    cp "$T/.claude/rules/old.md" "$WORK/$name.orig"; before="$(tree "$OUT")"
    PATH10="$WORK/datebin" run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) old name is a link, $tool -> exit 0" ok "$name"
    check "(12) old name is a link, $tool -> outside folder unchanged" test "$before" = "$(tree "$OUT")"
    check "(12) old name is a link, $tool -> backup is in a new real folder" new_backup "$name"
    check "(12) old name is a link, $tool -> backup has the original content" kept_in_backup "$name" .claude/rules/old.md "$WORK/$name.orig"

    # 하네스 블록이 없는 .gitignore 는 블록을 덧붙이기 전에 백업한다
    plain "p12-oldfile-$tool"; old="$T/.harness-backups/harness-deploy-$FIXED_TIME"; name="d12-oldfile-$tool"
    printf 'mine\n' > "$T/.gitignore"; cp "$T/.gitignore" "$WORK/$name.orig"
    mkdir -p "$old"; echo outside > "$OUT/victim"; ln -s "$OUT/victim" "$old/.gitignore"
    before="$(tree "$OUT")"; before_old="$(tree "$old")"
    PATH10="$WORK/datebin" run12 "$name" "$tool" "$REPO" "$T"
    check "(12) .gitignore link in the old folder, $tool -> exit 0" ok "$name"
    check "(12) .gitignore link in the old folder, $tool -> outside file unchanged" test "$before" = "$(tree "$OUT")"
    check "(12) .gitignore link in the old folder, $tool -> the old folder unchanged" test "$before_old" = "$(tree "$old")"
    check "(12) .gitignore link in the old folder, $tool -> backup is in a new real folder" new_backup "$name"
    check "(12) .gitignore link in the old folder, $tool -> backup equals the .gitignore before the run" kept_in_backup "$name" .gitignore "$WORK/$name.orig"

    plain "p12-perm-$tool"; name="d12-perm-$tool"
    chmod 640 "$T/.claude/rules/old.md"; cp "$T/.claude/rules/old.md" "$WORK/$name.orig"
    PATH10="$WORK/datebin" run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) success, $tool -> exit 0" ok "$name"
    check "(12) success, $tool -> one backup: line" once "$name" '[deploy-harness] backup: '
    check "(12) success, $tool -> the line names a new real folder" new_backup "$name"
    check "(12) success, $tool -> the folder holds the backup" kept_in_backup "$name" .claude/rules/old.md "$WORK/$name.orig"
    check "(12) success, $tool -> folder mode is 0700" test "$(mode_of "$(backup_of "$name")")" = 700
    check "(12) success, $tool -> file mode is kept" test "$(mode_of "$(backup_of "$name")/.claude/rules/old.md")" = 640
  done
}
# .harness-backups 자체가 링크이면 백업하는 실행은 dry-run 도 중단한다. 자기 동기화는 검사하지 않는다
t12b() {
  local tool kind dest before mode name R="$WORK/self12"
  for tool in $TOOLS10; do
    for kind in outside inside dangling; do
      plain "p12-$kind-$tool"
      case "$kind" in
        outside) dest="$OUT" ;;
        inside) dest="$T/shared"; mkdir "$dest" ;;
        dangling) dest="$WORK/nowhere12" ;;
      esac
      [ "$kind" = dangling ] || echo keep > "$dest/keep"
      ln -s "$dest" "$T/.harness-backups"; before="$(tree "$T"; tree "$OUT")"
      for mode in dry-run real; do
        name="d12-$kind-$tool-$mode"
        if [ "$mode" = real ]; then run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"; else run12 "$name" "$tool" "$REPO" --skip-gitignore --dry-run "$T"; fi
        check "(12) .harness-backups link ($kind), $tool, $mode -> exit 1" code "$name" 1
        check "(12) .harness-backups link ($kind), $tool, $mode -> link path" says "$name" "$T/.harness-backups is a symbolic link"
        check "(12) .harness-backups link ($kind), $tool, $mode -> says nothing was changed" says "$name" 'nothing was changed'
        check "(12) .harness-backups link ($kind), $tool, $mode -> says to remove the link" says "$name" 'Remove the link'
        check "(12) .harness-backups link ($kind), $tool, $mode -> mentions --no-backup" says "$name" '--no-backup'
        check "(12) .harness-backups link ($kind), $tool, $mode -> nothing changed" test "$before" = "$(tree "$T"; tree "$OUT")"
        check "(12) .harness-backups link ($kind), $tool, $mode -> no temporary files left" temps_gone "$name"
      done
      before="$(dest_state "$dest")"; name="d12-$kind-$tool-nobackup"
      run12 "$name" "$tool" "$REPO" --skip-gitignore --no-backup "$T"
      check "(12) .harness-backups link ($kind), $tool, --no-backup -> exit 0" ok "$name"
      check "(12) .harness-backups link ($kind), $tool, --no-backup -> link kept" test "$(readlink "$T/.harness-backups")" = "$dest"
      check "(12) .harness-backups link ($kind), $tool, --no-backup -> link target unchanged" test "$before" = "$(dest_state "$dest")"
    done
  done
  copy_repo "$R"; mkdir "$WORK/self12-out"; ln -s "$WORK/self12-out" "$R/.harness-backups"
  deploy d12-self "$R"
  check '(12) self-sync, .harness-backups link -> mode' says d12-self 'mode: self-sync'
  check '(12) self-sync, .harness-backups link -> exit 0' ok d12-self
  check '(12) self-sync, .harness-backups link -> link target unchanged' test -z "$(ls -A "$WORK/self12-out")"
}
# 백업 폴더를 만들 수 없으면 기존 파일을 바꾸지 않는다
t12c() {
  local tool kind before name
  for tool in $TOOLS10; do
    for kind in file readonly mktemp; do
      plain "p12-$kind-$tool"; name="d12-$kind-$tool"
      case "$kind" in
        file) : > "$T/.harness-backups" ;;
        readonly) mkdir "$T/.harness-backups"; chmod 500 "$T/.harness-backups" ;;
      esac
      before="$(tree "$T")"
      if [ "$kind" = mktemp ]; then
        MKTEMP_FAIL=harness-deploy- run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
      else
        run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
      fi
      [ "$kind" != readonly ] || chmod 700 "$T/.harness-backups"
      check "(12) backup folder cannot be made ($kind), $tool -> exit 1" code "$name" 1
      check "(12) backup folder cannot be made ($kind), $tool -> reason" says "$name" 'could not create the backup folder; nothing was changed'
      check "(12) backup folder cannot be made ($kind), $tool -> nothing changed" test "$before" = "$(tree "$T")"
      check "(12) backup folder cannot be made ($kind), $tool -> no temporary files left" temps_gone "$name"
      [ "$kind" != mktemp ] || check "(12) backup folder cannot be made (mktemp), $tool -> no .harness-backups left" gone "$T/.harness-backups"
    done
  done
}
# 빈 백업 폴더는 남기지 않고, 저장한 백업은 실패한 실행 뒤에도 남긴다
t12d() {
  local tool T name R="$WORK/repo12"
  # src/.agents 가 없는 저장소 사본: .claude 까지 복사한 뒤 실패한다
  copy_repo "$R"; rm -rf "${R:?}/src/.agents"
  for tool in $TOOLS10; do
    T="$WORK/p12-first-$tool"; mkdir "$T"; name="d12-first-$tool"
    run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) first deploy, $tool -> exit 0" ok "$name"
    check "(12) first deploy, $tool -> no .harness-backups left" gone "$T/.harness-backups"

    T="$WORK/p12-keep-$tool"; mkdir -p "$T/.harness-backups"; name="d12-keep-$tool"
    run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) existing empty .harness-backups, $tool -> exit 0" ok "$name"
    check "(12) existing empty .harness-backups, $tool -> kept and empty" test -d "$T/.harness-backups" -a -z "$(ls -A "$T/.harness-backups" 2>&1)"

    T="$WORK/p12-nosave-$tool"; mkdir "$T"; name="d12-nosave-$tool"
    run12 "$name" "$tool" "$R" --skip-gitignore "$T"
    check "(12) failure without a saved backup, $tool -> exit 1" code "$name" 1
    check "(12) failure without a saved backup, $tool -> reason" says "$name" 'source item is missing: .agents'
    check "(12) failure without a saved backup, $tool -> no .harness-backups left" gone "$T/.harness-backups"
    check "(12) failure without a saved backup, $tool -> no temporary files left" temps_gone "$name"

    T="$WORK/p12-rmdir-first-$tool"; mkdir "$T"; name="d12-rmdir-first-$tool"
    PATH10="$WORK/rmdirbin12" RMDIR_MARK="$WORK/$name.mark" run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) cleanup rmdir fails, first deploy, $tool -> rmdir was called on the backup folder" test -e "$WORK/$name.mark"
    check "(12) cleanup rmdir fails, first deploy, $tool -> exit 0" code "$name" 0
    T="$WORK/p12-rmdir-nosave-$tool"; mkdir "$T"; name="d12-rmdir-nosave-$tool"
    PATH10="$WORK/rmdirbin12" RMDIR_MARK="$WORK/$name.mark" run12 "$name" "$tool" "$R" --skip-gitignore "$T"
    check "(12) cleanup rmdir fails, failure without a saved backup, $tool -> rmdir was called on the backup folder" test -e "$WORK/$name.mark"
    check "(12) cleanup rmdir fails, failure without a saved backup, $tool -> exit 1" code "$name" 1
    check "(12) cleanup rmdir fails, failure without a saved backup, $tool -> no temporary files left" temps_gone "$name"
  done
}
# 백업을 저장한 뒤 매니페스트를 쓰지 못한 실행: 매니페스트 자리에 폴더를 둔다
t12e() {
  local tool name
  for tool in $TOOLS10; do
    plain "p12-saved-$tool" .claude/rules/old.md; name="d12-saved-$tool"
    rm "${T:?}/.harness/.deploy-manifest.json"; mkdir -p "$T/.harness/.deploy-manifest.json/x"
    cp "$T/.claude/rules/old.md" "$WORK/$name.orig"
    run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) manifest cannot be written, $tool -> failure" failed "$name"
    check "(12) manifest cannot be written, $tool -> files were copied first" says "$name" 'copying .harness'
    check "(12) manifest cannot be written, $tool -> manifest not written" silent "$name" 'wrote manifest:'
    check "(12) manifest cannot be written, $tool -> the saved backup is kept" kept_in_backup "$name" .claude/rules/old.md "$WORK/$name.orig"
    check "(12) manifest cannot be written, $tool -> no temporary files left" temps_gone "$name"

    # 파일 없이 폴더만 있는 대상: 폴더만 든 백업도 저장한 백업이다
    T="$WORK/p12-dirs-$tool"; name="d12-dirs-$tool"
    mkdir -p "$T/.claude/rules" "$T/.harness/.deploy-manifest.json/x"; chmod 750 "$T/.claude/rules"
    run12 "$name" "$tool" "$REPO" --skip-gitignore "$T"
    check "(12) folders only, manifest cannot be written, $tool -> failure" failed "$name"
    check "(12) folders only, manifest cannot be written, $tool -> manifest not written" silent "$name" 'wrote manifest:'
    check "(12) folders only, manifest cannot be written, $tool -> .claude/rules kept in the backup" test -d "$(backup_of "$name")/.claude/rules"
    check "(12) folders only, manifest cannot be written, $tool -> folder mode is kept" test "$(mode_of "$(backup_of "$name")/.claude/rules")" = 750
    check "(12) folders only, manifest cannot be written, $tool -> no temporary files left" temps_gone "$name"
  done
  # cp 가 stage 로 복사하다 실패하면 EXIT trap 이 stage 를 지운다. 읽을 수 없는 파일은 복사가 실패한다
  plain p12-stage .claude/rules/old.md; chmod 000 "$T/.claude/rules/old.md"
  run12 d12-stage cp "$REPO" --skip-gitignore "$T"
  chmod 644 "$T/.claude/rules/old.md"
  check '(12) cp stage copy fails -> failure' failed d12-stage
  check '(12) cp stage copy fails -> the stage folder was made after the backup folder' stage_after_backup d12-stage
  check '(12) cp stage copy fails -> no temporary files left' temps_gone d12-stage
}

# ---------- (13) .gitignore 의 하네스 블록 상태 ----------
BEGIN13='# BEGIN harness local ignores'; END13='# END harness local ignores'
RULES13="$(printf '%s\n' .harness-backups/ .claude/sessions/ .claude/checkpoints.log \
  .claude/settings.local.json .harness/.deploy-manifest.json docs/_local/)"
# block13 — 배포가 .gitignore 끝에 덧붙이는 블록
block13() { printf '\n%s\n%s\n%s\n' "$BEGIN13" "$RULES13" "$END13"; }
# 상태 판정의 호출을 STATE_LOG 에 적는 node. STATE_FAKE 가 있으면 판정 대신 그 값을 출력하고 성공한다
mkdir "$WORK/nodebin13"
cat > "$WORK/nodebin13/node" <<EOF_NODE
#!/bin/bash
if [ "\${2:-}" = gitignore-block-state ]; then
  echo "\$*" >> "\$STATE_LOG"
  [ -z "\${STATE_FAKE:-}" ] || { printf '%s\n' "\$STATE_FAKE"; exit 0; }
fi
exec "$(command -v node)" "\$@"
EOF_NODE
chmod +x "$WORK/nodebin13/node"
# run13 <name> [배포 인자...] — .gitignore 를 갱신하는 배포. 판정 호출은 <name>.state 에 남는다
run13() {
  local name="$1"; shift
  DEPLOY_PATH="$WORK/nodebin13:$BIN:$PATH" STATE_LOG="$WORK/$name.state" deploy "$name" "$REPO" "$@" "$T"
}
# write13 <case> — 표준 입력을 대상 T 의 .gitignore 와 비교용 사본에 쓴다
write13() { cat > "$T/.gitignore"; cp "$T/.gitignore" "$WORK/p13-$1.orig"; }
warnings13() { grep -F 'warning: ' "$WORK/$1.out" | grep -F "$T/.gitignore"; }
finished13() { [ "$(tail -n 1 "$WORK/$1.out")" = '[deploy-harness] done' ] || show "$1"; }
no_backup13() { [ -d "$(backup_of "$1")/.claude" ] && gone "$(backup_of "$1")/.gitignore" || show "$1"; }

# 손상되었거나 판정하지 못하면 파일을 그대로 두고 경고한 뒤 끝까지 진행한다
t13() {
  local case mode name fake
  for case in no-end first-no-end unreadable odd-output; do
    plain "p13-$case"; fake=''
    case "$case" in
      no-end) { echo mine; block13 | sed '$d'; echo .env; } | write13 "$case" ;;
      first-no-end) { echo mine; block13 | sed '$d'; echo .env; block13; echo last; } | write13 "$case" ;;
      unreadable) { echo mine; block13; } | write13 "$case" ;;
      odd-output) { echo mine; block13; } | write13 "$case"; fake='intact or not' ;;
    esac
    for mode in dry-run real; do
      name="d13-$case-$mode"
      [ "$case" != unreadable ] || chmod 000 "$T/.gitignore"
      if [ "$mode" = real ]; then STATE_FAKE="$fake" run13 "$name"; else STATE_FAKE="$fake" run13 "$name" --dry-run; fi
      chmod 644 "$T/.gitignore"
      check "(13) $case, $mode -> exit 0" ok "$name"
      check "(13) $case, $mode -> runs to the end" finished13 "$name"
      check "(13) $case, $mode -> .gitignore unchanged" cmp "$WORK/p13-$case.orig" "$T/.gitignore"
      check "(13) $case, $mode -> no temporary file next to it" test -z "$(find "$T" -maxdepth 1 -name '.gitignore.*')"
      check "(13) $case, $mode -> one warning with the path" test "$(warnings13 "$name" | wc -l | tr -d ' ')" = 1
      case "$case" in
        *no-end)
          check "(13) $case, $mode -> says the END line does not match" says "$name" 'no matching END line'
          check "(13) $case, $mode -> says to keep the user rules" says "$name" 'keep the rules you wrote'
          check "(13) $case, $mode -> says how to repair it" says "$name" 'restore the END line or remove the block by hand, then deploy again'
          check "(13) $case, $mode -> says the rules may be outdated" says "$name" 'may be out of date' ;;
        *)
          check "(13) $case, $mode -> says the state is unknown" says "$name" 'could not determine the state of the harness block'
          check "(13) $case, $mode -> says what to check" says "$name" 'regular file' ;;
      esac
      check "(13) $case, $mode -> does not announce an update" silent "$name" 'would update'
      check "(13) $case, $mode -> does not announce an append" silent "$name" 'would append'
      check "(13) $case, $mode -> does not say it was updated" silent "$name" 'updated .gitignore'
    done
    check "(13) $case -> same warning in both runs" test "$(warnings13 "d13-$case-dry-run")" = "$(warnings13 "d13-$case-real")"
    check "(13) $case, real -> manifest written" says "$name" 'wrote manifest:'
    check "(13) $case, real -> backup without .gitignore" no_backup13 "$name"
  done
  check '(13) odd-output -> the state was asked for' test -s "$WORK/d13-odd-output-real.state"
}
# 규칙이 최신이면 파일을 바꾸지 않는다. nul-* 은 BSD awk 가 줄을 NUL 에서 자르는 동작에 기댄다(git 도 자른다).
# bytes 는 UTF-8 로캘에서 실행해야 awk 가 LC_ALL=C 없이 멈추는 것을 잡는다.
t13b() {
  local case mode name
  for case in latest crlf marker-space rule-space blank-tail nul-middle nul-end with-empty bytes; do
    plain "p13-$case"
    case "$case" in
      latest) { echo mine; block13; } ;;
      crlf) { echo mine; block13; echo last; } | sed $'s/$/\r/' ;;
      marker-space) { echo mine; block13; } | sed 's/^# .*/&  /' ;;
      rule-space) { echo mine; block13; } | sed 's/^\.claude.*/&  /' ;;
      blank-tail) { echo mine; block13 | sed '$d'; printf '\n%s\n' "$END13"; } ;;
      nul-middle) { echo mine; block13 | sed '$d'; } | sed '$d'; printf 'docs/_local/\0junk\n%s\n' "$END13" ;;
      nul-end) { echo mine; block13 | sed '$d'; } | sed '$d'; printf 'docs/_local/\0\n%s\n' "$END13" ;;
      with-empty) { echo mine; block13; echo last; printf '%s\n' "$BEGIN13" "$END13"; } ;;
      bytes) printf 'mine\377\n'; block13 ;;
    esac | write13 "$case"
    for mode in dry-run real; do
      name="d13-$case-$mode"
      if [ "$mode" = real ]; then LC_ALL=en_US.UTF-8 run13 "$name"; else LC_ALL=en_US.UTF-8 run13 "$name" --dry-run; fi
      check "(13) $case, $mode -> exit 0" ok "$name"
      check "(13) $case, $mode -> .gitignore unchanged" cmp "$WORK/p13-$case.orig" "$T/.gitignore"
      check "(13) $case, $mode -> says it is up to date" says "$name" '.gitignore already has up-to-date harness block'
      check "(13) $case, $mode -> does not announce a change" silent "$name" 'harness ignore block'
    done
  done
}
# 블록이 없거나 규칙이 다르면 최신 블록 하나를 파일 끝에 둔다
t13c() {
  local case name want
  for case in absent no-block outdated rule-tab two; do
    plain "p13-$case"; want=append
    case "$case" in
      absent) : > "$WORK/p13-$case.user" ;;
      no-block) printf 'mine\n' | write13 "$case"; printf 'mine\n' > "$WORK/p13-$case.user" ;;
      outdated) want=update; printf 'mine\n\n%s\nold/\n%s\nlast\n' "$BEGIN13" "$END13" | write13 "$case"
        printf 'mine\nlast\n' > "$WORK/p13-$case.user" ;;
      rule-tab) want=update; { echo mine; block13; echo last; } | sed $'s/^docs.*/&\t/' | write13 "$case"
        printf 'mine\nlast\n' > "$WORK/p13-$case.user" ;;
      two) want=update; { echo mine; block13; echo last; block13; } | write13 "$case"
        printf 'mine\nlast\n' > "$WORK/p13-$case.user" ;;
    esac
    name="d13-$case-dry-run"; run13 "$name" --dry-run
    check "(13) $case, dry-run -> exit 0" ok "$name"
    check "(13) $case, dry-run -> announces: $want" says "$name" "would $want harness ignore block"
    if [ "$case" = absent ]; then
      check "(13) $case, dry-run -> no .gitignore is made" gone "$T/.gitignore"
    else
      check "(13) $case, dry-run -> .gitignore unchanged" cmp "$WORK/p13-$case.orig" "$T/.gitignore"
    fi
    name="d13-$case-real"; run13 "$name"
    check "(13) $case, real -> exit 0" ok "$name"
    { cat "$WORK/p13-$case.user"; block13; } > "$WORK/p13-$case.want"
    check "(13) $case, real -> user lines and one current block" cmp "$WORK/p13-$case.want" "$T/.gitignore"
    [ "$case" = absent ] || check "(13) $case, real -> backup equals the .gitignore before the run" kept_in_backup "$name" .gitignore "$WORK/p13-$case.orig"
  done
  # 일반 파일이 아니면 판정을 부르지 않는다
  for case in folder dangling; do
    plain "p13-$case"; name="d13-$case"
    if [ "$case" = folder ]; then mkdir "$T/.gitignore"; echo mine > "$T/.gitignore/inner"; else ln -s "$WORK/nowhere13" "$T/.gitignore"; fi
    want="$(tree "$T")"; run13 "$name" --dry-run
    check "(13) $case, dry-run -> exit 0" ok "$name"
    check "(13) $case, dry-run -> announces: append" says "$name" 'would append harness ignore block to .gitignore'
    check "(13) $case, dry-run -> the state is not asked for" gone "$WORK/$name.state"
    check "(13) $case, dry-run -> nothing changed" test "$want" = "$(tree "$T")"
  done
}

# ---------- (14) 빈 폴더 삭제의 예고와 실제 결과 ----------
# dirs14 <name> <문구> — 출력에서 이 문구로 알린 빈 폴더 목록
dirs14() { sed -n "s/^\[deploy-harness\] $2 empty dir: //p" "$WORK/$1.out"; }
t14() {
  local case want link
  for case in unlisted listed emptied; do
    want=''; link="$WORK/p14-$case/.claude/gone/link"
    case "$case" in
      unlisted) plain "p14-$case" .claude/gone/old.md; ln -s "$WORK/nowhere14" "$link" ;;
      # 삭제 목록에 있어도 끊어진 링크는 지우지 않는다
      listed) plain "p14-$case" .claude/gone/old.md .claude/gone/link; ln -sf "$WORK/nowhere14" "$link" ;;
      emptied) plain "p14-$case" .claude/gone/old.md; want=.claude/gone ;;
    esac
    external "d14-$case-dry-run" "$T" --dry-run
    check "(14) $case, dry-run -> exit 0" ok "d14-$case-dry-run"
    check "(14) $case, dry-run -> announced folders: ${want:-none}" test "$(dirs14 "d14-$case-dry-run" 'would remove')" = "$want"
    check "(14) $case, dry-run -> old file kept" test -f "$T/.claude/gone/old.md"
    external "d14-$case-real" "$T"
    check "(14) $case, real -> exit 0" ok "d14-$case-real"
    check "(14) $case, real -> removed folders: ${want:-none}" test "$(dirs14 "d14-$case-real" removed)" = "$want"
    check "(14) $case, real -> old file removed" gone "$T/.claude/gone/old.md"
    if [ -n "$want" ]; then
      check "(14) $case, real -> folder is gone" gone "$T/.claude/gone"
    else
      check "(14) $case, real -> folder and link kept" test "$(readlink "$link")" = "$WORK/nowhere14"
    fi
  done
}

# ---------- (11) CDPATH 와 상대 경로 ----------
t11() {
  local W="$WORK/cd11" decoy="$WORK/decoy11" before
  mkdir -p "$W/proj" "$decoy/repo/scripts" "$decoy/proj"; copy_repo "$W/repo"
  echo keep > "$decoy/proj/keep"; before="$(tree "$decoy")"
  (cd "$W" && CDPATH="$decoy" PATH="$BIN:$PATH" FAKE_UV_LOG="$WORK/d11.uv" \
    bash repo/scripts/deploy-harness.sh --skip-gitignore proj > "$WORK/d11.out" 2>&1; echo $? > "$WORK/d11.rc")
  check '(11) deploy -> exit 0' ok d11
  check '(11) deploy -> own repository' grep -qxF "[deploy-harness] source: $W/repo/src" "$WORK/d11.out"
  check '(11) deploy -> target in the current folder' grep -qxF "[deploy-harness] target: $W/proj" "$WORK/d11.out"
  check '(11) deploy -> harness files and manifest installed' test -f "$W/proj/.claude/settings.json" -a -f "$W/proj/.harness/.deploy-manifest.json"
  check '(11) deploy -> CDPATH folder unchanged' test "$before" = "$(tree "$decoy")"

  # 경로 계산만 본다: 처음 읽는 도우미를 REPO_DIR 만 출력하고 끝나는 대역으로 바꾼다
  printf 'printf "REPO_DIR=%%s\\n" "$REPO_DIR"\nexit 0\n' > "$W/repo/scripts/harness-runtime-fixture.sh"
  (cd "$W" && CDPATH="$decoy" bash repo/scripts/verify-deploy-parity.sh > "$WORK/d11-parity.out" 2>&1; echo $? > "$WORK/d11-parity.rc")
  check '(11) verify-deploy-parity.sh -> exit 0' ok d11-parity
  check '(11) verify-deploy-parity.sh -> own repository' test "$(cat "$WORK/d11-parity.out")" = "REPO_DIR=$W/repo"
}

fx_parallel t1 t2 t3 t3b t4 t5 t5b t6 t7 t8 t9 t10 t10b t10c t10d t10e t11 t12 t12b t12c t12d t12e t13 t13b t13c t14
fx_finish
