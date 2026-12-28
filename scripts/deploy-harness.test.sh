#!/usr/bin/env bash
#
# deploy-harness.test.sh — 대상 배포 시나리오 검증 (언어 블록 안내, 리뷰 스킬 위치)
#
# Usage: bash scripts/deploy-harness.test.sh
#
# 저장소 루트 전용 테스트다 (배포 대상 아님). 모든 대상 디렉토리는 저장소 밖 mktemp -d 에 만든다.
#   (1) 대상 CLAUDE.md·AGENTS.md 에 언어 블록 없음     → 안내 출력
#   (2) 블록 있는 대상 (src/ 템플릿 CLAUDE.md 복사)   → 안내 없음
#   (3) lang.js explain 만 실패하는 node 래퍼         → 안내 없음, exit 0 (실패하면서 reason=no-source 를 내도 안내하지 않음)
#   (4) --dry-run                                    → explain 미실행 (dry-run 은 lang.js 를 복사하지 않으므로 핵심 단언은 미실행)
#   (5) 블록 없는 디렉토리에서 블록 있는 대상으로 배포 → 안내 없음 (판정은 cwd 가 아니라 대상 기준)
#   (6) self-sync (임시 저장소 사본)                  → explain 미실행 (self-sync 는 루트 CLAUDE.md 를 블록 있는 src/ 판으로 덮으므로 핵심 단언은 미실행)
#   (a) 신규 배포                                     → .agents/skills 에 세 리뷰 스킬 설치, 사용자 스킬 보존
#   (b) .codex/skills 가 기록된 매니페스트 위 업그레이드 → 옛 세 디렉토리 삭제, 새 매니페스트는 .agents/skills 기록
#   (c) 매니페스트 없는 대상의 옛 .codex/skills 리뷰 스킬      → 지우지 않고 경로별 경고
#   (d)–(f) 이전 매니페스트에 없는 .agents/skills/spec-review → 백업/무백업/dry-run 별 덮어쓰기 경고
#   (g) 보존되는 AGENTS.md 에 .codex/skills/ 문자열      → 파일 보존 + 경고
#   (h) .agents/skills 를 기록한 매니페스트 위 재배포            → 예약 이름 경고 없음
#   (n) 매니페스트 헬퍼의 항목 목록                      → deploy-harness.sh 의 ITEMS 와 같음
#   (o) .graphifyinclude 가 기록된 옛 매니페스트 위 배포  → 대상의 파일을 지우지 않고 새 매니페스트에서 빠짐
#   (k) 원본·대상의 가상환경이 링크                      → 복사·백업·매니페스트에서 빠지고 링크와 대상 폴더 유지
#   (l) .harness 나 .harness/runtime 이 링크             → apply_excludes 가 링크를 거쳐 지우지 않음
#   (m) cp 배포·백업이 중간에 실패                       → 임시 stage 와 백업에 가상환경이 없고 대상 유지
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH

# lang.js 테스트 전용 환경 변수가 셸에 남아 있으면 판정 루트가 바뀌므로 지운다.
unset LANG_JS_ROOT LANG_JS_HOME

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DEPLOY="$REPO_DIR/scripts/deploy-harness.sh"
NOTICE='no harness language block in CLAUDE.md or AGENTS.md'
REAL_NODE="$(command -v node)" || { printf 'missing tool for test: node\n' >&2; exit 2; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# 배포가 부르는 환경 설치는 가짜 uv 로 한다 (네트워크와 사용자의 uv 를 쓰지 않는다).
. "$SCRIPT_DIR/harness-runtime-fixture.sh"
fx_fake_uv "$WORK/uvbin"
export PATH="$WORK/uvbin:$PATH" FAKE_UV_LOG="$WORK/uv-log"
FAILS=0

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; FAILS=$((FAILS + 1)); }

# node 래퍼 bin 을 만든다. 모든 호출 인자를 로그에 남기고, mode=fail-explain 이면
# 인자에 `lang.js explain` 이 있는 호출만 exit 1, 그 밖은 실제 node 로 위임한다.
make_node_bin() {
  local bin="$1" mode="$2" log="$3"
  mkdir -p "$bin"
  cat > "$bin/node" <<EOF
#!$BASH
printf '%s\n' "\$*" >> "$log"
case "$mode:\$*" in
  fail-explain:*lang.js\ explain*) printf 'reason=no-source\\n'; exit 1 ;;
