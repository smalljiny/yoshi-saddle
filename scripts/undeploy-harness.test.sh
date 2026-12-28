#!/usr/bin/env bash
#
# undeploy-harness.test.sh — 배포 해제와 하네스 가상환경(.harness/runtime/.venv) 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/undeploy-harness.test.sh
#
#   (1) 상태 표의 배포 해제 열         (2) 링크와 매니페스트 없음    (3) .venv 삭제 실패와 재실행
#   (4) 잠금: 필요한 경우와 다시 읽기  (5) 설치와 겹침               (6) 잠금 시간 초과, lockf 없음
#   (7) dry-run                       (8) 하네스 파일의 상위 폴더인 링크
#   (9) CDPATH 와 상대 경로         (10) 루트 헬퍼의 상태
#   (11) 백업 폴더: 미리 놓인 링크, 만들 수 없는 경우, 빈 폴더 정리
#   (12) 링크인 파일의 백업          (13) 링크인 .gitignore
#   (14) 해제 뒤 git 이 백업을 무시  (15) 백업 폴더의 무시 파일: 이미 있는 항목, 실패, 옵션, 도움말
#   (16) .gitignore 의 하네스 블록 상태: 손상, 판정 실패, 정상, 없음
#   (17) 최상위 폴더 삭제의 dry-run 예고와 실제 결과
#   (18) .graphifyinclude 가 기록된 옛 매니페스트
# 저장소 사본에서 실행한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init

BIN="$WORK/bin"
fx_fake_uv "$BIN"
REPO="$WORK/repo"
mkdir -p "$REPO/src"
cp -R "$FX_REPO/scripts" "$REPO/scripts"
# undeploy 는 배포와 같이 src/ 의 헬퍼를 쓴다. 루트 .harness 는 두지 않는다.
cp -R "$FX_REPO/src/.harness" "$REPO/src/.harness"
HELPER="$REPO/src/.harness/scripts/deploy-manifest.js"

write_manifest() { # <target> <files...>
  local target="$1"; shift
  printf '%s\n' "$@" > "$target.files"
  node "$HELPER" write "$target/.harness/.deploy-manifest.json" "$target.files" --commit=c --branch=b > /dev/null
}
RUNTIME_FILES='.harness/runtime/pyproject.toml .harness/runtime/uv.lock .harness/runtime/.python-version .harness/runtime/definition.sha256 .harness/runtime/.gitignore .harness/runtime/run.sh'
# target <name> — 배포되고 환경이 준비된 대상. T 를 정한다
target() {
  T="$WORK/$1"
  fx_runtime "$T"
  mkdir -p "$T/.harness/rules"; echo a > "$T/.harness/rules/a.md"; echo b > "$T/.harness/rules/b.md"
  write_manifest "$T" $RUNTIME_FILES .harness/runtime/setup.sh .harness/rules/a.md .harness/rules/b.md
  setup "$1-pre" "$T"
  [ "$(cat "$WORK/$1-pre.rc")" = 0 ] || fail "fixture install $1"
}
setup() { # <name> <target> [VAR=value...]
  local name="$1" target="$2"; shift 2
  env PATH="$BIN:$PATH" FAKE_UV_LOG="$WORK/$name.uv" "$@" /bin/bash "$target/.harness/runtime/setup.sh" > "$WORK/$name.out" 2>&1
  echo $? > "$WORK/$name.rc"
}
undeploy() { # <name> <args...>
  local name="$1"; shift
  /bin/bash "${UNDEPLOY:-$REPO/scripts/undeploy-harness.sh}" "$@" > "$WORK/$name.out" 2>&1
  echo $? > "$WORK/$name.rc"
}
show() { sed 's/^/    /' "$WORK/$1.out"; return 1; }
ok() { [ "$(cat "$WORK/$1.rc")" = 0 ] || show "$1"; }
failed() { [ "$(cat "$WORK/$1.rc")" != 0 ] || show "$1"; }
says() { grep -qF -- "$2" "$WORK/$1.out" || show "$1"; }
silent() { ! grep -qF -- "$2" "$WORK/$1.out" || show "$1"; }
code() { [ "$(cat "$WORK/$1.rc")" = "$2" ] || { echo "    exit code: $(cat "$WORK/$1.rc")"; show "$1"; }; }
# links <name> <rel...> — 출력의 링크 목록이 대상 T 아래의 이 경로들과 순서까지 같다
links() {
  local name="$1" rel; shift
  for rel in "$@"; do printf '  %s/%s\n' "$T" "$rel"; done > "$WORK/$name.want"
  grep '^  ' "$WORK/$name.out" | cmp -s "$WORK/$name.want" - || show "$name"
}
# only <name> <message> — 출력이 이 오류 메시지 하나뿐이다
only() { printf 'undeploy-harness: %s\n' "$2" | cmp -s - "$WORK/$1.out" || show "$1"; }
gone() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
# hold <dir> <seconds> — 폴더를 잠가 둔다. HOLDER 를 정한다
hold() { /usr/bin/lockf -k "$1" sleep "$2" & HOLDER=$!; sleep 0.3; }
# hold_until <dir> <signal> — <signal>.go 가 생길 때까지 (최대 20초) 폴더를 잠가 둔다. HOLDER 를 정한다
hold_until() {
  /usr/bin/lockf -k "$1" /bin/bash -c ': > "$1.held"; i=0; while [ ! -e "$1.go" ] && [ "$i" -lt 400 ]; do sleep 0.05; i=$((i + 1)); done' _ "$2" & HOLDER=$!
  fx_wait_for "$2.held"
}
# waits_for_lock <pid> — undeploy & 로 띄운 해제가 첫 읽기를 마치고 lockf 에서 기다린다 (최대 10초)
waits_for_lock() {
  local i=0 shell
  while [ "$i" -lt 200 ]; do
    shell="$(pgrep -P "$1" | head -n 1)"
    [ -z "$shell" ] || ! pgrep -P "$shell" -x lockf > /dev/null || return 0
    sleep 0.05; i=$((i + 1))
  done
  return 1
}

# ---------- (1) 상태 표 ----------
t1() {
  local state V before
  for state in absent ready no-record fake-broken unlisted-setup setup-lost setup-dangling; do
    target "p1-$state"; V="$T/.harness/runtime/.venv"
    ln -s "$WORK/outside1" "$V/link-to-file" 2>/dev/null; echo outside > "$WORK/outside1"
    case "$state" in
      absent) mv "$V" "$WORK/moved1" ;;
      no-record) rm "${V:?}/harness-definition" ;;
      fake-broken) : > "$V/fake-broken" ;;
      unlisted-setup) write_manifest "$T" $RUNTIME_FILES .harness/rules/a.md .harness/rules/b.md ;;
      setup-lost) rm "${T:?}/.harness/runtime/setup.sh" ;;
      setup-dangling)
        write_manifest "$T" $RUNTIME_FILES .harness/rules/a.md .harness/rules/b.md
        rm "${T:?}/.harness/runtime/setup.sh"; ln -s "$WORK/nowhere" "$T/.harness/runtime/setup.sh" ;;
    esac
    undeploy "u1-$state" --apply --skip-gitignore "$T"
    check "(1) $state -> exit 0" ok "u1-$state"
    check "(1) $state -> .harness is gone" gone "$T/.harness"
    check "(1) $state -> backup exists without .venv" test -d "$T/.harness-backups" -a -z "$(find "$T/.harness-backups" -name .venv)"
    check "(1) $state -> file behind a link in .venv kept" grep -qx outside "$WORK/outside1"
  done
  check '(1) unlisted setup.sh is backed up unchanged' \
    cmp -s "$FX_SRC/setup.sh" "$(echo "$WORK/p1-unlisted-setup/.harness-backups"/*/.harness/runtime/setup.sh)"
  target p1-nobackup; write_manifest "$T" .harness/rules/a.md
  undeploy u1-nobackup --apply --no-backup --skip-gitignore "$T"
  check '(1) unlisted setup.sh with --no-backup -> removed' gone "$T/.harness/runtime/setup.sh"
  check '(1) unlisted setup.sh with --no-backup -> no backup' gone "$T/.harness-backups"

  target p1-link; V="$T/.harness/runtime/.venv"
  mv "$V" "$WORK/venv-out"; ln -s "$WORK/venv-out" "$V"; before="$(fx_tree "$WORK/venv-out")"
  undeploy u1-link --apply --skip-gitignore "$T"
  check '(1) link -> exit 0' ok u1-link
  check '(1) link -> reported' says u1-link 'kept (링크): .harness/runtime/.venv'
  check '(1) link -> only the link is left' test "$(cd "$T/.harness" && find . | LC_ALL=C sort | tr '\n' ' ')" = '. ./runtime ./runtime/.venv '
  check '(1) link -> target unchanged' test "$before" = "$(fx_tree "$WORK/venv-out")"

  for state in folder link; do
    T="$WORK/p1-foreign-$state"; V="$T/.harness/runtime/.venv"
    mkdir -p "$T/.harness/rules" "$T/.harness/runtime"; echo a > "$T/.harness/rules/a.md"
    if [ "$state" = folder ]; then mkdir "$V"; else mkdir "$WORK/foreign-out"; ln -s "$WORK/foreign-out" "$V"; fi
    echo mine > "$V/mine"; before="$(fx_tree "$T/.harness/runtime")"
    write_manifest "$T" .harness/rules/a.md
    # 소유권이 없으면 잠그지 않는다: 다른 프로세스가 잠근 동안에도 끝난다
    hold "$T/.harness/runtime" 3
    undeploy "u1-foreign-$state" --apply --skip-gitignore "$T"
    check "(1) foreign $state -> does not lock" kill -0 "$HOLDER"
    check "(1) foreign $state -> exit 0" ok "u1-foreign-$state"
    check "(1) foreign $state -> reported" says "u1-foreign-$state" 'kept (하네스의 것이 아님): .harness/runtime/.venv'
    check "(1) foreign $state -> unchanged" test "$before" = "$(fx_tree "$T/.harness/runtime")"
    check "(1) foreign $state -> the rest is removed" gone "$T/.harness/rules"
    check "(1) foreign $state -> content kept" grep -qx mine "$V/mine"
  done
}

