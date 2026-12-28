#!/usr/bin/env bash
#
# provision.test.sh — provision.sh 프로비저닝 시나리오 검증
#
# Usage: bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh
#        PROVISION=<다른 provision.sh 경로> bash .../provision.test.sh   (수정 전 사본 검증용)
#
# 모든 픽스처 저장소는 mktemp -d 아래에 만들고 끝날 때 지운다.
# 배포 대상 형태(src/ 없음, 무시되는 .claude·.harness):
#   (C) config.git.baseBranch=integ, --base 생략   → base=integ, .claude·.harness 복사본,
#                                                    격리 확인이 대상 토픽, main current_topic 불변,
#                                                    main·worktree 상태 파일의 토픽 baseBranch=integ
#   (C2) C 뒤 worktree .harness 를 main 링크로 바꿔 재실행 → 격리 확인이 main current_topic(blocker-2 검출)
#   (D) config.git.baseBranch 없음                 → 종료 코드 3, /flow-setup git 안내, worktree 없음,
#                                                    토픽 baseBranch 미기록
#   (E) config.git.baseBranch=integ, --base other-branch → base=other-branch, 토픽 baseBranch=other-branch
#   (P) config.git.baseBranch=없는 브랜치          → 종료 코드 2, 토픽 baseBranch 미기록, worktree 없음,
#                                                    --base integ 재실행은 종료 코드 0, integ 기록
#   (P2) feature/<topic> 브랜치가 이미 있어 worktree 생성 실패 → 토픽 baseBranch 미기록
#   (Q) 등록되지 않은 토픽                          → 종료 코드 3, topic not found, worktree 없음
#   (L) 토픽 이름 null                              → 종료 코드 2, worktree 디렉토리 없음
#   (L2) 개행이 든 토픽 이름                        → 종료 코드 2, worktree 디렉토리 없음
#   (E2) --base 가 - 로 시작                         → 종료 코드 2, worktree 디렉토리 없음
#   (E3) config.git.baseBranch 에 공백·따옴표         → 종료 코드 2, invalid baseBranch in config,
#                                                    worktree 디렉토리 없음
# 하네스 Python 환경(.harness/runtime/.venv, 가짜 uv): (V1)–(V11) 배포 대상 형태, (W1)–(W4) 하네스 원본 저장소
# 토픽 문서(docs/topics/<topic>/ 의 스펙·계획·결정 기록)와 로컬 폴더(docs/_local/topics/<topic>/):
#   (p1) 세 문서가 base 에 커밋됨  → 종료 코드 0, worktree 에 docs/topics/<topic>/ 체크아웃, 로컬 폴더 복사,
#                                     docs/_local/{backlog,active,done} 없음
#   (p2) 계획이 base 에 없음       → 종료 코드 3, stderr 에 계획 경로, worktree 없음, 토픽 baseBranch 미기록
#   (p3) 커밋 뒤 hub 에서 계획 수정 → 종료 코드 3, worktree 없음
#   (p4) p1 뒤 hub 계획 수정 + 재실행 → 종료 코드 0 (worktree 가 있으면 커밋 확인을 하지 않음)
#   (p5) hub 에 로컬 폴더 없음      → 종료 코드 0, worktree 에 빈 docs/_local/topics/ 만 생김
#   (p7) 계획 필드가 빈 값          → 종료 코드 3, field-not-set, worktree 없음
#   (p8) 커밋 확인 스크립트 없음    → 종료 코드 3, 실행 실패 안내, worktree 없음
#   (p6) p1 의 격리 확인이 대상 토픽, worktree git status clean
# 상태 사본 범위(worktree docs/_local/dev-context.json 에 대상 토픽만 남김):
#   (S1) main 에 demo-topic·other-topic, current_topic=other-topic → worktree 사본 topics 는 demo-topic 만,
#        current_topic=demo-topic, config.git.baseBranch=integ 유지, main 상태 파일 불변, [5] scoped 줄
#   (S1b) S1 뒤 worktree 에서 remove-topic demo-topic → worktree current_topic 이 null(빈 출력)
#   (S2) 기존 worktree 사본에 other-topic 을 다시 넣고 current_topic 을 바꿔 재실행 → 대상 토픽만 남음
#   (S3) S2 worktree 의 .harness 사본이 scope-topic 을 모르는 옛 버전 → hub CLI 로 정리, 옛 사본 불변
#   (S4) worktree 사본에 대상 토픽이 없음 → 종료 코드 3, not found, 사본 바이트 불변, provisioned 줄 없음
#   (S5a·b) docs/_local·상태 사본이 main 링크인 worktree 재실행 → 종료 코드 1, main 상태 파일 불변
# 의존성 설치(7단계, 스텁 패키지 관리자와 제한 PATH, 모든 R 에서 [8] 출력 없음):
#   (R0) package.json 없음                  → 스텁 호출 없음, [7] no package.json
#   (R1) pnpm-lock.yaml 추적               → pnpm install --frozen-lockfile, status clean
#   (R2) package-lock.json 추적            → npm ci
#   (R3) yarn.lock 추적                    → yarn install --frozen-lockfile
#   (R4a·b·c) bun.lock·bun.lockb·둘 다 추적 → bun install --frozen-lockfile 한 번
#   (R5) lockfile 없음                     → 설치 없음, no tracked lockfile WARN 한 줄
#   (R6) pnpm·npm lockfile 추적            → 설치 없음, more than one package manager WARN 한 줄
#   (R7) bun.lock 추적, PATH 에 bun 없음   → bun not found WARN 한 줄 (시스템에 bun 이 있으면 SKIP R7)
#   (R8) npm ci 실패                       → npm ci failed WARN 한 줄(재실행·npm install·커밋 안내), 계속 진행
#   (R9) package-lock.json 추적 + 미추적 pnpm-lock.yaml 잔여물 재실행 → npm ci 한 번, 잔여 파일 불변, ?? 표시
#   (R10a) package-lock.json/example 디렉터리와 yarn.lock 추적 → yarn 만 선택
#   (R10b) package-lock.json/example 만 추적 → 설치 없음, R5 와 같은 WARN
#   (R11) zsh 로 detect_lockfiles·install_deps 실행 → npm ci 를 인자 목록으로 한 번 (zsh 가 없으면 SKIP R11)
# 하네스 배포물 주입(2단계, 배포 대상 형태, .gitignore 는 docs/_local/ 만 무시):
#   (X1)  최초 준비                        → 네 항목 복사, 세 항목 링크, status clean. 재실행은 넣은 것 없음
#   (X2)  main 에 AGENTS.md 없음           → worktree 에도 없음
#   (X3)  .claude 복사                     → sessions/·checkpoints.log·worktrees/ 제외, settings.local.json 포함
#   (X4)  main 으로 가는 옛 링크 재실행     → 복사본으로 바뀜(상대 경로·다른 표기 포함), main 불변
#   (X5)  다른 곳·끊어진 링크, 추적 항목    → 그대로
#   (X6·X7) 추적하는 CLAUDE.md·.mcp.json 을 지우고 재실행 → 넣지 않음, status 는 삭제만
#   (X8)  복사 중 강제 종료                → 재실행이 기록된 임시 폴더(읽기 전용 하위 폴더 포함)를 지우고 완료
#   (X9)  기록이 밖·링크·다른 이름을 가리킴 → 대상은 그대로, 기록 파일만 지움
#   (X10) 준비가 끝난 뒤                   → 임시 폴더와 기록 파일 없음
#   (X11) 링크를 지운 뒤 강제 종료          → 재실행이 다시 복사. 복사 중에 끊기면 링크가 그대로
#   (X12) 기록되지 않은 .provision-tmp.keep → 재실행 뒤에도 그대로
#   (X13) mktemp·추적 확인 실패            → 종료 코드 1, 아무것도 바꾸지 않음
#   (X14·X15) main 의 항목이 링크          → 링크를 넣고, 실행마다 [2] WARN 한 줄(stderr)
#   (X16·X19) 이름을 바꾼 직후 강제 종료    → 권한이 이미 완성돼 있고, 처음부터 있던 폴더의 권한은 그대로
#   (X17·X18) main 의 폴더가 555           → 사본은 755, main 불변, git worktree remove 로 지워짐
#   (X20) main 의 .claude 가 끊어진 링크    → 링크를 넣고 [2] WARN, status clean
#   (X21) .secrets 를 일부만 복사하고 실패   → 불완전한 사본 없음, 재실행이 다시 복사
#   (X22) .secrets 이름 변경 전 강제 종료    → 임시 사본이 status 에 드러나지 않음, 재실행이 완료
#   (X23) main 의 .secrets 가 읽기 전용·링크 → 사본은 700, 링크는 링크로 복사
# 제외 목록 등록(6단계, X 와 같은 픽스처. "등록"은 main 의 .git/info/exclude 에 이름 한 줄):
#   (Y1·Y2) 추적하는 .harness·.secrets 를 지우고 재실행 → 다시 복사, 등록하지 않음
#   (Y3)  등록 전에 끊긴 상태에서 재실행    → 후보 9개 등록, status clean
#   (Y4)  Y3 + main 의 미추적 CLAUDE.md 삭제 → 등록하지 않고 status 에 남음
#   (Y5)  Y3 + 추적 파일 수정               → 후보 등록, status 는 그 수정만
#   (Y6)  추적·무시 항목, 내용이 모두 무시되는 폴더, 후보가 아닌 파일 → 등록하지 않음
#   (Y7)  .claude/settings.json 만 추적      → .claude 를 등록하지 않아 새 파일이 드러남
#   (Y8)  제외 목록 끝에 개행 없음           → 기존 패턴 유지, 새 항목은 별도 줄, 재실행해도 같음
#   (Y9)  .git/info 없음                     → 등록할 것이 있을 때만 만듦
#   (Y12) .gitignore 의 !/.mcp.json          → 등록하되 status 에 남음
#   (Y13) git 확인 실패, 제외 목록을 만들 수 없음 → 종료 코드 1
#   (Y14) main 의 .claude 가 끊어진 링크      → 넣은 링크도 등록
#   (Y15) 5단계에서 멈춤                    → 넣은 항목은 등록, 종료 코드 유지
#   (Y16) TERM·HUP·INT 로 끝남              → 넣은 항목은 등록, 신호의 종료 코드 유지
#   (Y17) info/ 없이 .claude 복사 실패      → 새 제외 목록의 권한은 umask 를 따름
# 하네스 원본 저장소 형태(src/·scripts/ 커밋, 루트 하네스는 self-sync, config.git.baseBranch=integ,
# main current_topic=other). 이 저장소 밖(배포 대상)에서 실행하면 SKIP 한다:
#   (A)  최초 프로비저닝                 → 네 항목 실파일·base 의 src/ 내용, main 불변, 공용 exclude 불변,
#                                          격리 확인이 대상 토픽, status clean, settings.local.json 복사, 표식,
#                                          main·worktree 상태 파일의 토픽 baseBranch=integ
#   (B)  A 뒤 재실행                     → 1b 건너뜀
#   (B2) A 뒤 --base other-branch 재실행 → 종료 코드 3(기록 integ 와 충돌), worktree 와 브랜치 HEAD 유지
#   (H)  DEV_CONTEXT_PATH 미끼 파일       → base=integ, 미끼 불변
#   (I)  A 뒤 current_topic·status 변경   → current_topic 이 대상 토픽으로, 대상 토픽 항목과 config 유지
#   (F)  표식 없는 worktree 의 .claude 링크 → 종료 코드 1, teardown 안내, 표식 없음, main 불변
#   (G)  worktree 에 다른 settings.local.json 만 있음 → 실파일화, main 것으로 덮어씀
#   (G2) worktree settings.local.json 이 main 파일 링크 → 실파일로 교체, main 파일 불변
#   (J)  A 뒤 .agents 만 링크            → 종료 코드 1, teardown 안내, main 불변
#   (K)  커밋된 루트 CLAUDE.md ≠ src/CLAUDE.md → worktree CLAUDE.md 는 HEAD 내용
#   (M)  루트 CLAUDE.md 미추적(/CLAUDE.md 무시) → worktree CLAUDE.md 는 src/CLAUDE.md 실파일
#   (N)  A 뒤 표식 삭제 + CLAUDE.md 스테이징 변경 → HEAD 내용으로 복원, 표식 재생성
#   (Y10) .gitignore 가 다섯 항목을 무시     → 제외 목록 불변, status clean
#   (Y11) .gitignore 에 다섯 항목 패턴 없음  → 다섯 항목은 등록하지 않고 .mcp.json 만 등록(재실행 포함)
# FAIL 이 하나라도 있으면 exit 1.

set -uo pipefail
# CDPATH 가 있으면 상대 경로의 cd 가 다른 폴더로 가고 경로를 출력한다.
unset CDPATH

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

# --- 가짜 uv: 하네스 Python 환경 설치를 네트워크와 사용자의 uv 없이 시험한다 ---
# 이 파일은 프로젝트에도 배포되므로 저장소 scripts/ 의 도우미를 쓰지 않는다.
# FAKE_UV_FAIL=1 이면 아무것도 만들지 않고 실패한다.
# FAKE_UV_ABORT=1 이면 .venv 의 일부만(.gitignore 없이) 만들고 자신을 부른 setup.sh 를 강제 종료한다.
FAKEBIN="$WORK/fakebin"
mkdir -p "$FAKEBIN"
cat > "$FAKEBIN/uv" <<'FAKE_UV'
#!/bin/bash
venv="$UV_PROJECT_ENVIRONMENT"
mkdir -p "$venv/bin"
if [ "${FAKE_UV_FAIL:-}" = 1 ]; then echo "fake uv: failed" >&2; exit 1; fi
if [ "${FAKE_UV_ABORT:-}" = 1 ]; then
  : > "$venv/partial-file"
  pid=$PPID; targets=''
  while [ "$pid" -gt 1 ]; do
    line="$(ps -o ppid=,command= -p "$pid")" || break
    case "$line" in *runtime/setup.sh*) ;; *) break ;; esac
    targets="$pid $targets"
    pid="$(printf '%s\n' "$line" | awk '{ print $1 }')"
  done
  [ -z "$targets" ] || kill -9 $targets
  exit 1
fi
printf '#!/bin/bash\ncd "$(dirname "$0")/.." && printf %%s "$(pwd -P)"\n' > "$venv/bin/python"
chmod +x "$venv/bin/python"
printf 'home = /fake\n' > "$venv/pyvenv.cfg"
printf '*\n' > "$venv/.gitignore"
FAKE_UV
chmod +x "$FAKEBIN/uv"
PATH="$FAKEBIN:$PATH"
# uv 가 없는 PATH
NOUV="$WORK/nouv"
mkdir -p "$NOUV"
ln -s "$(command -v node)" "$NOUV/node"
NOUV_PATH="$NOUV:/usr/bin:/bin:/usr/sbin:/sbin"

RT=.harness/runtime
venv_ready() { ( cd "$1/$RT" && cat pyproject.toml uv.lock .python-version definition.sha256 .venv/pyvenv.cfg | cmp -s - .venv/harness-definition ); }
# tree_of <dir> — 폴더의 경로·링크·내용 요약 (전후 비교용)
tree_of() { ( cd "$1" && find . | LC_ALL=C sort && find . -type l -exec readlink {} \; && find . -type f -exec shasum -a 256 {} + | LC_ALL=C sort ); }
# count_setup <setup.sh> — setup.sh 가 불릴 때마다 $SETUP_CALLS 에 한 줄을 남기게 한다
count_setup() {
  { head -n 1 "$1"; printf '[ -z "${SETUP_CALLS:-}" ] || echo x >> "$SETUP_CALLS"\n'; tail -n +2 "$1"; } > "$WORK/counted-setup" && cat "$WORK/counted-setup" > "$1"
}
setup_calls_are() { [ "$(grep -c x "$1/calls" 2>/dev/null || true)" = "$2" ] || [ "$2" = 0 -a ! -e "$1/calls" ]; }
# repair_warning <file> <prefix> <cause> <worktree> — 접두로 시작하는 줄이 하나이고 원인과 복구 명령을 담는다
repair_warning() {
  [ "$(grep -cF -- "$2" "$1")" = 1 ] && grep -F -- "$2" "$1" | grep -F -- "$3" | grep -qF -- "run: bash '$(cd "$4" && pwd -P)/$RT/setup.sh'"
}
# aborted_install_hidden <worktree> — 끊긴 설치의 파일이 있고, .venv/.gitignore 없이도 git status 에 안 보인다
aborted_install_hidden() {
  [ -e "$1/$RT/.venv/partial-file" ] && [ ! -e "$1/$RT/.venv/.gitignore" ] && grep -qxF .venv "$1/$RT/.gitignore" &&
    ! git -C "$1" status --porcelain --untracked-files=all | grep -qF "$RT/.venv"
}
absent() { [ ! -e "$1" ] && [ ! -L "$1" ]; }