esac
exec "$REAL_NODE" "\$@"
EOF
  chmod +x "$bin/node"
}

# 블록 없는 CLAUDE.md·AGENTS.md 를 가진 디렉토리.
make_no_block_dir() {
  mkdir -p "$1"
  printf '# CLAUDE.md\n\nProject notes without a language block.\n' > "$1/CLAUDE.md"
  printf '# AGENTS.md\n\nProject notes without a language block.\n' > "$1/AGENTS.md"
}

# run_deploy <name> <cwd> <node-mode> -- <deploy args...>
# 출력은 $WORK/<name>.out, exit code 는 $WORK/<name>.rc, node 호출 로그는 $WORK/<name>.log
run_deploy() {
  local name="$1" cwd="$2" mode="$3"; shift 4
  local bin="$WORK/$name.bin" log="$WORK/$name.log"
  : > "$log"
  make_node_bin "$bin" "$mode" "$log"
  (cd "$cwd" && PATH="$bin:$PATH" bash "$@") > "$WORK/$name.out" 2>&1
  echo $? > "$WORK/$name.rc"
}

has_notice() { grep -qF "$NOTICE" "$WORK/$1.out"; }
explain_called() { grep -q 'lang.js explain' "$WORK/$1.log"; }
rc_of() { cat "$WORK/$1.rc"; }

# (1) 블록 없음 → 안내 출력
T1="$WORK/t1"; make_no_block_dir "$T1"
run_deploy s1 "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$T1"
if [ "$(rc_of s1)" = 0 ] && has_notice s1 && grep -qF 'run /flow-init to set docs/commit language (current: en)' "$WORK/s1.out"; then
  pass "(1) no language block -> notice"
else
  fail "(1) no language block -> notice (rc=$(rc_of s1))"; sed 's/^/    /' "$WORK/s1.out"
fi

# (2) 블록 있음 → 안내 없음
T2="$WORK/t2"; mkdir -p "$T2"
run_deploy s2 "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$T2"
if [ "$(rc_of s2)" = 0 ] && ! has_notice s2 && explain_called s2; then
  pass "(2) language block present -> no notice"
else
  fail "(2) language block present -> no notice (rc=$(rc_of s2))"; sed 's/^/    /' "$WORK/s2.out"
fi

# (3) explain 만 실패 → 안내 없음, exit 0
T3="$WORK/t3"; make_no_block_dir "$T3"
run_deploy s3 "$WORK" fail-explain -- "$DEPLOY" --no-backup --skip-gitignore "$T3"
if [ "$(rc_of s3)" = 0 ] && ! has_notice s3 && explain_called s3; then
  pass "(3) explain fails -> no notice, exit 0"
else
  fail "(3) explain fails -> no notice, exit 0 (rc=$(rc_of s3))"; sed 's/^/    /' "$WORK/s3.out"
fi

# (4) --dry-run → 안내 없음, explain 미실행
T4="$WORK/t4"; make_no_block_dir "$T4"
run_deploy s4 "$WORK" pass -- "$DEPLOY" --dry-run "$T4"
if [ "$(rc_of s4)" = 0 ] && ! has_notice s4 && ! explain_called s4; then
  pass "(4) --dry-run -> no notice"
else
  fail "(4) --dry-run -> no notice (rc=$(rc_of s4))"; sed 's/^/    /' "$WORK/s4.out"
fi

# (5) 블록 없는 cwd 에서 블록 있는 대상으로 배포 → 안내 없음
C5="$WORK/cwd5"; make_no_block_dir "$C5"
T5="$WORK/t5"; mkdir -p "$T5"
run_deploy s5 "$C5" pass -- "$DEPLOY" --no-backup --skip-gitignore "$T5"
if [ "$(rc_of s5)" = 0 ] && ! has_notice s5 && explain_called s5; then
  pass "(5) block-less cwd, block target -> no notice"