# ---------- (2) 링크와 매니페스트 없음 ----------
t2() {
  local link out before
  for link in .harness .harness/runtime; do
    target "p2-$(basename "$link")"; out="$T-out"
    mv "$T/$link" "$out"; ln -s "$out" "$T/$link"; before="$(fx_tree "$out")$(fx_tree "$T")"
    undeploy u2 --apply --skip-gitignore "$T"
    check "(2) $link link -> failure" failed u2
    check "(2) $link link -> reason" says u2 '링크'
    check "(2) $link link -> nothing changed" test "$before" = "$(fx_tree "$out")$(fx_tree "$T")"
  done
  # 매니페스트를 읽을 수 없으면 나머지 파일의 목록을 모르므로 아무것도 지우지 않는다
  target p2-broken; echo '{bad' > "$T/.harness/.deploy-manifest.json"; before="$(fx_tree "$T")"
  undeploy u2b --apply --skip-gitignore "$T"
  check '(2) broken manifest -> failure' failed u2b
  check '(2) broken manifest -> reason' says u2b '파일 목록이 비어 있습니다'
  check '(2) broken manifest -> nothing changed' test "$before" = "$(fx_tree "$T")"
  target p2-noaccess; before="$(fx_tree "$T")"; chmod 400 "$T/.harness/runtime"
  undeploy u2x --apply --skip-gitignore "$T"
  chmod 755 "$T/.harness/runtime"
  check '(2) runtime folder without search permission -> failure' failed u2x
  check '(2) runtime folder without search permission -> nothing changed' test "$before" = "$(fx_tree "$T")"
  target p2-setupdir; rm "${T:?}/.harness/runtime/setup.sh"; mkdir "$T/.harness/runtime/setup.sh"; before="$(fx_tree "$T")"
  undeploy u2d --apply --skip-gitignore "$T"
  check '(2) setup.sh is a folder -> failure' failed u2d
  check '(2) setup.sh is a folder -> nothing changed' test "$before" = "$(fx_tree "$T")"
  target p2-nomanifest; rm "${T:?}/.harness/.deploy-manifest.json"; before="$(fx_tree "$T")"
  undeploy u2n --apply --skip-gitignore "$T"
  check '(2) no manifest -> failure' failed u2n
  check '(2) no manifest -> nothing changed' test "$before" = "$(fx_tree "$T")"
}

# ---------- (3) 삭제 실패와 재실행 ----------
t3() {
  target p3
  local rest
  rest="$(fx_tree "$T" | grep -v '/\.venv')"
  chmod 500 "$T/.harness/runtime/.venv/bin"
  undeploy u3 --apply --skip-gitignore "$T"
  check '(3) .venv cannot be removed -> failure' failed u3
  check '(3) manifest and other files are kept' test "$rest" = "$(fx_tree "$T" | grep -v '/\.venv')"
  check '(3) .venv cannot be removed -> no .harness-backups left' gone "$T/.harness-backups"
  chmod 700 "$T/.harness/runtime/.venv/bin"
  undeploy u3b --apply --skip-gitignore "$T"
  check '(3) rerun -> exit 0' ok u3b
  check '(3) rerun -> .harness is gone' gone "$T/.harness"
}

# ---------- (4) 잠금과 다시 읽기 ----------
t4() {
  local how before runtime signal
  for how in no-venv setup-lost changed vanished replaced linked rules-linked backups-linked; do
    target "p4-$how"
    case "$how" in
      no-venv) mv "$T/.harness/runtime/.venv" "$WORK/moved4" ;;
      setup-lost) rm "${T:?}/.harness/runtime/setup.sh" ;;
    esac
    runtime="$T/.harness/runtime"; signal="$WORK/hold4-$how"
    hold_until "$runtime" "$signal" || fail "(4) $how: could not hold the lock"
    undeploy "u4-$how" --apply --skip-gitignore "$T" & local pid=$!
    check "(4) $how -> waits for the lock" waits_for_lock "$pid"
    check "(4) $how -> nothing removed while waiting" test -f "$T/.harness/rules/a.md"
    case "$how" in
      changed) write_manifest "$T" $RUNTIME_FILES .harness/runtime/setup.sh .harness/rules/b.md ;;
      vanished) rm "${T:?}/.harness/.deploy-manifest.json"; before="$(fx_tree "$T")" ;;
      replaced) mv "$runtime" "$T-old"; cp -R "$T-old" "$runtime"; before="$(fx_tree "$T")" ;;
      # 옮긴 폴더는 inode 가 그대로라 폴더 비교로는 찾지 못하고 링크 검사만 찾는다
      linked) mv "$T/.harness" "$T-out"; ln -s "$T-out" "$T/.harness"; before="$(fx_tree "$T-out")" ;;
      # 기존 검사는 .harness 와 .harness/runtime 만 보므로 상위 폴더 검사만 찾는다
      rules-linked) mv "$T/.harness/rules" "$T-out"; ln -s "$T-out" "$T/.harness/rules"; before="$(fx_tree "$T")$(fx_tree "$T-out")" ;;
      # 첫 검사 뒤에 생긴 링크는 잠근 뒤의 재검사만 찾는다
      backups-linked) mkdir "$T-out"; ln -s "$T-out" "$T/.harness-backups"; before="$(fx_tree "$T")$(fx_tree "$T-out")" ;;
    esac
    : > "$signal.go"
    wait "$pid" "$HOLDER"
    case "$how" in
      vanished)
        check '(4) manifest vanished -> failure' failed u4-vanished
        check '(4) manifest vanished -> nothing removed' test "$before" = "$(fx_tree "$T")" ;;
      replaced)
        check '(4) runtime folder replaced -> failure' failed u4-replaced
        check '(4) runtime folder replaced -> reason' says u4-replaced '폴더가 바뀌었습니다'
        check '(4) runtime folder replaced -> nothing removed' test "$before" = "$(fx_tree "$T")" ;;
      linked)
        check '(4) .harness became a link -> failure' failed u4-linked
        check '(4) .harness became a link -> reason' says u4-linked '.harness 이 링크입니다'
        check '(4) .harness became a link -> nothing removed' test "$before" = "$(fx_tree "$T-out")" ;;
      rules-linked)
        check '(4) .harness/rules became a link -> exit 1' code u4-rules-linked 1
        check '(4) .harness/rules became a link -> link listed' links u4-rules-linked .harness/rules
        check '(4) .harness/rules became a link -> nothing removed' test "$before" = "$(fx_tree "$T")$(fx_tree "$T-out")" ;;
      backups-linked)
        check '(4) .harness-backups became a link -> exit 1' code u4-backups-linked 1
        check '(4) .harness-backups became a link -> reason' says u4-backups-linked '.harness-backups 가 링크입니다'
        check '(4) .harness-backups became a link -> nothing removed' test "$before" = "$(fx_tree "$T")$(fx_tree "$T-out")" ;;
      changed)
        check '(4) manifest changed -> exit 0' ok u4-changed
        check '(4) manifest changed -> new list is used' test -f "$T/.harness/rules/a.md" -a ! -e "$T/.harness/rules/b.md"
        check '(4) manifest changed -> .venv removed' gone "$T/.harness/runtime" ;;
      *)
        check "(4) $how -> exit 0" ok "u4-$how"
        check "(4) $how -> .harness is gone" gone "$T/.harness" ;;
    esac
  done
}

