#!/usr/bin/env bash
#
# teardown.test.sh — teardown.sh 토픽 제거 가드·로컬 폴더 판정·사용 중 판정 시나리오 검증
#
# Usage: bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh
#        TEARDOWN=<다른 teardown.sh 경로> bash .../teardown.test.sh   (수정 전 사본 검증용)
#
# 모든 픽스처 저장소는 mktemp -d 아래에 만들고 끝날 때 지운다.
# 픽스처: main 저장소(.harness/·docs/_local/ 무시, .harness/scripts 에 dev-context.js 사본)
#   + git worktree <repo>.worktrees/<topic> (feature/<topic>).
#   worktree docs/_local/dev-context.json 은 기본으로 토픽이 없는(제거된) 상태다.
#   로컬 토픽 폴더는 worktree docs/_local/topics/<topic>/ 이다.
# "불변"은 main docs/ 와 worktree 디렉토리 전체의 경로·종류·내용 해시 스냅샷 비교다.
#   (g1)  worktree dev-context 에 토픽 없음                    → exit 0, worktree 제거, main 불변,
#                                                                마지막 줄 [result] topic=removed discarded=0
#   (g2)  토픽 있음                                           → exit 3, stderr 에 토픽 이름·/flow-done·
#                                                                --discard-unfinished, worktree·main 불변
#   (g3)  g2 + --discard-unfinished                           → exit 0, [discard] 줄 아래 로컬 폴더 파일(%q),
#                                                                [result] topic=discarded discarded=<N>
#   (g4)  g2 + --force                                        → exit 3, 불변
#   (g5)  worktree dev-context 없음·심볼릭 링크·JSON 깨짐·디렉토리·topics 가 객체 아님·상위 링크
#                                                           → exit 4, 불변 (--discard-unfinished 도 4)
#   (g11) 토픽 없음 + 로컬 파일 남음                          → exit 0, stderr 에 남은 파일 안내·목록, discarded=0
#   (g6)  --keep-worktree·--keep-original·--discard-unarchived → exit 2 사용법 오류, 불변
#   (g7)  토픽 없음 + 사용 중                                 → exit 6, 불변
#   (g8)  g1 + 재검사에서 사용 중                             → exit 7, [partial] 줄 없음, worktree 유지
#   (g9)  토픽 없음 + 추적 파일 미커밋 수정                    → --force 없음: 비-0(3·4 아님), --force: exit 0
#   (g10) 실행 뒤 main docs/_local 에 done/·backlog/·active/ 가 새로 생기지 않음
#   (L1)  로컬 토픽 폴더 읽기 불가                            → exit 4 (플래그 없음·--discard-unfinished), 불변
#   (L2)  docs/_local/topics 탐색 불가                        → exit 4, 불변
#   (L3)  로컬 토픽 경로가 일반 파일                          → exit 4, `not a directory`, 불변
#   (L4)  토픽 없음 + --discard-unfinished                     → exit 0, [discard] 줄 없음, topic=removed discarded=0
#   (IU1) worktree 안에 cwd 를 둔 sleep 프로세스              → exit 6, [in-use] 줄, 불변
#   (IU2·IU3) IU1 + --force / --discard-unfinished            → exit 6 (어떤 플래그도 넘지 않는다)
#   (IU4) 형제 경로 <topic>2 안의 프로세스                     → 거부 안 함 (exit 0)
#   (IU6) 토픽 가드 조건 + 프로세스                            → exit 3 (가드가 먼저)
#   (IU7) lsof 대역: 일치 줄 + exit 1                         → exit 6, [in-use] 줄, 불변
#   (IU8) lsof 대역: 일치 없는 줄 + exit 1                    → exit 4, 불변
#   (IU9) lsof 대역: 출력 없음 + exit 0                       → exit 4, 불변
#   (IU10) PATH 에 lsof 없음                                  → exit 4, 불변 (lsof 를 뺄 수 없으면 SKIP)
#   (IU11) 한글이 든 worktree 경로: 프로세스 있음 → 6, 없음 → 0 (lsof 의 \xNN 표기와 비교)
#   (RC1) 재검사에서 일치 (상태 대역: 1번째 통과, 2번째 일치) → exit 7, [in-use] 줄, [partial]·[result] 줄 없음,
#         worktree 남음. 일치 없는 대역으로 같은 인자 재실행 → exit 0, [result] topic=removed discarded=0
#   (RC2) 재검사에서 출력 없이 exit 1                         → exit 7, [undecidable] 한 줄, worktree 남음
#   (RC5) 토픽 있음 + --discard-unfinished + 재검사 판정 불가 → exit 7, 로컬 파일 유지, [discard] 줄 없음
#   (TN)  규칙 밖 토픽 이름                                   → exit 2, 불변
#   (PF1) 경로 변환용 perl 실패                               → exit 4, 불변
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH

# 상위 환경의 상태 파일 지정이 픽스처 판정을 바꾸지 않게 지운다.
unset DEV_CONTEXT_PATH

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HARNESS_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
TEARDOWN="${TEARDOWN:-$SCRIPT_DIR/teardown.sh}"
TOPIC="demo-topic"

WORK="$(mktemp -d)"
# 사용 중 판정 픽스처 프로세스 PID (공백 구분). 케이스 끝과 EXIT 에서 종료한다.
FIXTURE_PIDS=""
# L1·L2 시나리오가 제거한 권한을 되돌려야 지울 수 있다.
trap 'for p in $FIXTURE_PIDS; do kill "$p" 2>/dev/null; done; chmod -R u+rwx "$WORK" 2>/dev/null; rm -rf "$WORK"' EXIT
BASH_BIN="$(command -v bash)"
# TD_PATH 가 비어 있지 않으면 teardown.sh 를 그 PATH 로 실행한다 (lsof 대역·lsof 없음 시험).
TD_PATH=""
FAILS=0

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; FAILS=$((FAILS + 1)); }
skip() { printf 'SKIP %s\n' "$1"; }

# check <name> <command...> — 명령이 0으로 끝나면 PASS.
check() {
  local name="$1"; shift
  if "$@"; then pass "$name"; else fail "$name"; fi
}

# maintenance.auto=false: 커밋 뒤 백그라운드 maintenance가 시험 중에 픽스처의 .git을 바꾸지 않게 한다
git_q() { git -c init.defaultBranch=main -c maintenance.auto=false "$@" >/dev/null 2>&1; }

# wt_ctx <removed|remaining> — worktree docs/_local/dev-context.json 을 쓴다.
wt_ctx() {
  local f="$WT/docs/_local/dev-context.json"
  mkdir -p "$(dirname "$f")"
  if [ "$1" = remaining ]; then
    printf '{"current_topic":"%s","topics":{"%s":{"phase":"pr","status":"created","localDir":"docs/_local/topics/%s"}},"config":{}}\n' \
      "$TOPIC" "$TOPIC" "$TOPIC" > "$f"
  else
    printf '{"current_topic":null,"topics":{},"config":{}}\n' > "$f"
  fi
}

# new_case <name> — 픽스처 저장소 + worktree. REPO·WT·CASE 를 정한다.
# main 은 hub dev-context.json 을 갖고, worktree dev-context 는 토픽이 제거된 상태로 시작한다.
new_case() {
  CASE="$WORK/$1"
  REPO="$CASE/repo"
  WT="$CASE/repo.worktrees/$TOPIC"
  mkdir -p "$REPO"
  git_q -C "$REPO" init -q -b main
  git -C "$REPO" config user.name "teardown-test"
  git -C "$REPO" config user.email "teardown-test@example.invalid"
  # docs/_local·.harness 무시를 커밋해야 git worktree remove 가 그 안 파일로 거부하지 않는다.
  printf '.harness/\ndocs/_local/\n' > "$REPO/.gitignore"
  printf '# fixture\n' > "$REPO/README.md"
  git -C "$REPO" add .gitignore README.md
  git_q -C "$REPO" commit -q -m init
  mkdir -p "$REPO/.harness/scripts" "$REPO/docs/_local"
  cp "$HARNESS_ROOT/.harness/scripts/dev-context.js" "$HARNESS_ROOT/.harness/scripts/validate-path.js" \
    "$HARNESS_ROOT/.harness/scripts/package.json" "$REPO/.harness/scripts/"
  printf '{"current_topic":"%s","topics":{"%s":{"phase":"pr","status":"created"}},"config":{}}\n' \
    "$TOPIC" "$TOPIC" > "$REPO/docs/_local/dev-context.json"
  git_q -C "$REPO" worktree add -q "$WT" -b "feature/$TOPIC"
  wt_ctx removed
}

# put <file> [content] — 상위 디렉토리를 만들고 일반 파일을 쓴다.
put() {
  mkdir -p "$(dirname "$1")"
  printf '%s\n' "${2:-content of $(basename "$1")}" > "$1"
}

wt_local() { printf '%s/docs/_local/topics/%s' "$WT" "$TOPIC"; }

# snap <dir> — 경로·종류·내용 해시 목록 (없으면 <absent>).
snap() {
  if [ ! -e "$1" ] && [ ! -L "$1" ]; then echo "<absent>"; return 0; fi
  (
    cd "$1" 2>/dev/null || { echo "<unreadable>"; exit 0; }
    find . -print0 2>/dev/null | sort -z | while IFS= read -r -d '' f; do
      if [ -L "$f" ]; then printf 'L %q %s\n' "$f" "$(readlink "$f")"
      elif [ -d "$f" ]; then printf 'D %q\n' "$f"
      elif [ ! -f "$f" ]; then printf 'S %q\n' "$f"
      else printf 'F %q %s\n' "$f" "$({ shasum < "$f"; } 2>/dev/null | cut -d' ' -f1)"
      fi
    done
  )
}

