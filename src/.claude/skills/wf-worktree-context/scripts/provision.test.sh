#!/usr/bin/env bash
#
# provision.test.sh — provision.sh 프로비저닝 시나리오 검증
#
# Usage: bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh
#        PROVISION=<다른 provision.sh 경로> bash .../provision.test.sh   (수정 전 사본 검증용)
#
# 모든 픽스처 저장소는 mktemp -d 아래에 만들고 끝날 때 지운다.
# 배포 대상 형태(src/ 없음, 무시되는 .claude·.harness):
#   (C) config.git.baseBranch=integ, --base 생략   → base=integ, .claude 링크, .harness 복사본,
#                                                    격리 확인이 대상 토픽, main current_topic 불변
#   (D) config.git.baseBranch 없음                 → base=develop
#   (E) config.git.baseBranch=integ, --base other-branch → base=other-branch
#   (L) 토픽 이름 null                              → 종료 코드 2, worktree 디렉토리 없음
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail

# 상위 환경의 상태 파일 지정이 픽스처 판정을 바꾸지 않게 지운다.
unset DEV_CONTEXT_PATH

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# 하네스 트리 루트(.claude 의 부모): src/ 에서 실행하면 src, self-sync 된 루트 사본에서 실행하면 저장소 루트.
HARNESS_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
PROVISION="${PROVISION:-$SCRIPT_DIR/provision.sh}"
TOPIC="demo-topic"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
FAILS=0

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; FAILS=$((FAILS + 1)); }

# check <name> <command...> — 명령이 0으로 끝나면 PASS.
check() {
  local name="$1"; shift
  if "$@"; then pass "$name"; else fail "$name"; fi
}

git_q() { git -c init.defaultBranch=main "$@" >/dev/null 2>&1; }

# 픽스처 저장소 초기화 + 커밋 1개.
init_repo() {
  local dir="$1"
  mkdir -p "$dir"
  git_q -C "$dir" init -q -b main
  git -C "$dir" config user.name "provision-test"
  git -C "$dir" config user.email "provision-test@example.invalid"
}

# write_dev_context <file> <current_topic> <baseBranch|->
write_dev_context() {
  local file="$1" current="$2" base="$3"
  mkdir -p "$(dirname "$file")"
  node -e '
    const [file, topic, current, base] = process.argv.slice(1)
    const ctx = {
      current_topic: current,
      topics: { [topic]: { phase: "plan", status: "confirmed", spec: `docs/_local/active/${topic}/spec.md` } },
      config: {},
    }
    if (base !== "-") ctx.config.git = { baseBranch: base }
    require("fs").writeFileSync(file, JSON.stringify(ctx, null, 2) + "\n")
  ' "$file" "$TOPIC" "$current" "$base"
}

# make_deployed_fixture <dir> <baseBranch|-> <current_topic>
# 배포 대상 형태: .claude·.harness·docs/_local 은 git 무시, 추적 파일은 README 하나.
make_deployed_fixture() {
  local dir="$1" base="$2" current="$3"
  init_repo "$dir"
  printf '.claude/\n.harness/\ndocs/_local/\n' > "$dir/.gitignore"
  printf '# fixture\n' > "$dir/README.md"
  git -C "$dir" add .gitignore README.md
  git_q -C "$dir" commit -q -m init
  mkdir -p "$dir/.claude" "$dir/.harness"
  printf '{}\n' > "$dir/.claude/settings.json"
  cp -R "$HARNESS_ROOT/.harness/scripts" "$dir/.harness/scripts"
  write_dev_context "$dir/docs/_local/dev-context.json" "$current" "$base"
  mkdir -p "$dir/docs/_local/active/$TOPIC"
  printf '# spec\n' > "$dir/docs/_local/active/$TOPIC/spec.md"
}

# run_prov <outdir> <topic> <main> [args...] — stdout·stderr·종료 코드를 따로 저장한다.
run_prov() {
  local out="$1" topic="$2" main="$3"; shift 3
  mkdir -p "$out"
  bash "$PROVISION" "$topic" --main "$main" "$@" >"$out/stdout" 2>"$out/stderr"
  printf '%s\n' "$?" > "$out/rc"
}

rc_is() { [ "$(cat "$1/rc")" = "$2" ]; }
stdout_has() { grep -qF -- "$2" "$1/stdout"; }
stderr_has() { grep -qF -- "$2" "$1/stderr"; }
# 격리 확인 출력: `=== isolation probe` 줄 바로 다음 줄.
probe_is() { [ "$(awk '/^=== isolation probe/{getline; print; exit}' "$1/stdout")" = "$2" ]; }
main_topic_is() {
  [ "$(DEV_CONTEXT_PATH="$1/docs/_local/dev-context.json" node "$1/.harness/scripts/dev-context.js" read --field=current_topic)" = "$2" ]
}
wt_of() { printf '%s.worktrees/%s' "$1" "$2"; }

# --- (C) 배포 대상, config.git.baseBranch=integ, --base 생략 ---
# develop 브랜치는 만들지 않는다: 설정을 못 읽고 develop 으로 떨어지면 브랜치 확인에서 실패한다.
FIX="$WORK/c/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
run_prov "$WORK/c/out" "$TOPIC" "$FIX"
WT="$(wt_of "$FIX" "$TOPIC")"
check "C exit code 0" rc_is "$WORK/c/out" 0
check "C base=integ" stdout_has "$WORK/c/out" "[wf-worktree-context] base=integ branch="
check "C .claude is a symlink to main" test -L "$WT/.claude" -a "$(readlink "$WT/.claude" 2>/dev/null)" = "$FIX/.claude"
check "C .harness is a real directory" test -d "$WT/.harness" -a ! -L "$WT/.harness"
check "C isolation probe is the target topic" probe_is "$WORK/c/out" "$TOPIC"
check "C main current_topic unchanged" main_topic_is "$FIX" other

# --- (D) config.git.baseBranch 없음 → develop ---
FIX="$WORK/d/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
run_prov "$WORK/d/out" "$TOPIC" "$FIX"
check "D exit code 0" rc_is "$WORK/d/out" 0
check "D base=develop" stdout_has "$WORK/d/out" "[wf-worktree-context] base=develop branch="

# --- (E) --base 가 설정값보다 우선 ---
FIX="$WORK/e/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
git -C "$FIX" branch other-branch
run_prov "$WORK/e/out" "$TOPIC" "$FIX" --base other-branch
check "E exit code 0" rc_is "$WORK/e/out" 0
check "E base=other-branch" stdout_has "$WORK/e/out" "[wf-worktree-context] base=other-branch branch="

# --- (L) 토픽 이름 null 거부 ---
# 이름 외 조건(develop 브랜치, 상태 파일)은 모두 통과하는 픽스처라 실패 원인은 이름 검사뿐이다.
FIX="$WORK/l/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
run_prov "$WORK/l/out" null "$FIX"
check "L exit code 2" rc_is "$WORK/l/out" 2
check "L stderr has invalid topic name" stderr_has "$WORK/l/out" "invalid topic name"
check "L no worktree directory" test ! -e "$(wt_of "$FIX" null)"

if [ "$FAILS" -gt 0 ]; then
  printf '\n%s test(s) failed\n' "$FAILS"
  exit 1
fi
printf '\nall tests passed\n'