# check <name> <command...> — 명령이 0으로 끝나면 PASS.
check() {
  local name="$1"; shift
  if "$@"; then pass "$name"; else fail "$name"; fi
}

# maintenance.auto=false: 커밋 뒤 백그라운드 maintenance가 .git/objects/maintenance.lock을 만들었다 지워 .git 복사가 실패하는 것을 막는다
git_q() { git -c init.defaultBranch=main -c maintenance.auto=false "$@" >/dev/null 2>&1; }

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
      topics: { [topic]: {
        phase: "plan", status: "confirmed",
        spec: `docs/topics/${topic}/spec.md`,
        plan: `docs/topics/${topic}/implementation-plan.md`,
        localDir: `docs/_local/topics/${topic}`,
      } },
      config: {},
    }
    if (base !== "-") ctx.config.git = { baseBranch: base }
    require("fs").writeFileSync(file, JSON.stringify(ctx, null, 2) + "\n")
  ' "$file" "$TOPIC" "$current" "$base"
}

# write_topic_docs <dir> — 추적 토픽 폴더의 세 문서(스펙·계획·결정 기록)를 만든다(커밋하지 않음).
write_topic_docs() {
  mkdir -p "$1/docs/topics/$TOPIC"
  printf '# spec\n' > "$1/docs/topics/$TOPIC/spec.md"
  printf '# plan\n' > "$1/docs/topics/$TOPIC/implementation-plan.md"
  printf '# Spec Decisions\n' > "$1/docs/topics/$TOPIC/spec-decisions.md"
}

# write_local_dir <dir> — hub 의 로컬 토픽 폴더(리뷰 보고서)를 만든다.
write_local_dir() {
  mkdir -p "$1/docs/_local/topics/$TOPIC"
  printf '# review\n' > "$1/docs/_local/topics/$TOPIC/spec-review-260101000000.md"
}

