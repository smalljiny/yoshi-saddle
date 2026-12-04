#!/usr/bin/env bash
#
# teardown.test.sh — teardown.sh 아카이브 가드·경로 판정 시나리오 검증
#
# Usage: bash src/.claude/skills/wf-worktree-context/scripts/teardown.test.sh
#        TEARDOWN=<다른 teardown.sh 경로> bash .../teardown.test.sh   (수정 전 사본 검증용)
#
# 모든 픽스처 저장소는 mktemp -d 아래에 만들고 끝날 때 지운다.
# 픽스처: main 저장소(docs/_local/ 무시) + git worktree <repo>.worktrees/<topic> (feature/<topic>).
# "불변"은 main docs/ 와 worktree 디렉토리 전체의 경로·종류·내용 해시 스냅샷 비교다.
#   (A)  done 디렉토리 없음                                  → exit 3, worktree 유지, main 불변
#   (B)  done 디렉토리는 있으나 비어 있음                      → exit 3, main 원본 불변
#   (C)  done 파일 + worktree active/<topic> 파일              → exit 3, 파일 경로 stderr, 불변
#   (D)  done 파일, 잔여 없음                                 → exit 0, main 에 done 복사, 원본 폐기, worktree 제거
#   (E)  아카이브 없음 + --discard-unarchived                 → exit 0, worktree 제거, main 원본 불변,
#                                                              sync-back·원본 폐기 줄 없음
#   (F)  아카이브 없음 + --force                              → exit 3, worktree 유지
#   (G)  아카이브 없음 + --keep-worktree                      → exit 0, worktree 유지
#   (H)  done 파일 + 추적 파일 미커밋 수정                     → --force 없음: 비-0(3·4 아님), worktree 유지
#                                                              --force 있음: exit 0, worktree 제거
#   (I)  worktree active/<topic> 읽기 불가                     → exit 4 (플래그 없음·--discard-unarchived), 불변
#   (J)  빈 done + main 원본 + --keep-worktree                 → exit 0, worktree 유지, main done 미생성, 원본 불변
#   (L)  D·E·J·M·U 우회·W 의 stdout 마지막 줄                → [result] synced=… originals=… discarded=… 정확히 일치
#   (M)  done 1개 + active 1개 + main 원본 + --discard-unarchived → exit 0, done 복사, worktree 제거, 버린 파일 %q 한 줄
#   (P)  done 파일 + main 원본 없음 (--keep-original 없음·있음)  → exit 0, originals=absent
#   (S)  done 파일 + main 원본 + --keep-original (--keep-worktree 없음·있음) → originals=kept, done = 아카이브, 원본 내용 불변
#   (K)  worktree done/<topic> 이 일반 파일                    → exit 4, `not a directory` (플래그 없음·--discard-unarchived)
#   (N)  done 파일 + active 에 이름에 개행이 든 파일            → exit 3, %q 한 줄, 파일 수 1
#   (O)  done 파일 + active 파일 + docs/_local/active 탐색 불가 → exit 4 (플래그 없음·--discard-unarchived), 불변
#   (Q)  done 파일 + main backlog/<topic> 이 일반 파일         → exit 4 (--keep-original 없음·있음), main done 미생성
#   (R)  Q + worktree active 파일                             → exit 4 (가드 거부보다 우선), 불변
#   (T)  main docs/_local/done 이 worktree 안을 가리키는 링크  → exit 4, worktree 유지, 불변
#   (U)  done + backlog b.md + active a.md                    → exit 3, 두 경로 stderr 에 각 1번, 불변
#        U + --discard-unarchived                             → exit 0, 두 경로 stdout 에 각 1번, done 경로 없음
#   (V)  done 없음 + backlog + active                         → exit 3, 조건 (a)·(b) 모두 보고, 두 경로 각 1번
#   (W)  done + active 파일 + main 원본 + --keep-worktree      → exit 0, main done = 아카이브, 원본 폐기,
#                                                              worktree·active 파일 보존
#   (X)  main 이 worktree 안 디렉토리로 가는 링크               → exit 4, `destination inside worktree`, 불변
#   (X2) X 에서 main 아래 docs 없음                            → exit 4, 같은 사유, docs 미생성
#   (Y1) phys_dir 가 worktree 경로에서만 실패                  → exit 4, `cannot resolve physical path`, 불변
#   (Y2) phys_dir 가 main 비교 대상에서만 실패                 → exit 4, 같은 사유, 불변
#   (IU1) worktree 안에 cwd 를 둔 sleep 프로세스              → exit 6, [in-use] 줄, 불변
#   (IU2·IU3) IU1 + --force / --discard-unarchived            → exit 6 (어떤 플래그도 넘지 않는다)
#   (IU4) 형제 경로 <topic>2 안의 프로세스                     → 거부 안 함 (exit 0)
#   (IU5) --keep-worktree + 프로세스                          → exit 0, sync-back 완료
#   (IU6) 아카이브 가드 조건 + 프로세스                        → exit 3 (가드가 먼저)
#   (IU7) lsof 대역: 일치 줄 + exit 1                         → exit 6, [in-use] 줄, 불변
#   (IU8) lsof 대역: 일치 없는 줄 + exit 1                    → exit 4, 불변
#   (IU9) lsof 대역: 출력 없음 + exit 0                       → exit 4, 불변
#   (IU10) PATH 에 lsof 없음                                  → exit 4, 불변 (lsof 를 뺄 수 없으면 SKIP)
#   (IU11) 한글이 든 worktree 경로: 프로세스 있음 → 6, 없음 → 0 (lsof 의 \xNN 표기와 비교)
#   (RC1) 재검사에서 일치 (상태 대역: 1번째 통과, 2번째 일치) → exit 7, [in-use] 줄,
#         마지막 줄 [partial] synced=yes originals=purged, main done 있음·원본 없음·worktree 남음.
#         일치 없는 대역으로 같은 인자 재실행 → exit 0, [result] synced=yes originals=absent discarded=0, 제거
#   (RC2) 재검사에서 출력 없이 exit 1                         → exit 7, [undecidable] 한 줄, [partial] 줄, worktree 남음
#   (RC3) --keep-worktree 는 재검사하지 않는다                → 대역 호출 0회, exit 0
#   (RC4) --keep-original + 재검사 일치                       → exit 7, [partial] synced=yes originals=kept
#   (RC5) done 없음 + --discard-unarchived + 재검사 판정 불가 → exit 7, [partial] synced=no originals=untouched
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail

# 상위 환경의 상태 파일 지정이 픽스처 판정을 바꾸지 않게 지운다.
unset DEV_CONTEXT_PATH

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEARDOWN="${TEARDOWN:-$SCRIPT_DIR/teardown.sh}"
TOPIC="demo-topic"

WORK="$(mktemp -d)"
# 사용 중 판정 픽스처 프로세스 PID (공백 구분). 케이스 끝과 EXIT 에서 종료한다.
FIXTURE_PIDS=""
# I·O 시나리오가 제거한 권한을 되돌려야 지울 수 있다.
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