else
  fail "(5) block-less cwd, block target -> no notice (rc=$(rc_of s5))"; sed 's/^/    /' "$WORK/s5.out"
fi

# (6) self-sync → 안내 없음, explain 미실행. 저장소 루트를 건드리지 않도록 scripts/·src/ 만 담은 사본에서 실행한다.
R6="$WORK/repo6"; mkdir -p "$R6"
cp -R "$REPO_DIR/scripts" "$R6/scripts"
cp -R "$REPO_DIR/src" "$R6/src"
# git-ignore 된 로컬 데이터는 사본에 남기지 않는다.
rm -rf "$R6/src/.claude/sessions" "$R6/src/.claude/settings.local.json"
run_deploy s6 "$R6" pass -- "$R6/scripts/deploy-harness.sh"
if [ "$(rc_of s6)" = 0 ] && ! has_notice s6 && ! explain_called s6; then
  pass "(6) self-sync -> no notice"
else
  fail "(6) self-sync -> no notice (rc=$(rc_of s6))"; sed 's/^/    /' "$WORK/s6.out"
fi

REVIEW_SKILLS="spec-review plan-review eval-harness"

# 대상에 세 리뷰 스킬이 .agents/skills 아래 설치됐는지 확인한다.
review_skills_installed() {
  local skill
  for skill in $REVIEW_SKILLS; do
    [ -f "$1/.agents/skills/$skill/SKILL.md" ] || return 1
  done
}

# (a) 신규 배포 → .agents/skills 에 세 리뷰 스킬, .codex/skills 없음, 사용자 스킬 보존
TA="$WORK/ta"; mkdir -p "$TA/.agents/skills/my-skill"
printf 'user skill\n' > "$TA/.agents/skills/my-skill/SKILL.md"
run_deploy sa "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TA"
if [ "$(rc_of sa)" = 0 ] && review_skills_installed "$TA" && [ ! -e "$TA/.codex/skills" ] \
  && [ -f "$TA/.agents/skills/my-skill/SKILL.md" ]; then
  pass "(a) fresh deploy -> review skills in .agents/skills, user skill kept"
else
  fail "(a) fresh deploy -> review skills in .agents/skills (rc=$(rc_of sa))"; sed 's/^/    /' "$WORK/sa.out"
fi

# (b) 이전 배포(.codex/skills 가 기록된 매니페스트 + 그 파일들) 위에 재배포
#     → exit 0, source item is missing 없음, .agents/skills 설치, 옛 세 디렉토리 삭제, 사용자 소유 보존
TB="$WORK/tb"; mkdir -p "$TB/.harness" "$TB/.codex/skills/other" "$TB/.agents/skills/my-skill"
printf 'user skill\n' > "$TB/.codex/skills/other/SKILL.md"
printf 'user skill\n' > "$TB/.agents/skills/my-skill/SKILL.md"
: > "$WORK/tb.files"
for skill in $REVIEW_SKILLS; do
  mkdir -p "$TB/.codex/skills/$skill"
  printf 'legacy\n' > "$TB/.codex/skills/$skill/SKILL.md"
  printf '.codex/skills/%s/SKILL.md\n' "$skill" >> "$WORK/tb.files"
done
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" write \
  "$TB/.harness/.deploy-manifest.json" "$WORK/tb.files" --commit=legacy --branch=legacy > /dev/null
run_deploy sb "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TB"
legacy_left=0
for skill in $REVIEW_SKILLS; do
  [ -e "$TB/.codex/skills/$skill" ] && legacy_left=1
done
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" read-files "$TB/.harness/.deploy-manifest.json" > "$WORK/tb.manifest" 2>/dev/null || true
manifest_ok=0
grep -qx '.agents/skills/spec-review/SKILL.md' "$WORK/tb.manifest" && ! grep -q '^\.codex/skills/' "$WORK/tb.manifest" && manifest_ok=1
if [ "$(rc_of sb)" = 0 ] && ! grep -qF 'source item is missing' "$WORK/sb.out" \
  && review_skills_installed "$TB" && [ "$legacy_left" = 0 ] && [ "$manifest_ok" = 1 ] \
  && [ -f "$TB/.codex/skills/other/SKILL.md" ] && [ -f "$TB/.agents/skills/my-skill/SKILL.md" ]; then
  pass "(b) manifest upgrade -> legacy review skills removed, .agents/skills installed"