# take_snap <outdir> [main-docs-dir] [wt-dir] — 실행 전 스냅샷 저장.
take_snap() {
  local out="$1" mdocs="${2:-$REPO/docs}" wdir="${3:-$WT}"
  mkdir -p "$out"
  snap "$mdocs" > "$out/main.snap"
  snap "$wdir" > "$out/wt.snap"
}
unchanged() {
  local out="$1" mdocs="${2:-$REPO/docs}" wdir="${3:-$WT}"
  [ "$(snap "$mdocs")" = "$(cat "$out/main.snap")" ] && [ "$(snap "$wdir")" = "$(cat "$out/wt.snap")" ]
}
main_unchanged() { [ "$(snap "$REPO/docs")" = "$(cat "$1/main.snap")" ]; }

# run_td <outdir> [args...] — stdout·stderr·종료 코드를 따로 저장한다.
run_td() {
  local out="$1"; shift
  mkdir -p "$out"
  PATH="${TD_PATH:-$PATH}" "$BASH_BIN" "$TEARDOWN" "$TOPIC" --main "$REPO" "$@" >"$out/stdout" 2>"$out/stderr"
  printf '%s\n' "$?" > "$out/rc"
}

rc_is() { [ "$(cat "$1/rc")" = "$2" ]; }
rc_not() { [ "$(cat "$1/rc")" != "$2" ]; }
stdout_has() { grep -qF -- "$2" "$1/stdout"; }
stderr_has() { grep -qF -- "$2" "$1/stderr"; }
exists() { [ -e "$1" ]; }
absent() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
# count_prefix <file> <regex> <n> — <regex> 로 시작하는 줄 수가 n.
count_prefix() { [ "$(grep -c "^$2" "$1")" = "$3" ]; }
# line_count <file> <exact-line> <n> — 정확히 같은 줄의 수가 n.
line_count() { [ "$(grep -cxF -- "$2" "$1")" = "$3" ]; }
# last_is <outdir> <line> — stdout 마지막 줄이 정확히 <line> 이고 [result] 줄은 하나.
last_is() {
  [ "$(tail -n 1 "$1/stdout")" = "$2" ] && [ "$(grep -c '^\[result\] ' "$1/stdout")" = 1 ]
}
no_result() { [ "$(grep -c '^\[result\] ' "$1/stdout")" = 0 ]; }
no_partial() { [ "$(grep -c '^\[partial\]' "$1/stdout" "$1/stderr" | awk -F: '{s+=$NF} END {print s}')" = 0 ]; }
no_discard() { [ "$(grep -c '^\[discard\]' "$1/stdout")" = 0 ]; }
# branch_before_result <outdir> — Branch 안내 줄이 마지막 줄([result])보다 앞.
branch_before_result() {
  local b total
  b="$(grep -n "^Branch feature/$TOPIC remains" "$1/stdout" | head -n 1 | cut -d: -f1)"
  total="$(wc -l < "$1/stdout" | tr -d ' ')"
  [ -n "$b" ] && [ "$b" -lt "$total" ]
}
# no_stage_dirs — main docs/_local 에 옛 단계 폴더(done·backlog·active)가 없다.
no_stage_dirs() {
  local d="$REPO/docs/_local"
  absent "$d/done" && absent "$d/backlog" && absent "$d/active"
}

IS_ROOT=""
[ "$(id -u)" = "0" ] && IS_ROOT=1

# lsof_escape — stdin 경로의 ASCII 밖 바이트를 LC_ALL=C lsof 처럼 \xNN 으로 바꾼다.
lsof_escape() { LC_ALL=C perl -pe 's/([\x80-\xff])/sprintf("\\x%02x", ord $1)/ge'; }

# with_lsof_stub <mode> — -F pcn 형식을 내는 lsof 대역을 만들고 TD_PATH 를 정한다.
#   match-nonzero   worktree 물리 경로 아래 cwd 줄 + exit 1
#   nomatch-nonzero 일치 없는 cwd 줄 + exit 1
#   empty-zero      출력 없음 + exit 0
#   nomatch-zero    일치 없는 cwd 줄 + exit 0
# 대역은 미리 써 둔 출력 파일을 그대로 내고 정한 종료 코드로 끝난다.
with_lsof_stub() {
  local stub="$CASE/stub" code
  mkdir -p "$stub"
  case "$1" in
    nomatch-zero)
      printf 'p4242\ncfakeproc\nfcwd\nn/elsewhere\n' > "$stub/out"; code=0 ;;
    match-nonzero)
      printf 'p4242\ncfakeproc\nfcwd\nn%s/sub\n' "$(cd -P -- "$WT" && pwd -P | lsof_escape)" > "$stub/out"; code=1 ;;
    nomatch-nonzero)
      printf 'p4242\ncfakeproc\nfcwd\nn/elsewhere\n' > "$stub/out"; code=1 ;;
    empty-zero)
      : > "$stub/out"; code=0 ;;
  esac
  printf '#!/bin/sh\ncat "$(dirname "$0")/out"\nexit %s\n' "$code" > "$stub/lsof"
  chmod +x "$stub/lsof"
  TD_PATH="$stub:$PATH"
}