git_q() { git -c init.defaultBranch=main "$@" >/dev/null 2>&1; }

# new_case <name> — 픽스처 저장소 + worktree. REPO·WT·CASE 를 정한다.
new_case() {
  CASE="$WORK/$1"
  REPO="$CASE/repo"
  WT="$CASE/repo.worktrees/$TOPIC"
  mkdir -p "$REPO"
  git_q -C "$REPO" init -q -b main
  git -C "$REPO" config user.name "teardown-test"
  git -C "$REPO" config user.email "teardown-test@example.invalid"
  # docs/_local 무시를 커밋해야 git worktree remove 가 그 안 파일로 거부하지 않는다.
  printf 'docs/_local/\n' > "$REPO/.gitignore"
  printf '# fixture\n' > "$REPO/README.md"
  git -C "$REPO" add .gitignore README.md
  git_q -C "$REPO" commit -q -m init
  git_q -C "$REPO" worktree add -q "$WT" -b "feature/$TOPIC"
}

# put <file> [content] — 상위 디렉토리를 만들고 일반 파일을 쓴다.
put() {
  mkdir -p "$(dirname "$1")"
  printf '%s\n' "${2:-content of $(basename "$1")}" > "$1"
}

wt_stage() { printf '%s/docs/_local/%s/%s' "$WT" "$1" "$TOPIC"; }
main_stage() { printf '%s/docs/_local/%s/%s' "$REPO" "$1" "$TOPIC"; }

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
stdout_count() { [ "$(grep -cF -- "$2" "$1/stdout")" = "$3" ]; }
stderr_count() { [ "$(grep -cF -- "$2" "$1/stderr")" = "$3" ]; }
exists() { [ -e "$1" ]; }
absent() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
same_tree() { diff -r "$1" "$2" >/dev/null 2>&1; }
# last_is <outdir> <line> — stdout 마지막 줄이 정확히 <line>.
last_is() {
  [ "$(tail -n 1 "$1/stdout")" = "$2" ] && [ "$(grep -c '^\[result\] ' "$1/stdout")" = 1 ]
}
# branch_before_result <outdir> — Branch 안내 줄이 마지막 줄([result])보다 앞.
branch_before_result() {
  local b total
  b="$(grep -n "^Branch feature/$TOPIC remains" "$1/stdout" | head -n 1 | cut -d: -f1)"
  total="$(wc -l < "$1/stdout" | tr -d ' ')"
  [ -n "$b" ] && [ "$b" -lt "$total" ]
}

IS_ROOT=""
[ "$(id -u)" = "0" ] && IS_ROOT=1

# --- A: done 디렉토리 없음 ---
new_case A
put "$(main_stage backlog)/spec.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "A exit 3" rc_is "$CASE/r" 3
check "A worktree kept" exists "$WT"
check "A main and worktree unchanged" unchanged "$CASE/s"
check "A stderr reports (a)" stderr_has "$CASE/r" "(a)"

# --- B: done 디렉토리는 있으나 비어 있음 ---
new_case B
mkdir -p "$(wt_stage done)/empty-subdir"
put "$(main_stage backlog)/spec.md"
put "$(main_stage active)/plan.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "B exit 3" rc_is "$CASE/r" 3
check "B main originals unchanged" unchanged "$CASE/s"

# --- C: done 파일 + worktree active 파일 ---
new_case C
put "$(wt_stage done)/spec.md"
put "$(wt_stage active)/plan.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "C exit 3" rc_is "$CASE/r" 3
check "C stderr lists active file" stderr_has "$CASE/r" "$(wt_stage active)/plan.md"
check "C main and worktree unchanged" unchanged "$CASE/s"

# --- D: done 파일, 잔여 없음 ---
new_case D
put "$(wt_stage done)/spec.md"
put "$(main_stage backlog)/spec.md"
cp -R "$(wt_stage done)" "$CASE/archive"
run_td "$CASE/r"
check "D exit 0" rc_is "$CASE/r" 0
check "D main done copied" same_tree "$(main_stage done)" "$CASE/archive"
check "D main original purged" absent "$(main_stage backlog)"
check "D worktree removed" absent "$WT"
check "L D result line" last_is "$CASE/r" "[result] synced=yes originals=purged discarded=0"
check "D branch notice before result line" branch_before_result "$CASE/r"

# --- E: 아카이브 없음 + --discard-unarchived ---
new_case E
put "$(wt_stage backlog)/b.md"
put "$(wt_stage active)/a.md"
put "$(main_stage backlog)/spec.md"
take_snap "$CASE/s"
run_td "$CASE/r" --discard-unarchived
check "E exit 0" rc_is "$CASE/r" 0
check "E worktree removed" absent "$WT"
check "E main originals unchanged" eval '[ "$(snap "$REPO/docs")" = "$(cat "$CASE/s/main.snap")" ]'
check "E no sync-back line" eval '[ "$(grep -c "synced back" "$CASE/r/stdout")" = 0 ]'
check "E no purge line" eval '[ "$(grep -c "purged stale original" "$CASE/r/stdout")" = 0 ]'
check "L E result line" last_is "$CASE/r" "[result] synced=no originals=untouched discarded=2"

# --- F: 아카이브 없음 + --force ---
new_case F
put "$(wt_stage active)/a.md"
take_snap "$CASE/s"
run_td "$CASE/r" --force
check "F exit 3 (--force does not bypass the guard)" rc_is "$CASE/r" 3
check "F worktree kept" exists "$WT"
check "F main and worktree unchanged" unchanged "$CASE/s"

# --- G: 아카이브 없음 + --keep-worktree ---
new_case G
put "$(wt_stage active)/a.md"
run_td "$CASE/r" --keep-worktree
check "G exit 0" rc_is "$CASE/r" 0
check "G worktree kept" exists "$(wt_stage active)/a.md"
run_td "$CASE/r2" --discard-unarchived --keep-worktree
check "G --discard-unarchived --keep-worktree result line" last_is "$CASE/r2" "[result] synced=no originals=untouched discarded=0"

# --- H: done 파일 + 추적 파일 미커밋 수정 ---
new_case H
put "$(wt_stage done)/spec.md"
cp -R "$(wt_stage done)" "$CASE/archive"
printf 'changed\n' >> "$WT/README.md"
run_td "$CASE/r1"
check "H without --force: non-zero" rc_not "$CASE/r1" 0
check "H without --force: not 3" rc_not "$CASE/r1" 3
check "H without --force: not 4" rc_not "$CASE/r1" 4
check "H without --force: worktree kept" exists "$WT"
# spec §3 단계 4: git 제거 실패 전의 sync-back 은 되돌리지 않는다.
check "H without --force: sync-back already done" exists "$(main_stage done)/spec.md"
run_td "$CASE/r2" --force
check "H with --force: exit 0" rc_is "$CASE/r2" 0
check "H with --force: worktree removed" absent "$WT"
check "H with --force: result line" last_is "$CASE/r2" "[result] synced=yes originals=absent discarded=0"
check "H rerun does not nest the archive" absent "$(main_stage done)/$TOPIC"
check "H rerun keeps the archive at the top level" same_tree "$(main_stage done)" "$CASE/archive"