else
  fail "(b) manifest upgrade (rc=$(rc_of sb), legacy_left=$legacy_left, manifest_ok=$manifest_ok)"; sed 's/^/    /' "$WORK/sb.out"
fi

# (c) 매니페스트 없는 대상의 옛 .codex/skills 리뷰 스킬 → 지우지 않고 경로별 경고, 사용자 스킬 보존
TC="$WORK/tc"; mkdir -p "$TC/.agents/skills/my-skill"
printf 'user skill\n' > "$TC/.agents/skills/my-skill/SKILL.md"
for skill in $REVIEW_SKILLS; do
  mkdir -p "$TC/.codex/skills/$skill"; printf 'legacy\n' > "$TC/.codex/skills/$skill/SKILL.md"
done
run_deploy sc "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TC"
legacy_kept=1
for skill in $REVIEW_SKILLS; do
  [ -f "$TC/.codex/skills/$skill/SKILL.md" ] || legacy_kept=0
  grep -qF "warning: legacy review skill left in place: .codex/skills/$skill" "$WORK/sc.out" || legacy_kept=0
done
if [ "$(rc_of sc)" = 0 ] && [ "$legacy_kept" = 1 ] && [ -f "$TC/.agents/skills/my-skill/SKILL.md" ]; then
  pass "(c) no manifest -> legacy review skills kept with warning"
else
  fail "(c) no manifest -> legacy review skills kept with warning (rc=$(rc_of sc))"; sed 's/^/    /' "$WORK/sc.out"
fi

# 이전 매니페스트(.agents/skills/spec-review 미기록) + 사용자 소유 .agents/skills/spec-review 를 가진 대상
make_reserved_target() {
  mkdir -p "$1/.harness" "$1/.agents/skills/spec-review"
  printf 'user copy\n' > "$1/.agents/skills/spec-review/SKILL.md"
  printf 'CLAUDE.md\n' > "$WORK/$2.files"
  "$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" write \
    "$1/.harness/.deploy-manifest.json" "$WORK/$2.files" --commit=old --branch=old > /dev/null
}
RESERVED_WARN='warning: overwriting user-owned reserved review skill: .agents/skills/spec-review'

# (d) 백업 켜짐 → 덮어쓰기 + 백업 경로가 든 경고, 원본은 백업에 남음
TD="$WORK/td"; make_reserved_target "$TD" td
run_deploy sd "$WORK" pass -- "$DEPLOY" --skip-gitignore "$TD"
warned_backup="$(sed -n 's/.*reserved review skill: \.agents\/skills\/spec-review (backup: \(.*\))$/\1/p' "$WORK/sd.out")"
if [ "$(rc_of sd)" = 0 ] && grep -qF "$RESERVED_WARN (backup: $(cd "$TD" && pwd -P)/.harness-backups/" "$WORK/sd.out" \
  && [ -n "$warned_backup" ] && grep -qx 'user copy' "$warned_backup/SKILL.md" \
  && ! grep -qx 'user copy' "$TD/.agents/skills/spec-review/SKILL.md"; then
  pass "(d) reserved skill overwrite -> warning with backup path"
else
  fail "(d) reserved skill overwrite with backup (rc=$(rc_of sd))"; sed 's/^/    /' "$WORK/sd.out"
fi

# (e) --no-backup → 덮어쓰기 + overwritten without backup 경고
TE="$WORK/te"; make_reserved_target "$TE" te
run_deploy se "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TE"
if [ "$(rc_of se)" = 0 ] && grep -qF "$RESERVED_WARN (overwritten without backup)" "$WORK/se.out" \
  && ! grep -qx 'user copy' "$TE/.agents/skills/spec-review/SKILL.md"; then
  pass "(e) reserved skill overwrite --no-backup -> warning"
else
  fail "(e) reserved skill overwrite --no-backup (rc=$(rc_of se))"; sed 's/^/    /' "$WORK/se.out"
fi