# with_lsof_counter_stub <mode> — 호출 횟수를 $CASE/cstub/count 에 남기는 lsof 대역.
# 1번째 호출은 일치 없는 정상 출력(exit 0), 2번째부터는 mode 에 따른다.
#   recheck-match          worktree 물리 경로 아래 cwd 줄 + exit 0
#   recheck-empty-nonzero  출력 없음 + exit 1
with_lsof_counter_stub() {
  local stub="$CASE/cstub"
  mkdir -p "$stub"
  : > "$stub/count"
  printf 'p4242\ncfakeproc\nfcwd\nn/elsewhere\n' > "$stub/first"
  case "$1" in
    recheck-match)
      printf 'p5151\ncholder\nfcwd\nn%s\n' "$(cd -P -- "$WT" && pwd -P | lsof_escape)" > "$stub/later"
      printf '0\n' > "$stub/later_rc" ;;
    recheck-empty-nonzero)
      : > "$stub/later"
      printf '1\n' > "$stub/later_rc" ;;
  esac
  cat > "$stub/lsof" <<'STUB'
#!/bin/sh
d="$(dirname "$0")"
echo x >> "$d/count"
if [ "$(wc -l < "$d/count" | tr -d ' ')" = 1 ]; then cat "$d/first"; exit 0; fi
cat "$d/later"
exit "$(cat "$d/later_rc")"
STUB
  chmod +x "$stub/lsof"
  TD_PATH="$stub:$PATH"
}
stub_calls() { wc -l < "$CASE/cstub/count" | tr -d ' '; }


# ===== 토픽 제거 판정 (g1–g10) =====

# --- g1: worktree dev-context 에 토픽 없음 → 제거 ---
new_case g1
take_snap "$CASE/s"
run_td "$CASE/r"
check "g1 exit 0" rc_is "$CASE/r" 0
check "g1 worktree removed" absent "$WT"
check "g1 main unchanged" main_unchanged "$CASE/s"
check "g1 result line" last_is "$CASE/r" "[result] topic=removed discarded=0"
check "g1 branch notice before result line" branch_before_result "$CASE/r"
check "g1 no [discard] line" no_discard "$CASE/r"

# --- g2: 토픽 남음 → 가드 거부 ---
new_case g2
wt_ctx remaining
put "$(wt_local)/review-report-1.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "g2 exit 3" rc_is "$CASE/r" 3
check "g2 stderr names the topic" stderr_has "$CASE/r" "'$TOPIC'"
check "g2 stderr mentions /flow-done" stderr_has "$CASE/r" "/flow-done"
check "g2 stderr mentions --discard-unfinished" stderr_has "$CASE/r" "--discard-unfinished"
check "g2 worktree kept" exists "$WT"
check "g2 main and worktree unchanged" unchanged "$CASE/s"
check "g2 no result line" no_result "$CASE/r"

# --- g3: g2 + --discard-unfinished → 제거, 버린 로컬 파일 목록 ---
new_case g3
wt_ctx remaining
put "$(wt_local)/review-report-1.md"
G3_NL="$(wt_local)/bad
name.md"
put "$G3_NL"
G3_LINE1="$(printf '  %q' "$(wt_local)/review-report-1.md")"
G3_LINE2="$(printf '  %q' "$G3_NL")"
take_snap "$CASE/s"
run_td "$CASE/r" --discard-unfinished
check "g3 exit 0" rc_is "$CASE/r" 0
check "g3 worktree removed" absent "$WT"
check "g3 main unchanged" main_unchanged "$CASE/s"
check "g3 one [discard] line" count_prefix "$CASE/r/stdout" '\[discard\]' 1
check "g3 file listed once (%q)" line_count "$CASE/r/stdout" "$G3_LINE1" 1
check "g3 newline-named file listed as one %q line" line_count "$CASE/r/stdout" "$G3_LINE2" 1
check "g3 list follows the [discard] line" eval '[ "$(grep -n "^\[discard\]" "$CASE/r/stdout" | cut -d: -f1)" -lt "$(grep -nxF -- "$G3_LINE1" "$CASE/r/stdout" | cut -d: -f1)" ]'
check "g3 result line" last_is "$CASE/r" "[result] topic=discarded discarded=2"

# --- g4: g2 + --force → 가드는 넘지 않는다 ---
new_case g4
wt_ctx remaining
put "$(wt_local)/review-report-1.md"
take_snap "$CASE/s"
run_td "$CASE/r" --force
check "g4 --force exit 3" rc_is "$CASE/r" 3
check "g4 worktree kept" exists "$WT"
check "g4 main and worktree unchanged" unchanged "$CASE/s"