# --- I: worktree active/<topic> 읽기 불가 ---
if [ -n "$IS_ROOT" ]; then
  skip "I (running as root: permissions are not enforced)"
else
  new_case I
  put "$(wt_stage done)/spec.md"
  put "$(wt_stage active)/plan.md"
  put "$(main_stage backlog)/spec.md"
  chmod a-r "$(wt_stage active)"
  take_snap "$CASE/s"
  run_td "$CASE/r1"
  run_td "$CASE/r2" --discard-unarchived
  check "I exit 4" rc_is "$CASE/r1" 4
  check "I --discard-unarchived exit 4" rc_is "$CASE/r2" 4
  check "I main and worktree unchanged" unchanged "$CASE/s"
  chmod u+rwx "$(wt_stage active)"
fi

# --- J: 빈 done + main 원본 + --keep-worktree ---
new_case J
mkdir -p "$(wt_stage done)"
put "$(main_stage backlog)/spec.md"
put "$(main_stage active)/plan.md"
take_snap "$CASE/s"
run_td "$CASE/r" --keep-worktree
check "J exit 0" rc_is "$CASE/r" 0
check "J worktree kept" exists "$WT"
check "J main done not created" absent "$(main_stage done)"
check "J main originals unchanged" eval '[ "$(snap "$REPO/docs")" = "$(cat "$CASE/s/main.snap")" ]'
check "L J result line" last_is "$CASE/r" "[result] synced=no originals=untouched discarded=0"

# --- M: done 1개 + active 1개 + main 원본 + --discard-unarchived ---
new_case M
put "$(wt_stage done)/d.md"
put "$(wt_stage active)/a.md"
put "$(main_stage backlog)/spec.md"
cp -R "$(wt_stage done)" "$CASE/archive"
run_td "$CASE/r" --discard-unarchived
check "M exit 0" rc_is "$CASE/r" 0
check "M main done copied" same_tree "$(main_stage done)" "$CASE/archive"
check "M worktree removed" absent "$WT"
check "M discarded file listed as one %q line" eval '[ "$(grep -cxF -- "$(printf "  %q" "$(wt_stage active)/a.md")" "$CASE/r/stdout")" = 1 ]'
check "M done file not listed" stdout_count "$CASE/r" "$(wt_stage done)/d.md" 0
check "L M result line" last_is "$CASE/r" "[result] synced=yes originals=purged discarded=1"
check "M branch notice before result line" branch_before_result "$CASE/r"

# --- P: main 원본 backlog·active 모두 없음 ---
for P_FLAG in none keep-original; do
  new_case "P-$P_FLAG"
  put "$(wt_stage done)/spec.md"
  if [ "$P_FLAG" = none ]; then run_td "$CASE/r"; else run_td "$CASE/r" --keep-original; fi
  check "P ($P_FLAG) exit 0" rc_is "$CASE/r" 0
  check "P ($P_FLAG) result line" last_is "$CASE/r" "[result] synced=yes originals=absent discarded=0"
done

# --- S: main 원본 + --keep-original (--keep-worktree 없음·있음) ---
for S_FLAG in remove keep-worktree; do
  new_case "S-$S_FLAG"
  put "$(wt_stage done)/spec.md"
  put "$(main_stage backlog)/spec.md" "original handoff"
  cp -R "$(wt_stage done)" "$CASE/archive"
  ORIG_SNAP="$(snap "$(main_stage backlog)")"
  if [ "$S_FLAG" = remove ]; then run_td "$CASE/r" --keep-original
  else run_td "$CASE/r" --keep-original --keep-worktree; fi
  check "S ($S_FLAG) exit 0" rc_is "$CASE/r" 0
  check "S ($S_FLAG) result line" last_is "$CASE/r" "[result] synced=yes originals=kept discarded=0"
  check "S ($S_FLAG) main done matches archive" same_tree "$(main_stage done)" "$CASE/archive"
  check "S ($S_FLAG) main original content unchanged" eval '[ "$(snap "$(main_stage backlog)")" = "$ORIG_SNAP" ]'
  if [ "$S_FLAG" = keep-worktree ]; then check "S ($S_FLAG) worktree kept" exists "$WT"
  else check "S ($S_FLAG) worktree removed" absent "$WT"; fi
done

# --- K: worktree done/<topic> 이 일반 파일 ---
new_case K
mkdir -p "$WT/docs/_local/done"
printf 'not a dir\n' > "$(wt_stage done)"
take_snap "$CASE/s"
run_td "$CASE/r1"
run_td "$CASE/r2" --discard-unarchived
check "K exit 4" rc_is "$CASE/r1" 4
check "K stderr not a directory" stderr_has "$CASE/r1" "not a directory"
check "K --discard-unarchived exit 4" rc_is "$CASE/r2" 4
check "K main and worktree unchanged" unchanged "$CASE/s"

# --- N: 이름에 개행이 든 파일 ---
new_case N
put "$(wt_stage done)/spec.md"
NL_FILE="$(wt_stage active)/bad
name.md"
put "$NL_FILE"
take_snap "$CASE/s"
run_td "$CASE/r"
N_LINE="$(printf '  %q' "$NL_FILE")"
check "N exit 3" rc_is "$CASE/r" 3
check "N file listed as one %q line" eval '[ "$(grep -cxF -- "$N_LINE" "$CASE/r/stderr")" = 1 ]'
check "N reports 1 file" stderr_has "$CASE/r" "1 regular file(s)"
check "N main and worktree unchanged" unchanged "$CASE/s"

# --- O: docs/_local/active 탐색 불가 ---
if [ -n "$IS_ROOT" ]; then
  skip "O (running as root: permissions are not enforced)"
else
  new_case O
  put "$(wt_stage done)/spec.md"
  put "$(wt_stage active)/plan.md"
  chmod a-x "$WT/docs/_local/active"
  take_snap "$CASE/s"
  run_td "$CASE/r1"
  run_td "$CASE/r2" --discard-unarchived
  check "O exit 4" rc_is "$CASE/r1" 4
  check "O --discard-unarchived exit 4" rc_is "$CASE/r2" 4
  check "O main and worktree unchanged" unchanged "$CASE/s"
  chmod u+rwx "$WT/docs/_local/active"
fi

# --- Q: main backlog/<topic> 이 일반 파일 ---
new_case Q
put "$(wt_stage done)/spec.md"
mkdir -p "$REPO/docs/_local/backlog"
printf 'file\n' > "$(main_stage backlog)"
take_snap "$CASE/s"
run_td "$CASE/r1"
run_td "$CASE/r2" --keep-original
check "Q exit 4" rc_is "$CASE/r1" 4
check "Q --keep-original exit 4" rc_is "$CASE/r2" 4
check "Q main done not created" absent "$(main_stage done)"
check "Q main and worktree unchanged" unchanged "$CASE/s"