# (f) --dry-run → 파일 무변경 + 덮어쓸 경로 경고
TF="$WORK/tf"; make_reserved_target "$TF" tf
run_deploy sf "$WORK" pass -- "$DEPLOY" --dry-run "$TF"
if [ "$(rc_of sf)" = 0 ] && grep -qF "$RESERVED_WARN (dry run)" "$WORK/sf.out" \
  && grep -qx 'user copy' "$TF/.agents/skills/spec-review/SKILL.md"; then
  pass "(f) reserved skill --dry-run -> warning, no change"
else
  fail "(f) reserved skill --dry-run (rc=$(rc_of sf))"; sed 's/^/    /' "$WORK/sf.out"
fi

# (h) 매니페스트가 .agents/skills 를 기록한 대상((a) 결과)에 재배포 → 예약 이름 덮어쓰기 경고 없음
run_deploy sh "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TA"
if [ "$(rc_of sh)" = 0 ] && ! grep -qF 'warning: overwriting user-owned reserved review skill' "$WORK/sh.out"; then
  pass "(h) redeploy over recorded manifest -> no reserved-skill warning"
else
  fail "(h) redeploy over recorded manifest (rc=$(rc_of sh))"; sed 's/^/    /' "$WORK/sh.out"
fi

# (g) 보존되는 기존 AGENTS.md 에 .codex/skills/ 문자열 → 파일 보존 + 경고
TG="$WORK/tg"; mkdir -p "$TG"
printf '# AGENTS.md\n\nUse .codex/skills/spec-review for reviews.\n' > "$TG/AGENTS.md"
cp "$TG/AGENTS.md" "$WORK/tg.agents.orig"
run_deploy sg "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TG"
if [ "$(rc_of sg)" = 0 ] && cmp -s "$TG/AGENTS.md" "$WORK/tg.agents.orig" \
  && grep -qF "warning: $(cd "$TG" && pwd -P)/AGENTS.md still mentions .codex/skills/" "$WORK/sg.out"; then
  pass "(g) preserved AGENTS.md with legacy path -> warning, file kept"
else
  fail "(g) preserved AGENTS.md with legacy path (rc=$(rc_of sg))"; sed 's/^/    /' "$WORK/sg.out"
fi

# (i) 복사 제외 대상(.claude/sessions 등)은 매니페스트에 들어가지 않고, 그 경로를 기록한 옛 매니페스트로
#     정리·undeploy 를 실행해도 대상의 세션 로그가 남는다. src/ 에 세션 로그가 있는 저장소 사본에서 배포한다.
RI="$WORK/repoi"; mkdir -p "$RI"
cp -R "$REPO_DIR/scripts" "$RI/scripts"
cp -R "$REPO_DIR/src" "$RI/src"
mkdir -p "$RI/src/.claude/sessions"
printf '{}\n' > "$RI/src/.claude/sessions/src-only.jsonl"
printf 'local\n' > "$RI/src/.claude/checkpoints.log"
TI="$WORK/ti"; mkdir -p "$TI/.harness" "$TI/.claude/sessions"
printf 'target log\n' > "$TI/.claude/sessions/old.jsonl"
printf 'target log\n' > "$TI/.claude/sessions/src-only.jsonl"
printf '.claude/sessions/old.jsonl\n.claude/sessions/src-only.jsonl\nCLAUDE.md\n' > "$WORK/ti.files"
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" write \
  "$TI/.harness/.deploy-manifest.json" "$WORK/ti.files" --commit=old --branch=old > /dev/null
run_deploy si "$WORK" pass -- "$RI/scripts/deploy-harness.sh" --no-backup --skip-gitignore "$TI"
grep -E '"\.claude/(sessions/|checkpoints\.log)' "$TI/.harness/.deploy-manifest.json" > "$WORK/ti.leak" || true
if [ "$(rc_of si)" = 0 ] && [ ! -s "$WORK/ti.leak" ] \
  && [ -f "$TI/.claude/sessions/old.jsonl" ] && grep -qx 'target log' "$TI/.claude/sessions/src-only.jsonl"; then
  pass "(i) excluded paths stay out of the manifest; stale manifest cleanup keeps session logs"
else
  fail "(i) excluded paths and stale manifest cleanup (rc=$(rc_of si))"; sed 's/^/    /' "$WORK/si.out" "$WORK/ti.leak"