# --- g5: worktree dev-context 판정 불가 → 4 ---
G5_CTX_REL="docs/_local/dev-context.json"
for kind in missing symlink broken directory topics-array topics-absent topics-null parent-symlink; do
  new_case "g5-$kind"
  CTX="$WT/$G5_CTX_REL"
  case "$kind" in
    missing) rm -f "$CTX" ;;
    symlink)
      printf '{"current_topic":null,"topics":{},"config":{}}\n' > "$CASE/elsewhere.json"
      rm -f "$CTX"; ln -s "$CASE/elsewhere.json" "$CTX" ;;
    broken) printf '{"topics": {' > "$CTX" ;;
    directory) rm -f "$CTX"; mkdir -p "$CTX" ;;
    topics-array) printf '{"current_topic":null,"topics":[],"config":{}}\n' > "$CTX" ;;
    topics-absent) printf '{"current_topic":null,"config":{}}\n' > "$CTX" ;;
    topics-null) printf '{"current_topic":null,"topics":null,"config":{}}\n' > "$CTX" ;;
    parent-symlink)
      mv "$WT/docs/_local" "$CASE/local-elsewhere"
      ln -s "$CASE/local-elsewhere" "$WT/docs/_local" ;;
  esac
  take_snap "$CASE/s"
  run_td "$CASE/r"
  run_td "$CASE/r2" --discard-unfinished
  check "g5 $kind exit 4" rc_is "$CASE/r" 4
  check "g5 $kind --discard-unfinished exit 4" rc_is "$CASE/r2" 4
  if [ "$kind" = parent-symlink ]; then
    check "g5 $kind stderr names the linked parent" stderr_has "$CASE/r" "parent is a symbolic link"
  else
    check "g5 $kind stderr names the state file" stderr_has "$CASE/r" "dev-context.json"
  fi
  check "g5 $kind main and worktree unchanged" unchanged "$CASE/s"
done

# --- g11: 토픽은 제거됐는데 로컬 파일이 남음 → 제거하되 stderr 에 남은 파일을 알린다 ---
new_case g11
put "$(wt_local)/review-report-9.md"
run_td "$CASE/r"
check "g11 exit 0" rc_is "$CASE/r" 0
check "g11 worktree removed" absent "$WT"
check "g11 stderr notes leftover local files" stderr_has "$CASE/r" "topic already removed but 1 local files remain"
check "g11 stderr lists the file" stderr_has "$CASE/r" "review-report-9.md"
check "g11 result line" last_is "$CASE/r" "[result] topic=removed discarded=0"
check "g11 no [discard] line" no_discard "$CASE/r"

# --- g6: 없앤 옵션은 사용법 오류 ---
new_case g6
take_snap "$CASE/s"
for flag in --keep-worktree --keep-original --discard-unarchived; do
  run_td "$CASE/r$flag" "$flag"
  check "g6 $flag exit 2" rc_is "$CASE/r$flag" 2
  check "g6 $flag stderr shows usage" stderr_has "$CASE/r$flag" "usage: teardown.sh"
done
check "g6 main and worktree unchanged" unchanged "$CASE/s"

# --- g7: 토픽 없음 + 사용 중 → 6 ---
new_case g7
with_lsof_stub match-nonzero
take_snap "$CASE/s"
run_td "$CASE/r"
TD_PATH=""
check "g7 exit 6" rc_is "$CASE/r" 6
check "g7 stderr [in-use] line" stderr_has "$CASE/r" "[in-use] pid=4242 cmd=fakeproc"
check "g7 main and worktree unchanged" unchanged "$CASE/s"

# --- g8: g1 + 재검사에서 사용 중 → 7, [partial] 줄 없음 ---
new_case g8
with_lsof_counter_stub recheck-match
take_snap "$CASE/s"
run_td "$CASE/r"
TD_PATH=""
check "g8 exit 7" rc_is "$CASE/r" 7
check "g8 no [partial] line" no_partial "$CASE/r"
check "g8 no result line" no_result "$CASE/r"
check "g8 worktree kept" exists "$WT"
check "g8 main and worktree unchanged" unchanged "$CASE/s"

# --- g9: 토픽 없음 + 추적 파일 미커밋 수정 ---
new_case g9
printf 'changed\n' >> "$WT/README.md"
run_td "$CASE/r1"
check "g9 without --force: non-zero" rc_not "$CASE/r1" 0
check "g9 without --force: not 3" rc_not "$CASE/r1" 3
check "g9 without --force: not 4" rc_not "$CASE/r1" 4
check "g9 without --force: worktree kept" exists "$WT"
run_td "$CASE/r2" --force
check "g9 with --force: exit 0" rc_is "$CASE/r2" 0
check "g9 with --force: worktree removed" absent "$WT"
check "g9 with --force: result line" last_is "$CASE/r2" "[result] topic=removed discarded=0"