# --- R: Q + worktree active 파일 (판정 불가가 가드 거부보다 우선) ---
new_case R
put "$(wt_stage done)/spec.md"
put "$(wt_stage active)/plan.md"
mkdir -p "$REPO/docs/_local/backlog"
printf 'file\n' > "$(main_stage backlog)"
take_snap "$CASE/s"
run_td "$CASE/r"
check "R exit 4" rc_is "$CASE/r" 4
check "R main and worktree unchanged" unchanged "$CASE/s"

# --- T: main docs/_local/done 이 worktree 안 디렉토리로 가는 링크 ---
new_case T
put "$(wt_stage done)/spec.md"
mkdir -p "$WT/linked-done" "$REPO/docs/_local"
ln -s "$WT/linked-done" "$REPO/docs/_local/done"
put "$(main_stage backlog)/spec.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "T exit 4" rc_is "$CASE/r" 4
check "T worktree kept" exists "$WT"
check "T main and worktree unchanged" unchanged "$CASE/s"

# --- U: done + backlog + active (가드 거부 목록) ---
new_case U
put "$(wt_stage done)/d.md"
put "$(wt_stage backlog)/b.md"
put "$(wt_stage active)/a.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "U exit 3" rc_is "$CASE/r" 3
check "U backlog file listed once" stderr_count "$CASE/r" "$(wt_stage backlog)/b.md" 1
check "U active file listed once" stderr_count "$CASE/r" "$(wt_stage active)/a.md" 1
check "U main and worktree unchanged" unchanged "$CASE/s"

# --- U 우회: --discard-unarchived ---
run_td "$CASE/rb" --discard-unarchived
check "U bypass exit 0" rc_is "$CASE/rb" 0
check "U bypass backlog file listed once" stdout_count "$CASE/rb" "$(wt_stage backlog)/b.md" 1
check "U bypass active file listed once" stdout_count "$CASE/rb" "$(wt_stage active)/a.md" 1
check "U bypass done file not listed" stdout_count "$CASE/rb" "$(wt_stage done)/d.md" 0
check "U bypass worktree removed" absent "$WT"
check "L U bypass result line" last_is "$CASE/rb" "[result] synced=yes originals=absent discarded=2"

# --- V: done 없음 + backlog + active (두 조건 동시) ---
new_case V
put "$(wt_stage backlog)/b.md"
put "$(wt_stage active)/a.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "V exit 3" rc_is "$CASE/r" 3
check "V reports (a)" stderr_has "$CASE/r" "(a) no done archive"
check "V reports (b)" stderr_has "$CASE/r" "(b) unarchived artifacts remain"
check "V backlog file listed once" stderr_count "$CASE/r" "$(wt_stage backlog)/b.md" 1
check "V active file listed once" stderr_count "$CASE/r" "$(wt_stage active)/a.md" 1
check "V main and worktree unchanged" unchanged "$CASE/s"

# --- W: --keep-worktree 단독 ---
new_case W
put "$(wt_stage done)/spec.md"
put "$(wt_stage active)/plan.md"
put "$(main_stage backlog)/spec.md"
run_td "$CASE/r" --keep-worktree
check "W exit 0" rc_is "$CASE/r" 0
check "W main done matches archive" same_tree "$(main_stage done)" "$(wt_stage done)"
check "W main original purged" absent "$(main_stage backlog)"
check "W worktree kept" exists "$WT"
check "W worktree active file kept" exists "$(wt_stage active)/plan.md"
check "L W result line" last_is "$CASE/r" "[result] synced=yes originals=purged discarded=0"

# --- X: main 이 worktree 안 디렉토리로 가는 링크 (물리 경로 비교) ---
new_case X
INNER="$WT/inner"
put "$INNER/docs/_local/backlog/$TOPIC/spec.md"
put "$(wt_stage done)/spec.md"
LDIR="$CASE/l"
mkdir -p "$LDIR/main.worktrees"
ln -s "$INNER" "$LDIR/main"
ln -s "$WT" "$LDIR/main.worktrees/$TOPIC"
take_snap "$CASE/s" "$LDIR/main/docs" "$WT"
mkdir -p "$CASE/r"
bash "$TEARDOWN" "$TOPIC" --main "$LDIR/main" >"$CASE/r/stdout" 2>"$CASE/r/stderr"; printf '%s\n' "$?" > "$CASE/r/rc"
check "X exit 4" rc_is "$CASE/r" 4
check "X stderr destination inside worktree" stderr_has "$CASE/r" "destination inside worktree"
check "X stderr names the path" stderr_has "$CASE/r" "$LDIR/main/docs/_local"
check "X main and worktree unchanged" unchanged "$CASE/s" "$LDIR/main/docs" "$WT"

# --- X2: X 에서 main 아래 docs 없음 (가장 깊은 기존 상위로 비교) ---
new_case X2
INNER="$WT/inner"
mkdir -p "$INNER"
put "$(wt_stage done)/spec.md"
LDIR="$CASE/l"
mkdir -p "$LDIR/main.worktrees"
ln -s "$INNER" "$LDIR/main"
ln -s "$WT" "$LDIR/main.worktrees/$TOPIC"
take_snap "$CASE/s" "$LDIR/main/docs" "$WT"
mkdir -p "$CASE/r"
bash "$TEARDOWN" "$TOPIC" --main "$LDIR/main" >"$CASE/r/stdout" 2>"$CASE/r/stderr"; printf '%s\n' "$?" > "$CASE/r/rc"
check "X2 exit 4" rc_is "$CASE/r" 4
check "X2 stderr destination inside worktree" stderr_has "$CASE/r" "destination inside worktree"
check "X2 stderr names the path" stderr_has "$CASE/r" "$LDIR/main"
check "X2 inner docs not created" absent "$INNER/docs"
check "X2 main and worktree unchanged" unchanged "$CASE/s" "$LDIR/main/docs" "$WT"

# --- Y1·Y2: 물리 경로 해석 실패 (source 후 phys_dir 재정의) ---
# run_sourced <outdir> <mode> — mode=wt 이면 worktree 경로에서만, main 이면 그 밖의 경로에서만 실패.
run_sourced() {
  local out="$1" mode="$2"
  mkdir -p "$out"
  (
    Y_WT="$WT"
    # shellcheck disable=SC1090
    source "$TEARDOWN"
    phys_dir() {
      if [ "$mode" = "wt" ] && [ "$1" = "$Y_WT" ]; then return 1; fi
      if [ "$mode" = "main" ] && [ "$1" != "$Y_WT" ]; then return 1; fi
      (cd -P -- "$1" && pwd -P)
    }
    main "$TOPIC" --main "$REPO"
  ) >"$out/stdout" 2>"$out/stderr"
  printf '%s\n' "$?" > "$out/rc"
}
for Y in Y1 Y2; do
  new_case "$Y"
  put "$(wt_stage done)/spec.md"
  put "$(main_stage backlog)/spec.md"
  take_snap "$CASE/s"
  if [ "$Y" = Y1 ]; then run_sourced "$CASE/r" wt; FAILED_PATH="$WT"
  else run_sourced "$CASE/r" main; FAILED_PATH="$REPO/docs/_local"; fi
  check "$Y exit 4" rc_is "$CASE/r" 4
  check "$Y stderr cannot resolve physical path" stderr_has "$CASE/r" "cannot resolve physical path"
  check "$Y stderr names the failed path" stderr_has "$CASE/r" "$FAILED_PATH"
  check "$Y main done not created" absent "$(main_stage done)"
  check "$Y main and worktree unchanged" unchanged "$CASE/s"