# make_deployed_fixture <dir> <baseBranch|-> <current_topic> [docs]
# 배포 대상 형태: .claude·.harness·docs/_local 은 git 무시, 추적 파일은 README 와 토픽 문서.
# docs: all(기본, 세 문서 커밋) | no-plan(계획은 작업 트리에만) — 로컬 폴더는 항상 만든다.
make_deployed_fixture() {
  local dir="$1" base="$2" current="$3" docs="${4:-all}"
  init_repo "$dir"
  printf '.claude/\n.harness/\ndocs/_local/\n' > "$dir/.gitignore"
  printf '# fixture\n' > "$dir/README.md"
  write_topic_docs "$dir"
  git -C "$dir" add .gitignore README.md "docs/topics/$TOPIC/spec.md" "docs/topics/$TOPIC/spec-decisions.md"
  if [ "$docs" = all ]; then git -C "$dir" add "docs/topics/$TOPIC/implementation-plan.md"; fi
  git_q -C "$dir" commit -q -m init
  mkdir -p "$dir/.claude" "$dir/.harness"
  printf '{}\n' > "$dir/.claude/settings.json"
  cp -R "$HARNESS_ROOT/.harness/scripts" "$dir/.harness/scripts"
  write_dev_context "$dir/docs/_local/dev-context.json" "$current" "$base"
  write_local_dir "$dir"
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
# topic_base_is <dev-context.json> <value|-> — 토픽 baseBranch 값(- 는 기록 없음: 키 없음·null·빈 값).
topic_base_is() {
  [ "$(node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    const t = c.topics[process.argv[2]] || {}
    const v = t.baseBranch
    process.stdout.write(v === undefined || v === null || v === "" ? "-" : String(v))
  ' "$1" "$TOPIC")" = "$2" ]
}

# --- (C) 배포 대상, config.git.baseBranch=integ, --base 생략 ---
# develop 브랜치는 만들지 않는다: 설정을 못 읽고 develop 으로 떨어지면 브랜치 확인에서 실패한다.
FIX="$WORK/c/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
run_prov "$WORK/c/out" "$TOPIC" "$FIX"
WT="$(wt_of "$FIX" "$TOPIC")"
check "C exit code 0" rc_is "$WORK/c/out" 0
check "C base=integ" stdout_has "$WORK/c/out" "[wf-worktree-context] base=integ branch="
link_to() { [ -L "$1" ] && [ "$(readlink "$1")" = "$2" ]; }
same_file_c() { cmp -s "$1" "$2"; }
real_dir() { [ -d "$1" ] && [ ! -L "$1" ]; }
check "C .claude is a real directory" real_dir "$WT/.claude"
check "C .claude content equals main" test "$(tree_of "$FIX/.claude")" = "$(tree_of "$WT/.claude")"
check "C .harness is a real directory" real_dir "$WT/.harness"
check "C isolation probe is the target topic" probe_is "$WORK/c/out" "$TOPIC"
check "C main current_topic unchanged" main_topic_is "$FIX" other
check "C main topic baseBranch pinned to integ" topic_base_is "$FIX/docs/_local/dev-context.json" integ
check "C worktree state copy has baseBranch integ" topic_base_is "$WT/docs/_local/dev-context.json" integ

# --- (p1) 세 문서가 base 에 커밋됨 → 체크아웃으로 받고 로컬 폴더만 복사 ---
check "p1 topic docs checked out" test -f "$WT/docs/topics/$TOPIC/spec.md" -a -f "$WT/docs/topics/$TOPIC/implementation-plan.md" -a -f "$WT/docs/topics/$TOPIC/spec-decisions.md"
check "p1 local topic folder copied" same_file_c "$FIX/docs/_local/topics/$TOPIC/spec-review-260101000000.md" "$WT/docs/_local/topics/$TOPIC/spec-review-260101000000.md"
WT_LOCAL="$WT/docs/_local"
check "p1 no old stage folders" test ! -e "$WT_LOCAL/backlog" -a ! -e "$WT_LOCAL/active" -a ! -e "$WT_LOCAL/done"
# --- (p6) 격리 확인·status clean ---
check "p6 isolation probe is the target topic" probe_is "$WORK/c/out" "$TOPIC"
check "p6 worktree status clean" test -z "$(git -C "$WT" status --porcelain)"

# --- (p4) worktree 가 있으면 커밋 확인 없이 재프로비저닝 (멱등) ---
printf 'hub edit\n' >> "$FIX/docs/topics/$TOPIC/implementation-plan.md"
run_prov "$WORK/p4/out" "$TOPIC" "$FIX"
check "p4 exit code 0 with uncommitted hub plan" rc_is "$WORK/p4/out" 0
git -C "$FIX" checkout -q -- "docs/topics/$TOPIC/implementation-plan.md"

# --- (C2) C 뒤 worktree .harness 를 main 링크로 바꿔 재실행 (blocker-2 회귀 재현) ---
# 격리 확인은 상태 파일을 지정하지 않으므로 링크를 거친 스크립트 위치가 main 상태 파일을 읽어야 한다.
rm -rf "$WT/.harness"
ln -s "$FIX/.harness" "$WT/.harness"
run_prov "$WORK/c2/out" "$TOPIC" "$FIX"
check "C2 exit code 0" rc_is "$WORK/c2/out" 0
check "C2 isolation probe exposes main state through the .harness link" probe_is "$WORK/c2/out" other

# --- (p2) 계획이 base 에 커밋되지 않음 → worktree 를 만들지 않고 정지 ---
FIX="$WORK/p2c/repo"
make_deployed_fixture "$FIX" integ other no-plan
git -C "$FIX" branch integ
run_prov "$WORK/p2c/out" "$TOPIC" "$FIX"
check "p2 exit code 3" rc_is "$WORK/p2c/out" 3
check "p2 stderr names the plan path" stderr_has "$WORK/p2c/out" "docs/topics/$TOPIC/implementation-plan.md"
check "p2 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"
check "p2 main topic baseBranch not recorded" topic_base_is "$FIX/docs/_local/dev-context.json" -

# --- (p3) 커밋 뒤 hub 에서 계획 수정 → 정지 ---
FIX="$WORK/p3/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
printf 'hub edit\n' >> "$FIX/docs/topics/$TOPIC/implementation-plan.md"
run_prov "$WORK/p3/out" "$TOPIC" "$FIX"
check "p3 exit code 3" rc_is "$WORK/p3/out" 3
check "p3 stderr has not-committed" stderr_has "$WORK/p3/out" "not-committed"
check "p3 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"
check "p3 main topic baseBranch not recorded" topic_base_is "$FIX/docs/_local/dev-context.json" -

# --- (p7) 계획 필드가 비어 있음 → field-not-set 으로 정지 ---
FIX="$WORK/p7/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
node -e '
  const fs = require("fs"); const [f, t] = process.argv.slice(1)
  const c = JSON.parse(fs.readFileSync(f, "utf8")); c.topics[t].plan = ""
  fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n")
' "$FIX/docs/_local/dev-context.json" "$TOPIC"
run_prov "$WORK/p7/out" "$TOPIC" "$FIX"
check "p7 exit code 3" rc_is "$WORK/p7/out" 3
check "p7 stderr has field-not-set" stderr_has "$WORK/p7/out" "field-not-set"
check "p7 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"

# --- (p8) 커밋 확인 스크립트가 실행되지 못함 → 실행 실패 안내로 정지 ---
FIX="$WORK/p8/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
rm -f "$FIX/.harness/scripts/topic-docs.js"
run_prov "$WORK/p8/out" "$TOPIC" "$FIX"
check "p8 exit code 3" rc_is "$WORK/p8/out" 3
check "p8 stderr says check failed to run" stderr_has "$WORK/p8/out" "topic-docs check failed to run"
check "p8 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"

# --- (p5) hub 에 로컬 폴더 없음 → 빈 docs/_local/topics/ 만 만들고 성공 ---
FIX="$WORK/p5/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
rm -rf "$FIX/docs/_local/topics"
run_prov "$WORK/p5/out" "$TOPIC" "$FIX"
check "p5 exit code 0" rc_is "$WORK/p5/out" 0
check "p5 empty local topics folder" test -d "$(wt_of "$FIX" "$TOPIC")/docs/_local/topics" -a ! -e "$(wt_of "$FIX" "$TOPIC")/docs/_local/topics/$TOPIC"

# --- 상태 사본 범위 (S1–S4) ---
# add_topic <dev-context.json> <name> — 다른 토픽 항목을 추가한다.
add_topic() {
  node -e '
    const fs = require("fs"); const [f, t] = process.argv.slice(1)
    const c = JSON.parse(fs.readFileSync(f, "utf8"))
    c.topics[t] = { phase: "spec", status: "drafting", spec: `docs/topics/${t}/spec.md` }
    fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n")
  ' "$1" "$2"
}
# set_current <dev-context.json> <name> — current_topic 을 직접 바꾼다(CLI 를 거치지 않음).
set_current() {
  node -e '
    const fs = require("fs"); const [f, t] = process.argv.slice(1)
    const c = JSON.parse(fs.readFileSync(f, "utf8")); c.current_topic = t
    fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n")
  ' "$1" "$2"
}
# topic_keys <dev-context.json> — 정렬한 topics 키를 쉼표로 출력한다.
topic_keys() {
  node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    process.stdout.write(Object.keys(c.topics).sort().join(","))
  ' "$1"
}
keys_are() { [ "$(topic_keys "$1")" = "$2" ]; }
# current_is <dev-context.json> <value> — current_topic 원값(null 은 빈 문자열).
current_is() {
  [ "$(node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    process.stdout.write(c.current_topic === null || c.current_topic === undefined ? "" : String(c.current_topic))
  ' "$1")" = "$2" ]
}

FIX="$WORK/s/repo"
make_deployed_fixture "$FIX" integ other-topic
git -C "$FIX" branch integ
MDC="$FIX/docs/_local/dev-context.json"
add_topic "$MDC" other-topic
WT="$(wt_of "$FIX" "$TOPIC")"
WDC="$WT/docs/_local/dev-context.json"

# --- (S1) 최초 프로비저닝: 사본에 대상 토픽만 남김, main 불변 ---
run_prov "$WORK/s/out-s1" "$TOPIC" "$FIX"
check "S1 exit code 0" rc_is "$WORK/s/out-s1" 0
check "S1 worktree copy keeps only the target topic" keys_are "$WDC" "$TOPIC"
check "S1 worktree current_topic is the target topic" current_is "$WDC" "$TOPIC"
check "S1 worktree copy keeps config.git.baseBranch integ" test "$(DEV_CONTEXT_PATH="$WDC" node "$FIX/.harness/scripts/dev-context.js" read --field=config.git.baseBranch)" = integ
check "S1 main topics unchanged" keys_are "$MDC" "$TOPIC,other-topic"
check "S1 main current_topic unchanged" current_is "$MDC" other-topic
check "S1 stdout has scoped line" stdout_has "$WORK/s/out-s1" "[5] state copy scoped to $TOPIC"

# --- (S1b) worktree 에서 토픽 제거 → current_topic 이 null ---
cp "$WDC" "$WORK/s/s1-copy.json"
DEV_CONTEXT_PATH="$WORK/s/s1-copy.json" node "$WT/.harness/scripts/dev-context.js" remove-topic --topic="$TOPIC"
check "S1b current_topic is null after removing the topic" test -z "$(DEV_CONTEXT_PATH="$WORK/s/s1-copy.json" node "$WT/.harness/scripts/dev-context.js" read --field=current_topic)"

# --- (S2) 기존 worktree 재실행이 다른 토픽을 정리 ---
add_topic "$WDC" other-topic
set_current "$WDC" other-topic
run_prov "$WORK/s/out-s2" "$TOPIC" "$FIX"
check "S2 exit code 0" rc_is "$WORK/s/out-s2" 0
check "S2 worktree copy keeps only the target topic" keys_are "$WDC" "$TOPIC"
check "S2 worktree current_topic is the target topic" current_is "$WDC" "$TOPIC"

# --- (S3) 옛 .harness 사본(scope-topic 없음)에서도 hub CLI 로 정리, 사본은 그대로 ---
sed 's/case '"'"'scope-topic'"'"':/case '"'"'scope-topic-absent'"'"':/' "$WT/.harness/scripts/dev-context.js" > "$WORK/s/old-dev-context.js"
cp "$WORK/s/old-dev-context.js" "$WT/.harness/scripts/dev-context.js"
check "S3 fixture: worktree .harness copy lacks scope-topic" test "$(grep -c "case 'scope-topic':" "$WT/.harness/scripts/dev-context.js")" = 0
check "S3 fixture: scope-topic case renamed in the copy" test "$(grep -c "case 'scope-topic-absent':" "$WT/.harness/scripts/dev-context.js")" = 1
add_topic "$WDC" other-topic
rm -rf "$WORK/s/harness-before"
cp -R "$WT/.harness" "$WORK/s/harness-before"
run_prov "$WORK/s/out-s3" "$TOPIC" "$FIX"
check "S3 exit code 0" rc_is "$WORK/s/out-s3" 0
check "S3 worktree copy keeps only the target topic" keys_are "$WDC" "$TOPIC"
check "S3 isolation probe is the target topic" probe_is "$WORK/s/out-s3" "$TOPIC"
same_tree() { local d; d="$(diff -r "$1" "$2")" && [ -z "$d" ]; }
check "S3 old .harness copy unchanged" same_tree "$WORK/s/harness-before" "$WT/.harness"

# --- (S4) worktree 사본에 대상 토픽이 없음 → 종료 코드 3, 사본 불변 ---
DEV_CONTEXT_PATH="$WDC" node "$FIX/.harness/scripts/dev-context.js" remove-topic --topic="$TOPIC"
cp "$WDC" "$WORK/s/s4.before"
run_prov "$WORK/s/out-s4" "$TOPIC" "$FIX"
check "S4 exit code 3" rc_is "$WORK/s/out-s4" 3
check "S4 stderr has not found" stderr_has "$WORK/s/out-s4" "scope-topic: topic '$TOPIC' not found"
check "S4 worktree copy unchanged" same_file_c "$WORK/s/s4.before" "$WDC"
check "S4 no provisioned line" sh -c '! grep -qF "[wf-worktree-context] provisioned:" "$1/stdout"' _ "$WORK/s/out-s4"

# --- (S5) docs/_local 경로가 main 링크인 worktree → 종료 코드 1, main 상태 파일 불변 ---
# s5_case <case> <linked item> — 정상 프로비저닝 뒤 그 항목을 main 쪽 같은 경로로 가리키는 링크로 바꾸고 재실행한다.
s5_case() {
  local c="$1" item="$2" fix wt mdc
  fix="$WORK/$c/repo"
  make_deployed_fixture "$fix" integ other-topic
  git -C "$fix" branch integ
  mdc="$fix/docs/_local/dev-context.json"
  add_topic "$mdc" other-topic
  wt="$(wt_of "$fix" "$TOPIC")"
  run_prov "$WORK/$c/out-first" "$TOPIC" "$fix"
  rm -rf "${wt:?}/$item"
  ln -s "$fix/$item" "$wt/$item"
  cp "$mdc" "$WORK/$c/main.before"
  run_prov "$WORK/$c/out" "$TOPIC" "$fix"
  check "$c first run exit code 0" rc_is "$WORK/$c/out-first" 0
  check "$c exit code 1" rc_is "$WORK/$c/out" 1
  check "$c stderr names the link" stderr_has "$WORK/$c/out" "[5] symlink found: $item — run teardown, then provision again"
  check "$c main state file unchanged" same_file_c "$WORK/$c/main.before" "$mdc"
  check "$c main keeps the other topic" keys_are "$mdc" "$TOPIC,other-topic"
}
s5_case s5a docs/_local
s5_case s5b docs/_local/dev-context.json

# --- 의존성 설치 (R0–R10): 스텁 패키지 관리자와 제한 PATH ---
# 스텁은 이름과 인자를 STUB_LOG 에 한 줄로 남기고 STUB_RC(기본 0)로 끝난다. 파일은 만들지 않는다.
STUB_ALL="$WORK/stub-bin"
STUB_NOBUN="$WORK/stub-nobun"
TOOLS_BIN="$WORK/tools-bin"
mkdir -p "$STUB_ALL" "$STUB_NOBUN" "$TOOLS_BIN"
for pm in pnpm npm yarn bun; do
  cat > "$STUB_ALL/$pm" <<'STUB'
#!/bin/sh
printf '%s %s\n' "$(basename "$0")" "$*" >> "$STUB_LOG"
exit "${STUB_RC:-0}"
STUB
  chmod +x "$STUB_ALL/$pm"
  if [ "$pm" != bun ]; then cp "$STUB_ALL/$pm" "$STUB_NOBUN/$pm"; fi
done
ln -s "$(command -v node)" "$TOOLS_BIN/node"
ln -s "$(command -v git)" "$TOOLS_BIN/git"
restricted_path() { printf '%s:%s:/usr/bin:/bin' "$1" "$TOOLS_BIN"; }

# run_prov_path <stub dir> <outdir> <topic> <main> [args...] — 제한 PATH 로 실행, 스텁 로그는 <outdir>/stub.log.
run_prov_path() {
  local stub="$1" out="$2" topic="$3" main="$4"; shift 4
  mkdir -p "$out"
  : > "$out/stub.log"
  env PATH="$(restricted_path "$stub")" STUB_LOG="$out/stub.log" "$BASH" "$PROVISION" "$topic" --main "$main" "$@" >"$out/stdout" 2>"$out/stderr"
  printf '%s\n' "$?" > "$out/rc"
}

# make_pm_fixture <dir> <tracked files...> — 배포 대상 픽스처에 package.json 과 지정 파일을 커밋하고 integ 를 만든다.
make_pm_fixture() {
  local dir="$1" f; shift
  make_deployed_fixture "$dir" integ other
  printf '{}\n' > "$dir/package.json"
  git -C "$dir" add package.json
  for f in "$@"; do
    mkdir -p "$(dirname "$dir/$f")"
    printf 'lockfile fixture\n' > "$dir/$f"
    git -C "$dir" add "$f"
  done
  git_q -C "$dir" commit -q -m pm
  git -C "$dir" branch integ
}

# stub_log_is <outdir> <expected> — 스텁 로그 전체가 정확히 expected(빈 값이면 로그 없음).
stub_log_is() {
  if [ -z "$2" ]; then [ ! -s "$1/stub.log" ]; else [ "$(cat "$1/stub.log")" = "$2" ]; fi
}
no_warn() { ! grep -q '^\[7\] WARN ' "$1/stderr"; }
no_step8() { ! grep -qF '[8]' "$1/stdout" && ! grep -qF '[8]' "$1/stderr"; }
# expect_warn <outdir> <fragment...> — [7] WARN 줄이 정확히 한 줄이고 모든 조각을 포함한다.
expect_warn() {
  local out="$1" line frag; shift
  [ "$(grep -c '^\[7\] WARN ' "$out/stderr")" = 1 ] || return 1
  line="$(grep '^\[7\] WARN ' "$out/stderr")"
  for frag in "$@"; do
    case "$line" in *"$frag"*) ;; *) return 1 ;; esac
  done
}

# r_case <case> <stub dir> <tracked files...> — 픽스처를 만들고 실행한다. FIX·WT·OUT 을 둔다.
r_case() {
  local c="$1" stub="$2"; shift 2
  FIX="$WORK/r/$c/repo"
  make_pm_fixture "$FIX" "$@"
  WT="$(wt_of "$FIX" "$TOPIC")"
  OUT="$WORK/r/$c/out"
  run_prov_path "$stub" "$OUT" "$TOPIC" "$FIX"
}

# (R0) package.json 없음
FIX="$WORK/r/r0/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
OUT="$WORK/r/r0/out"
run_prov_path "$STUB_ALL" "$OUT" "$TOPIC" "$FIX"
check "R0 exit code 0" rc_is "$OUT" 0
check "R0 no package manager call" stub_log_is "$OUT" ""
check "R0 stdout has no package.json" stdout_has "$OUT" "[7] no package.json — install skip"
check "R0 no [8]" no_step8 "$OUT"

for spec in "r1|pnpm-lock.yaml|pnpm install --frozen-lockfile" \
            "r2|package-lock.json|npm ci" \
            "r3|yarn.lock|yarn install --frozen-lockfile" \
            "r4a|bun.lock|bun install --frozen-lockfile" \
            "r4b|bun.lockb|bun install --frozen-lockfile"; do
  c="${spec%%|*}"; rest="${spec#*|}"; lock="${rest%%|*}"; expected="${rest#*|}"
  r_case "$c" "$STUB_ALL" "$lock"
  check "$c exit code 0" rc_is "$OUT" 0
  check "$c stub log is exactly: $expected" stub_log_is "$OUT" "$expected"
  check "$c stdout has done line" stdout_has "$OUT" "[7] $expected done"
  check "$c no WARN" no_warn "$OUT"
  check "$c worktree status clean" test -z "$(git -C "$WT" status --porcelain)"
  check "$c no [8]" no_step8 "$OUT"
done

# (R4c) bun.lock·bun.lockb 둘 다 → 같은 관리자라 한 번만
r_case r4c "$STUB_ALL" bun.lock bun.lockb
check "R4c exit code 0" rc_is "$OUT" 0
check "R4c stub log is one bun call" stub_log_is "$OUT" "bun install --frozen-lockfile"
check "R4c no WARN" no_warn "$OUT"
check "R4c no [8]" no_step8 "$OUT"

# (R5) lockfile 없음
r_case r5 "$STUB_ALL"
check "R5 exit code 0" rc_is "$OUT" 0
check "R5 no package manager call" stub_log_is "$OUT" ""
check "R5 one WARN with reason and guidance" expect_warn "$OUT" "no tracked lockfile" "install skipped" "Install dependencies manually in $WT"
check "R5 no [8]" no_step8 "$OUT"

# (R6) 관리자 둘
r_case r6 "$STUB_ALL" pnpm-lock.yaml package-lock.json
check "R6 exit code 0" rc_is "$OUT" 0
check "R6 no package manager call" stub_log_is "$OUT" ""
check "R6 one WARN with reason and guidance" expect_warn "$OUT" "more than one package manager" "pnpm-lock.yaml" "package-lock.json" "install skipped" "install manually in $WT"
check "R6 no [8]" no_step8 "$OUT"

# (R7) bun 명령 없음
if env PATH="$(restricted_path "$STUB_NOBUN")" sh -c 'command -v bun' >/dev/null 2>&1; then
  printf 'SKIP R7 (bun found on the restricted PATH)\n'
else
  r_case r7 "$STUB_NOBUN" bun.lock
  check "R7 exit code 0" rc_is "$OUT" 0
  check "R7 no package manager call" stub_log_is "$OUT" ""
  check "R7 one WARN with reason and guidance" expect_warn "$OUT" "bun not found in PATH" "install skipped" "run in $WT: bun install --frozen-lockfile"
  check "R7 no [8]" no_step8 "$OUT"
fi

# (R8) 고정 설치 실패 → WARN 후 계속
FIX="$WORK/r/r8/repo"
make_pm_fixture "$FIX" package-lock.json
WT="$(wt_of "$FIX" "$TOPIC")"
OUT="$WORK/r/r8/out"
mkdir -p "$OUT"; : > "$OUT/stub.log"
env PATH="$(restricted_path "$STUB_ALL")" STUB_LOG="$OUT/stub.log" STUB_RC=1 "$BASH" "$PROVISION" "$TOPIC" --main "$FIX" >"$OUT/stdout" 2>"$OUT/stderr"
printf '%s\n' "$?" > "$OUT/rc"
check "R8 exit code 0" rc_is "$OUT" 0
check "R8 stub log is npm ci" stub_log_is "$OUT" "npm ci"
check "R8 one WARN with rerun, update and commit guidance" expect_warn "$OUT" "npm ci failed" "run it in $WT to see the error" "run npm install there" "commit the updated lockfile"
check "R8 later steps ran (isolation probe)" stdout_has "$OUT" "=== isolation probe"
check "R8 provisioned line" stdout_has "$OUT" "[wf-worktree-context] provisioned:"
check "R8 no [8]" no_step8 "$OUT"

# (R9) #118 잔여물: 추적되지 않는 pnpm-lock.yaml 은 판별에 쓰지 않고 지우지 않는다
r_case r9 "$STUB_ALL" package-lock.json
check "R9 first run exit code 0" rc_is "$OUT" 0
printf 'leftover lockfile\n' > "$WT/pnpm-lock.yaml"
cp "$WT/pnpm-lock.yaml" "$WORK/r/r9/leftover.before"
OUT="$WORK/r/r9/out2"
run_prov_path "$STUB_ALL" "$OUT" "$TOPIC" "$FIX"
status_section_has() { awk '/^=== worktree git status/{f=1; next} f' "$1/stdout" | grep -qxF -- "$2"; }
check "R9 rerun exit code 0" rc_is "$OUT" 0
check "R9 rerun stub log is exactly npm ci" stub_log_is "$OUT" "npm ci"
check "R9 leftover file unchanged" same_file_c "$WORK/r/r9/leftover.before" "$WT/pnpm-lock.yaml"
check "R9 git status shows the untracked leftover" status_section_has "$OUT" "?? pnpm-lock.yaml"
check "R9 no WARN" no_warn "$OUT"
check "R9 no [8]" no_step8 "$OUT"

# (R10a) 후보 이름의 디렉터리와 루트 yarn.lock
r_case r10a "$STUB_ALL" package-lock.json/example yarn.lock
check "R10a exit code 0" rc_is "$OUT" 0
check "R10a stub log is yarn only" stub_log_is "$OUT" "yarn install --frozen-lockfile"
check "R10a no WARN" no_warn "$OUT"
check "R10a no [8]" no_step8 "$OUT"

# (R10b) 후보 이름의 디렉터리만
r_case r10b "$STUB_ALL" package-lock.json/example
check "R10b exit code 0" rc_is "$OUT" 0
check "R10b no package manager call" stub_log_is "$OUT" ""
check "R10b one WARN like R5" expect_warn "$OUT" "no tracked lockfile" "install skipped" "Install dependencies manually in $WT"
check "R10b no [8]" no_step8 "$OUT"

# (R11) zsh 에서도 설치 명령을 인자 목록으로 실행한다(단어 분리에 의존하지 않음).
# provision.sh 의 detect_lockfiles·install_deps 만 떼어 zsh 로 R2 worktree(package-lock.json)에 실행한다.
if command -v zsh >/dev/null 2>&1; then
  OUT="$WORK/r/r11"
  mkdir -p "$OUT"
  : > "$OUT/stub.log"
  awk '/^detect_lockfiles\(\) \{$/,/^}$/; /^install_deps\(\) \{$/,/^}$/' "$PROVISION" > "$OUT/fns.sh"
  check "R11 fixture: both functions extracted" test "$(grep -cE '^(detect_lockfiles|install_deps)\(\) \{$' "$OUT/fns.sh")" = 2
  check "R11 fixture: both function bodies closed" test "$(grep -c '^}$' "$OUT/fns.sh")" = 2
  env PATH="$(restricted_path "$STUB_ALL")" STUB_LOG="$OUT/stub.log" WT="$(wt_of "$WORK/r/r2/repo" "$TOPIC")" \
    zsh -c 'set -eu; source "$1"; detect_lockfiles; install_deps' _ "$OUT/fns.sh" >"$OUT/stdout" 2>"$OUT/stderr"
  printf '%s\n' "$?" > "$OUT/rc"
  check "R11 zsh exit code 0" rc_is "$OUT" 0
  check "R11 zsh stub log is exactly: npm ci" stub_log_is "$OUT" "npm ci"
  check "R11 zsh stdout has done line" stdout_has "$OUT" "[7] npm ci done"
  check "R11 zsh no WARN" no_warn "$OUT"
else
  printf 'SKIP R11 (zsh not installed)\n'
fi

# --- (D) config.git.baseBranch 없음 → 기본값 없이 정지 ---
# develop 브랜치가 있어도 develop 으로 떨어지지 않아야 한다.
FIX="$WORK/d/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
run_prov "$WORK/d/out" "$TOPIC" "$FIX"
check "D exit code 3" rc_is "$WORK/d/out" 3
check "D stderr has base not configured" stderr_has "$WORK/d/out" "resolve-base: base branch not configured"
check "D stderr has /flow-setup git guidance" stderr_has "$WORK/d/out" "/flow-setup git"
check "D no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"
check "D main topic baseBranch not recorded" topic_base_is "$FIX/docs/_local/dev-context.json" -

# --- (E) --base 가 설정값보다 우선 ---
FIX="$WORK/e/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
git -C "$FIX" branch other-branch
run_prov "$WORK/e/out" "$TOPIC" "$FIX" --base other-branch
check "E exit code 0" rc_is "$WORK/e/out" 0
check "E base=other-branch" stdout_has "$WORK/e/out" "[wf-worktree-context] base=other-branch branch="
check "E main topic baseBranch pinned to other-branch" topic_base_is "$FIX/docs/_local/dev-context.json" other-branch

# --- (P) 설정한 base 가 없는 브랜치 → 고정하지 않고 정지, 올바른 --base 재실행은 성공 ---
FIX="$WORK/p/repo"
make_deployed_fixture "$FIX" no-such-branch other
git -C "$FIX" branch integ
run_prov "$WORK/p/out" "$TOPIC" "$FIX"
check "P exit code 2" rc_is "$WORK/p/out" 2
check "P stderr has does not exist" stderr_has "$WORK/p/out" "does not exist"
check "P main topic baseBranch not recorded" topic_base_is "$FIX/docs/_local/dev-context.json" -
check "P no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"
run_prov "$WORK/p/out2" "$TOPIC" "$FIX" --base integ
check "P rerun with --base integ exit code 0" rc_is "$WORK/p/out2" 0
check "P rerun base=integ" stdout_has "$WORK/p/out2" "[wf-worktree-context] base=integ branch="
check "P rerun pins integ" topic_base_is "$FIX/docs/_local/dev-context.json" integ

# --- (P2) worktree 생성 실패(브랜치 이미 있음) → 토픽 baseBranch 를 고정하지 않음 ---
FIX="$WORK/p2/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
git -C "$FIX" branch "feature/$TOPIC"
run_prov "$WORK/p2/out" "$TOPIC" "$FIX"
check "P2 exit code non-zero" sh -c '[ "$(cat "$1/rc")" != 0 ]' _ "$WORK/p2/out"
check "P2 main topic baseBranch not recorded" topic_base_is "$FIX/docs/_local/dev-context.json" -

# --- (Q) 등록되지 않은 토픽 ---
FIX="$WORK/q/repo"
make_deployed_fixture "$FIX" integ other
git -C "$FIX" branch integ
run_prov "$WORK/q/out" ghost-topic "$FIX"
check "Q exit code 3" rc_is "$WORK/q/out" 3
check "Q stderr has topic not found" stderr_has "$WORK/q/out" "resolve-base: topic not found: ghost-topic"
check "Q no worktree directory" test ! -e "$(wt_of "$FIX" ghost-topic)"

# --- (L) 토픽 이름 null 거부 ---
# 이름 외 조건(develop 브랜치, 상태 파일)은 모두 통과하는 픽스처라 실패 원인은 이름 검사뿐이다.
FIX="$WORK/l/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
run_prov "$WORK/l/out" null "$FIX"
check "L exit code 2" rc_is "$WORK/l/out" 2
check "L stderr has invalid topic name" stderr_has "$WORK/l/out" "invalid topic name"
check "L no worktree directory" test ! -e "$(wt_of "$FIX" null)"

# --- (L2) 개행이 든 토픽 이름: 첫 줄만 보면 유효한 이름 ---
FIX="$WORK/l2/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
NL_TOPIC="$(printf 'ok\nevil')"
run_prov "$WORK/l2/out" "$NL_TOPIC" "$FIX"
check "L2 exit code 2" rc_is "$WORK/l2/out" 2
check "L2 stderr has invalid topic name" stderr_has "$WORK/l2/out" "invalid topic name"
check "L2 no worktrees directory" test ! -e "$FIX.worktrees"

# --- (E2) --base 가 옵션처럼 보이는 값 ---
FIX="$WORK/e2/repo"
make_deployed_fixture "$FIX" - other
git -C "$FIX" branch develop
run_prov "$WORK/e2/out" "$TOPIC" "$FIX" --base --orphan
check "E2 exit code 2" rc_is "$WORK/e2/out" 2
check "E2 stderr has invalid base branch" stderr_has "$WORK/e2/out" "invalid base branch"
check "E2 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"

# --- (E3) 설정의 base 값에 브랜치 이름에 없는 문자 ---
FIX="$WORK/e3/repo"
make_deployed_fixture "$FIX" "x'; touch pwned; '" other
git -C "$FIX" branch develop
run_prov "$WORK/e3/out" "$TOPIC" "$FIX"
check "E3 exit code 2" rc_is "$WORK/e3/out" 2
check "E3 stderr has invalid baseBranch in config" stderr_has "$WORK/e3/out" "invalid baseBranch in config"
check "E3 no worktree directory" test ! -e "$(wt_of "$FIX" "$TOPIC")"

# ===================== 하네스 Python 환경: 배포 대상 형태 =====================
# make_runtime_fixture <case> — 환경이 설치된 main. FIX·WT·OUT 을 정한다. main 의 .venv 에만 main-only 파일이 있다.
make_runtime_fixture() {
  local f
  FIX="$WORK/$1/repo"; WT="$(wt_of "$FIX" "$TOPIC")"; OUT="$WORK/$1/out"
  make_deployed_fixture "$FIX" integ other
  mkdir -p "$FIX/$RT" "$OUT"
  for f in pyproject.toml uv.lock .python-version definition.sha256 .gitignore setup.sh run.sh; do
    cp "$HARNESS_ROOT/$RT/$f" "$FIX/$RT/$f"
  done
  count_setup "$FIX/$RT/setup.sh"
  bash "$FIX/$RT/setup.sh" >/dev/null 2>&1 || fail "$1 fixture: runtime install"
  : > "$FIX/$RT/.venv/main-only"
  git -C "$FIX" branch integ
}

# (V1) .venv 를 뺀 복사와 설치
make_runtime_fixture v1
ln -s run.sh "$FIX/$RT/link"; chmod 700 "$FIX/.harness"; chmod 750 "$FIX/$RT"
MAIN_VENV="$(tree_of "$FIX/$RT/.venv")"
SETUP_CALLS="$OUT/calls" run_prov "$OUT" "$TOPIC" "$FIX"
check "V1 exit code 0" rc_is "$OUT" 0
check "V1 .harness copied" test -f "$WT/.harness/scripts/dev-context.js" -a -f "$WT/$RT/run.sh"
check "V1 link copied as a link" link_to "$WT/$RT/link" run.sh
check "V1 folder permissions kept" test "$(stat -f %Lp "$WT/.harness" "$WT/$RT" | tr '\n' ' ')" = "700 750 "
check "V1 main .venv not copied" absent "$WT/$RT/.venv/main-only"
check "V1 environment installed" venv_ready "$WT"
check "V1 setup called once" setup_calls_are "$OUT" 1
check "V1 main .venv unchanged" test "$MAIN_VENV" = "$(tree_of "$FIX/$RT/.venv")"
check "V1 no temporary copy" absent "$WT/.harness.provision-tmp"
check "V1 worktree status clean" test -z "$(git -C "$WT" status --porcelain)"

# (V1b) GNU stat 처럼 -f 를 다른 뜻으로 쓰는 stat 에서도 권한을 맞춘다
make_runtime_fixture v1b
chmod 750 "$FIX/$RT"
mkdir "$WORK/gnustat"
printf '#!/bin/bash\n[ "$1" = -c ] || { echo "  File: x"; exit 1; }\nexec /usr/bin/stat -f %%Lp "$3"\n' > "$WORK/gnustat/stat"
chmod +x "$WORK/gnustat/stat"
PATH="$WORK/gnustat:$PATH" run_prov "$OUT" "$TOPIC" "$FIX"
check "V1b exit code 0" rc_is "$OUT" 0
check "V1b folder permissions kept" test "$(/usr/bin/stat -f %Lp "$WT/$RT")" = 750
check "V1b no BSD-only stat call" test "$(grep -c '/usr/bin/stat' "$SCRIPT_DIR/provision.sh")" = 0

# (V2) 이미 복사된 .harness 에서 설치
rm -rf "${WT:?}/${RT:?}/.venv"
run_prov "$OUT/again" "$TOPIC" "$FIX"
check "V2 exit code 0" rc_is "$OUT/again" 0
check "V2 .harness copy skipped" stdout_has "$OUT/again" "[3] .harness exists — skip"
check "V2 environment installed" venv_ready "$WT"

# (V3) worktree .harness 가 main 링크 → 설치하지 않음 (설치하면 준비되지 않은 main 의 .venv 가 바뀐다)
rm -rf "${WT:?}/.harness"; ln -s "$FIX/.harness" "$WT/.harness"
rm "${FIX:?}/${RT:?}/.venv/harness-definition"
MAIN_VENV="$(tree_of "$FIX/$RT/.venv")"
SETUP_CALLS="$OUT/link/calls" run_prov "$OUT/link" "$TOPIC" "$FIX"
check "V3 exit code 0" rc_is "$OUT/link" 0
check "V3 setup not called" setup_calls_are "$OUT/link" 0
check "V3 main .venv unchanged" test "$MAIN_VENV" = "$(tree_of "$FIX/$RT/.venv")"

# (V4) git 이 추적하는 .harness
make_runtime_fixture v4
printf '.claude/\ndocs/_local/\n' > "$FIX/.gitignore"
git -C "$FIX" add .gitignore .harness
git_q -C "$FIX" commit -q -m tracked
git -C "$FIX" branch -f integ HEAD
run_prov "$OUT" "$TOPIC" "$FIX"
check "V4 exit code 0" rc_is "$OUT" 0
check "V4 .harness from the checkout" stdout_has "$OUT" "[3] .harness exists — skip"
check "V4 environment installed" venv_ready "$WT"
check "V4 worktree status clean" test -z "$(git -C "$WT" status --porcelain)"

# (V5) 복사 중간(cp)과 이름을 바꾸기 직전(mv)에 강제 종료 → 다시 실행하면 완료
for tool in cp mv; do
  make_runtime_fixture "v5-$tool"
  MAIN_VENV="$(tree_of "$FIX/$RT/.venv")"
  mkdir "$OUT/bin"
  # cp 는 runtime 안의 두 번째 항목에서, mv 는 .harness 로 바꿀 때 provision.sh 를 종료한다
  cat > "$OUT/bin/$tool" <<EOF_KILL
#!/bin/bash
case "$tool:\$*" in
  cp:*"$FIX/$RT/"*) echo x >> "$OUT/kill-count"; [ "\$(grep -c x "$OUT/kill-count")" = 2 ] || exec /bin/$tool "\$@" ;;
  mv:*.harness) echo x >> "$OUT/kill-count" ;;
  *) exec /bin/$tool "\$@" ;;