# ---------- (5) 설치와 겹침 ----------
t5() {
  local w="$WORK/w5" listed
  target p5-running; mkdir "$w"; rm "${T:?}/.harness/runtime/.venv/harness-definition"
  setup s5 "$T" FAKE_UV_WAIT="$w" & local installer=$!
  fx_wait_for "$w/started" || fail '(5) setup did not call uv'
  undeploy u5 --apply --skip-gitignore "$T" & local pid=$!
  check '(5) running setup -> undeploy waits' waits_for_lock "$pid"
  : > "$w/go"; wait "$installer" "$pid"
  check '(5) running setup -> setup finished' ok s5
  check '(5) running setup -> undeploy exit 0' ok u5
  check '(5) running setup -> .harness is gone' gone "$T/.harness"

  # 잠근 뒤의 두 번째 매니페스트 읽기에서 멈추는 node 로, 해제가 잠금을 쥔 상태를 만든다
  mkdir "$WORK/nodebin"
  cat > "$WORK/nodebin/node" <<EOF_NODE
#!/bin/bash
echo x >> "\$NODE_W/count"
if [ "\$(grep -c x "\$NODE_W/count")" = 2 ]; then
  : > "\$NODE_W/holding"; i=0
  while [ ! -e "\$NODE_W/go" ] && [ "\$i" -lt 400 ]; do sleep 0.05; i=\$((i + 1)); done
fi
exec "$(command -v node)" "\$@"
EOF_NODE
  chmod +x "$WORK/nodebin/node"
  for listed in listed unlisted; do
    target "p5-$listed"; w="$WORK/w5-$listed"; mkdir "$w"
    [ "$listed" = listed ] || write_manifest "$T" $RUNTIME_FILES .harness/rules/a.md .harness/rules/b.md
    (export NODE_W="$w" PATH="$WORK/nodebin:$PATH"; undeploy "u5-$listed" --apply --skip-gitignore "$T") & pid=$!
    fx_wait_for "$w/holding" || fail "(5) $listed: undeploy did not take the lock"
    setup "s5-$listed" "$T" & installer=$!
    sleep 0.4
    check "(5) setup.sh $listed: setup waits for undeploy" kill -0 "$installer"
    : > "$w/go"; wait "$pid" "$installer"
    check "(5) setup.sh $listed: undeploy exit 0" ok "u5-$listed"
    check "(5) setup.sh $listed: waiting setup fails" failed "s5-$listed"
    check "(5) setup.sh $listed: no uv call" test "$(fx_calls "$WORK/s5-$listed.uv")" = 0
    check "(5) setup.sh $listed: .harness is gone" gone "$T/.harness"
  done
}

# ---------- (6) 시간 초과, lockf 없음 ----------
t6() {
  local before os
  target p6
  before="$(fx_tree "$T")"
  sed 's/^LOCK_TIMEOUT=300$/LOCK_TIMEOUT=1/' "$REPO/scripts/undeploy-harness.sh" > "$REPO/scripts/undeploy-timeout.sh"
  sed 's#/usr/bin/lockf#/nonexistent/lockf#g' "$REPO/scripts/undeploy-harness.sh" > "$REPO/scripts/undeploy-nolockf.sh"
  hold "$T/.harness/runtime" 3
  UNDEPLOY="$REPO/scripts/undeploy-timeout.sh" undeploy u6 --apply --skip-gitignore "$T"
  check '(6) lock timeout -> failure' failed u6
  check '(6) lock timeout -> reason' says u6 '1 초 기다렸지만'
  check '(6) lock timeout -> nothing removed' test "$before" = "$(fx_tree "$T")"
  wait "$HOLDER"
  for os in Darwin Linux MINGW64_NT-10.0; do
    target "p6-$os"; before="$(fx_tree "$T")"
    mkdir "$WORK/uname-$os"; printf '#!/bin/bash\necho %s\n' "$os" > "$WORK/uname-$os/uname"; chmod +x "$WORK/uname-$os/uname"
    PATH="$WORK/uname-$os:$PATH" UNDEPLOY="$REPO/scripts/undeploy-nolockf.sh" undeploy "u6-$os" --apply --skip-gitignore "$T"
    if [ "$os" = Darwin ]; then
      check '(6) no lockf on macOS -> failure' failed u6-Darwin
      check '(6) no lockf on macOS -> nothing removed' test "$before" = "$(fx_tree "$T")"
    else
      check "(6) no lockf on $os -> exit 0" ok "u6-$os"
      check "(6) no lockf on $os -> warning" says "u6-$os" 'warning: lockf'
      check "(6) no lockf on $os -> .harness is gone" gone "$T/.harness"
    fi
  done
}

# ---------- (7) dry-run ----------
t7() {
  target p7; write_manifest "$T" $RUNTIME_FILES .harness/rules/a.md
  local before
  before="$(fx_tree "$T")"
  hold "$T/.harness/runtime" 3
  undeploy u7 "$T"
  check '(7) dry-run does not lock' kill -0 "$HOLDER"
  check '(7) dry-run -> exit 0' ok u7
  check '(7) dry-run -> nothing changed' test "$before" = "$(fx_tree "$T")"
  check '(7) dry-run -> .venv listed' says u7 'would remove: .harness/runtime/.venv'
  check '(7) dry-run -> unlisted setup.sh listed' says u7 'would remove: .harness/runtime/setup.sh'
  check '(7) dry-run -> runtime folder predicted empty' says u7 'would remove empty dir: .harness/runtime'
}