done

# --- Z1: main 에 같은 이름·다른 내용의 아카이브 파일 (충돌) ---
new_case Z1
put "$(wt_stage done)/spec.md" "new archive"
put "$(main_stage done)/spec.md" "old archive"
put "$(main_stage backlog)/spec.md"
take_snap "$CASE/s"
run_td "$CASE/r" --force --discard-unarchived
check "Z1 exit 5" rc_is "$CASE/r" 5
check "Z1 stderr names the conflicting main file" stderr_has "$CASE/r" "$(main_stage done)/spec.md"
check "Z1 stderr says content differs" stderr_has "$CASE/r" "differs from the main archive"
check "Z1 main and worktree unchanged" unchanged "$CASE/s"
check "Z1 no result line" eval '[ "$(grep -c "^\[result\] " "$CASE/r/stdout")" = 0 ]'

# --- Z1b: main 아카이브에 같은 내용 파일 + main 에만 있는 파일 (충돌 아님) ---
new_case Z1b
put "$(wt_stage done)/spec.md" "same"
put "$(main_stage done)/spec.md" "same"
put "$(main_stage done)/extra.md" "main only"
run_td "$CASE/r"
check "Z1b exit 0" rc_is "$CASE/r" 0
check "Z1b main-only file kept" exists "$(main_stage done)/extra.md"
check "Z1b worktree removed" absent "$WT"
check "Z1b result line" last_is "$CASE/r" "[result] synced=yes originals=absent discarded=0"

# --- Z1c: main 목적지가 디렉토리인데 worktree 에서는 파일 (충돌) ---
new_case Z1c
put "$(wt_stage done)/spec.md"
mkdir -p "$(main_stage done)/spec.md"
take_snap "$CASE/s"
run_td "$CASE/r"
check "Z1c exit 5" rc_is "$CASE/r" 5
check "Z1c stderr says not a regular file" stderr_has "$CASE/r" "not a regular file"
check "Z1c main and worktree unchanged" unchanged "$CASE/s"

# --- Z2: done/<topic> + done/<topic>-<yyyyMMddHHmmss> (두 아카이브 모두 sync-back) ---
TS_ARCHIVE="$TOPIC-20261202120000"
new_case Z2
put "$(wt_stage done)/a.md"
put "$WT/docs/_local/done/$TS_ARCHIVE/b.md"
cp -R "$WT/docs/_local/done/$TS_ARCHIVE" "$CASE/ts-archive"
run_td "$CASE/r"
check "Z2 exit 0" rc_is "$CASE/r" 0
check "Z2 base archive copied" exists "$(main_stage done)/a.md"
check "Z2 timestamped archive copied" same_tree "$REPO/docs/_local/done/$TS_ARCHIVE" "$CASE/ts-archive"
check "Z2 timestamped archive not nested in base" absent "$(main_stage done)/$TS_ARCHIVE"
check "Z2 stdout names the timestamped archive" stdout_has "$CASE/r" "docs/_local/done/$TS_ARCHIVE"
check "Z2 worktree removed" absent "$WT"
check "Z2 result line" last_is "$CASE/r" "[result] synced=yes originals=absent discarded=0"

# --- Z2b: 타임스탬프 아카이브만 있음 (가드 통과) ---
new_case Z2b
put "$WT/docs/_local/done/$TS_ARCHIVE/b.md"
run_td "$CASE/r"
check "Z2b exit 0" rc_is "$CASE/r" 0
check "Z2b timestamped archive copied" exists "$REPO/docs/_local/done/$TS_ARCHIVE/b.md"

# --- Z2c: 타임스탬프 아카이브 충돌 ---
new_case Z2c
put "$(wt_stage done)/a.md"
put "$WT/docs/_local/done/$TS_ARCHIVE/b.md" "new"
put "$REPO/docs/_local/done/$TS_ARCHIVE/b.md" "old"
take_snap "$CASE/s"
run_td "$CASE/r"
check "Z2c exit 5" rc_is "$CASE/r" 5
check "Z2c main and worktree unchanged" unchanged "$CASE/s"

# --- Z2d: 타임스탬프 이름의 일반 파일 (판정 불가) ---
new_case Z2d
put "$(wt_stage done)/a.md"
put "$WT/docs/_local/done/$TS_ARCHIVE"
take_snap "$CASE/s"
run_td "$CASE/r"
check "Z2d exit 4" rc_is "$CASE/r" 4
check "Z2d main and worktree unchanged" unchanged "$CASE/s"

# --- Z3: --discard-unarchived 단독 + 미커밋 수정 (git 제거 실패 시 [discard] 목록 없음) ---
new_case Z3
put "$(wt_stage done)/d.md"
put "$(wt_stage active)/a.md"
printf 'changed\n' >> "$WT/README.md"
run_td "$CASE/r" --discard-unarchived
check "Z3 exit 1" rc_is "$CASE/r" 1
check "Z3 worktree kept" exists "$(wt_stage active)/a.md"
check "Z3 no [discard] list on failure" stdout_count "$CASE/r" "[discard]" 0

# --- Z5: worktree 아카이브의 심볼릭 링크 vs main 일반 파일 (충돌) ---
new_case Z5
put "$(wt_stage done)/real.md"
ln -s real.md "$(wt_stage done)/x.md"
put "$(main_stage done)/x.md" "main file"
take_snap "$CASE/s"
run_td "$CASE/r"
check "Z5 exit 5" rc_is "$CASE/r" 5
check "Z5 main and worktree unchanged" unchanged "$CASE/s"

# --- Z6: worktree 아카이브의 빈 디렉토리 vs main 일반 파일 (충돌) ---
new_case Z6
put "$(wt_stage done)/a.md"
mkdir -p "$(wt_stage done)/e"
put "$(main_stage done)/e" "main file"
take_snap "$CASE/s"
run_td "$CASE/r"
check "Z6 exit 5" rc_is "$CASE/r" 5
check "Z6 stderr says not a directory" stderr_has "$CASE/r" "exists and is not a directory"
check "Z6 main and worktree unchanged" unchanged "$CASE/s"

# --- Z7: main 아카이브 하위 디렉토리 탐색 불가 (충돌) ---
if [ -n "$IS_ROOT" ]; then
  skip "Z7 (root ignores permissions)"