esac
kill -9 \$PPID
EOF_KILL
  chmod +x "$OUT/bin/$tool"
  PATH="$OUT/bin:$PATH" run_prov "$OUT/killed" "$TOPIC" "$FIX" 2>/dev/null
  check "V5 $tool killed: stopped at the intended call" test -s "$OUT/kill-count" -a "$(cat "$OUT/killed/rc")" = 137
  check "V5 $tool killed: no .harness" absent "$WT/.harness"
  check "V5 $tool killed: temporary copy has no .venv" test -d "$WT/.harness.provision-tmp" -a -z "$(find "$WT/.harness.provision-tmp" -name .venv)"
  run_prov "$OUT/rerun" "$TOPIC" "$FIX"
  check "V5 $tool rerun: exit code 0" rc_is "$OUT/rerun" 0
  check "V5 $tool rerun: complete" test -f "$WT/$RT/run.sh" -a -f "$WT/.harness/scripts/dev-context.js"
  check "V5 $tool rerun: environment installed" venv_ready "$WT"
  check "V5 $tool rerun: main .venv not copied" absent "$WT/$RT/.venv/main-only"
  check "V5 $tool rerun: no temporary copy" absent "$WT/.harness.provision-tmp"
  check "V5 $tool: main .venv unchanged" test "$MAIN_VENV" = "$(tree_of "$FIX/$RT/.venv")"
done

# (V6) main 의 .harness/runtime 이 링크
make_runtime_fixture v6
mv "$FIX/$RT" "$WORK/v6/shared"; ln -s "$WORK/v6/shared" "$FIX/$RT"
rm "${WORK:?}/v6/shared/.venv/harness-definition"
SHARED="$(tree_of "$WORK/v6/shared")"
run_prov "$OUT" "$TOPIC" "$FIX"
check "V6 exit code 0" rc_is "$OUT" 0
check "V6 linked folder unchanged" test "$SHARED" = "$(tree_of "$WORK/v6/shared")"
check "V6 warning" repair_warning "$OUT/stderr" "[7] WARN harness Python environment setup failed" "is a symbolic link" "$WT"

# (V6b) main 의 .harness 자체가 링크 → 링크만 복사하고 설치하지 않음
make_runtime_fixture v6b
mv "$FIX/.harness" "$WORK/v6b/shared"; ln -s "$WORK/v6b/shared" "$FIX/.harness"
rm "${WORK:?}/v6b/shared/runtime/.venv/harness-definition"
SHARED="$(tree_of "$WORK/v6b/shared")"
SETUP_CALLS="$OUT/calls" run_prov "$OUT" "$TOPIC" "$FIX"
check "V6b exit code 0" rc_is "$OUT" 0
check "V6b link copied as a link" link_to "$WT/.harness" "$WORK/v6b/shared"
check "V6b linked folder unchanged" test "$SHARED" = "$(tree_of "$WORK/v6b/shared")"
check "V6b setup not called" setup_calls_are "$OUT" 0

# (V7) worktree 의 .harness 가 끊어진 링크 → 복사도 설치도 하지 않음
make_runtime_fixture v7
git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ
ln -s "$WORK/v7/nowhere" "$WT/.harness"
SETUP_CALLS="$OUT/calls" run_prov "$OUT" "$TOPIC" "$FIX"
check "V7 copy skipped" stdout_has "$OUT" "[3] .harness exists — skip"
check "V7 link kept" link_to "$WT/.harness" "$WORK/v7/nowhere"
check "V7 link target not created" absent "$WORK/v7/nowhere"
check "V7 setup not attempted" test "$(cat "$OUT/stdout" "$OUT/stderr" | grep -c 'harness Python environment')" = 0

# (V8) setup.sh 가 없는 옛 버전
make_runtime_fixture v8
rm "${FIX:?}/${RT:?}/setup.sh"
MAIN_VENV="$(tree_of "$FIX/$RT/.venv")"
run_prov "$OUT" "$TOPIC" "$FIX"
check "V8 exit code 0" rc_is "$OUT" 0
check "V8 no .venv in the worktree" absent "$WT/$RT/.venv"
check "V8 no warning" test "$(grep -c 'harness Python environment' "$OUT/stderr")" = 0
check "V8 main .venv unchanged" test "$MAIN_VENV" = "$(tree_of "$FIX/$RT/.venv")"

# (V9) uv 없음
make_runtime_fixture v9
PATH="$NOUV_PATH" run_prov "$OUT" "$TOPIC" "$FIX"
check "V9 exit code 0" rc_is "$OUT" 0
check "V9 warning with cause and command" repair_warning "$OUT/stderr" "[7] WARN harness Python environment setup failed" "uv is not installed" "$WT"

# (V9b) 설치 출력에 깨진 글자가 있어도 원인을 알리고 계속한다
make_runtime_fixture v9b
printf '#!/bin/bash\nprintf "uv: \\377\\376 bad\\n" >&2\necho "harness-runtime setup: error: broken text" >&2\nexit 1\n' > "$FIX/$RT/setup.sh"
LC_ALL=en_US.UTF-8 run_prov "$OUT" "$TOPIC" "$FIX"
check "V9b exit code 0" rc_is "$OUT" 0
check "V9b warning with cause and command" repair_warning "$OUT/stderr" "[7] WARN harness Python environment setup failed" "broken text" "$WT"

# (V9c) 원인 줄 없이 실패한 설치
make_runtime_fixture v9c
printf '#!/bin/bash\nexit 7\n' > "$FIX/$RT/setup.sh"
run_prov "$OUT" "$TOPIC" "$FIX"
check "V9c exit code 0" rc_is "$OUT" 0
check "V9c warning with the exit code" repair_warning "$OUT/stderr" "[7] WARN harness Python environment setup failed" "exit code 7" "$WT"

# (V9e) uv 가 실패하면 경고만 보고도 uv 의 출력을 볼 방법을 알 수 있다
make_runtime_fixture v9e
FAKE_UV_FAIL=1 run_prov "$OUT" "$TOPIC" "$FIX"
check "V9e exit code 0" rc_is "$OUT" 0
check "V9e warning tells how to see the uv output" repair_warning "$OUT/stderr" "[7] WARN harness Python environment setup failed" "run setup.sh again to see it" "$WT"

# (V9d) 공백과 작은따옴표가 든 경로: 경고의 명령을 그대로 실행하면 복구된다
make_runtime_fixture "v9d it's"
PATH="$NOUV_PATH" run_prov "$OUT" "$TOPIC" "$FIX"
check "V9d exit code 0" rc_is "$OUT" 0
check "V9d the repair command works" bash -c "$(sed -n 's/.*to repair it, run: //p' "$OUT/stderr")"
check "V9d environment installed" venv_ready "$WT"

# (V10) .venv/.gitignore 가 생기기 전에 끊긴 설치
make_runtime_fixture v10
FAKE_UV_ABORT=1 run_prov "$OUT" "$TOPIC" "$FIX"
check "V10 exit code 0" rc_is "$OUT" 0
check "V10 partial .venv hidden from git status" aborted_install_hidden "$WT"