# --- g10: main docs/_local 에 옛 단계 폴더가 생기지 않는다 ---
new_case g10
wt_ctx remaining
put "$(wt_local)/review-report-1.md"
run_td "$CASE/r1"
check "g10 guard refusal: no stage dirs in main" no_stage_dirs
run_td "$CASE/r2" --discard-unfinished
check "g10 discard run exit 0" rc_is "$CASE/r2" 0
check "g10 discard run: no stage dirs in main" no_stage_dirs
new_case g10b
run_td "$CASE/r"
check "g10 removed run exit 0" rc_is "$CASE/r" 0
check "g10 removed run: no stage dirs in main" no_stage_dirs


# ===== 로컬 토픽 폴더 판정 (L) =====

# --- L1: 로컬 토픽 폴더 읽기 불가 → 4 ---
if [ -n "$IS_ROOT" ]; then
  skip "L1 (running as root: permissions are not enforced)"
else
  new_case L1
  wt_ctx remaining
  put "$(wt_local)/review-report-1.md"
  chmod a-r "$(wt_local)"
  take_snap "$CASE/s"
  run_td "$CASE/r1"
  run_td "$CASE/r2" --discard-unfinished
  check "L1 exit 4" rc_is "$CASE/r1" 4
  check "L1 --discard-unfinished exit 4" rc_is "$CASE/r2" 4
  check "L1 main and worktree unchanged" unchanged "$CASE/s"
  chmod u+rwx "$(wt_local)"
fi

# --- L2: docs/_local/topics 탐색 불가 → 4 ---
if [ -n "$IS_ROOT" ]; then
  skip "L2 (running as root: permissions are not enforced)"
else
  new_case L2
  put "$(wt_local)/review-report-1.md"
  chmod a-x "$WT/docs/_local/topics"
  take_snap "$CASE/s"
  run_td "$CASE/r1"
  run_td "$CASE/r2" --discard-unfinished
  check "L2 exit 4" rc_is "$CASE/r1" 4
  check "L2 --discard-unfinished exit 4" rc_is "$CASE/r2" 4
  check "L2 main and worktree unchanged" unchanged "$CASE/s"
  chmod u+rwx "$WT/docs/_local/topics"
fi

# --- L3: 로컬 토픽 경로가 일반 파일 → 4 ---
new_case L3
put "$(wt_local)"
take_snap "$CASE/s"
run_td "$CASE/r"
check "L3 exit 4" rc_is "$CASE/r" 4
check "L3 stderr says not a directory" stderr_has "$CASE/r" "not a directory"
check "L3 main and worktree unchanged" unchanged "$CASE/s"

# --- L4: 토픽 없음 + --discard-unfinished → 버린 것 없음 ---
new_case L4
run_td "$CASE/r" --discard-unfinished
check "L4 exit 0" rc_is "$CASE/r" 0
check "L4 no [discard] line" no_discard "$CASE/r"
check "L4 result line" last_is "$CASE/r" "[result] topic=removed discarded=0"

# --- Z4: 파일 계수가 로케일에 의존하지 않는다 (LC_ALL=C) ---
check "Z4 NUL count uses LC_ALL=C" grep -qF "LC_ALL=C tr -cd" "$TEARDOWN"


# ===== 사용 중 판정 (IU) =====

# start_cwd_proc <dir> — <dir> 에 cwd 를 둔 sleep 을 띄우고 PROC_PID 에 넣는다.
# lsof 가 그 cwd 를 보일 때까지 기다리고 (최대 5초), 끝내 보이지 않으면 비-0.
start_cwd_proc() {
  local dir="$1" key i
  key="$(cd -P -- "$dir" && pwd -P | lsof_escape)"
  ( cd "$dir" && exec sleep 60 ) &
  PROC_PID=$!
  FIXTURE_PIDS="$FIXTURE_PIDS $PROC_PID"
  for i in $(seq 1 50); do
    if LC_ALL=C lsof -a -p "$PROC_PID" -d cwd -Fn 2>/dev/null | grep -qxF "n$key"; then return 0; fi
    sleep 0.1
  done
  return 1
}
# stop_cwd_proc — start_cwd_proc 가 띄운 프로세스를 끝내고 EXIT 정리 목록에서 뺀다.
stop_cwd_proc() {
  kill "$PROC_PID" 2>/dev/null
  wait "$PROC_PID" 2>/dev/null
  FIXTURE_PIDS="${FIXTURE_PIDS/ $PROC_PID/}"
  return 0
}
# need_proc <case> <dir> — start_cwd_proc 가 실패하면 원인을 FAIL 로 드러낸다.
need_proc() {
  start_cwd_proc "$2" || fail "$1 fixture process not visible to lsof"
}