else
  new_case Z7
  put "$(wt_stage done)/sub/a.md"
  put "$(main_stage done)/sub/a.md" "old"
  chmod 000 "$(main_stage done)/sub"
  run_td "$CASE/r"
  chmod 755 "$(main_stage done)/sub"
  check "Z7 exit 5" rc_is "$CASE/r" 5
  check "Z7 stderr says not searchable" stderr_has "$CASE/r" "not searchable"
  check "Z7 worktree kept" exists "$(wt_stage done)/sub/a.md"
fi

# --- Z8: 상위가 일반 파일이면 충돌 줄이 한 번만 ---
new_case Z8
put "$(wt_stage done)/sub/a.md"
put "$(wt_stage done)/sub/b.md"
put "$(main_stage done)/sub" "main file"
run_td "$CASE/r"
check "Z8 exit 5" rc_is "$CASE/r" 5
check "Z8 one conflict line for the parent" stderr_count "$CASE/r" "$(main_stage done)/sub" 1

# --- Z9: main 파일을 읽을 수 없으면 사유가 읽기 실패 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z9 (root ignores permissions)"
else
  new_case Z9
  put "$(wt_stage done)/a.md"
  put "$(main_stage done)/a.md"
  chmod 000 "$(main_stage done)/a.md"
  run_td "$CASE/r"
  chmod 644 "$(main_stage done)/a.md"
  check "Z9 exit 5" rc_is "$CASE/r" 5
  check "Z9 stderr says cannot compare" stderr_has "$CASE/r" "cannot compare"
fi

# --- Z10: worktree done/ 를 열거할 수 없음 (탐색만 가능) → 판정 불가 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z10 (root ignores permissions)"
else
  new_case Z10
  put "$(wt_stage done)/a.md"
  put "$WT/docs/_local/done/$TS_ARCHIVE/b.md"
  put "$(main_stage active)/spec.md"
  chmod 311 "$WT/docs/_local/done"
  take_snap "$CASE/s"
  run_td "$CASE/r"
  check "Z10 exit 4" rc_is "$CASE/r" 4
  check "Z10 stderr says cannot list" stderr_has "$CASE/r" "cannot list"
  check "Z10 main and worktree unchanged" unchanged "$CASE/s"
  check "Z10 main original kept" exists "$(main_stage active)/spec.md"
  chmod 755 "$WT/docs/_local/done"
fi

# --- Z11: 링크가 든 아카이브 재실행 (같은 링크는 충돌 아님) ---
new_case Z11
put "$(wt_stage done)/real.md"
ln -s real.md "$(wt_stage done)/x.md"
run_td "$CASE/r1" --keep-worktree
run_td "$CASE/r2" --keep-worktree
check "Z11 first run exit 0" rc_is "$CASE/r1" 0
check "Z11 rerun exit 0" rc_is "$CASE/r2" 0
check "Z11 main link copied as a link" eval '[ -L "$(main_stage done)/x.md" ] && [ "$(readlink "$(main_stage done)/x.md")" = real.md ]'
ln -sf other.md "$(main_stage done)/x.md"
run_td "$CASE/r3" --keep-worktree
check "Z11 different link target is a conflict" rc_is "$CASE/r3" 5

# --- Z12: 읽기 전용 파일 재실행 (같은 파일은 다시 쓰지 않는다) ---
new_case Z12
put "$(wt_stage done)/ro.md"
chmod 444 "$(wt_stage done)/ro.md"
run_td "$CASE/r1" --keep-worktree
run_td "$CASE/r2"
check "Z12 first run exit 0" rc_is "$CASE/r1" 0
check "Z12 rerun exit 0" rc_is "$CASE/r2" 0
check "Z12 worktree removed" absent "$WT"

# --- Z13: main 아카이브 디렉토리에 쓸 수 없음 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z13 (root ignores permissions)"
else
  new_case Z13
  put "$(wt_stage done)/a.md" "same"
  put "$(main_stage done)/a.md" "same"
  chmod 555 "$(main_stage done)"
  run_td "$CASE/r1" --keep-worktree
  check "Z13 nothing to write: exit 0" rc_is "$CASE/r1" 0
  put "$(wt_stage done)/new.md"
  take_snap "$CASE/s"
  run_td "$CASE/r2" --keep-worktree
  check "Z13 new file into read-only dir: exit 5" rc_is "$CASE/r2" 5
  check "Z13 stderr says not writable" stderr_has "$CASE/r2" "not writable"
  check "Z13 main and worktree unchanged" unchanged "$CASE/s"
  chmod 755 "$(main_stage done)"
fi

# --- Z14: 아카이브의 특수 파일 (지원하지 않음 — 첫 실행부터 거부) ---
new_case Z14
put "$(wt_stage done)/a.md"
mkfifo "$(wt_stage done)/ff"
take_snap "$CASE/s"
run_td "$CASE/r" --keep-worktree
check "Z14 exit 5" rc_is "$CASE/r" 5
check "Z14 stderr says not supported" stderr_has "$CASE/r" "not supported"
check "Z14 main and worktree unchanged" unchanged "$CASE/s"

# --- Z15: 읽을 수 없는 worktree 아카이브 파일 (복사 전에 거부) ---
if [ -n "$IS_ROOT" ]; then
  skip "Z15 (root ignores permissions)"
else
  new_case Z15
  put "$(wt_stage done)/a.md"
  put "$(wt_stage done)/b.md"
  chmod 000 "$(wt_stage done)/b.md"
  take_snap "$CASE/s"
  run_td "$CASE/r"
  check "Z15 exit 5" rc_is "$CASE/r" 5
  check "Z15 stderr says not readable" stderr_has "$CASE/r" "not readable"
  check "Z15 main done not created" absent "$(main_stage done)"
  check "Z15 main and worktree unchanged" unchanged "$CASE/s"
  chmod 644 "$(wt_stage done)/b.md"
fi

# --- Z16: main done/ 없음 + 그 상위에 쓸 수 없음 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z16 (root ignores permissions)"
else
  new_case Z16
  put "$(wt_stage done)/a.md"
  put "$(main_stage backlog)/spec.md"
  chmod 555 "$REPO/docs/_local"
  take_snap "$CASE/s"
  run_td "$CASE/r"
  check "Z16 exit 5" rc_is "$CASE/r" 5
  check "Z16 stderr names the non-writable ancestor" stderr_has "$CASE/r" "$REPO/docs/_local"
  check "Z16 main and worktree unchanged" unchanged "$CASE/s"
  chmod 755 "$REPO/docs/_local"
fi

# --- Z17: 쓸 수 없는 상위는 한 줄만 보고 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z17 (root ignores permissions)"
else
  new_case Z17
  put "$(wt_stage done)/a.md"
  put "$(wt_stage done)/b.md"
  put "$(wt_stage done)/c.md"
  mkdir -p "$(main_stage done)"
  chmod 555 "$(main_stage done)"
  run_td "$CASE/r"
  chmod 755 "$(main_stage done)"
  check "Z17 exit 5" rc_is "$CASE/r" 5
  check "Z17 one line for the non-writable directory" stderr_count "$CASE/r" "not writable" 1