# ---------- (8) 하네스 파일의 상위 폴더인 링크 ----------
# plain <name> [files...] — 환경을 설치하지 않은 대상. T 를 정하고 OUT 에 바깥 폴더를 만든다
plain() {
  local rel
  T="$WORK/$1"; OUT="$T-out"; shift
  [ "$#" -gt 0 ] || set -- .claude/rules/a.md .agents/skills/s/SKILL.md .harness/rules/a.md
  mkdir -p "$T/.claude" "$T/.harness" "$OUT"
  for rel in "$@"; do mkdir -p "$T/$(dirname "$rel")"; echo "$rel" > "$T/$rel"; done
  write_manifest "$T" "$@"
}
# move_out <rel> [dest] — 폴더를 옮기고 그 자리에 링크를 둔다. 링크를 거치면 같은 이름의 파일이 있다
move_out() { local dest="${2:-$OUT/$(basename "$1")}"; mv "$T/$1" "$dest"; ln -s "$dest" "$T/$1"; }
state8() { fx_tree "$T"; fx_tree "$OUT"; }
# both <label> <확인 함수> [인자...] — dry-run 과 --apply 모두 종료 코드 1이고 아무것도 바꾸지 않는다
both() {
  local label="$1" verify="$2" mode name before; shift 2
  before="$(state8)"
  for mode in dry-run apply; do
    name="u8-$label-$mode"
    if [ "$mode" = apply ]; then undeploy "$name" --apply --skip-gitignore "$T"; else undeploy "$name" --skip-gitignore "$T"; fi
    check "(8) $label, $mode -> exit 1" code "$name" 1
    check "(8) $label, $mode -> message" "$verify" "$name" "$@"
    check "(8) $label, $mode -> nothing changed" test "$before" = "$(state8)"
  done
}
t8() {
  local case message
  plain p8-top; move_out .claude; both top links .claude
  plain p8-middle; move_out .harness/rules; both middle links .harness/rules
  plain p8-dangling; rm -r "${T:?}/.claude/rules"; ln -s "$WORK/nowhere" "$T/.claude/rules"; both dangling links .claude/rules
  plain p8-inside; move_out .claude/rules "$T/shared"; both inside links .claude/rules
  plain p8-two; move_out .claude/rules; move_out .agents; both two-links links .agents .claude/rules
  check '(8) dry-run and --apply give the same message' cmp "$WORK/u8-two-links-dry-run.out" "$WORK/u8-two-links-apply.out"
  check '(8) message says nothing was changed' says u8-two-links-apply '다음 폴더가 링크입니다. 아무것도 바꾸지 않았습니다:'
  check '(8) message says what to do next' says u8-two-links-apply '링크를 치우고 다시 실행하세요.'
  plain p8-spelling .claude/rules/a.md .claude//rules/b.md ./.claude/rules/c.md
  move_out .claude/rules; both spelling links .claude/rules
  # 서로 다른 링크는 같은 곳을 가리켜도 각각 알린다
  plain p8-same .claude/rules/a.md .agents/a.md
  rm -r "${T:?}/.claude/rules" "${T:?}/.agents"; echo a > "$OUT/a.md"
  ln -s "$OUT" "$T/.claude/rules"; ln -s "$OUT" "$T/.agents"; both same-target links .agents .claude/rules
  plain p8-nested; move_out .claude/rules "$OUT/deep"; move_out .claude; both nested links .claude
  : > "$WORK/case-probe8"
  if [ -e "$WORK/CASE-PROBE8" ]; then
    plain p8-case .claude/rules/a.md .claude/Rules/b.md; move_out .claude/rules
    both case links "$(node "$HELPER" read-files "$T/.harness/.deploy-manifest.json" | sed -n '1s,/[^/]*$,,p')"
  else
    echo 'SKIP (8) case: the volume is case-sensitive'
  fi

  # 링크의 식별자를 읽지 못해도 빠짐없이 알린다
  mkdir "$WORK/nostat"; printf '#!/bin/bash\necho "stat: failed" >&2\nexit 1\n' > "$WORK/nostat/stat"; chmod +x "$WORK/nostat/stat"
  plain p8-nostat; move_out .claude/rules; move_out .agents
  PATH="$WORK/nostat:$PATH" both nostat links .agents .claude/rules
  check '(8) nostat -> no stat error in the output' silent u8-nostat-apply 'stat: failed'

  # 기존 검사가 먼저 중단하면 그 메시지만 낸다
  plain p8-nomanifest; rm "${T:?}/.harness/.deploy-manifest.json"; move_out .claude
  both no-manifest only "매니페스트를 찾을 수 없습니다: $T/.harness/.deploy-manifest.json
하네스가 설치되지 않았거나 이미 제거되었을 수 있습니다."
  plain p8-empty; echo '{"files":[]}' > "$T/.harness/.deploy-manifest.json"; move_out .claude
  both empty-list only "매니페스트의 파일 목록이 비어 있습니다. 아무것도 지우지 않았습니다. 하네스를 다시 배포해 매니페스트를 새로 만든 뒤 실행하세요: $T/.harness/.deploy-manifest.json"
  for case in harness-link runtime-link setup-dir setup-dir-link; do
    plain "p8-$case"; mkdir "$T/.harness/runtime"; move_out .claude
    message=".harness/runtime/setup.sh 이 파일이 아니라 폴더입니다. 아무것도 지우지 않았습니다. 폴더를 치우고 다시 실행하세요: $T/.harness/runtime/setup.sh"
    case "$case" in
      harness-link) move_out .harness; message=".harness 이 링크입니다. 아무것도 지우지 않았습니다. 링크를 치우고 다시 실행하세요: $T/.harness" ;;
      runtime-link) move_out .harness/runtime; message=".harness/runtime 이 링크입니다. 아무것도 지우지 않았습니다. 링크를 치우고 다시 실행하세요: $T/.harness/runtime" ;;
      setup-dir) mkdir "$T/.harness/runtime/setup.sh" ;;
      setup-dir-link) mkdir "$OUT/dir"; ln -s "$OUT/dir" "$T/.harness/runtime/setup.sh" ;;
    esac
    both "$case" only "$message"
    check "(8) $case, dry-run -> .claude is not mentioned" silent "u8-$case-dry-run" .claude
    check "(8) $case, apply -> .claude is not mentioned" silent "u8-$case-apply" .claude
  done

  # 막지 않는 링크: 하네스와 관계없는 폴더, 하네스 파일 자체
  plain p8-unrelated; mkdir "$T/.claude/skills"; echo mine > "$OUT/mine"; ln -s "$OUT" "$T/.claude/skills/my-skill"
  undeploy u8-unrelated --apply --skip-gitignore "$T"
  check '(8) unrelated folder link -> exit 0' ok u8-unrelated
  check '(8) unrelated folder link -> link kept' test "$(readlink "$T/.claude/skills/my-skill")" = "$OUT"
  check '(8) unrelated folder link -> outside folder kept' grep -qx mine "$OUT/mine"
  check '(8) unrelated folder link -> harness files removed' gone "$T/.claude/rules"
  plain p8-file; echo outside > "$OUT/a.md"; ln -sf "$OUT/a.md" "$T/.claude/rules/a.md"
  undeploy u8-file --apply --skip-gitignore "$T"
  check '(8) harness file is a link -> exit 0' ok u8-file
  check '(8) harness file is a link -> link removed' gone "$T/.claude/rules/a.md"
  check '(8) harness file is a link -> outside file kept' grep -qx outside "$OUT/a.md"
}

# ---------- (9) CDPATH 와 상대 경로 ----------
t9() {
  local W="$WORK/cd9" decoy="$WORK/decoy9" root before
  mkdir -p "$W/repo" "$decoy/repo/scripts"
  cp -R "$REPO/scripts" "$REPO/src" "$W/repo/"
  for root in "$W" "$decoy"; do
    mkdir -p "$root/proj/.claude/rules"; echo a > "$root/proj/.claude/rules/a.md"
    write_manifest "$root/proj" .claude/rules/a.md
  done
  before="$(fx_tree "$decoy")"
  (cd "$W" && CDPATH="$decoy" /bin/bash repo/scripts/undeploy-harness.sh --apply --skip-gitignore proj > "$WORK/u9.out" 2>&1; echo $? > "$WORK/u9.rc")
  check '(9) CDPATH -> exit 0' ok u9
  check '(9) CDPATH -> target in the current folder' says u9 "target: $W/proj"
  check '(9) CDPATH -> harness files removed' gone "$W/proj/.claude"
  check '(9) CDPATH -> manifest removed' gone "$W/proj/.harness"
  check '(9) CDPATH -> CDPATH folder unchanged' test "$before" = "$(fx_tree "$decoy")"
}

# ---------- (10) 루트 헬퍼의 상태 ----------
# 루트 .harness 는 git 이 추적하지 않아 없거나 옛 버전일 수 있다. 해제는 src/ 의 헬퍼만 쓴다.
t10() {
  local state R before src_helper
  for state in no-root root-fails no-src; do
    R="$WORK/repo10-$state"; mkdir -p "$R/src"
    cp -R "$FX_REPO/scripts" "$R/scripts"
    cp -R "$FX_REPO/src/.harness" "$R/src/.harness"
    src_helper="$R/src/.harness/scripts/deploy-manifest.js"
    case "$state" in
      root-fails) mkdir -p "$R/.harness/scripts"; printf 'process.exit(1)\n' > "$R/.harness/scripts/deploy-manifest.js" ;;
      no-src) cp -R "$R/src/.harness" "$R/.harness"; rm "$src_helper" ;;
    esac
    plain "p10-$state"; before="$(state8)"
    UNDEPLOY="$R/scripts/undeploy-harness.sh" undeploy "u10-$state" --apply --skip-gitignore "$T"
    if [ "$state" = no-src ]; then
      check '(10) no helper in src/ -> exit 1' code u10-no-src 1
      check '(10) no helper in src/ -> message names the src/ path' says u10-no-src "$src_helper"
      check '(10) no helper in src/ -> nothing changed' test "$before" = "$(state8)"
    else
      check "(10) $state -> exit 0" ok "u10-$state"
      check "(10) $state -> harness files removed" gone "$T/.claude"
      check "(10) $state -> manifest removed" gone "$T/.harness"
    fi
  done
  check '(10) no-root -> the repository copy has no root .harness' gone "$WORK/repo10-no-root/.harness"
}