# without_lsof_path — lsof 가 든 PATH 디렉토리를 빼고, 그 디렉토리에서만 찾던 필요 도구는
# 링크 디렉토리로 덧붙인 PATH 를 TD_PATH 에 넣는다. lsof 를 뺄 수 없으면 비-0.
without_lsof_path() {
  local links="$CASE/tools" kept="" d tool src
  mkdir -p "$links"
  local IFS=:
  for d in $PATH; do
    if [ -n "$d" ] && [ -x "$d/lsof" ]; then continue; fi
    kept="${kept:+$kept:}$d"
  done
  unset IFS
  for tool in git node mktemp find tr wc perl readlink dirname basename rm cat printf sort; do
    if ! PATH="$kept" command -v "$tool" >/dev/null 2>&1; then
      src="$(command -v "$tool")" && ln -sf "$src" "$links/$tool"
    fi
  done
  TD_PATH="$kept:$links"
  ! PATH="$TD_PATH" command -v lsof >/dev/null 2>&1
}

# iu_case <name> — 토픽이 제거된 worktree (가드 통과 조건).
iu_case() { new_case "$1"; }

# IU1~IU6·IU11 은 실제 lsof 로 실제 프로세스를 찾는다 — lsof 가 없으면 건너뛴다.
real_lsof_cases() {
# --- IU1: worktree 안 프로세스 → 6 ---
iu_case IU1
need_proc IU1 "$WT"
take_snap "$CASE/s"
run_td "$CASE/r"
check "IU1 exit 6" rc_is "$CASE/r" 6
check "IU1 stderr [in-use] line" stderr_has "$CASE/r" "[in-use] pid=$PROC_PID cmd=sleep"
check "IU1 main and worktree unchanged" unchanged "$CASE/s"
check "IU1 no result line" no_result "$CASE/r"

# --- IU2·IU3: 같은 조건 + --force / --discard-unfinished → 6 ---
run_td "$CASE/r2" --force
check "IU2 --force exit 6" rc_is "$CASE/r2" 6
run_td "$CASE/r3" --discard-unfinished
check "IU3 --discard-unfinished exit 6" rc_is "$CASE/r3" 6
check "IU2/IU3 main and worktree unchanged" unchanged "$CASE/s"
stop_cwd_proc

# --- IU4: 형제 경로 <topic>2 안의 프로세스는 거부하지 않는다 ---
iu_case IU4
SIBLING="$CASE/repo.worktrees/${TOPIC}2"
mkdir -p "$SIBLING"
need_proc IU4 "$SIBLING"
run_td "$CASE/r"
stop_cwd_proc
check "IU4 sibling path exit 0" rc_is "$CASE/r" 0
check "IU4 worktree removed" absent "$WT"

# --- IU6: 토픽 가드가 먼저 ---
new_case IU6
wt_ctx remaining
put "$(wt_local)/a.md"
need_proc IU6 "$WT"
take_snap "$CASE/s"
run_td "$CASE/r"
stop_cwd_proc
check "IU6 topic guard first: exit 3" rc_is "$CASE/r" 3
check "IU6 main and worktree unchanged" unchanged "$CASE/s"

# --- IU11: 경로에 ASCII 밖 문자(한글) — lsof 의 \xNN 표기와 비교한다 ---
iu_case "IU11-한글"
need_proc IU11 "$WT"
take_snap "$CASE/s"
run_td "$CASE/r"
stop_cwd_proc
check "IU11 non-ASCII path in use: exit 6" rc_is "$CASE/r" 6
check "IU11 main and worktree unchanged" unchanged "$CASE/s"
run_td "$CASE/r2"
check "IU11 non-ASCII path not in use: exit 0" rc_is "$CASE/r2" 0
check "IU11 worktree removed" absent "$WT"
}
if command -v lsof >/dev/null 2>&1; then
  real_lsof_cases
else
  skip "IU1-IU6, IU11 (lsof not installed)"
fi

# --- IU7: 대역 match-nonzero → 6 (종료 코드와 무관하게 일치면 사용 중) ---
iu_case IU7
with_lsof_stub match-nonzero
take_snap "$CASE/s"
run_td "$CASE/r"
TD_PATH=""
check "IU7 exit 6" rc_is "$CASE/r" 6
check "IU7 stderr [in-use] line" stderr_has "$CASE/r" "[in-use] pid=4242 cmd=fakeproc"
check "IU7 main and worktree unchanged" unchanged "$CASE/s"

# --- IU8: 대역 nomatch-nonzero → 4 ---
iu_case IU8
with_lsof_stub nomatch-nonzero
take_snap "$CASE/s"
run_td "$CASE/r"
TD_PATH=""
check "IU8 exit 4" rc_is "$CASE/r" 4
check "IU8 main and worktree unchanged" unchanged "$CASE/s"

# --- IU9: 대역 empty-zero → 4 ---
iu_case IU9
with_lsof_stub empty-zero
take_snap "$CASE/s"
run_td "$CASE/r"
TD_PATH=""
check "IU9 exit 4" rc_is "$CASE/r" 4
check "IU9 main and worktree unchanged" unchanged "$CASE/s"