# (V11) 시작 안내의 경고 추출: flow-worktree SKILL.md 의 INSTALL_WARN 줄을 그대로 실행한다.
# 하네스 원본 저장소에서는 파일이나 줄이 없으면 실패이고, 배포된 프로젝트에 파일이 없을 때만 건너뛴다.
FLOW_SKILL="$SCRIPT_DIR/../../flow-worktree/SKILL.md"
extract_warnings() {
  local LOG="$1" INSTALL_WARN='' line
  line="$(grep '^INSTALL_WARN=\$(grep ' "$FLOW_SKILL")" || return 1
  [ "$(printf '%s\n' "$line" | wc -l | tr -d ' ')" = 1 ] || return 1
  eval "$line"
  printf '%s\n' "$INSTALL_WARN"
}
# read_log_values <log> — 로그에서 값을 읽는 줄(WT= 부터 STATUS= 까지)을 그대로 실행한다
read_log_values() {
  local LOG="$1" WT='' BASE='' PROBE='' STATUS=''
  eval "$(sed -n '/^WT=\$(/,/^STATUS=\$(/p' "$FLOW_SKILL")" 2>/dev/null
  printf '%s|%s|%s|%s' "$WT" "$BASE" "$PROBE" "$STATUS"
}
if [ ! -f "$FLOW_SKILL" ] && [ ! -d "$HARNESS_ROOT/../src/.claude" ] && [ ! -d "$HARNESS_ROOT/src/.claude" ]; then
  printf 'SKIP V11 (flow-worktree skill not installed)\n'
else
  printf '%s\n' '[7] npm ci done' '[7] WARN npm not found' '[deploy-harness] warning: other' \
    '[deploy-harness] warning: runtime setup failed: x' 'text [7] WARN y' > "$WORK/v11.log"
  check "V11 both warning prefixes are extracted" test "$(extract_warnings "$WORK/v11.log")" = '[7] WARN npm not found
[deploy-harness] warning: runtime setup failed: x'
  { printf 'uv: \377\376 bad\n'; printf '%s\n' '[wf-worktree-context] base=develop branch=feature/t' \
    '=== isolation probe (x) ===' t '=== worktree git status (x) ===' '?? 한글' '' '[wf-worktree-context] provisioned: /w'; } > "$WORK/v11b.log"
  check "V11 values are read from a log with invalid bytes" test "$(LC_ALL=en_US.UTF-8 read_log_values "$WORK/v11b.log")" = '/w|develop|t|?? 한글'
fi

# ===================== 하네스 배포물 주입(2단계): 배포 대상 형태 =====================
# 후보가 git status 에 드러나도록 .gitignore 는 docs/_local/ 만 무시한다.
COPY_FOUR=".claude .agents AGENTS.md CLAUDE.md"
LINK_THREE=".codex .mcp.json .serena"

# make_inject_fixture <case> [추적할 항목...] — FIX·WT·OUT 을 정하고 후보를 모두 가진 main 과 integ 를 만든다.
make_inject_fixture() {
  local c="$1" item; shift
  FIX="$WORK/$c/repo"; WT="$(wt_of "$FIX" "$TOPIC")"; OUT="$WORK/$c/out"
  make_deployed_fixture "$FIX" integ other
  printf 'docs/_local/\n' > "$FIX/.gitignore"
  mkdir -p "$OUT" "$FIX/.claude/skills/x/sessions" "$FIX/.claude/sessions" "$FIX/.claude/worktrees/w" \
    "$FIX/.agents/skills" "$FIX/.codex" "$FIX/.serena" "$FIX/.secrets"
  printf 'skill\n' > "$FIX/.claude/skills/x/SKILL.md"
  # 이름이 같아도 최상위가 아니면 복사된다.
  printf 'nested\n' > "$FIX/.claude/skills/x/sessions/keep.md"
  printf '{"local":true}\n' > "$FIX/.claude/settings.local.json"; chmod 640 "$FIX/.claude/settings.local.json"
  printf 'log\n' > "$FIX/.claude/sessions/a.jsonl"
  printf 'cp\n' > "$FIX/.claude/checkpoints.log"
  printf 'w\n' > "$FIX/.claude/worktrees/w/f"
  printf 'agent skill\n' > "$FIX/.agents/skills/a.md"
  printf 'private\n' > "$FIX/.agents/private.md"; chmod 600 "$FIX/.agents/private.md"
  # umask 022 가 깎는 권한
  printf 'group\n' > "$FIX/.claude/skills/x/group.md"; chmod 664 "$FIX/.claude/skills/x/group.md"
  mkdir "$FIX/.agents/shared"; printf 'shared\n' > "$FIX/.agents/shared/f"; chmod 775 "$FIX/.agents/shared"
  printf 'agents doc\n' > "$FIX/AGENTS.md"
  printf 'claude doc\n' > "$FIX/CLAUDE.md"
  printf 'x = 1\n' > "$FIX/.codex/config.toml"
  printf '{}\n' > "$FIX/.mcp.json"
  printf 'p: 1\n' > "$FIX/.serena/project.yml"
  printf 'secret fixture\n' > "$FIX/.secrets/key"
  git -C "$FIX" add .gitignore
  for item in "$@"; do git -C "$FIX" add "$item"; done
  git_q -C "$FIX" commit -q -m inject
  git -C "$FIX" branch integ
}
# add_worktree — provision.sh 를 거치지 않고 WT 를 만든다(처음부터 있던 항목을 둘 때).
add_worktree() { git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ; }
# link_four — worktree 의 네 복사 항목을 옛 방식의 main 링크로 되돌린다.
link_four() {
  local item
  for item in $COPY_FOUR; do rm -rf "${WT:?}/$item"; ln -s "$FIX/$item" "$WT/$item"; done
}
mode_of() { stat -f %Lp "$1"; }
mode_is() { [ "$(mode_of "$1")" = "$2" ]; }
real_file() { [ -f "$1" ] && [ ! -L "$1" ]; }
status_is() { [ "$(git -C "$1" status --porcelain)" = "$2" ]; }
# claude_tree <dir> — .claude 의 요약에서 복사하지 않는 최상위 세 이름을 뺀 것.
claude_tree() { tree_of "$1" | grep -vE '^(.*  )?\./(sessions|worktrees|checkpoints\.log)(/.*)?$'; }
same_claude() { real_dir "$2" && [ "$(claude_tree "$1")" = "$(tree_of "$2")" ]; }
same_dir() { real_dir "$2" && [ "$(tree_of "$1")" = "$(tree_of "$2")" ]; }
same_doc() { real_file "$2" && cmp -s "$1" "$2"; }
four_copied() {
  same_claude "$FIX/.claude" "$WT/.claude" && same_dir "$FIX/.agents" "$WT/.agents" &&
    same_doc "$FIX/AGENTS.md" "$WT/AGENTS.md" && same_doc "$FIX/CLAUDE.md" "$WT/CLAUDE.md"
}
three_linked() { local item; for item in $LINK_THREE; do link_to "$WT/$item" "$FIX/$item" || return 1; done; }
four_linked() { local item; for item in $COPY_FOUR; do link_to "$WT/$item" "$FIX/$item" || return 1; done; }
main_four() { tree_of "$FIX/.claude"; tree_of "$FIX/.agents"; shasum -a 256 "$FIX/AGENTS.md" "$FIX/CLAUDE.md"; }
# line_has <file> <prefix> <item...> — 접두로 시작하는 줄이 하나이고 모든 항목을 단어로 담는다.
line_has() {
  local file="$1" prefix="$2" line item; shift 2
  [ "$(grep -cF -- "$prefix" "$file")" = 1 ] || return 1
  line="$(grep -F -- "$prefix" "$file") "
  for item in "$@"; do case "$line" in *" $item "*) ;; *) return 1 ;; esac; done
}
no_line() { ! grep -qF -- "$2" "$1/stdout" && ! grep -qF -- "$2" "$1/stderr"; }
# warned_once <out> <item> — [2] WARN 은 stderr 에만 한 줄이고 그 항목을 담는다.
warned_once() { line_has "$1/stderr" '[2] WARN' "$2" && ! grep -qF '[2] WARN' "$1/stdout"; }
record_of() { printf '%s/provision-tmp-path' "$(git -C "$1" rev-parse --absolute-git-dir)"; }
no_temp() { absent "$(record_of "$1")" && [ -z "$(find "$1" -maxdepth 1 -name '.provision-tmp.*')" ]; }
# not_shown <worktree> <text...> — git status 에 그 글자가 든 경로가 없다(폴더 안의 파일까지 본다).
not_shown() {
  local wt="$1" shown text; shift
  shown="$(git -C "$wt" status --porcelain --untracked-files=all)" || return 1
  for text in "$@"; do case "$shown" in *"$text"*) return 1 ;; esac; done
}
# recorded_tmp <worktree> — 기록된 임시 폴더의 경로. 기록이 없거나 폴더가 없으면 실패한다.
recorded_tmp() {
  local name
  name="$(cat "$(record_of "$1")" 2>/dev/null)" || return 1
  case "$name" in .provision-tmp.*) ;; *) return 1 ;; esac
  [ -d "$1/$name" ] && printf '%s/%s' "$1" "$name"
}
# run_killed <mv 대상 이름|cp> [before|after] [signal] — 그 이름으로 바꾸는 mv 의 앞이나 뒤, 또는 .claude 를
# 복사하는 cp 에서 provision.sh 를 signal(기본 9)로 끝낸다. 결과는 $OUT/killed 에 둔다.
run_killed() {
  local bin="$OUT/bin" signal="${3:-9}"
  rm -rf "${OUT:?}/bin" "${OUT:?}/kill-count"
  mkdir -p "$bin"
  if [ "$1" = cp ]; then
    cat > "$bin/cp" <<EOF_KILL
#!/bin/bash
case "\$*" in *"$FIX/.claude/"*) ;; *) exec /bin/cp "\$@" ;; esac
/bin/cp "\$@"
echo x >> "$OUT/kill-count"
kill -$signal \$PPID
EOF_KILL
    chmod +x "$bin/cp"
  else
    cat > "$bin/mv" <<EOF_KILL
#!/bin/bash
for last in "\$@"; do :; done
case "\$last" in */$1) ;; *) exec /bin/mv "\$@" ;; esac
[ "$2" = before ] || /bin/mv "\$@"
echo x >> "$OUT/kill-count"
kill -$signal \$PPID
EOF_KILL
    chmod +x "$bin/mv"
  fi
  # 시험을 백그라운드로 띄우면 INT 를 무시한 채 시작하고 bash 는 그런 신호를 trap 하지 못한다. 기본값으로 되돌린다.
  cat > "$bin/bash" <<EOF_BASH
#!/usr/bin/perl
\$SIG{\$_} = 'DEFAULT' for qw(HUP INT TERM);
exec '$(command -v bash)', @ARGV or die;
EOF_BASH
  chmod +x "$bin/bash"
  PATH="$bin:$PATH" run_prov "$OUT/killed" "$TOPIC" "$FIX" 2>/dev/null
}
was_killed() { [ -s "$OUT/kill-count" ] && rc_is "$OUT/killed" 137; }

# --- (X1) 최초 준비, (X3) .claude 에서 뺀 이름, (X10) 남은 임시 항목 없음 ---
make_inject_fixture x1
run_prov "$OUT" "$TOPIC" "$FIX"
check "X1 exit code 0" rc_is "$OUT" 0
check "X1 four items are copies equal to main" four_copied
check "X1 three items are links to main" three_linked
check "X1 worktree status clean" status_is "$WT" ""
check "X1 folder permissions equal main" test "$(mode_of "$WT/.claude") $(mode_of "$WT/.agents")" = "$(mode_of "$FIX/.claude") $(mode_of "$FIX/.agents")"
check "X1 file permissions kept" test "$(mode_of "$WT/.claude/settings.local.json") $(mode_of "$WT/.agents/private.md")" = "640 600"
check "X1 permissions cut by umask kept" test "$(mode_of "$WT/.claude/skills/x/group.md") $(mode_of "$WT/.agents/shared")" = "664 775"
check "X1 copied line has the four items" line_has "$OUT/stdout" "[2] copied:" $COPY_FOUR
check "X1 link line has the three items" line_has "$OUT/stdout" "[2] symlinks injected:" $LINK_THREE
check "X3 .claude is a real directory" real_dir "$WT/.claude"
check "X3 sessions, checkpoints.log and worktrees not copied" test ! -e "$WT/.claude/sessions" -a ! -e "$WT/.claude/checkpoints.log" -a ! -e "$WT/.claude/worktrees"
check "X3 settings.local.json copied" same_doc "$FIX/.claude/settings.local.json" "$WT/.claude/settings.local.json"
check "X10 no temporary folder or record" no_temp "$WT"
run_prov "$OUT/again" "$TOPIC" "$FIX"
check "X1 rerun exit code 0" rc_is "$OUT/again" 0
check "X1 rerun copied line is empty" line_has "$OUT/again/stdout" "[2] copied: (none"
check "X1 rerun link line is empty" line_has "$OUT/again/stdout" "[2] symlinks injected: (none"
check "X1 rerun no converted line" no_line "$OUT/again" "[2] converted:"

# --- (X12) 기록되지 않은 .provision-tmp.keep 은 두 번 재실행해도 그대로 (두 번째는 임시 폴더를 쓰는 실행) ---
mkdir "$WT/.provision-tmp.keep"; printf 'keep\n' > "$WT/.provision-tmp.keep/f"
run_prov "$OUT/keep1" "$TOPIC" "$FIX"
rm -rf "${WT:?}/.agents"; ln -s "$FIX/.agents" "$WT/.agents"
run_prov "$OUT/keep2" "$TOPIC" "$FIX"
check "X12 reruns exit code 0" test "$(cat "$OUT/keep1/rc" "$OUT/keep2/rc" | tr '\n' ' ')" = "0 0 "
check "X12 unrecorded folder kept" test "$(cat "$WT/.provision-tmp.keep/f" 2>/dev/null)" = keep

# --- (X2) main 에 AGENTS.md 없음 ---
make_inject_fixture x2
rm "${FIX:?}/AGENTS.md"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X2 exit code 0" rc_is "$OUT" 0
check "X2 no AGENTS.md in the worktree" absent "$WT/AGENTS.md"

# --- (X4) 옛 방식의 링크가 있는 worktree 재실행 → 복사본으로 바뀜 ---
make_inject_fixture x4
run_prov "$OUT/first" "$TOPIC" "$FIX"
link_four
MAIN_BEFORE="$(main_four)"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X4 exit code 0" rc_is "$OUT" 0
check "X4 four links became copies" four_copied
check "X4 converted line has the four items" line_has "$OUT/stdout" "[2] converted:" $COPY_FOUR
check "X4 main unchanged" test "$MAIN_BEFORE" = "$(main_four)"
rm -rf "${WT:?}/.claude" "${WT:?}/.agents"
ln -s "../../repo/.claude" "$WT/.claude"; ln -s "$FIX/./.agents" "$WT/.agents"
check "X4 fixture: relative link reaches main" test "$WT/.claude" -ef "$FIX/.claude"
run_prov "$OUT/variants" "$TOPIC" "$FIX"
check "X4 variants exit code 0" rc_is "$OUT/variants" 0
check "X4 variants became copies" four_copied
check "X4 variants converted line" line_has "$OUT/variants/stdout" "[2] converted:" .claude .agents
check "X4 variants main unchanged" test "$MAIN_BEFORE" = "$(main_four)"

# --- (X5) 다른 곳을 가리키는 링크·끊어진 링크·추적 항목은 그대로 ---
make_inject_fixture x5 CLAUDE.md
add_worktree
mkdir "$WORK/x5/elsewhere"
ln -s "$WORK/x5/elsewhere" "$WT/.claude"; ln -s "$WORK/x5/nowhere" "$WT/.agents"
printf 'main edit\n' >> "$FIX/CLAUDE.md"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X5 exit code 0" rc_is "$OUT" 0
check "X5 link to another place kept" link_to "$WT/.claude" "$WORK/x5/elsewhere"
check "X5 broken link kept" link_to "$WT/.agents" "$WORK/x5/nowhere"
check "X5 tracked CLAUDE.md is the committed file" test "$(git -C "$WT" show HEAD:CLAUDE.md)" = "$(cat "$WT/CLAUDE.md")" -a ! -L "$WT/CLAUDE.md"