# ---------- (11) 백업 폴더 ----------
FIXED_TIME=20200102030405
# 시각을 고정하는 가짜 date. 옛 백업 이름을 미리 알아야 하는 호출의 PATH 앞에만 넣는다.
mkdir "$WORK/datebin"
cat > "$WORK/datebin/date" <<EOF_DATE
#!/bin/bash
if [ "\$#" = 1 ] && [ "\$1" = '+%Y%m%d%H%M%S' ]; then echo $FIXED_TIME; exit 0; fi
exec /bin/date "\$@"
EOF_DATE
chmod +x "$WORK/datebin/date"
# backup_of <name> — 출력의 backup: 줄이 알린 경로
backup_of() { sed -n 's/^\[undeploy-harness\] backup: //p' "$WORK/$1.out"; }
# new_backup <name> — 알린 경로가 대상 T 안에서 고정 시각 뒤에 접미사가 붙은 실제 폴더다
new_backup() {
  local b; b="$(backup_of "$1")"
  case "$b" in "$T/.harness-backups/harness-undeploy-$FIXED_TIME."?*) ;; *) show "$1"; return 1 ;; esac
  { [ -d "$b" ] && [ ! -L "$b" ]; } || show "$1"
}
# kept_in_backup <name> <rel> <원본 사본> — 알린 폴더의 백업이 원본과 내용이 같다
kept_in_backup() { cmp -s "$3" "$(backup_of "$1")/$2" || show "$1"; }
mode_of() { /usr/bin/stat -f %Lp "$1"; }
t11() {
  local old kind dest before mode name first second
  # 옛 이름(harness-undeploy-<시각>)의 자리에 링크가 미리 있어도 따라가지 않는다
  plain p11-oldlink; old="$T/.harness-backups/harness-undeploy-$FIXED_TIME"
  mkdir "$T/.harness-backups"; echo keep > "$OUT/keep"; ln -s "$OUT" "$old"
  cp "$T/.claude/rules/a.md" "$WORK/p11-oldlink.orig"; before="$(fx_tree "$OUT")"
  PATH="$WORK/datebin:$PATH" undeploy u11-oldlink --apply --skip-gitignore "$T"
  check '(11) old name is a link -> exit 0' ok u11-oldlink
  check '(11) old name is a link -> outside folder unchanged' test "$before" = "$(fx_tree "$OUT")"
  check '(11) old name is a link -> backup is in a new real folder' new_backup u11-oldlink
  check '(11) old name is a link -> backup has the original content' kept_in_backup u11-oldlink .claude/rules/a.md "$WORK/p11-oldlink.orig"

  plain p11-oldfile; old="$T/.harness-backups/harness-undeploy-$FIXED_TIME"
  printf 'mine\n\n# BEGIN harness local ignores\n.harness-backups/\n# END harness local ignores\n' > "$T/.gitignore"
  cp "$T/.gitignore" "$WORK/p11-oldfile.orig"
  mkdir -p "$old"; echo outside > "$OUT/victim"; ln -s "$OUT/victim" "$old/.gitignore"
  before="$(fx_tree "$OUT")$(fx_tree "$old")"
  PATH="$WORK/datebin:$PATH" undeploy u11-oldfile --apply "$T"
  check '(11) .gitignore link in the old folder -> exit 0' ok u11-oldfile
  check '(11) .gitignore link in the old folder -> outside file and the folder unchanged' test "$before" = "$(fx_tree "$OUT")$(fx_tree "$old")"
  check '(11) .gitignore link in the old folder -> backup is in a new real folder' new_backup u11-oldfile
  check '(11) .gitignore link in the old folder -> backup equals the .gitignore before the run' kept_in_backup u11-oldfile .gitignore "$WORK/p11-oldfile.orig"

  # .harness-backups 자체가 링크이면 백업하는 실행은 dry-run 도 중단한다
  for kind in outside inside dangling; do
    plain "p11-$kind"
    case "$kind" in
      outside) dest="$OUT" ;;
      inside) dest="$T/shared"; mkdir "$dest" ;;
      dangling) dest="$WORK/nowhere11" ;;
    esac
    [ "$kind" = dangling ] || echo keep > "$dest/keep"
    ln -s "$dest" "$T/.harness-backups"; before="$(state8)"
    for mode in dry-run apply; do
      name="u11-$kind-$mode"
      if [ "$mode" = apply ]; then undeploy "$name" --apply --skip-gitignore "$T"; else undeploy "$name" --skip-gitignore "$T"; fi
      check "(11) .harness-backups link ($kind), $mode -> exit 1" code "$name" 1
      check "(11) .harness-backups link ($kind), $mode -> link path" says "$name" "$T/.harness-backups"
      check "(11) .harness-backups link ($kind), $mode -> says nothing was changed" says "$name" '아무것도 바꾸지 않았습니다'
      check "(11) .harness-backups link ($kind), $mode -> says to remove the link" says "$name" '링크를 치우'
      check "(11) .harness-backups link ($kind), $mode -> mentions --no-backup" says "$name" '--no-backup'
      check "(11) .harness-backups link ($kind), $mode -> nothing changed" test "$before" = "$(state8)"
    done
    before="$(fx_tree "$dest")"
    undeploy "u11-$kind-nobackup" --apply --no-backup --skip-gitignore "$T"
    check "(11) .harness-backups link ($kind), --no-backup -> exit 0" ok "u11-$kind-nobackup"
    check "(11) .harness-backups link ($kind), --no-backup -> harness files removed" gone "$T/.claude"
    check "(11) .harness-backups link ($kind), --no-backup -> link kept" test "$(readlink "$T/.harness-backups")" = "$dest"
    check "(11) .harness-backups link ($kind), --no-backup -> link target unchanged" test "$before" = "$(fx_tree "$dest")"
  done

  # 백업 폴더를 만들 수 없으면 .venv 를 포함해 아무것도 지우지 않는다
  mkdir "$WORK/mktempbin11"
  printf '#!/bin/bash\ncase "$*" in *harness-undeploy-*) echo "mktemp: failed" >&2; exit 1 ;; esac\nexec /usr/bin/mktemp "$@"\n' > "$WORK/mktempbin11/mktemp"
  chmod +x "$WORK/mktempbin11/mktemp"
  for kind in file readonly mktemp; do
    target "p11-$kind"
    case "$kind" in
      file) : > "$T/.harness-backups" ;;
      readonly) mkdir "$T/.harness-backups"; chmod 500 "$T/.harness-backups" ;;
    esac
    before="$(fx_tree "$T")"
    if [ "$kind" = mktemp ]; then
      PATH="$WORK/mktempbin11:$PATH" undeploy "u11-$kind" --apply --skip-gitignore "$T"
    else
      undeploy "u11-$kind" --apply --skip-gitignore "$T"
    fi
    [ "$kind" != readonly ] || chmod 700 "$T/.harness-backups"
    check "(11) backup folder cannot be made ($kind) -> exit 1" code "u11-$kind" 1
    check "(11) backup folder cannot be made ($kind) -> reason" says "u11-$kind" '백업 폴더를 만들지 못했습니다. 아무것도 지우지 않았습니다'
    check "(11) backup folder cannot be made ($kind) -> .venv kept" test -d "$T/.harness/runtime/.venv"
    check "(11) backup folder cannot be made ($kind) -> nothing changed" test "$before" = "$(fx_tree "$T")"
  done
  check '(11) backup folder cannot be made (mktemp) -> no .harness-backups left' gone "$WORK/p11-mktemp/.harness-backups"

  # 실패한 실행: 저장한 백업이 없으면 빈 폴더를 남기지 않고, 있으면 그대로 둔다
  mkdir "$WORK/rmdirbin11"
  printf '#!/bin/bash\nfor a in "$@"; do\n  case "$a" in */.harness-backups|*/.harness-backups/*) : > "$RMDIR_MARK"; exit 9 ;; esac\ndone\nexec /bin/rmdir "$@"\n' > "$WORK/rmdirbin11/rmdir"
  chmod +x "$WORK/rmdirbin11/rmdir"
  for kind in first second rmdir keep; do
    plain "p11-$kind" .claude/rules/a.md .claude/rules/b.md
    first="$(node "$HELPER" read-files "$T/.harness/.deploy-manifest.json" | sed -n 1p)"
    second="$(node "$HELPER" read-files "$T/.harness/.deploy-manifest.json" | sed -n 2p)"
    cp "$T/$first" "$WORK/p11-$kind.orig"
    [ "$kind" != keep ] || mkdir "$T/.harness-backups"
    # 읽을 수 없는 파일은 백업의 복사가 실패한다
    if [ "$kind" = second ]; then chmod 000 "$T/$second"; else chmod 000 "$T/$first"; fi
    if [ "$kind" = rmdir ]; then
      PATH="$WORK/rmdirbin11:$PATH" RMDIR_MARK="$WORK/rmdir11.mark" undeploy "u11-$kind" --apply --skip-gitignore "$T"
    else
      undeploy "u11-$kind" --apply --skip-gitignore "$T"
    fi
    chmod 644 "$T/$first" "$T/$second" 2>/dev/null
    check "(11) backup fails ($kind) -> failure" failed "u11-$kind"
  done
  check '(11) first backup fails -> file kept' test -f "$WORK/p11-first/$first"
  check '(11) first backup fails -> no .harness-backups left' gone "$WORK/p11-first/.harness-backups"
  T="$WORK/p11-second"
  check '(11) second backup fails -> the first backup is kept' kept_in_backup u11-second "$first" "$WORK/p11-second.orig"
  check '(11) cleanup rmdir fails -> rmdir was called on the backup folder' test -e "$WORK/rmdir11.mark"
  check '(11) cleanup rmdir fails -> same exit code as when cleanup works' test "$(cat "$WORK/u11-rmdir.rc")" = "$(cat "$WORK/u11-first.rc")"
  check '(11) cleanup rmdir fails -> exit code is not 9' test "$(cat "$WORK/u11-rmdir.rc")" != 9
  check '(11) existing empty .harness-backups -> kept and empty' test -d "$WORK/p11-keep/.harness-backups" -a -z "$(ls -A "$WORK/p11-keep/.harness-backups" 2>&1)"

  # 성공한 실행: 알린 경로가 실제 백업 폴더다
  plain p11-perm; chmod 640 "$T/.claude/rules/a.md"; cp "$T/.claude/rules/a.md" "$WORK/p11-perm.orig"
  PATH="$WORK/datebin:$PATH" undeploy u11-perm --apply --skip-gitignore "$T"
  check '(11) success -> exit 0' ok u11-perm
  check '(11) success -> one backup: line' test "$(grep -c '^\[undeploy-harness\] backup: ' "$WORK/u11-perm.out")" = 1
  check '(11) success -> the line names a new real folder' new_backup u11-perm
  check '(11) success -> the folder holds the backup' kept_in_backup u11-perm .claude/rules/a.md "$WORK/p11-perm.orig"
  check '(11) success -> folder mode is 0700' test "$(mode_of "$(backup_of u11-perm)")" = 700
  check '(11) success -> file mode is kept' test "$(mode_of "$(backup_of u11-perm)/.claude/rules/a.md")" = 640
}