fi
# undeploy 도 매니페스트를 근거로 지우므로, 오염된 옛 매니페스트를 다시 깔고 실행해 세션 로그가 남는지 본다.
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" write \
  "$TI/.harness/.deploy-manifest.json" "$WORK/ti.files" --commit=old --branch=old > /dev/null
(cd "$WORK" && bash "$RI/scripts/undeploy-harness.sh" --apply --no-backup --skip-gitignore "$TI") > "$WORK/ui.out" 2>&1
if [ "$?" = 0 ] && [ -f "$TI/.claude/sessions/old.jsonl" ] && [ -f "$TI/.claude/sessions/src-only.jsonl" ]; then
  pass "(i) undeploy with stale manifest keeps session logs"
else
  fail "(i) undeploy with stale manifest keeps session logs"; sed 's/^/    /' "$WORK/ui.out"
fi

# (j) 복사 단계의 rsync 제외 패턴과 매니페스트 헬퍼의 제외 목록이 같다 (어긋나면 복사하지 않은 경로가 매니페스트에 들어간다).
sed -n "/^COMMON_RSYNC_OPTS=(/,/^)/s/^  --exclude='\\(.*\\)'$/\\1/p" "$DEPLOY" | sort > "$WORK/j.rsync"
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" list-excludes | sort > "$WORK/j.helper"
if [ -s "$WORK/j.rsync" ] && cmp -s "$WORK/j.rsync" "$WORK/j.helper"; then
  pass "(j) rsync excludes match manifest helper excludes"
else
  fail "(j) rsync excludes match manifest helper excludes"; diff "$WORK/j.rsync" "$WORK/j.helper" | sed 's/^/    /'
fi

# (n) 매니페스트 헬퍼의 항목 목록과 배포가 복사하는 항목이 같다 (어긋나면 복사하지 않은 파일이 매니페스트에 들어가거나 빠진다).
sed -n "/^ITEMS=(/,/^)/s/^  \\([^ ]*\\)$/\\1/p" "$DEPLOY" | sort > "$WORK/n.items"
sed -n "/^const DEPLOY_ITEMS = \\[/,/^\\]/s/^  '\\(.*\\)',$/\\1/p" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" | sort > "$WORK/n.helper"
if [ -s "$WORK/n.items" ] && [ -s "$WORK/n.helper" ] && cmp -s "$WORK/n.items" "$WORK/n.helper"; then
  pass "(n) deploy items match manifest helper items"
else
  fail "(n) deploy items match manifest helper items"; diff "$WORK/n.items" "$WORK/n.helper" | sed 's/^/    /'
fi

# (o) 복사하지 않는 .graphifyinclude 를 기록하던 옛 매니페스트 위에 배포해도 사용자의 같은 이름 파일이 남는다
TO="$WORK/to"; mkdir -p "$TO/.harness"
printf 'mine\n' > "$TO/.graphifyinclude"
printf '.graphifyinclude\nCLAUDE.md\n' > "$WORK/to.files"
"$REAL_NODE" "$REPO_DIR/src/.harness/scripts/deploy-manifest.js" write \
  "$TO/.harness/.deploy-manifest.json" "$WORK/to.files" --commit=old --branch=old > /dev/null
run_deploy so "$WORK" pass -- "$DEPLOY" --no-backup --skip-gitignore "$TO"
if [ "$(rc_of so)" = 0 ] && grep -qx mine "$TO/.graphifyinclude" \
  && grep -qF '"CLAUDE.md"' "$TO/.harness/.deploy-manifest.json" \
  && ! grep -qF '.graphifyinclude"' "$TO/.harness/.deploy-manifest.json"; then
  pass "(o) old manifest with .graphifyinclude -> user file kept, not in the new manifest"
else
  fail "(o) old manifest with .graphifyinclude (rc=$(rc_of so))"; sed 's/^/    /' "$WORK/so.out"
fi

# ---------- 하네스 가상환경(.harness/runtime/.venv) 제외 ----------