fi

# --- Z18: 사전 검사 뒤 main 에 다른 내용 파일이 생김 (복사 후 검증으로 제거 전에 멈춘다) ---
new_case Z18
put "$(wt_stage done)/a.md" "worktree archive"
put "$(main_stage active)/spec.md"
(
  Z_MAIN_FILE="$(main_stage done)/a.md"
  # shellcheck disable=SC1090
  source "$TEARDOWN"
  eval "orig_$(declare -f check_conflicts)"
  check_conflicts() {
    orig_check_conflicts
    mkdir -p "$(dirname "$Z_MAIN_FILE")"
    printf 'raced\n' > "$Z_MAIN_FILE"
  }
  main "$TOPIC" --main "$REPO"
) >"$CASE/stdout" 2>"$CASE/stderr"
printf '%s\n' "$?" > "$CASE/rc"
check "Z18 exit 1" rc_is "$CASE" 1
check "Z18 stderr says verification failed" stderr_has "$CASE" "verification failed"
check "Z18 worktree archive kept" exists "$(wt_stage done)/a.md"
check "Z18 main original kept" exists "$(main_stage active)/spec.md"
check "Z18 raced main file kept" eval '[ "$(cat "$(main_stage done)/a.md")" = raced ]'
check "Z18 no result line" eval '[ "$(grep -c "^\[result\] " "$CASE/stdout")" = 0 ]'

# --- Z19: 링크 대상 끝의 개행을 보존한다 ---
new_case Z19
put "$(wt_stage done)/notes.md" "plain"
put "$(wt_stage done)/notes.md
" "with newline"
ln -s "notes.md
" "$(wt_stage done)/x.md"
run_td "$CASE/r1" --keep-worktree
check "Z19 first run exit 0" rc_is "$CASE/r1" 0
check "Z19 copied link keeps the trailing newline" eval '[ "$(readlink -n "$(main_stage done)/x.md"; printf x)" = "$(readlink -n "$(wt_stage done)/x.md"; printf x)" ]'
run_td "$CASE/r2" --keep-worktree
check "Z19 rerun exit 0" rc_is "$CASE/r2" 0
rm "$(main_stage done)/x.md"
ln -s notes.md "$(main_stage done)/x.md"
run_td "$CASE/r3" --keep-worktree
check "Z19 target without the newline is a conflict" rc_is "$CASE/r3" 5

# --- Z20: worktree done/ 탐색 불가 (읽기만 가능) → 판정 불가 ---
if [ -n "$IS_ROOT" ]; then
  skip "Z20 (root ignores permissions)"
else
  new_case Z20
  put "$(wt_stage done)/a.md"
  put "$(main_stage active)/spec.md"
  chmod 644 "$WT/docs/_local/done"
  take_snap "$CASE/s"
  run_td "$CASE/r1"
  run_td "$CASE/r2" --discard-unarchived --keep-worktree
  check "Z20 default exit 4" rc_is "$CASE/r1" 4
  check "Z20 --discard-unarchived --keep-worktree exit 4" rc_is "$CASE/r2" 4
  check "Z20 main and worktree unchanged" unchanged "$CASE/s"
  chmod 755 "$WT/docs/_local/done"
fi

# --- Z21: 복사·검증은 main 루트부터 상위를 고정한다 — 바뀐 상위·기존 이름을 따라 main 밖에 쓰지 않는다 ---
# z21_run <copy|verify> — source 한 뒤 현재 WT·REPO 의 아카이브 목록으로 copy_archives/verify_archives 를 부른다.
z21_run() {
  (
    source "$TEARDOWN"
    MAIN="$REPO"
    LIST_ENTRIES="$(mktemp)"
    find "$WT/docs/_local/done/$TOPIC" -print0 > "$LIST_ENTRIES"
    if [ "$1" = copy ]; then copy_archives; else verify_archives; fi
  ) >/dev/null 2>&1
}
# A: main done/<topic> 가 바깥 디렉토리로 가는 링크 (판정 뒤 바뀐 상위)
new_case Z21A
put "$(wt_stage done)/a.md"
mkdir -p "$CASE/out" "$REPO/docs/_local/done"
ln -s "$CASE/out" "$(main_stage done)"
check "Z21A copy fails when a parent is a link" eval '! z21_run copy'
check "Z21A nothing written outside main" eval '[ -z "$(ls -A "$CASE/out")" ]'
check "Z21A verify fails too" eval '! z21_run verify'
# B: 목적지 이름이 바깥으로 가는 끊긴 링크
new_case Z21B
put "$(wt_stage done)/a.md"
mkdir -p "$CASE/out" "$(main_stage done)"
ln -s "$CASE/out/created" "$(main_stage done)/a.md"
z21_run copy
check "Z21B dangling link not followed" absent "$CASE/out/created"
check "Z21B verify fails" eval '! z21_run verify'
# C: 목적지 이름이 디렉토리
new_case Z21C
put "$(wt_stage done)/a.md"
mkdir -p "$(main_stage done)/a.md"
z21_run copy
check "Z21C nothing written inside the dir" eval '[ -z "$(ls -A "$(main_stage done)/a.md")" ]'
check "Z21C verify fails" eval '! z21_run verify'
# D: 새 파일은 내용·모드 보존
new_case Z21D
put "$(wt_stage done)/a.md"
chmod 640 "$(wt_stage done)/a.md"
check "Z21D copy succeeds" z21_run copy
check "Z21D content copied" cmp -s "$(wt_stage done)/a.md" "$(main_stage done)/a.md"
check "Z21D mode kept" eval '[ "$(stat -f %Lp "$(main_stage done)/a.md")" = 640 ]'
check "Z21D verify succeeds" z21_run verify

# E: 쓰기 도중 실패(파일 크기 제한)하면 잘린 파일을 남기지 않고 원인을 보고한다
new_case Z21E
mkdir -p "$(wt_stage done)"
dd if=/dev/zero of="$(wt_stage done)/big" bs=1024 count=3072 2>/dev/null
(
  trap '' XFSZ
  ulimit -f 1000
  source "$TEARDOWN"
  MAIN="$REPO"
  LIST_ENTRIES="$(mktemp)"
  find "$WT/docs/_local/done/$TOPIC" -print0 > "$LIST_ENTRIES"
  copy_archives
) >/dev/null 2>"$CASE/stderr"
printf '%s\n' "$?" > "$CASE/rc"
check "Z21E copy fails" rc_not "$CASE" 0
check "Z21E no truncated file left in main" absent "$(main_stage done)/big"
check "Z21E stderr names the I/O error" stderr_has "$CASE" "too large"

# --- Z22: 대상이 - 로 시작하는 링크 ---
new_case Z22
put "$(wt_stage done)/-draft.md"
ln -s -- -draft.md "$(wt_stage done)/current"
run_td "$CASE/r"
check "Z22 exit 0" rc_is "$CASE/r" 0
check "Z22 link copied with the same target" eval '[ "$(readlink -n "$(main_stage done)/current")" = -draft.md ]'

