#!/usr/bin/env bash
#
# undeploy-harness.test.sh — 배포 해제와 하네스 가상환경(.harness/runtime/.venv) 시험 (가짜 uv, 네트워크 없음)
#
# Usage: bash scripts/undeploy-harness.test.sh
#
#   (1) 상태 표의 배포 해제 열         (2) 링크와 매니페스트 없음    (3) .venv 삭제 실패와 재실행
#   (4) 잠금: 필요한 경우와 다시 읽기  (5) 설치와 겹침               (6) 잠금 시간 초과, lockf 없음
#   (7) dry-run
# 저장소 사본에서 실행한다. FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/harness-runtime-fixture.sh"
fx_init

BIN="$WORK/bin"
fx_fake_uv "$BIN"
REPO="$WORK/repo"
mkdir -p "$REPO/src"
cp -R "$FX_REPO/scripts" "$REPO/scripts"
# undeploy 는 저장소 루트 .harness 의 헬퍼를 쓴다 (self-sync 결과와 같은 위치).
cp -R "$FX_REPO/src/.harness" "$REPO/.harness"
HELPER="$REPO/.harness/scripts/deploy-manifest.js"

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
  chmod 700 "$T/.harness/runtime/.venv/bin"
  undeploy u3b --apply --skip-gitignore "$T"
  check '(3) rerun -> exit 0' ok u3b
  check '(3) rerun -> .harness is gone' gone "$T/.harness"
}

# ---------- (4) 잠금과 다시 읽기 ----------
t4() {
  local how before runtime signal
  for how in no-venv setup-lost changed vanished replaced linked; do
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

fx_parallel t1 t2 t3 t4 t5 t6 t7
fx_finish