# 저장소 사본과, 하네스 소유의 가상환경을 가진 대상을 만든다. kind: folder | link
# 링크이면 원본은 $WORK/<name>-src-out, 대상은 $WORK/<name>-ext-out 을 가리킨다.
prep_venv_case() {
  local name="$1" kind="$2" side base
  local repo="$WORK/$name-repo" ext="$WORK/$name-ext"
  mkdir -p "$repo" "$ext/.harness/runtime"
  cp -R "$REPO_DIR/scripts" "$REPO_DIR/src" "$repo/"
  rm -rf "${repo:?}/src/.harness/runtime/.venv"
  printf 'old setup\n' > "$ext/.harness/runtime/setup.sh"
  for side in src ext; do
    base="$ext"; [ "$side" = ext ] || base="$repo/src"
    if [ "$kind" = link ]; then
      mkdir "$WORK/$name-$side-out"; printf '%s venv\n' "$side" > "$WORK/$name-$side-out/keep"
      ln -s "$WORK/$name-$side-out" "$base/.harness/runtime/.venv"
    else
      mkdir "$base/.harness/runtime/.venv"; printf '%s venv\n' "$side" > "$base/.harness/runtime/.venv/keep"
    fi
  done
}
# 원본의 가상환경이 섞이지 않고 대상의 것이 그대로인지 본다.
venv_untouched() {
  local name="$1" kind="$2" venv="$WORK/$1-ext/.harness/runtime/.venv"
  grep -qx 'ext venv' "$venv/keep" && [ "$(ls -A "$venv")" = keep ] || return 1
  [ "$kind" = folder ] && [ ! -L "$venv" ] && return 0
  [ "$(readlink "$venv")" = "$WORK/$name-ext-out" ] && [ "$(ls -A "$WORK/$name-src-out")" = keep ] \
    && grep -qx 'src venv' "$WORK/$name-src-out/keep"
}
no_venv_under() { [ ! -e "$1" ] || [ -z "$(find "$1" -name .venv)" ]; }

# rsync 를 숨긴 PATH. 도구를 링크로 모으고 rsync 만 뺀다.
NORSYNC="$WORK/norsync"; mkdir "$NORSYNC"
for dir in "$WORK/uvbin" /usr/bin /bin; do
  for tool in "$dir"/*; do
    [ "${tool##*/}" = rsync ] || [ -e "$NORSYNC/${tool##*/}" ] || ln -s "$tool" "$NORSYNC/${tool##*/}"
  done
done

# (k)
for tool in rsync cp; do
  if [ "$tool" = rsync ] && ! command -v rsync >/dev/null 2>&1; then echo 'SKIP (k) rsync is not installed'; continue; fi
  name="k-$tool"; prep_venv_case "$name" link
  chmod 700 "$WORK/$name-ext/.harness" "$WORK/$name-ext/.harness/runtime"
  path="$PATH"; [ "$tool" = rsync ] || path="$NORSYNC"
  PATH="$path" run_deploy "$name" "$WORK" pass -- "$WORK/$name-repo/scripts/deploy-harness.sh" --skip-gitignore "$WORK/$name-ext"
  if [ "$(rc_of "$name")" = 0 ] && grep -qF "copy tool: $tool" "$WORK/$name.out" && venv_untouched "$name" link \
    && [ -d "$WORK/$name-ext/.harness-backups" ] && no_venv_under "$WORK/$name-ext/.harness-backups" \
    && ! grep -qF 'runtime/.venv' "$WORK/$name-ext/.harness/.deploy-manifest.json"; then
    pass "(k) $tool: linked virtual environments are excluded and kept"
  else
    fail "(k) $tool: linked virtual environments (rc=$(rc_of "$name"))"; sed 's/^/    /' "$WORK/$name.out"
  fi
  if [ "$(find "$WORK/$name-ext/.harness-backups" -type d \( -name .harness -o -name runtime \) -perm 700 | wc -l | tr -d ' ')" = 2 ]; then
    pass "(k) $tool: folder permissions are kept in the backup"
  else
    fail "(k) $tool: folder permissions are kept in the backup"
  fi
done

# (l) 스크립트에서 함수만 추출해 부른다
sed -n '/^apply_excludes() {/,/^}/p' "$DEPLOY" > "$WORK/apply.sh"
for link in .harness .harness/runtime; do
  root="$WORK/l-$(basename "$link")"; out="$root-out"
  mkdir -p "$root/$(dirname "$link")"
  if [ "$link" = .harness ]; then mkdir -p "$out/runtime/.venv"; echo keep > "$out/runtime/.venv/keep"
  else mkdir -p "$out/.venv"; echo keep > "$out/.venv/keep"; fi
  ln -s "$out" "$root/$link"
  bash -c 'set -eu; . "$1"; apply_excludes "$2"' _ "$WORK/apply.sh" "$root" > "$WORK/l.out" 2>&1
  if [ "$?" = 0 ] && grep -qx keep "$root/.harness/runtime/.venv/keep"; then
    pass "(l) apply_excludes does not delete through a linked $link"
  else
    fail "(l) apply_excludes with a linked $link"; sed 's/^/    /' "$WORK/l.out"
  fi
done
mkdir -p "$WORK/l-plain/.harness/runtime/.venv"
bash -c 'set -eu; . "$1"; apply_excludes "$2"' _ "$WORK/apply.sh" "$WORK/l-plain"
if [ ! -e "$WORK/l-plain/.harness/runtime/.venv" ]; then pass '(l) apply_excludes removes a plain .venv'; else fail '(l) apply_excludes removes a plain .venv'; fi

# (m) runtime 안의 항목을 복사하는 n 번째 cp 를 실패시키고, 그때까지의 stage 와 백업을 기록한다.
#     stage 는 종료할 때 지워지므로 실패시키기 직전에 본다.
CPBIN="$WORK/cpbin"; mkdir "$CPBIN"
cat > "$CPBIN/cp" <<'EOF_CP'
#!/bin/bash
/bin/cp "$@" || exit 1
find "$M_TMP" "$M_BACKUP" -path '*runtime/.venv*' >> "$M_LOG.venv" 2>/dev/null
case "$*" in *"$M_MATCH"*)
  echo x >> "$M_LOG.count"
  [ "$(grep -c x "$M_LOG.count")" -lt 2 ] || { echo 'cp: forced failure' >&2; exit 1; }