# ---------- (12) 링크인 파일의 백업 ----------
# link_in_backup <name> <rel> <링크 값> — 알린 백업 폴더의 항목이 같은 경로를 가리키는 링크다
link_in_backup() { [ "$(readlink "$(backup_of "$1")/$2")" = "$3" ] || show "$1"; }
# not_in_backup <name> <표식> — 백업의 일반 파일 어디에도 표식이 없다. 목록이 비거나 읽지 못하면 실패다
not_in_backup() {
  local list="$WORK/$1.backup-files" file rc
  find "$T/.harness-backups" -type f > "$list" || return 1
  [ -s "$list" ] || { echo '    no regular file in the backup'; return 1; }
  while IFS= read -r file; do
    grep -qF -- "$2" "$file"; rc=$?
    [ "$rc" -eq 1 ] || { echo "    grep exit $rc: $file"; return 1; }
  done < "$list"
}
t12() {
  local case name rel link marker before
  for case in file file-skip relative manifest folder dangling zero; do
    plain "p12-$case"; name="u12-$case"; rel=.claude/rules/a.md; marker=OUTSIDE-SECRET-12
    echo "$marker" > "$OUT/secret"
    case "$case" in
      file|file-skip) link="$OUT/secret" ;;
      relative) link="../../../$(basename "$OUT")/secret" ;;
      # plain 의 파일에는 자기 경로가 들어 있으므로 매니페스트에만 있는 JSON 키를 표식으로 쓴다
      manifest) rel=.harness/.deploy-manifest.json; link="$OUT/manifest.json"; marker='"files"'; mv "$T/$rel" "$link" ;;
      folder) mkdir "$OUT/dir"; echo "$marker" > "$OUT/dir/inner"; link="$OUT/dir" ;;
      dangling) link="$WORK/nowhere12" ;; zero) link=/dev/zero ;;
    esac
    ln -sf "$link" "$T/$rel"; before="$(fx_tree "$OUT")"
    case "$case" in
      file) undeploy "$name" --apply "$T" ;;
      # 고치기 전 코드가 디스크를 채우지 않게 한다. 제한은 이 서브셸과 그 자식에만 적용된다.
      zero) (ulimit -f 2048 || exit 1; undeploy "$name" --apply --skip-gitignore "$T") ;;
      *) undeploy "$name" --apply --skip-gitignore "$T" ;;
    esac
    check "(12) $case -> exit 0" ok "$name"
    check "(12) $case -> the backup is the same link" link_in_backup "$name" "$rel" "$link"
    check "(12) $case -> link removed from the target" gone "$T/$rel"
    check "(12) $case -> outside folder unchanged" test "$before" = "$(fx_tree "$OUT")"
    check "(12) $case -> no outside content in the backup" not_in_backup "$name" "$marker"
  done
}

# ---------- (13) 링크인 .gitignore ----------
# harness_block — 배포가 .gitignore 끝에 덧붙이는 블록
harness_block() {
  printf '%s\n' '' '# BEGIN harness local ignores' .harness-backups/ .claude/sessions/ .claude/checkpoints.log \
    .claude/settings.local.json .harness/.deploy-manifest.json docs/_local/ '# END harness local ignores'
}
t13() {
  local case name link before
  # 블록이 있는 파일을 가리키는 링크는 백업하지도 바꾸지도 않고 안내한다
  for case in dry-run apply no-backup; do
    plain "p13-$case"; name="u13-$case"; link="$OUT/ignore"
    { echo OUTSIDE-SECRET-13; harness_block; } > "$link"; ln -s "$link" "$T/.gitignore"; before="$(state8)"
    case "$case" in
      dry-run) undeploy "$name" "$T"
        check '(13) dry-run -> nothing changed' test "$before" = "$(state8)"
        check '(13) dry-run -> does not say the block would be removed' silent "$name" 'would remove harness ignore block' ;;
      apply) before="$(fx_tree "$OUT")"; undeploy "$name" --apply "$T"
        check '(13) apply -> this backup exists without .gitignore' test -d "$(backup_of "$name")/.claude" -a -z "$(find "$T/.harness-backups"/*/ -name .gitignore)" ;;
      no-backup) before="$(fx_tree "$OUT")"; undeploy "$name" --apply --no-backup "$T" ;;
    esac
    check "(13) $case -> exit 0" ok "$name"
    check "(13) $case -> link kept" test "$(readlink "$T/.gitignore")" = "$link"
    [ "$case" = dry-run ] || check "(13) $case -> outside folder unchanged" test "$before" = "$(fx_tree "$OUT")"
    check "(13) $case -> says the link is kept" says "$name" 'kept (링크): .gitignore'
    check "(13) $case -> says to remove the block by hand" says "$name" '직접 지우세요'
  done
  # 그 밖의 상태는 안내 없이 지나간다
  for case in no-block dangling folder zero absent; do
    plain "p13-$case"; name="u13-$case"
    echo mine > "$OUT/ignore"; mkdir "$OUT/dir"
    case "$case" in no-block) link="$OUT/ignore" ;; dangling) link="$WORK/nowhere13" ;; folder) link="$OUT/dir" ;; zero) link=/dev/zero ;; absent) link='' ;; esac
    [ -z "$link" ] || ln -s "$link" "$T/.gitignore"; before="$(fx_tree "$OUT")"
    # 장치를 읽는 회귀가 시험을 멈추지 않게 CPU 시간을 제한한다
    (ulimit -t 10 || exit 1; undeploy "$name" --apply "$T")
    check "(13) $case -> exit 0" ok "$name"
    [ "$case" = no-block ] || check "(13) $case -> .gitignore is not read" silent "$name" 'harness block not found'
    check "(13) $case -> no link message" silent "$name" 'kept (링크): .gitignore'
    check "(13) $case -> link kept" test "$(readlink "$T/.gitignore")" = "$link"
    [ -n "$link" ] || check "(13) $case -> no .gitignore is made" gone "$T/.gitignore"
    [ -n "$link" ] || check "(13) $case -> backups are ignored" says "$name" 'git이 무시하므로'
    check "(13) $case -> outside folder unchanged" test "$before" = "$(fx_tree "$OUT")"
  done
  check '(13) no-block -> says there is no block' says u13-no-block 'harness block not found'
}

# ---------- (14) 해제 뒤 git 이 백업을 무시한다 ----------
# git_t <args...> — 사용자의 git 설정과 상속된 GIT_* 변수를 쓰지 않고 대상 T 에서 git 을 실행한다
git_t() (
  unset $(git rev-parse --local-env-vars) GIT_TEMPLATE_DIR
  export HOME="$WORK/githome" XDG_CONFIG_HOME="$WORK/githome/.config" GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
  git -C "$T" "$@"
)
# with_block <name> [files...] — 하네스 블록이 있는 .gitignore 와 .harness-backups 가 있는 대상. IGN 은 무시 파일의 경로다
with_block() { plain "$@"; { echo user-line; harness_block; } > "$T/.gitignore"; mkdir "$T/.harness-backups"; IGN="$T/.harness-backups/.gitignore"; }
star_file() { [ -f "$IGN" ] && [ ! -L "$IGN" ] && printf '*\n' | cmp -s - "$IGN"; }
# backups_ignored <name> — git 상태에 mine.txt 는 있고 백업은 없다. mine.txt 가 있어야 git 이 실제로 동작한 것이다
backups_ignored() {
  local out="$WORK/$1.status"
  { git_t status --short -uall > "$out" 2>&1 && grep -qF mine.txt "$out" && ! grep -qF .harness-backups/ "$out"; } || { sed 's/^/    /' "$out"; return 1; }
}
t14() {
  local case name before
  for case in block old-backup negated link marked; do
    with_block "p14-$case"; name="u14-$case"; git_t init -q --template= || fail "(14) $case: git init"
    echo mine > "$T/mine.txt"; echo user-line > "$WORK/$name.user"
    case "$case" in
      block) rmdir "$T/.harness-backups" ;;
      negated) printf 'user-line\n!*\n' > "$WORK/$name.user"; { cat "$WORK/$name.user"; harness_block; } > "$T/.gitignore" ;;
      link) mv "$T/.gitignore" "$OUT/ignore"; ln -s "$OUT/ignore" "$T/.gitignore" ;;
      old-backup|marked) mkdir "$T/.harness-backups/harness-deploy-1.old"; echo old > "$T/.harness-backups/harness-deploy-1.old/a.md" ;;
    esac
    [ "$case" != marked ] || echo '*' > "$IGN"
    before="$(fx_tree "$OUT")"; undeploy "$name" --apply "$T"
    check "(14) $case -> exit 0" ok "$name"
    check "(14) $case -> the ignore file is one * line" star_file
    check "(14) $case -> git status does not list the backups" backups_ignored "$name"
    if [ "$case" = link ]; then
      check '(14) link -> .gitignore link and outside folder unchanged' test "$(readlink "$T/.gitignore")$before" = "$OUT/ignore$(fx_tree "$OUT")"
    else
      check "(14) $case -> .gitignore has only the user lines" cmp "$WORK/$name.user" "$T/.gitignore"
    fi
  done
}