# --- Z4: 파일 계수가 로케일에 의존하지 않는다 (LC_ALL=C) ---
check "Z4 NUL count uses LC_ALL=C" grep -qF "LC_ALL=C tr -cd" "$TEARDOWN"

# ===== 사용 중 판정 (IU) =====

# lsof_escape — stdin 경로의 ASCII 밖 바이트를 LC_ALL=C lsof 처럼 \xNN 으로 바꾼다.
lsof_escape() { LC_ALL=C perl -pe 's/([\x80-\xff])/sprintf("\\x%02x", ord $1)/ge'; }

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
  for tool in git mktemp find tr wc perl cmp readlink dirname basename rm cat printf sort; do
    if ! PATH="$kept" command -v "$tool" >/dev/null 2>&1; then
      src="$(command -v "$tool")" && ln -sf "$src" "$links/$tool"
    fi
  done
  TD_PATH="$kept:$links"
  ! PATH="$TD_PATH" command -v lsof >/dev/null 2>&1
}

# iu_case <name> — done 아카이브 + main 원본 backlog 픽스처 (가드 통과 조건).
iu_case() {
  new_case "$1"
  put "$(wt_stage done)/spec.md"
  put "$(main_stage backlog)/spec.md"
}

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
check "IU1 no result line" eval '[ "$(grep -c "^\[result\] " "$CASE/r/stdout")" = 0 ]'

# --- IU2·IU3: 같은 조건 + --force / --discard-unarchived → 6 ---
run_td "$CASE/r2" --force
check "IU2 --force exit 6" rc_is "$CASE/r2" 6
run_td "$CASE/r3" --discard-unarchived
check "IU3 --discard-unarchived exit 6" rc_is "$CASE/r3" 6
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

# --- IU5: --keep-worktree 는 판정하지 않는다 ---
iu_case IU5
need_proc IU5 "$WT"
run_td "$CASE/r" --keep-worktree
stop_cwd_proc
check "IU5 --keep-worktree exit 0" rc_is "$CASE/r" 0
check "IU5 sync-back done" exists "$(main_stage done)/spec.md"
check "IU5 worktree kept" exists "$WT"

# --- IU6: 아카이브 가드가 먼저 ---
new_case IU6
put "$(wt_stage active)/a.md"
need_proc IU6 "$WT"
take_snap "$CASE/s"
run_td "$CASE/r"
stop_cwd_proc
check "IU6 archive guard first: exit 3" rc_is "$CASE/r" 3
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
# last_partial_is <outdir> <line> — stdout 마지막 줄이 정확히 <line> 이고 [partial] 줄은 하나, [result] 줄은 없다.
last_partial_is() {
  [ "$(tail -n 1 "$1/stdout")" = "$2" ] && [ "$(grep -c '^\[partial\] ' "$1/stdout")" = 1 ] \
    && [ "$(grep -c '^\[result\] ' "$1/stdout")" = 0 ]
}

# --- RC1: 재검사에서 일치 → 7, 같은 인자 재실행 → 0 ---
new_case RC1
put "$(wt_stage done)/spec.md"
put "$(main_stage active)/plan.md"
with_lsof_counter_stub recheck-match
run_td "$CASE/r"
TD_PATH=""
check "RC1 first run exit 7" rc_is "$CASE/r" 7
check "RC1 stderr [in-use] line" stderr_has "$CASE/r" "[in-use] pid=5151 cmd=holder"
check "RC1 last line [partial]" last_partial_is "$CASE/r" "[partial] synced=yes originals=purged"
check "RC1 main done exists" exists "$(main_stage done)/spec.md"
check "RC1 main original purged" absent "$(main_stage active)"
check "RC1 worktree kept" exists "$WT"
check "RC1 lsof called twice" eval '[ "$(stub_calls)" = 2 ]'
check "RC1 no [undecidable] line" eval '[ "$(grep -c "^\[undecidable\] " "$CASE/r/stderr")" = 0 ]'
with_lsof_stub nomatch-zero
run_td "$CASE/r2"
TD_PATH=""
check "RC1 rerun exit 0" rc_is "$CASE/r2" 0
check "RC1 rerun result line" last_is "$CASE/r2" "[result] synced=yes originals=absent discarded=0"
check "RC1 rerun worktree removed" absent "$WT"

# --- RC2: 재검사에서 판정 불가 → 7 ---
new_case RC2
put "$(wt_stage done)/spec.md"
with_lsof_counter_stub recheck-empty-nonzero
run_td "$CASE/r"
TD_PATH=""
check "RC2 exit 7" rc_is "$CASE/r" 7
check "RC2 one [undecidable] line" eval '[ "$(grep -c "^\[undecidable\] " "$CASE/r/stderr")" = 1 ]'
check "RC2 [undecidable] reason" stderr_has "$CASE/r" "[undecidable] lsof exited 1 with no output"
check "RC2 last line [partial]" last_partial_is "$CASE/r" "[partial] synced=yes originals=absent"
check "RC2 worktree kept" exists "$WT"
check "RC2 no [in-use] line" eval '[ "$(grep -c "^\[in-use\] " "$CASE/r/stderr")" = 0 ]'

# --- RC4: --keep-original + 재검사 일치 → 7, originals=kept ---
new_case RC4
put "$(wt_stage done)/spec.md"
put "$(main_stage backlog)/spec.md"
with_lsof_counter_stub recheck-match
run_td "$CASE/r" --keep-original
TD_PATH=""
check "RC4 exit 7" rc_is "$CASE/r" 7
check "RC4 last line [partial] originals=kept" last_partial_is "$CASE/r" "[partial] synced=yes originals=kept"
check "RC4 main original kept" exists "$(main_stage backlog)/spec.md"

# --- RC5: done 없음 + --discard-unarchived + 재검사 판정 불가 → 7, 바뀐 것 없음 ---
new_case RC5
put "$(wt_stage backlog)/b.md"
with_lsof_counter_stub recheck-empty-nonzero
run_td "$CASE/r" --discard-unarchived
TD_PATH=""
check "RC5 exit 7" rc_is "$CASE/r" 7
check "RC5 last line [partial] synced=no" last_partial_is "$CASE/r" "[partial] synced=no originals=untouched"
check "RC5 worktree backlog file kept" exists "$(wt_stage backlog)/b.md"

# --- RC3: --keep-worktree 는 재검사하지 않는다 ---
new_case RC3
put "$(wt_stage done)/spec.md"
with_lsof_counter_stub recheck-match
run_td "$CASE/r" --keep-worktree
TD_PATH=""
check "RC3 exit 0" rc_is "$CASE/r" 0
check "RC3 lsof not called" eval '[ "$(stub_calls)" = 0 ]'


# --- TN: 토픽 이름 검증 — 규칙 밖 이름은 사용법 오류(2), 아무것도 바꾸지 않는다 ---
new_case TN
put "$(wt_stage done)/spec.md"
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
put "$(wt_stage done)/spec.md"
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