esac
EOF_CP
chmod +x "$CPBIN/cp"
for kind in folder link; do
  for stage in deploy backup; do
    name="m-$kind-$stage"; prep_venv_case "$name" "$kind"
    # 백업은 대상의, 배포는 원본의 runtime 을 읽는다. 두 번째 항목에서 실패하도록 대상에 파일을 더 둔다.
    echo extra > "$WORK/$name-ext/.harness/runtime/uv.lock"
    match="$(cd "$WORK/$name-ext" && pwd -P)/.harness/runtime/"
    [ "$stage" = backup ] || match="$(cd "$WORK/$name-repo" && pwd -P)/src/.harness/runtime/"
    mkdir "$WORK/$name-tmp"; : > "$WORK/$name-log.venv"; : > "$WORK/$name-log.count"
    M_TMP="$WORK/$name-tmp" M_BACKUP="$WORK/$name-ext/.harness-backups" M_LOG="$WORK/$name-log" M_MATCH="$match" \
      TMPDIR="$WORK/$name-tmp" PATH="$CPBIN:$NORSYNC" \
      run_deploy "$name" "$WORK" pass -- "$WORK/$name-repo/scripts/deploy-harness.sh" --skip-gitignore "$WORK/$name-ext"
    if [ "$(rc_of "$name")" != 0 ] && grep -q 'forced failure' "$WORK/$name.out" && [ ! -s "$WORK/$name-log.venv" ] \
      && venv_untouched "$name" "$kind" && no_venv_under "$WORK/$name-ext/.harness-backups"; then
      pass "(m) interrupted cp $stage, .venv is a $kind -> never copied, target kept"
    else
      fail "(m) interrupted cp $stage, .venv is a $kind (rc=$(rc_of "$name"))"; sort -u "$WORK/$name-log.venv" | head -5; tail -5 "$WORK/$name.out"
    fi
  done
done

if [ "$FAILS" -gt 0 ]; then
  printf '%d scenario(s) failed\n' "$FAILS"
  exit 1
fi
printf 'all scenarios passed\n'