# ---------- (15) 백업 폴더의 무시 파일 ----------
# item15 — 무시 파일 자리의 항목(이번 백업 폴더 안의 .gitignore 는 뺀다)과 바깥 폴더
item15() { fx_tree "$T/.harness-backups" | grep -F ' ./.gitignore'; fx_tree "$OUT"; }
# ends_with_guide <name> — 마지막 두 줄이 완료 줄과 백업 폴더 안내다
ends_with_guide() {
  { tail -n 2 "$WORK/$1.out" | head -n 1 | grep -qF '[undeploy-harness] 완료: ' &&
    tail -n 1 "$WORK/$1.out" | grep -qF "[undeploy-harness] 백업 폴더: $T/.harness-backups (git이 무시하므로"; } || show "$1"
}
# result15 <label> <name> <guide|warn|none> — 종료 코드 0이고, 안내와 경고 가운데 정한 것만 있다
result15() {
  check "(15) $1 -> exit 0" ok "$2"
  if [ "$3" = guide ]; then check "(15) $1 -> ends with the summary and the guide" ends_with_guide "$2"; else check "(15) $1 -> no guide" silent "$2" 'git이 무시하므로'; fi
  if [ "$3" = warn ]; then check "(15) $1 -> warning" says "$2" '커밋하기 전에 확인하세요'; else check "(15) $1 -> no warning" silent "$2" '커밋하기 전에 확인하세요'; fi
}
t15() {
  local case name before mode count
  for case in none star other link dangling folder; do
    with_block "p15-$case"; name="u15-$case"
    case "$case" in
      star) echo '*' > "$IGN" ;;
      other) echo mine > "$IGN" ;;
      link) echo '*' > "$OUT/star"; ln -s "$OUT/star" "$IGN" ;;
      dangling) ln -s "$OUT/nowhere" "$IGN" ;;
      folder) mkdir "$IGN"; echo mine > "$IGN/inner" ;;
    esac
    before="$(item15)"; undeploy "$name" --apply "$T"
    case "$case" in
      none|star) result15 "$case" "$name" guide; check "(15) $case -> the ignore file is one * line" star_file
        check "(15) $case -> one backup: line" test "$(grep -c '^\[undeploy-harness\] backup: ' "$WORK/$name.out")" = 1 ;;
      *) result15 "$case" "$name" warn; check "(15) $case -> the item and the outside folder unchanged" test "$before" = "$(item15)" ;;
    esac
  done
  # mktemp: 이번 백업 폴더를 만든 직후에 상위 폴더의 쓰기 권한을 없앤다. node: 블록 지우기만 실패한다
  mkdir "$WORK/bin15" "$WORK/nodebin15"
  printf '#!/bin/bash\nout="$(/usr/bin/mktemp "$@")" || exit 1\ncase "$out" in */.harness-backups/harness-undeploy-*) chmod 500 "$(dirname "$out")" ;; esac\nprintf "%%s\\n" "$out"\n' > "$WORK/bin15/mktemp"
  printf '#!/bin/bash\n[ "${2:-}" != strip-gitignore-block ] || exit 1\nexec "%s" "$@"\n' "$(command -v node)" > "$WORK/nodebin15/node"
  chmod +x "$WORK/bin15/mktemp" "$WORK/nodebin15/node"
  with_block p15-readonly; PATH="$WORK/bin15:$PATH" undeploy u15-readonly --apply "$T"; chmod 700 "$T/.harness-backups"
  result15 'cannot be made' u15-readonly warn
  check '(15) cannot be made -> no ignore file' gone "$IGN"
  check '(15) cannot be made -> harness block removed' test "$(cat "$T/.gitignore")" = user-line
  check '(15) cannot be made -> files are backed up' test -f "$(backup_of u15-readonly)/.claude/rules/a.md"
  with_block p15-order; before="$(cat "$T/.gitignore")"; PATH="$WORK/nodebin15:$PATH" undeploy u15-order --apply "$T"
  check '(15) removing the block fails -> failure' failed u15-order
  check '(15) removing the block fails -> the ignore file and the block are there' eval 'star_file && [ "$before" = "$(cat "$T/.gitignore")" ]'
  with_block p15-early; before="$(cat "$T/.gitignore")"; set -- $(node "$HELPER" read-files "$T/.harness/.deploy-manifest.json")
  chmod 000 "$T/$2"; undeploy u15-early --apply "$T"; chmod 644 "$T/$2"
  check '(15) file backup fails -> failure' failed u15-early
  check '(15) file backup fails -> the first backup is kept' test -f "$(backup_of u15-early)/$1"
  check '(15) file backup fails -> no ignore file, .gitignore unchanged' test ! -e "$IGN" -a "$before" = "$(cat "$T/.gitignore")"
  for case in --no-backup --skip-gitignore; do
    for mode in '' --apply; do
      with_block "p15$case$mode"; name="u15$case$mode"; undeploy "$name" $mode "$case" "$T"
      result15 "$case ${mode:-dry-run}" "$name" none
      check "(15) $case ${mode:-dry-run} -> no ignore file, not mentioned" eval 'gone "$IGN" && silent "u15$case$mode" .harness-backups/.gitignore'
    done
  done
  for case in none star; do
    with_block "p15-dry-$case"; name="u15-dry-$case"; count=1; [ "$case" = none ] || { echo '*' > "$IGN"; count=0; }
    before="$(state8)"; undeploy "$name" "$T"; result15 "dry-run, $case" "$name" none
    check "(15) dry-run, $case -> would create line: $count" test "$(grep -cF 'would create: .harness-backups/.gitignore' "$WORK/$name.out")" = "$count"
    check "(15) dry-run, $case -> nothing changed" test "$before" = "$(state8)"
  done
  undeploy u15-help --help; check '(15) --help -> exit 0' ok u15-help
  check '(15) --help -> in the --skip-gitignore text' test -n "$(sed -n '/^  --skip-gitignore/,/^  -h/p' "$WORK/u15-help.out" | grep -F .harness-backups/.gitignore)"
  check '(15) --help -> in the .harness-backups/ text' test -n "$(sed -n '/^보호 대상/,$p' "$WORK/u15-help.out" | grep -F .harness-backups/.gitignore)"
}

# ---------- (16) .gitignore 의 하네스 블록 상태 ----------
# 상태 판정의 호출을 STATE_LOG 에 적는 node. STATE_FAKE 가 있으면 판정 대신 그 값을 출력하고 성공한다
mkdir "$WORK/nodebin16"
cat > "$WORK/nodebin16/node" <<EOF_NODE
#!/bin/bash
if [ "\${2:-}" = gitignore-block-state ]; then
  echo "\$*" >> "\$STATE_LOG"
  [ -z "\${STATE_FAKE:-}" ] || { printf '%s\n' "\$STATE_FAKE"; exit 0; }