# --- (X6·X7) 추적 항목을 작업 트리에서 지우고 재실행 → 넣지 않음 ---
for spec in 6:CLAUDE.md 7:.mcp.json; do
  item="${spec#*:}"; name="X${spec%%:*}"
  make_inject_fixture "x${spec%%:*}" "$item"
  run_prov "$OUT/first" "$TOPIC" "$FIX"
  rm "${WT:?}/$item"
  run_prov "$OUT" "$TOPIC" "$FIX"
  check "$name exit code 0" rc_is "$OUT" 0
  check "$name $item not injected" absent "$WT/$item"
  check "$name status shows only the deletion" status_is "$WT" " D $item"
done

# --- (X8) .claude 복사 중 강제 종료 → 재실행이 임시 폴더를 지우고 완료 ---
make_inject_fixture x8
run_killed cp
check "X8 killed at the intended call" was_killed
check "X8 killed: recorded temporary folder exists" test -n "$(recorded_tmp "$WT")"
check "X8 killed: temporary folder holds a copied file" test -n "$(find "$(recorded_tmp "$WT")/.claude" -type f)"
check "X8 killed: temporary folder not in git status" not_shown "$WT" .provision-tmp
# 읽기 전용 폴더를 복사하다 끊긴 상태를 더한다.
if KILLED_TMP="$(recorded_tmp "$WT")"; then
  mkdir "$KILLED_TMP/ro"; : > "$KILLED_TMP/ro/f"; chmod 555 "$KILLED_TMP/ro"
fi
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X8 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X8 rerun no temporary folder or record" no_temp "$WT"
check "X8 rerun four items are copies equal to main" four_copied

# --- (X9) 기록 파일이 지우면 안 되는 곳을 가리킴 → 기록 파일만 지움 ---
make_inject_fixture x9
run_prov "$OUT/first" "$TOPIC" "$FIX"
OUTSIDE="$(dirname "$WT")/outside"
mkdir "$OUTSIDE" "$WT/.provision-tmp.x"
printf 'outside\n' > "$OUTSIDE/f"; printf 'x\n' > "$WT/.provision-tmp.x/f"
ln -s "$OUTSIDE" "$WT/.provision-tmp.link"
DOCS_BEFORE="$(tree_of "$WT/docs/topics")"
for value in ../outside .provision-tmp.x/../../outside .provision-tmp.link docs; do
  check "X9 fixture: $value holds files" test -n "$(ls "$WT/$value/")"
  printf '%s\n' "$value" > "$(record_of "$WT")"
  run_prov "$OUT/rerun" "$TOPIC" "$FIX"
  check "X9 $value: exit code 0" rc_is "$OUT/rerun" 0
  check "X9 $value: record removed" absent "$(record_of "$WT")"
  check "X9 $value: outside folder kept" test "$(cat "$OUTSIDE/f" 2>/dev/null)" = outside
  check "X9 $value: link and folders kept" test -L "$WT/.provision-tmp.link" -a -f "$WT/.provision-tmp.x/f" -a "$DOCS_BEFORE" = "$(tree_of "$WT/docs/topics")"
done

# --- (X11) 링크를 지운 뒤 이름을 바꾸기 전에 강제 종료 → 재실행이 다시 복사 ---
make_inject_fixture x11
run_prov "$OUT/first" "$TOPIC" "$FIX"
link_four
run_killed cp
check "X11 killed while copying" was_killed
check "X11 killed while copying: four links kept" four_linked
run_killed .claude before
check "X11 killed at the intended call" was_killed
check "X11 killed: no .claude in the worktree" absent "$WT/.claude"
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X11 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X11 rerun four items are copies equal to main" four_copied
check "X11 rerun no temporary folder or record" no_temp "$WT"

# --- (X13) 임시 폴더를 만들지 못함 → 아무것도 바꾸지 않고 종료 코드 1 ---
make_inject_fixture x13
run_prov "$OUT/first" "$TOPIC" "$FIX"
link_four
rm "${WT:?}/.serena"
mkdir "$WT/.provision-tmp.keep" "$OUT/bin"; printf 'keep\n' > "$WT/.provision-tmp.keep/f"
printf '#!/bin/bash\ncase "$*" in *.provision-tmp.*) exit 9 ;; esac\nexec /usr/bin/mktemp "$@"\n' > "$OUT/bin/mktemp"
chmod +x "$OUT/bin/mktemp"
PATH="$OUT/bin:$PATH" run_prov "$OUT" "$TOPIC" "$FIX"
check "X13 exit code 1" rc_is "$OUT" 1
check "X13 no record" absent "$(record_of "$WT")"
check "X13 four links kept" four_linked
check "X13 unrecorded folder kept" test "$(cat "$WT/.provision-tmp.keep/f" 2>/dev/null)" = keep
check "X13 .serena not injected" absent "$WT/.serena"
# 추적 확인(git ls-files)이 실패해도 추적하지 않는 것으로 보지 않고 멈춘다.
printf '#!/bin/bash\ncase "$*" in *"ls-files -- .claude") exit 9 ;; esac\nexec "%s" "$@"\n' "$(command -v git)" > "$OUT/bin/git"
rm "${OUT:?}/bin/mktemp"; chmod +x "$OUT/bin/git"
PATH="$OUT/bin:$PATH" run_prov "$OUT/lsfiles" "$TOPIC" "$FIX"
check "X13 failed tracked check: exit code 1" rc_is "$OUT/lsfiles" 1
check "X13 failed tracked check: no record" absent "$(record_of "$WT")"
check "X13 failed tracked check: four links kept" four_linked

# --- (X14) main 의 .claude 가 링크, 최초 준비 / (X15) 재실행 ---
make_inject_fixture x14
mv "$FIX/.claude" "$WORK/x14/shared"; ln -s "$WORK/x14/shared" "$FIX/.claude"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X14 exit code 0" rc_is "$OUT" 0
check "X14 .claude is a link to main" link_to "$WT/.claude" "$FIX/.claude"
check "X14 one WARN on stderr only" warned_once "$OUT" .claude
run_prov "$OUT/again" "$TOPIC" "$FIX"
check "X15 exit code 0" rc_is "$OUT/again" 0
check "X15 link kept" link_to "$WT/.claude" "$FIX/.claude"
check "X15 one WARN on stderr only" warned_once "$OUT/again" .claude

# --- (X16) .claude 의 이름을 바꾼 직후 강제 종료 → 권한이 이미 완성돼 있음 ---
make_inject_fixture x16
chmod 750 "$FIX/.claude"
add_worktree
mkdir "$WT/.agents"; printf 'own\n' > "$WT/.agents/own"; chmod 700 "$WT/.agents"
run_killed .claude after
check "X16 killed at the intended call" was_killed
check "X16 killed: .claude is a real directory with 750" test ! -L "$WT/.claude" -a "$(mode_of "$WT/.claude" 2>/dev/null)" = 750
check "X16 killed: record exists" test -f "$(record_of "$WT")"
check "X16 killed: existing .agents still 700" mode_is "$WT/.agents" 700
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X16 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X16 rerun .claude 750" mode_is "$WT/.claude" 750
check "X16 rerun existing .agents still 700" mode_is "$WT/.agents" 700
check "X16 rerun no temporary folder or record" no_temp "$WT"

# --- (X17) 읽기 전용 하위 폴더를 복사한 뒤 이름을 바꾸기 전에 강제 종료 ---
make_inject_fixture x17
mkdir "$FIX/.agents/ro"; printf 'ro\n' > "$FIX/.agents/ro/f"; chmod 555 "$FIX/.agents/ro"
AGENTS_BEFORE="$(tree_of "$FIX/.agents")"
run_killed .agents before
check "X17 killed at the intended call" was_killed
check "X17 killed: copied ro/ in the recorded folder" test -f "$(recorded_tmp "$WT")/.agents/ro/f"
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X17 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X17 rerun no temporary folder or record" no_temp "$WT"
check "X17 .agents is a copy equal to main" same_dir "$FIX/.agents" "$WT/.agents"
check "X17 copied ro/ is 755" mode_is "$WT/.agents/ro" 755
check "X17 main unchanged" test "$AGENTS_BEFORE" = "$(tree_of "$FIX/.agents")" -a "$(mode_of "$FIX/.agents/ro")" = 555
check "X17 git worktree remove works" git_q -C "$FIX" worktree remove --force "$WT"
check "X17 worktree folder removed" absent "$WT"
chmod 755 "$FIX/.agents/ro"

# --- (X18) main 의 .agents 가 555 ---
make_inject_fixture x18
chmod 555 "$FIX/.agents"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X18 exit code 0" rc_is "$OUT" 0
check "X18 .agents is a copy equal to main" same_dir "$FIX/.agents" "$WT/.agents"
check "X18 copy is 755" mode_is "$WT/.agents" 755
check "X18 main .agents still 555" mode_is "$FIX/.agents" 555
check "X18 no temporary folder or record" no_temp "$WT"
chmod 755 "$FIX/.agents"; [ -L "$WT/.agents" ] || chmod 755 "$WT/.agents"

# --- (X19) 555 인 .agents 의 이름을 바꾼 직후 강제 종료 ---
make_inject_fixture x19
chmod 555 "$FIX/.agents"
add_worktree
mkdir "$WT/.claude"; printf 'own\n' > "$WT/.claude/own"; chmod 700 "$WT/.claude"
CLAUDE_BEFORE="$(tree_of "$WT/.claude")"
run_killed .agents after
check "X19 killed at the intended call" was_killed
check "X19 killed: .agents is a real directory with 755" test ! -L "$WT/.agents" -a "$(mode_of "$WT/.agents" 2>/dev/null)" = 755
check "X19 killed: existing .claude still 700" mode_is "$WT/.claude" 700
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X19 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X19 rerun .agents 755 and equal to main" test "$(mode_of "$WT/.agents")" = 755 -a "$(tree_of "$FIX/.agents")" = "$(tree_of "$WT/.agents")"
check "X19 rerun no temporary folder or record" no_temp "$WT"
check "X19 rerun existing .claude unchanged" test "$(mode_of "$WT/.claude")" = 700 -a "$CLAUDE_BEFORE" = "$(tree_of "$WT/.claude")"
chmod 755 "$FIX/.agents"; [ -L "$WT/.agents" ] || chmod 755 "$WT/.agents"

# --- (X20) main 의 .claude 가 끊어진 링크 ---
make_inject_fixture x20
rm -rf "${FIX:?}/.claude"; ln -s "$WORK/x20/nowhere" "$FIX/.claude"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X20 exit code 0" rc_is "$OUT" 0
check "X20 .claude is a link to main" link_to "$WT/.claude" "$FIX/.claude"
check "X20 one WARN on stderr only" warned_once "$OUT" .claude
check "X20 worktree status clean" status_is "$WT" ""
run_prov "$OUT/again" "$TOPIC" "$FIX"
check "X20 rerun exit code 0" rc_is "$OUT/again" 0
check "X20 rerun link kept" link_to "$WT/.claude" "$FIX/.claude"
check "X20 rerun one WARN on stderr only" warned_once "$OUT/again" .claude

# --- (X21) .secrets 를 일부만 복사하고 실패 → 불완전한 사본을 남기지 않고, 재실행이 다시 복사 ---
make_inject_fixture x21
printf 'late\n' > "$FIX/.secrets/z"; chmod 000 "$FIX/.secrets/z"
run_prov "$OUT/failed" "$TOPIC" "$FIX" 2>/dev/null
check "X21 failed: exit code 1" rc_is "$OUT/failed" 1
check "X21 failed: no .secrets in the worktree" absent "$WT/.secrets"
check "X21 failed: nothing injected shows up" not_shown "$WT" .provision-tmp .claude .agents AGENTS.md CLAUDE.md .secrets
chmod 600 "$FIX/.secrets/z"
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X21 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X21 rerun .secrets equal to main" same_dir "$FIX/.secrets" "$WT/.secrets"
check "X21 rerun no temporary folder or record" no_temp "$WT"
check "X21 rerun worktree status clean" status_is "$WT" ""

# --- (X22) .secrets 의 이름을 바꾸기 전에 강제 종료 → 임시 사본이 드러나지 않고 재실행이 완료 ---
make_inject_fixture x22
run_killed .secrets before
check "X22 killed at the intended call" was_killed
check "X22 killed: no .secrets in the worktree" absent "$WT/.secrets"
check "X22 killed: temporary copy not in git status" not_shown "$WT" .provision-tmp .secrets
run_prov "$OUT/rerun" "$TOPIC" "$FIX"
check "X22 rerun exit code 0" rc_is "$OUT/rerun" 0
check "X22 rerun .secrets equal to main" same_dir "$FIX/.secrets" "$WT/.secrets"
check "X22 rerun no temporary folder or record" no_temp "$WT"

# --- (X23) main 의 .secrets 가 읽기 전용 폴더 / 링크 ---
make_inject_fixture x23
chmod 600 "$FIX/.secrets/key"; chmod 500 "$FIX/.secrets"
run_prov "$OUT" "$TOPIC" "$FIX"
check "X23 exit code 0" rc_is "$OUT" 0
check "X23 .secrets equal to main" same_dir "$FIX/.secrets" "$WT/.secrets"
check "X23 copy is 700 and the file is 600" test "$(mode_of "$WT/.secrets") $(mode_of "$WT/.secrets/key")" = "700 600"
check "X23 main .secrets still 500" mode_is "$FIX/.secrets" 500
chmod 700 "$FIX/.secrets"
mv "$FIX/.secrets" "$WORK/x23/vault"; ln -s "$WORK/x23/vault" "$FIX/.secrets"; chmod 500 "$WORK/x23/vault"
rm -rf "${WT:?}/.secrets"
run_prov "$OUT/link" "$TOPIC" "$FIX"
check "X23 link: exit code 0" rc_is "$OUT/link" 0
check "X23 link: copied as a link" link_to "$WT/.secrets" "$WORK/x23/vault"
check "X23 link: target permissions unchanged" mode_is "$WORK/x23/vault" 500
chmod 700 "$WORK/x23/vault"

# ===================== 제외 목록 등록(6단계): 배포 대상 형태 =====================
NINE="$COPY_FOUR $LINK_THREE .harness .secrets"
exclude_of() { printf '%s/.git/info/exclude' "$FIX"; }
# registered_once <item...> — 제외 목록에 각 항목과 전체가 같은 줄이 정확히 하나씩 있다.
registered_once() { local item; for item in "$@"; do [ "$(grep -cxF -- "$item" "$(exclude_of)" 2>/dev/null)" = 1 ] || return 1; done; }
not_registered() { local item; for item in "$@"; do ! grep -qxF -- "$item" "$(exclude_of)" || return 1; done; }
# unregister <item...> — 등록 전에 끊긴 실행과 같은 상태를 만든다. 항목과 전체가 같은 줄만 지운다.
unregister() {
  local item
  for item in "$@"; do
    grep -vxF -- "$item" "$(exclude_of)" > "$WORK/exclude.next" || true
    cat "$WORK/exclude.next" > "$(exclude_of)"
  done
}
# commit_ignore <line...> — .gitignore 에 줄을 더해 커밋하고 integ 를 옮긴다.
commit_ignore() {
  printf '%s\n' "$@" >> "$FIX/.gitignore"
  git -C "$FIX" add .gitignore
  git_q -C "$FIX" commit -q -m ignore
  git -C "$FIX" branch -f integ HEAD
}

# --- (Y1) 추적하는 .harness / (Y2) 추적하는 .secrets 를 지우고 재실행 → 다시 복사하되 등록하지 않음 ---
for spec in 1:.harness 2:.secrets; do
  item="${spec#*:}"; name="Y${spec%%:*}"
  make_inject_fixture "y${spec%%:*}" "$item"
  run_prov "$OUT/first" "$TOPIC" "$FIX"
  rm -rf "${WT:?}/$item"
  run_prov "$OUT" "$TOPIC" "$FIX"
  check "$name exit code 0" rc_is "$OUT" 0
  check "$name $item copied from main again" same_dir "$FIX/$item" "$WT/$item"
  check "$name worktree status clean" status_is "$WT" ""
  check "$name $item not registered" not_registered "$item"
