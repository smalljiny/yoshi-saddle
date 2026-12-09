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
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail

# lang.js 테스트 전용 환경 변수가 셸에 남아 있으면 판정 루트가 바뀌므로 지운다.
unset LANG_JS_ROOT LANG_JS_HOME

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DEPLOY="$REPO_DIR/scripts/deploy-harness.sh"
NOTICE='no harness language block in CLAUDE.md or AGENTS.md'
REAL_NODE="$(command -v node)" || { printf 'missing tool for test: node\n' >&2; exit 2; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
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
# undeploy 는 저장소 루트 .harness 의 헬퍼를 쓴다 (self-sync 결과와 같은 위치).
cp -R "$RI/src/.harness" "$RI/.harness"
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

if [ "$FAILS" -gt 0 ]; then
  printf '%d scenario(s) failed\n' "$FAILS"
  exit 1
fi
printf 'all scenarios passed\n'