fi
exec "$(command -v node)" "\$@"
EOF_NODE
chmod +x "$WORK/nodebin16/node"
# run16 <name> <dry-run|apply> — .gitignore 단계를 포함한 해제. 판정 호출은 <name>.state 에 남는다
run16() {
  local apply=''
  [ "$2" != apply ] || apply=--apply
  PATH="$WORK/nodebin16:$PATH" STATE_LOG="$WORK/$1.state" undeploy "$1" $apply "$T"
}
# write16 <case> — 표준 입력을 대상 T 의 .gitignore 와 비교용 사본에 쓴다
write16() { cat > "$T/.gitignore"; cp "$T/.gitignore" "$WORK/p16-$1.orig"; }
warnings16() { grep -F 'warning: ' "$WORK/$1.out" | grep -F "$T/.gitignore"; }
no_backup16() { [ -d "$(backup_of "$1")/.claude" ] && gone "$(backup_of "$1")/.gitignore" || show "$1"; }
# finished16 <name> <dry-run|apply> — 요약 줄까지 진행했다
finished16() { if [ "$2" = apply ]; then says "$1" '[undeploy-harness] 완료: '; else says "$1" '[undeploy-harness] dry run 완료: '; fi; }
damaged16() { echo mine; harness_block | sed '$d'; echo .env; }
# 손상되었거나 판정하지 못하면 파일을 그대로 두고 경고한 뒤 끝까지 진행한다
t16() {
  local case mode name fake before
  for case in no-end first-no-end unreadable odd-output link; do
    plain "p16-$case"; fake=''
    case "$case" in
      no-end) damaged16 | write16 "$case" ;;
      first-no-end) { damaged16; harness_block; echo last; } | write16 "$case" ;;
      unreadable) { echo mine; harness_block; } | write16 "$case" ;;
      odd-output) { echo mine; harness_block; } | write16 "$case"; fake='intact or not' ;;
      link) damaged16 > "$OUT/ignore"; cp "$OUT/ignore" "$WORK/p16-link.orig"; ln -s "$OUT/ignore" "$T/.gitignore" ;;
    esac
    before="$(fx_tree "$OUT")"
    for mode in dry-run apply; do
      name="u16-$case-$mode"
      [ "$case" != unreadable ] || chmod 000 "$T/.gitignore"
      STATE_FAKE="$fake" run16 "$name" "$mode"
      [ "$case" != unreadable ] || chmod 644 "$T/.gitignore"
      check "(16) $case, $mode -> exit 0" ok "$name"
      check "(16) $case, $mode -> runs to the summary" finished16 "$name" "$mode"
      check "(16) $case, $mode -> .gitignore unchanged" cmp "$WORK/p16-$case.orig" "$T/.gitignore"
      check "(16) $case, $mode -> one warning with the path" test "$(warnings16 "$name" | wc -l | tr -d ' ')" = 1
      case "$case" in
        no-end|first-no-end|link)
          check "(16) $case, $mode -> says the END line does not match" says "$name" 'END 줄이 맞지 않'
          check "(16) $case, $mode -> says to keep the user rules" says "$name" '직접 적은 규칙은 남기고'
          check "(16) $case, $mode -> says what to remove by hand" says "$name" 'BEGIN 줄과 하네스 규칙을 직접 지우세요' ;;
        *)
          check "(16) $case, $mode -> says the state is unknown" says "$name" '블록의 상태를 확인하지 못'
          check "(16) $case, $mode -> says what to check" says "$name" '파일의 종류와 읽기 권한' ;;
      esac
      check "(16) $case, $mode -> does not announce or report a removal" silent "$name" 'harness ignore block from .gitignore'
      check "(16) $case, $mode -> does not say there is no block" silent "$name" 'harness block not found'
      if [ "$case" = link ]; then
        check "(16) link, $mode -> says the link is kept" says "$name" 'kept (링크): .gitignore'
        check "(16) link, $mode -> link and outside folder unchanged" test "$(readlink "$T/.gitignore")$before" = "$OUT/ignore$(fx_tree "$OUT")"
      fi
    done
    check "(16) $case -> same warning in both runs" test "$(warnings16 "u16-$case-dry-run")" = "$(warnings16 "u16-$case-apply")"
    check "(16) $case, apply -> backup without .gitignore" no_backup16 "$name"
    check "(16) $case, apply -> harness files removed" gone "$T/.claude"
  done
  check '(16) odd-output -> the state was asked for' test -s "$WORK/u16-odd-output-apply.state"
}
# 손상되지 않은 블록은 백업한 뒤 지우고 사용자 줄을 바이트 단위로 남긴다
t16b() {
  local case name
  for case in intact crlf marker-space; do
    plain "p16-$case"
    case "$case" in
      intact) { echo mine; harness_block; echo last; } | write16 "$case"; printf 'mine\nlast\n' ;;
      crlf) { echo mine; harness_block; echo last; } | sed $'s/$/\r/' | write16 "$case"; printf 'mine\r\nlast\r\n' ;;
      marker-space) { echo mine; harness_block; printf 'name\\ \n'; } | sed 's/^# .*/&  /' | write16 "$case"; printf 'mine\nname\\ \n' ;;
    esac > "$WORK/p16-$case.want"
    name="u16-$case-dry-run"; run16 "$name" dry-run
    check "(16) $case, dry-run -> exit 0" ok "$name"
    check "(16) $case, dry-run -> announces the removal" says "$name" 'would remove harness ignore block from .gitignore'
    check "(16) $case, dry-run -> .gitignore unchanged" cmp "$WORK/p16-$case.orig" "$T/.gitignore"
    name="u16-$case-apply"; run16 "$name" apply
    check "(16) $case, apply -> exit 0" ok "$name"
    check "(16) $case, apply -> reports the removal" says "$name" 'removed harness ignore block from .gitignore'
    check "(16) $case, apply -> only the user lines are left" cmp "$WORK/p16-$case.want" "$T/.gitignore"
    check "(16) $case, apply -> backup equals the .gitignore before the run" kept_in_backup "$name" .gitignore "$WORK/p16-$case.orig"
  done
  plain p16-no-block; printf 'mine \n\n' | write16 no-block
  for case in dry-run apply; do
    name="u16-no-block-$case"; run16 "$name" "$case"
    check "(16) no block, $case -> exit 0" ok "$name"
    check "(16) no block, $case -> says there is no block" says "$name" '.gitignore: harness block not found; skipping'
    check "(16) no block, $case -> .gitignore unchanged" cmp "$WORK/p16-no-block.orig" "$T/.gitignore"
  done
}

# ---------- (17) 최상위 폴더 삭제의 예고와 실제 결과 ----------
# tops17 <name> <문구> — 출력에서 이 문구로 알린 최상위 폴더 목록 (공백으로 잇는다)
tops17() { sed -n "s/^\[undeploy-harness\] $2 empty top-level dir: //p" "$WORK/$1.out" | paste -s -d ' ' -; }
t17() {
  local case want
  for case in unlisted listed codex-link emptied; do
    want='.claude .harness'
    case "$case" in
      unlisted) want=.harness; plain "p17-$case" .claude/a.md .harness/a.md; ln -s "$WORK/nowhere17" "$T/.claude/link" ;;
      listed) plain "p17-$case" .claude/a.md .claude/link .harness/a.md; ln -sf "$WORK/nowhere17" "$T/.claude/link" ;;
      codex-link) plain "p17-$case" .claude/a.md .harness/a.md; mkdir "$OUT/empty"; ln -s "$OUT/empty" "$T/.codex" ;;
      emptied) plain "p17-$case" .claude/a.md .harness/a.md ;;
    esac
    undeploy "u17-$case-dry-run" --skip-gitignore "$T"
    check "(17) $case, dry-run -> exit 0" ok "u17-$case-dry-run"
    check "(17) $case, dry-run -> announced folders: $want" test "$(tops17 "u17-$case-dry-run" 'would remove')" = "$want"
    check "(17) $case, dry-run -> files kept" test -f "$T/.claude/a.md"
    undeploy "u17-$case-apply" --apply --skip-gitignore "$T"
    check "(17) $case, apply -> exit 0" ok "u17-$case-apply"
    check "(17) $case, apply -> removed folders: $want" test "$(tops17 "u17-$case-apply" removed)" = "$want"
    if [ "$case" = unlisted ]; then
      check "(17) $case, apply -> folder and link kept" test "$(readlink "$T/.claude/link")" = "$WORK/nowhere17"
    else
      check "(17) $case, apply -> .claude is gone" gone "$T/.claude"
    fi
    [ "$case" != codex-link ] || check "(17) $case, apply -> link and its folder kept" test "$(readlink "$T/.codex")" = "$OUT/empty" -a -d "$OUT/empty"
  done
}

# ---------- (18) 옛 매니페스트의 .graphifyinclude ----------
t18() {
  plain p18 .claude/a.md
  write_manifest "$T" .claude/a.md .graphifyinclude
  echo mine > "$T/.graphifyinclude"
  undeploy u18-dry-run --skip-gitignore "$T"
  check '(18) old manifest with .graphifyinclude, dry-run -> exit 0' ok u18-dry-run
  check '(18) old manifest with .graphifyinclude, dry-run -> other file announced' says u18-dry-run 'would remove: .claude/a.md'
  check '(18) old manifest with .graphifyinclude, dry-run -> not announced' silent u18-dry-run 'would remove: .graphifyinclude'
  undeploy u18-apply --apply --skip-gitignore "$T"
  check '(18) old manifest with .graphifyinclude, apply -> exit 0' ok u18-apply
  check '(18) old manifest with .graphifyinclude, apply -> other file removed' gone "$T/.claude/a.md"
  check '(18) old manifest with .graphifyinclude, apply -> user file unchanged' grep -qx mine "$T/.graphifyinclude"
}

fx_parallel t1 t2 t3 t4 t5 t6 t7 t8 t9 t10 t11 t12 t13 t14 t15 t16 t16b t17 t18
fx_finish