done

# --- (Y3) 등록 전에 끊긴 상태에서 재실행 → 후보가 모두 등록됨 ---
make_inject_fixture y3
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister $NINE
check "Y3 fixture: candidates show up as untracked" test -n "$(git -C "$WT" status --porcelain)"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y3 exit code 0" rc_is "$OUT" 0
check "Y3 nine candidates registered once" registered_once $NINE
check "Y3 worktree status clean" status_is "$WT" ""
check "Y3 stdout has the ensured line" line_has "$OUT/stdout" "[6] shared exclude ensured:" $NINE

# --- (Y4) 위와 같되 main 의 미추적 CLAUDE.md 가 없어짐 → 등록하지 않음 ---
make_inject_fixture y4
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister $NINE
rm "${FIX:?}/CLAUDE.md"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y4 exit code 0" rc_is "$OUT" 0
check "Y4 CLAUDE.md not registered" not_registered CLAUDE.md
check "Y4 status shows only CLAUDE.md" status_is "$WT" "?? CLAUDE.md"

# --- (Y5) 위와 같되 추적 파일 하나를 수정해 둠 → 그 수정만 남음 ---
make_inject_fixture y5
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister $NINE
printf 'local edit\n' >> "$WT/README.md"
cp "$WT/README.md" "$WORK/y5/readme.before"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y5 exit code 0" rc_is "$OUT" 0
check "Y5 nine candidates registered once" registered_once $NINE
check "Y5 status shows only the edit" status_is "$WT" " M README.md"
check "Y5 edited file unchanged" cmp -s "$WORK/y5/readme.before" "$WT/README.md"

# --- (Y6) 추적 항목·이미 무시하는 항목·후보가 아닌 파일 → 등록하지 않음 ---
make_inject_fixture y6 CLAUDE.md
commit_ignore .serena
add_worktree
printf 'other\n' > "$WT/other.txt"
cp "$WT/other.txt" "$WORK/y6/other.before"
for run in first rerun; do
  run_prov "$OUT/$run" "$TOPIC" "$FIX"
  check "Y6 $run exit code 0" rc_is "$OUT/$run" 0
  check "Y6 $run three names not registered" not_registered CLAUDE.md .serena other.txt
  check "Y6 $run status shows only other.txt" status_is "$WT" "?? other.txt"
  check "Y6 $run other.txt unchanged" cmp -s "$WORK/y6/other.before" "$WT/other.txt"
done

# 안의 파일을 모두 무시하는 폴더도 등록하지 않는다. 등록하면 다시 포함한 파일이 가려진다.
make_inject_fixture y6b
commit_ignore '.claude/*' '!.claude/shared.json'
for run in first rerun; do
  run_prov "$OUT/$run" "$TOPIC" "$FIX"
  check "Y6 ignored contents $run: exit code 0" rc_is "$OUT/$run" 0
  check "Y6 ignored contents $run: .claude not registered" not_registered .claude
  check "Y6 ignored contents $run: status clean" status_is "$WT" ""
done
printf '{}\n' > "$WT/.claude/shared.json"
check "Y6 ignored contents: re-included file shows up" test -n "$(git -C "$WT" status --porcelain -- .claude)"

# --- (Y7) .claude/settings.json 만 추적 → .claude 를 등록하지 않아 새 파일이 드러남 ---
make_inject_fixture y7 .claude/settings.json
add_worktree
printf 'new\n' > "$WT/.claude/new.txt"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y7 exit code 0" rc_is "$OUT" 0
check "Y7 .claude not registered" not_registered .claude
check "Y7 status shows the new file" status_is "$WT" "?? .claude/new.txt"

# --- (Y8) 제외 목록의 마지막 줄이 개행 없이 끝남 ---
make_inject_fixture y8
printf '*.local' > "$(exclude_of)"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y8 exit code 0" rc_is "$OUT" 0
check "Y8 existing pattern and new items on their own lines" registered_once '*.local' $NINE
cp "$(exclude_of)" "$WORK/y8/exclude.before"
run_prov "$OUT/again" "$TOPIC" "$FIX"
check "Y8 rerun leaves the file unchanged" cmp -s "$WORK/y8/exclude.before" "$(exclude_of)"

# --- (Y9) 제외 목록 파일과 info/ 가 없음 → 등록할 것이 있을 때만 만듦 ---
make_inject_fixture y9
run_prov "$OUT/first" "$TOPIC" "$FIX"
rm -rf "${FIX:?}/.git/info"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y9 exit code 0" rc_is "$OUT" 0
check "Y9 nine candidates registered once" registered_once $NINE
check "Y9 worktree status clean" status_is "$WT" ""
make_inject_fixture y9b
commit_ignore $NINE
run_prov "$OUT/first" "$TOPIC" "$FIX"
rm -rf "${FIX:?}/.git/info"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y9 nothing to register: exit code 0" rc_is "$OUT" 0
check "Y9 nothing to register: file not created" absent "$FIX/.git/info"
check "Y9 nothing to register: stdout says so" stdout_has "$OUT" "[6] no injected items to exclude"

# main 의 .git 이 파일이면 git 이 읽는 디렉토리의 제외 목록에 등록한다.
make_inject_fixture y9c
git_q -C "$FIX" init -q --separate-git-dir "$WORK/y9c/gitdir"
check "Y9 fixture: main .git is a file" real_file "$FIX/.git"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y9 .git file: exit code 0" rc_is "$OUT" 0
check "Y9 .git file: worktree status clean" status_is "$WT" ""
y9c_registered() { local item; for item in $NINE; do [ "$(grep -cxF -- "$item" "$WORK/y9c/gitdir/info/exclude")" = 1 ] || return 1; done; }
check "Y9 .git file: nine candidates registered once" y9c_registered

# --- (Y12) .gitignore 가 후보를 다시 포함함 → 등록하지만 status 에는 남음 ---
make_inject_fixture y12
commit_ignore '!/.mcp.json'
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister .mcp.json
for run in rerun again; do
  run_prov "$OUT/$run" "$TOPIC" "$FIX"
  check "Y12 $run exit code 0" rc_is "$OUT/$run" 0
  check "Y12 $run .mcp.json registered once" registered_once .mcp.json
  check "Y12 $run status still shows .mcp.json" status_is "$WT" "?? .mcp.json"
done

# --- (Y13) 확인 명령이 실패하거나 제외 목록을 만들 수 없음 → 종료 코드 1 ---
# failed_at_step6 <out> — 5단계까지 끝난 뒤 7단계에 이르지 않고 종료 코드 1 로 끝났다.
failed_at_step6() { rc_is "$1" 1 && stdout_has "$1" "[5] state copy scoped" && no_line "$1" "[7]"; }
make_inject_fixture y13
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister $NINE
mkdir "$OUT/bin"
# git_failing_on <pattern> — 인자가 패턴에 맞는 git 호출만 종료 코드 9 로 실패시킨다.
git_failing_on() {
  printf '#!/bin/bash\ncase "$*" in %s) exit 9 ;; esac\nexec "%s" "$@"\n' "$1" "$(command -v git)" > "$OUT/bin/git"
  chmod +x "$OUT/bin/git"
}
git_failing_on '*"ls-files -- .harness"'
PATH="$OUT/bin:$PATH" run_prov "$OUT/tracked" "$TOPIC" "$FIX"
check "Y13 tracked check fails: exit code 1" failed_at_step6 "$OUT/tracked"
git_failing_on '*--others*'
PATH="$OUT/bin:$PATH" run_prov "$OUT/others" "$TOPIC" "$FIX"
check "Y13 untracked check fails: exit code 1" failed_at_step6 "$OUT/others"
git_failing_on '*--git-common-dir*'
PATH="$OUT/bin:$PATH" run_prov "$OUT/common" "$TOPIC" "$FIX"
check "Y13 git common dir lookup fails: exit code 1" failed_at_step6 "$OUT/common"
check "Y13 git common dir lookup fails: main untouched" absent "$FIX/info"
chmod 200 "$FIX/.git/info/exclude"
run_prov "$OUT/unreadable" "$TOPIC" "$FIX"
chmod 644 "$FIX/.git/info/exclude"
check "Y13 exclude file cannot be read: exit code 1" failed_at_step6 "$OUT/unreadable"
rm -rf "${FIX:?}/.git/info"; : > "$FIX/.git/info"
run_prov "$OUT/info" "$TOPIC" "$FIX"
check "Y13 info/ cannot be created: exit code 1" failed_at_step6 "$OUT/info"
rm "${FIX:?}/.git/info"; mkdir -p "$FIX/.git/info/exclude"
run_prov "$OUT/exclude" "$TOPIC" "$FIX"
check "Y13 exclude file cannot be created: exit code 1" failed_at_step6 "$OUT/exclude"

# --- (Y14) main 의 .claude 가 끊어진 링크 → 그 링크도 등록 ---
make_inject_fixture y14
rm -rf "${FIX:?}/.claude"; ln -s "$WORK/y14/nowhere" "$FIX/.claude"
run_prov "$OUT/first" "$TOPIC" "$FIX"
unregister .claude
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y14 exit code 0" rc_is "$OUT" 0
check "Y14 .claude registered once" registered_once .claude
check "Y14 worktree status clean" status_is "$WT" ""

# --- (Y15) 등록 전인 5단계에서 멈춤 → 넣은 항목은 등록하고 종료 코드는 그대로 ---
make_inject_fixture y15
add_worktree
mkdir -p "$WT/docs"; ln -s "$FIX/docs/_local" "$WT/docs/_local"
run_prov "$OUT" "$TOPIC" "$FIX"
check "Y15 exit code 1" rc_is "$OUT" 1
check "Y15 stopped at step 5" stderr_has "$OUT" "[5] symlink found: docs/_local"
check "Y15 fixture: .claude and .secrets are in the worktree" test -d "$WT/.claude" -a -d "$WT/.secrets"
check "Y15 nine candidates registered once" registered_once $NINE
check "Y15 injected items not in git status" not_shown "$WT" $NINE

# --- (Y16) .secrets 를 넣은 직후 신호로 끝남 → 넣은 항목은 등록하고 신호의 종료 코드로 끝남 ---
for spec in TERM:143 HUP:129 INT:130; do
  sig="${spec%%:*}"
  make_inject_fixture "y16-$sig"
  run_killed .secrets after "$sig"
  check "Y16 $sig: exit code ${spec#*:}" rc_is "$OUT/killed" "${spec#*:}"
  check "Y16 $sig: stopped before step 5" no_line "$OUT/killed" "[5]"
  check "Y16 $sig: nine candidates registered once" registered_once $NINE
  check "Y16 $sig: worktree status clean" status_is "$WT" ""
  run_prov "$OUT/rerun" "$TOPIC" "$FIX"
  check "Y16 $sig: rerun exit code 0" rc_is "$OUT/rerun" 0
  check "Y16 $sig: rerun no temporary folder or record" no_temp "$WT"
done

# --- (Y17) info/ 가 없고 .claude 복사가 실패 → 제외 목록의 권한은 umask 를 따름 ---
make_inject_fixture y17
rm -rf "${FIX:?}/.git/info"
printf 'x\n' > "$FIX/.claude/unreadable"; chmod 000 "$FIX/.claude/unreadable"
(umask 022; run_prov "$OUT" "$TOPIC" "$FIX" 2>/dev/null)
chmod 600 "$FIX/.claude/unreadable"
check "Y17 exit code 1" rc_is "$OUT" 1
check "Y17 info/ is 755 and exclude is 644" test "$(mode_of "$FIX/.git/info") $(mode_of "$(exclude_of)")" = "755 644"

# ===================== 하네스 원본 저장소 형태 =====================
REPO_ROOT="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2>/dev/null || true)"
if [ -z "$REPO_ROOT" ] || [ ! -f "$REPO_ROOT/scripts/deploy-harness.sh" ] || [ ! -d "$REPO_ROOT/src/.claude" ]; then
  printf 'SKIP harness-source cases (not run from the harness source repository)\n'
else

MARK_LINE="FIXTURE-MAIN-ROOT-ONLY"
MARK_FILE=".claude/skills/wf-worktree-context/SKILL.md"

# 템플릿: 이 저장소 HEAD 의 src/·scripts/·.gitignore 와 루트 CLAUDE.md(src/CLAUDE.md 사본)를 main 에 커밋,
# integ 브랜치, 루트 self-sync, main 상태 파일, settings.local.json, main 루트 사본에만 있는 표식 줄.
make_source_template() {
  local dir="$1"
  init_repo "$dir"
  git -C "$REPO_ROOT" archive HEAD -- src scripts .gitignore | tar -x -C "$dir"
  cp "$dir/src/CLAUDE.md" "$dir/CLAUDE.md"
  write_topic_docs "$dir"
  git -C "$dir" add -A
  git -C "$dir" add -f src/AGENTS.md
  git_q -C "$dir" commit -q -m init
  git -C "$dir" branch integ
  ( cd "$dir" && bash scripts/deploy-harness.sh --no-backup >/dev/null 2>&1 ) || return 1
  write_dev_context "$dir/docs/_local/dev-context.json" other integ
  write_local_dir "$dir"
  printf '{"permissions":{"allow":["main-local-marker"]}}\n' > "$dir/.claude/settings.local.json"
  printf '%s\n' "$MARK_LINE" >> "$dir/$MARK_FILE"
}

# new_source_fixture <case> — 템플릿 복제본 경로를 FIX 에, worktree 경로를 WT 에 둔다.
new_source_fixture() {
  mkdir -p "$WORK/$1"
  cp -R "$TPL" "$WORK/$1/repo"
  FIX="$WORK/$1/repo"
  WT="$(wt_of "$FIX" "$TOPIC")"
}

# snapshot_main <fix> <out> — main 의 하네스 네 항목 내용 해시.
snapshot_main() {
  ( cd "$1" && find .claude .agents .harness AGENTS.md CLAUDE.md \( -type f -o -type l \) -print | LC_ALL=C sort | while IFS= read -r f; do
      if [ -L "$f" ]; then printf 'L %s %s\n' "$f" "$(readlink "$f")"; else shasum -a 256 "$f"; fi
    done ) > "$2"
}
same_file() { cmp -s "$1" "$2"; }
not_link_exists() { [ -e "$1" ] && [ ! -L "$1" ]; }
four_real() { not_link_exists "$1/.claude" && not_link_exists "$1/.agents" && not_link_exists "$1/.harness" && not_link_exists "$1/AGENTS.md"; }
wt_clean() { [ -z "$(git -C "$1" status --porcelain)" ]; }
marker_of() { printf '%s/provision-self-sync.done' "$(git -C "$1" rev-parse --absolute-git-dir)"; }
exclude_count() { if [ -f "$1/.git/info/exclude" ]; then grep -cxF '.harness' "$1/.git/info/exclude" || true; else printf '0\n'; fi; }
head_file_matches() { git -C "$1" show "HEAD:$2" | cmp -s - "$1/$2"; }
wt_topic_is() {
  [ "$(DEV_CONTEXT_PATH="$1/docs/_local/dev-context.json" node "$1/.harness/scripts/dev-context.js" read --field=current_topic)" = "$2" ]
}
run_prov_env() { # run_prov_env <NAME=value> <outdir> <topic> <main> [args...]
  local assign="$1" out="$2" topic="$3" main="$4"; shift 4
  mkdir -p "$out"
  env "$assign" bash "$PROVISION" "$topic" --main "$main" "$@" >"$out/stdout" 2>"$out/stderr"
  printf '%s\n' "$?" > "$out/rc"
}

TPL="$WORK/tpl/repo"
if ! make_source_template "$TPL"; then
  fail "harness-source template build"
else