# --- IU10: lsof 없음 → 4 ---
iu_case IU10
if without_lsof_path; then
  take_snap "$CASE/s"
  run_td "$CASE/r"
  TD_PATH=""
  check "IU10 exit 4" rc_is "$CASE/r" 4
  check "IU10 stderr says lsof not found" stderr_has "$CASE/r" "lsof not found"
  check "IU10 main and worktree unchanged" unchanged "$CASE/s"
else
  TD_PATH=""
  skip "IU10 (cannot remove lsof from PATH)"
fi


# ===== 제거 직전 재검사 (RC) =====

# --- RC1: 재검사에서 일치 → 7, 같은 인자 재실행 → 0 ---
new_case RC1
with_lsof_counter_stub recheck-match
run_td "$CASE/r"
TD_PATH=""
check "RC1 first run exit 7" rc_is "$CASE/r" 7
check "RC1 stderr [in-use] line" stderr_has "$CASE/r" "[in-use] pid=5151 cmd=holder"
check "RC1 no [partial] line" no_partial "$CASE/r"
check "RC1 no result line" no_result "$CASE/r"
check "RC1 worktree kept" exists "$WT"
check "RC1 lsof called twice" eval '[ "$(stub_calls)" = 2 ]'
check "RC1 no [undecidable] line" eval '[ "$(grep -c "^\[undecidable\] " "$CASE/r/stderr")" = 0 ]'
with_lsof_stub nomatch-zero
run_td "$CASE/r2"
TD_PATH=""
check "RC1 rerun exit 0" rc_is "$CASE/r2" 0
check "RC1 rerun result line" last_is "$CASE/r2" "[result] topic=removed discarded=0"
check "RC1 rerun worktree removed" absent "$WT"

# --- RC2: 재검사에서 판정 불가 → 7 ---
new_case RC2
with_lsof_counter_stub recheck-empty-nonzero
run_td "$CASE/r"
TD_PATH=""
check "RC2 exit 7" rc_is "$CASE/r" 7
check "RC2 one [undecidable] line" eval '[ "$(grep -c "^\[undecidable\] " "$CASE/r/stderr")" = 1 ]'
check "RC2 [undecidable] reason" stderr_has "$CASE/r" "[undecidable] lsof exited 1 with no output"
check "RC2 no [partial] line" no_partial "$CASE/r"
check "RC2 worktree kept" exists "$WT"
check "RC2 no [in-use] line" eval '[ "$(grep -c "^\[in-use\] " "$CASE/r/stderr")" = 0 ]'

# --- RC5: 토픽 남음 + --discard-unfinished + 재검사 판정 불가 → 7, 바뀐 것 없음 ---
new_case RC5
wt_ctx remaining
put "$(wt_local)/b.md"
with_lsof_counter_stub recheck-empty-nonzero
take_snap "$CASE/s"
run_td "$CASE/r" --discard-unfinished
TD_PATH=""
check "RC5 exit 7" rc_is "$CASE/r" 7
check "RC5 local file kept" exists "$(wt_local)/b.md"
check "RC5 no [discard] line" no_discard "$CASE/r"
check "RC5 no result line" no_result "$CASE/r"
check "RC5 main and worktree unchanged" unchanged "$CASE/s"


# --- TN: 토픽 이름 검증 — 규칙 밖 이름은 사용법 오류(2), 아무것도 바꾸지 않는다 ---
new_case TN
take_snap "$CASE/s"
for bad in "../$TOPIC" "a/b" "-x" "null" 'a$b'; do
  mkdir -p "$CASE/tn"
  PATH="$PATH" "$BASH_BIN" "$TEARDOWN" "$bad" --main "$REPO" >"$CASE/tn/stdout" 2>"$CASE/tn/stderr"
  printf '%s\n' "$?" > "$CASE/tn/rc"
  check "TN '$bad' exit 2" rc_is "$CASE/tn" 2
  check "TN '$bad' stderr reports invalid name" stderr_has "$CASE/tn" "invalid topic name"
done
check "TN main and worktree unchanged" unchanged "$CASE/s"


# --- PF1: 경로 변환용 perl 이 실패하면 사용 중 판정 불가(4), 아무것도 바꾸지 않는다 ---
new_case PF1
mkdir -p "$CASE/pstub"
printf '#!/bin/sh\nexit 1\n' > "$CASE/pstub/perl"; chmod +x "$CASE/pstub/perl"
take_snap "$CASE/s"
TD_PATH="$CASE/pstub:$PATH"
run_td "$CASE/r"
TD_PATH=""
check "PF1 exit 4" rc_is "$CASE/r" 4
check "PF1 stderr names the encoding failure" stderr_has "$CASE/r" "cannot encode worktree path"
check "PF1 main and worktree unchanged" unchanged "$CASE/s"


if [ "$FAILS" -gt 0 ]; then
  printf '%s failure(s)\n' "$FAILS"
  exit 1
fi
printf 'all teardown scenarios passed\n'