# --- (A) 최초 프로비저닝 ---
new_source_fixture a
# main 작업 트리의 src/ 에 base 에 없는 미커밋 줄: main 의 src/ 로 만드는 구현을 걸러낸다.
printf 'FIXTURE-MAIN-SRC-UNCOMMITTED\n' >> "$FIX/src/$MARK_FILE"
snapshot_main "$FIX" "$WORK/a/main.before"
EXC_BEFORE="$(exclude_count "$FIX")"
run_prov "$WORK/a/out" "$TOPIC" "$FIX"
snapshot_main "$FIX" "$WORK/a/main.after"
check "A exit code 0" rc_is "$WORK/a/out" 0
check "A base=integ" stdout_has "$WORK/a/out" "[wf-worktree-context] base=integ branch="
check "A four items are real files" four_real "$WT"
git -C "$FIX" show "integ:src/$MARK_FILE" > "$WORK/a/src-mark" 2>/dev/null
check "A harness comes from base src/" same_file "$WORK/a/src-mark" "$WT/$MARK_FILE"
lacks_line() { [ -f "$1" ] && ! grep -qF -- "$2" "$1"; }
check "A main root-copy marker absent in worktree" lacks_line "$WT/$MARK_FILE" "$MARK_LINE"
check "A main uncommitted src/ line absent in worktree" lacks_line "$WT/$MARK_FILE" "FIXTURE-MAIN-SRC-UNCOMMITTED"
check "A main four items unchanged" same_file "$WORK/a/main.before" "$WORK/a/main.after"
check "A step 3 skipped existing .harness" stdout_has "$WORK/a/out" "[3] .harness exists — skip"
check "A shared exclude .harness count unchanged" test "$(exclude_count "$FIX")" = "$EXC_BEFORE"
check "A isolation probe is the target topic" probe_is "$WORK/a/out" "$TOPIC"
check "A main current_topic unchanged" main_topic_is "$FIX" other
check "A worktree status clean" wt_clean "$WT"
check "A settings.local.json copied from main" same_file "$FIX/.claude/settings.local.json" "$WT/.claude/settings.local.json"
check "A marker exists" test -f "$(marker_of "$WT")"
check "A main topic baseBranch pinned to integ" topic_base_is "$FIX/docs/_local/dev-context.json" integ
check "A worktree state copy has baseBranch integ" topic_base_is "$WT/docs/_local/dev-context.json" integ

# --- (B) 재실행: 1b 건너뜀 ---
run_prov "$WORK/a/out-b" "$TOPIC" "$FIX"
check "B exit code 0" rc_is "$WORK/a/out-b" 0
check "B 1b skipped by marker" stdout_has "$WORK/a/out-b" "[1b] self-sync marker exists — skip"

# --- (B2) --base other-branch 재실행: 기록(integ)과 충돌해 정지, 기존 HEAD 유지 ---
git_q -C "$FIX" commit -q --allow-empty -m b2
git -C "$FIX" branch other-branch
OLD_HEAD="$(git -C "$WT" rev-parse HEAD)"
check "B2 fixture: other-branch differs from worktree HEAD" test "$(git -C "$FIX" rev-parse other-branch)" != "$OLD_HEAD"
run_prov "$WORK/a/out-b2" "$TOPIC" "$FIX" --base other-branch
check "B2 exit code 3" rc_is "$WORK/a/out-b2" 3
check "B2 stderr has conflicts with recorded" stderr_has "$WORK/a/out-b2" "conflicts with recorded"
check "B2 worktree HEAD kept" test "$(git -C "$WT" rev-parse HEAD)" = "$OLD_HEAD"
check "B2 feature branch kept" test "$(git -C "$FIX" rev-parse "feature/$TOPIC")" = "$OLD_HEAD"

# --- (I) worktree 상태 파일의 current_topic·status 변경 뒤 재실행 ---
WDC="$WT/docs/_local/dev-context.json"
DEV_CONTEXT_PATH="$WDC" node "$WT/.harness/scripts/dev-context.js" set-field --field=current_topic --value=other >/dev/null
node -e '
  const fs = require("fs"); const [f, t] = process.argv.slice(1)
  const c = JSON.parse(fs.readFileSync(f, "utf8")); c.topics[t].status = "tampered-status"
  fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n")
' "$WDC" "$TOPIC"
topics_config() { node -e '
  const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
  process.stdout.write(JSON.stringify({ topics: c.topics, config: c.config }))
' "$1"; }
I_STATUS="$(node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String(c.topics[process.argv[2]].status))' "$WDC" "$TOPIC")"
check "I fixture: current_topic changed to other" wt_topic_is "$WT" other
check "I fixture: status changed" test "$I_STATUS" = "tampered-status"
topics_config "$WDC" > "$WORK/a/i.before"
run_prov "$WORK/a/out-i" "$TOPIC" "$FIX"
topics_config "$WDC" > "$WORK/a/i.after"
check "I exit code 0" rc_is "$WORK/a/out-i" 0
check "I current_topic is the target topic" wt_topic_is "$WT" "$TOPIC"
check "I topics and config unchanged" same_file "$WORK/a/i.before" "$WORK/a/i.after"

# --- (J) 표식이 있는 worktree 에서 .agents 만 main 링크 ---
snapshot_main "$FIX" "$WORK/a/main.j.before"
rm -rf "$WT/.agents"
ln -s "$FIX/.agents" "$WT/.agents"
run_prov "$WORK/a/out-j" "$TOPIC" "$FIX"
snapshot_main "$FIX" "$WORK/a/main.j.after"
check "J exit code 1" rc_is "$WORK/a/out-j" 1
check "J stderr names .agents" stderr_has "$WORK/a/out-j" ".agents"
check "J stderr has teardown guidance" stderr_has "$WORK/a/out-j" "teardown"
check "J main unchanged" same_file "$WORK/a/main.j.before" "$WORK/a/main.j.after"

# --- (N) 표식 삭제 + CLAUDE.md 스테이징 변경 뒤 재실행 (A 를 새로 만든다) ---
new_source_fixture n
run_prov "$WORK/n/out-a" "$TOPIC" "$FIX" >/dev/null
rm -f "$(marker_of "$WT")"
printf 'local edit\n' >> "$WT/CLAUDE.md"
git -C "$WT" add CLAUDE.md
run_prov "$WORK/n/out" "$TOPIC" "$FIX"
check "N exit code 0" rc_is "$WORK/n/out" 0
check "N CLAUDE.md restored to HEAD" head_file_matches "$WT" CLAUDE.md
check "N worktree status clean" wt_clean "$WT"
check "N marker recreated" test -f "$(marker_of "$WT")"

# --- (H) DEV_CONTEXT_PATH 미끼 파일 ---
new_source_fixture h
DECOY="$WORK/h/decoy.json"
printf '{"current_topic":"decoy","topics":{},"config":{"git":{"baseBranch":"decoy"}}}\n' > "$DECOY"
cp "$DECOY" "$WORK/h/decoy.before"
run_prov_env "DEV_CONTEXT_PATH=$DECOY" "$WORK/h/out" "$TOPIC" "$FIX"
check "H exit code 0" rc_is "$WORK/h/out" 0
check "H base=integ" stdout_has "$WORK/h/out" "[wf-worktree-context] base=integ branch="
check "H isolation probe is the target topic" probe_is "$WORK/h/out" "$TOPIC"
check "H decoy file unchanged" same_file "$WORK/h/decoy.before" "$DECOY"
check "H main current_topic unchanged" main_topic_is "$FIX" other

# --- (F) 표식 없는 옛 worktree 의 .claude 링크 ---
new_source_fixture f
git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ
ln -s "$FIX/.claude" "$WT/.claude"
snapshot_main "$FIX" "$WORK/f/main.before"
run_prov "$WORK/f/out" "$TOPIC" "$FIX"
snapshot_main "$FIX" "$WORK/f/main.after"
check "F exit code 1" rc_is "$WORK/f/out" 1
check "F stderr names .claude" stderr_has "$WORK/f/out" ".claude"
check "F stderr has teardown guidance" stderr_has "$WORK/f/out" "teardown"
check "F marker not created" test ! -f "$(marker_of "$WT")"
check "F main unchanged" same_file "$WORK/f/main.before" "$WORK/f/main.after"

# --- (G) worktree 에 다른 settings.local.json 만 있음 ---
new_source_fixture g
git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ
mkdir -p "$WT/.claude"
printf '{"permissions":{"allow":["stale-partial-copy"]}}\n' > "$WT/.claude/settings.local.json"
run_prov "$WORK/g/out" "$TOPIC" "$FIX"
check "G exit code 0" rc_is "$WORK/g/out" 0
check "G four items are real files" four_real "$WT"
check "G settings.local.json replaced by main's" same_file "$FIX/.claude/settings.local.json" "$WT/.claude/settings.local.json"
check "G marker exists" test -f "$(marker_of "$WT")"

# --- (G2) worktree settings.local.json 이 main 파일로 가는 링크 ---
new_source_fixture g2
git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ
mkdir -p "$WT/.claude"
ln -s "$FIX/.claude/settings.local.json" "$WT/.claude/settings.local.json"
cp "$FIX/.claude/settings.local.json" "$WORK/g2/main-settings.before"
run_prov "$WORK/g2/out" "$TOPIC" "$FIX"
check "G2 exit code 0" rc_is "$WORK/g2/out" 0
check "G2 settings.local.json is a real file" not_link_exists "$WT/.claude/settings.local.json"
check "G2 settings.local.json equals main's" same_file "$FIX/.claude/settings.local.json" "$WT/.claude/settings.local.json"
check "G2 main settings.local.json unchanged" same_file "$WORK/g2/main-settings.before" "$FIX/.claude/settings.local.json"

# --- (K) 커밋된 루트 CLAUDE.md 가 src/CLAUDE.md 와 다름 ---
new_source_fixture k
printf '\nroot-only line for K\n' >> "$FIX/CLAUDE.md"
git -C "$FIX" add CLAUDE.md
git_q -C "$FIX" commit -q -m k
git -C "$FIX" branch -f integ HEAD
check "K fixture: integ CLAUDE.md differs from src/CLAUDE.md" test "$(git -C "$FIX" show integ:CLAUDE.md)" != "$(git -C "$FIX" show integ:src/CLAUDE.md)"
run_prov "$WORK/k/out" "$TOPIC" "$FIX"
check "K exit code 0" rc_is "$WORK/k/out" 0
check "K CLAUDE.md matches HEAD" head_file_matches "$WT" CLAUDE.md
check "K worktree status clean" wt_clean "$WT"

# --- (M) 루트 CLAUDE.md 미추적, /CLAUDE.md 무시 ---
new_source_fixture m
git -C "$FIX" rm -q --cached CLAUDE.md
printf '/CLAUDE.md\n' >> "$FIX/.gitignore"
git -C "$FIX" add .gitignore
git_q -C "$FIX" commit -q -m m
git -C "$FIX" branch -f integ HEAD
absent_in_rev() { ! git -C "$1" cat-file -e "$2" 2>/dev/null; }
check "M fixture: integ has no root CLAUDE.md" absent_in_rev "$FIX" integ:CLAUDE.md
run_prov "$WORK/m/out" "$TOPIC" "$FIX"
check "M exit code 0" rc_is "$WORK/m/out" 0
check "M CLAUDE.md is a real file" not_link_exists "$WT/CLAUDE.md"
check "M CLAUDE.md equals src/CLAUDE.md" same_file "$WT/src/CLAUDE.md" "$WT/CLAUDE.md"
check "M worktree status clean" wt_clean "$WT"

# --- (W1) 하네스 Python 환경: 첫 실행에서 자기 동기화가 한 번만 설치 ---
new_source_fixture w1
count_setup "$FIX/src/$RT/setup.sh"
git -C "$FIX" add src
git_q -C "$FIX" commit -q -m w1
git -C "$FIX" branch -f integ HEAD
: > "$FIX/$RT/.venv/main-only"
SETUP_CALLS="$WORK/w1/out/calls" run_prov "$WORK/w1/out" "$TOPIC" "$FIX"
check "W1 exit code 0" rc_is "$WORK/w1/out" 0
check "W1 setup called once" setup_calls_are "$WORK/w1/out" 1
check "W1 environment installed" venv_ready "$WT"
check "W1 main .venv not copied" absent "$WT/$RT/.venv/main-only"
check "W1 worktree status clean" wt_clean "$WT"

# --- (W2) 하네스의 것이 아닌 .venv → 중단, 치운 뒤 재실행으로 완료 ---
new_source_fixture w2
git_q -C "$FIX" worktree add "$WT" -b "feature/$TOPIC" integ
mkdir -p "$WT/$RT/.venv"
printf 'mine\n' > "$WT/$RT/.venv/mine"
run_prov "$WORK/w2/out" "$TOPIC" "$FIX"
check "W2 exit code non-zero" test "$(cat "$WORK/w2/out/rc")" != 0
check "W2 reason" stderr_has "$WORK/w2/out" "was not created by this harness"
check "W2 marker not created" test ! -f "$(marker_of "$WT")"
check "W2 .venv kept" grep -qx mine "$WT/$RT/.venv/mine"
mv "$WT/$RT/.venv" "$WORK/w2/moved"
run_prov "$WORK/w2/out2" "$TOPIC" "$FIX"
check "W2 rerun exit code 0" rc_is "$WORK/w2/out2" 0
check "W2 rerun marker exists" test -f "$(marker_of "$WT")"
check "W2 rerun environment installed" venv_ready "$WT"

# --- (W3) uv 없음 ---
new_source_fixture w3
PATH="$NOUV_PATH" run_prov "$WORK/w3/out" "$TOPIC" "$FIX"
check "W3 exit code 0" rc_is "$WORK/w3/out" 0
check "W3 warning with cause and command" repair_warning "$WORK/w3/out/stdout" "[deploy-harness] warning: runtime setup failed" "uv is not installed" "$WT"
check "W3 warning reaches the start notice" test "$(extract_warnings "$WORK/w3/out/stdout")" = "$(grep -F 'runtime setup failed' "$WORK/w3/out/stdout")"
check "W3 marker exists" test -f "$(marker_of "$WT")"

# --- (W4) .venv/.gitignore 가 생기기 전에 끊긴 설치 ---
new_source_fixture w4
FAKE_UV_ABORT=1 run_prov "$WORK/w4/out" "$TOPIC" "$FIX"
check "W4 exit code 0" rc_is "$WORK/w4/out" 0
check "W4 partial .venv hidden from git status" aborted_install_hidden "$WT"

# --- (Y10) 다섯 항목을 .gitignore 가 무시함 → 제외 목록 불변 ---
FIVE=".claude .agents .harness AGENTS.md CLAUDE.md"
new_source_fixture y10
git -C "$FIX" rm -q --cached CLAUDE.md
commit_ignore /CLAUDE.md
cp "$(exclude_of)" "$WORK/y10/exclude.before"
run_prov "$WORK/y10/out" "$TOPIC" "$FIX"
check "Y10 exit code 0" rc_is "$WORK/y10/out" 0
check "Y10 exclude file unchanged" same_file "$WORK/y10/exclude.before" "$(exclude_of)"
check "Y10 worktree status clean" wt_clean "$WT"

# --- (Y11) 무시 패턴이 없음 → 다섯 항목은 등록하지 않고 나머지 후보만 등록 ---
new_source_fixture y11
git -C "$FIX" rm -q --cached CLAUDE.md
grep -vxE '/\.claude/|/\.agents/|/\.harness/|AGENTS\.md' "$FIX/.gitignore" > "$WORK/y11/gitignore"
cat "$WORK/y11/gitignore" > "$FIX/.gitignore"
commit_ignore '# y11'
printf '{}\n' > "$FIX/.mcp.json"
five_untracked() {
  local item status
  status="$(git -C "$WT" status --porcelain)"
  for item in .claude/ .agents/ .harness/ AGENTS.md CLAUDE.md; do printf '%s\n' "$status" | grep -qxF -- "?? $item" || return 1; done
}
mcp_hidden() { registered_once .mcp.json && ! git -C "$WT" status --porcelain | grep -qF .mcp.json; }
run_prov "$WORK/y11/out" "$TOPIC" "$FIX"
check "Y11 exit code 0" rc_is "$WORK/y11/out" 0
check "Y11 five items not registered" not_registered $FIVE
check "Y11 five items stay untracked" five_untracked
check "Y11 .mcp.json registered" mcp_hidden
unregister .mcp.json
run_prov "$WORK/y11/out2" "$TOPIC" "$FIX"
check "Y11 .mcp.json re-registered on rerun" mcp_hidden
check "Y11 five items still not registered on rerun" not_registered $FIVE

fi
fi

if [ "$FAILS" -gt 0 ]; then
  printf '\n%s test(s) failed\n' "$FAILS"
  exit 1
fi
printf '\nall tests passed\n'
