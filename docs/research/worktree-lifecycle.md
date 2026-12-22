# worktree 프로비저닝과 정리

*정리: 2026-12-22 | 원자료는 주제별 웹 조사 보고서이며, 각 절의 수치와 도구 동작은 조사일 기준이다.*

worktree를 만들고, 의존성을 설치하고, 세션을 닫고, 제거하는 순서에 관한 근거와 실측이다. 병렬 레인(#84)과 teardown 개선(#114)에서 쓴다.

## A. 프로비저닝: 패키지 관리자와 고정 설치

*조사: 2026-12-16*

**현재 상태**: #118·#120에서 추적 lockfile 기준 판별과 고정 설치, 상태 파일의 토픽 분리로 반영했다. `packageManager` 필드 판별은 채택하지 않았다.

### lockfile로 패키지 관리자 판별

- `package-manager-detector`(ni의 판별 라이브러리)는 기본으로 lockfile → `packageManager` 필드 → `devEngines.packageManager` 필드 순으로 찾는다. 전략 순서는 설정으로 바꿀 수 있다 ([README](https://github.com/antfu-collective/package-manager-detector/blob/main/README.md)).
- `ni`는 `yarn.lock`·`pnpm-lock.yaml`·`pnpm-workspace.yaml`·`package-lock.json`·`bun.lock`·`bun.lockb`·`deno.json` 등을 보고 관리자를 정한다. lockfile이 없을 때의 기본값은 `defaultAgent`(기본 `prompt`, 즉 사용자에게 묻기)다 ([ni README](https://github.com/antfu/ni/blob/main/README.md)).
- `detect-package-manager`(egoist)는 lockfile이 없으면 설치된 명령(`yarn`·`pnpm`·`bun`)을 확인하고 그것도 없으면 npm으로 정한다 ([egoist/detect-package-manager](https://github.com/egoist/detect-package-manager/)). 설치된 명령으로 판별하면 기기마다 결과가 달라질 수 있다.
- Bun은 텍스트 `bun.lock`과 바이너리 `bun.lockb` 두 형식이 공존한다 ([identify-package-manager](https://github.com/maks-io/identify-package-manager/)).

### 고정 설치와 lockfile 처리

- `npm ci`는 `package-lock.json`(또는 `npm-shrinkwrap.json`)이 있어야 하고, lockfile을 절대 쓰지 않는다. `package.json`과 lockfile이 어긋나면 실패한다 ([npm-ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/)).
- `pnpm install --frozen-lockfile`이 `npm ci`에 해당한다. pnpm은 CI를 감지하면 자동으로 frozen 모드가 된다 ([pnpm CI](https://pnpm.io/continuous-integration), [Stack Overflow](https://stackoverflow.com/questions/70154568/pnpm-equivalent-command-for-npm-ci)).
- ni는 관리자별 고정 설치 명령을 하나로 묶는다(`nci`): `npm ci`, `yarn install --frozen-lockfile`(Yarn 1)·`--immutable`(Berry), `pnpm install --frozen-lockfile`, `bun install --frozen-lockfile` ([ni README](https://github.com/antfu/ni/blob/main/README.md)).
- 고정 설치는 lockfile을 바꾸지 않으므로 "설치 후 lockfile 되돌리기"가 필요 없다. 반대로 lockfile과 `package.json`이 어긋난 브랜치에서는 실패한다.

### worktree 부트스트랩과 상태 격리

- 새 worktree에는 추적 파일만 체크아웃되므로 `node_modules`가 없고 설치가 필요하다 ([GitWorktree.org](https://www.gitworktree.org/guides/node-modules)).
- AI 에이전트용 worktree 설정 스크립트는 대개 lockfile로 관리자를 판별해 설치하고, 무시된 로컬 파일(`.env` 등)을 복사한다 ([empire](https://github.com/marcoskichel/empire/blob/main/plugins/empire-git/scripts/worktree-setup.sh), [worktree-bootstrap](https://github.com/richardbowman/agent-skills/blob/main/worktree-bootstrap/worktree-bootstrap), [Claude Code worktrees](https://code.claude.com/docs/en/worktrees)).
- worktree가 분리하는 것은 작업 파일·`HEAD`·인덱스뿐이다. 포트·DB·도구 상태 파일은 공유되므로 도구가 직접 분리해야 한다 ([Agent Messaging Service](https://docs.agentmessagingservice.com/guides/git-worktrees-for-ai-agents), [Ready Solutions AI](https://readysolutions.ai/blog/2026-06-06-parallel-claude-code-sessions-one-repo/)).
- 상태 파일을 worktree마다 두는 도구는 worktree 안에서 실행될 때 자기 범위만 보이도록 경로를 결정한다(예: Coding OS의 worktree 라우팅) ([Coding OS state files](https://coding-os.dev/docs/engineering/state-files)).

### 조사 당시 결론

- 관리자 판별은 lockfile 우선, 없으면 `packageManager` 필드, 그래도 없으면 정해진 동작(설치 건너뛰기 또는 npm)으로 둔다. 설치된 명령 유무로 판별하지 않는다(기기마다 결과가 달라짐).
- lockfile이 추적되는 경우 고정 설치(`npm ci`·`--frozen-lockfile`)를 쓰면 lockfile 되돌리기 단계가 필요 없다. 다만 lockfile과 `package.json`이 어긋나면 프로비저닝이 실패하는 점을 감안해야 한다.
- lockfile을 되돌리는 단계를 유지한다면, 추적되는 파일일 때만 되돌린다.
- worktree 상태 파일은 그 worktree가 맡은 범위(대상 토픽)만 담는 것이 선례와 맞는다.

## B. 제거 전 가드

*조사: 2026-12-02*

**현재 상태**: #81에서 반영했다. 그 뒤 `done/` 아카이브가 없어져 지금 가드는 토픽 상태와 사용 중 프로세스를 본다(`docs/specs/worktree-teardown.md`). 본문의 `docs/_local/{backlog,active,done}/` 경로는 당시 구조다. git이 무시된 파일을 보호하지 않는다는 사실은 그대로 유효하다.

### `git worktree remove`와 무시된 파일

- 공식 문서: "Only clean worktrees (no untracked files and no modification in tracked files) can be removed. Unclean worktrees ... can be removed with `--force`." 무시된 파일은 clean 판정 기준에 없다 ([git-worktree 문서](https://git-scm.com/docs/git-worktree)).
- 재현: `*.log`를 무시하는 저장소에서 worktree에 `keep.log`를 만들고 `git worktree remove`(force 없음)를 실행하면 rc=0으로 끝나고 파일이 사라진다 ([oh-my-codex #3897](https://github.com/Yeachan-Heo/oh-my-codex/issues/3897)).
- `git status --porcelain`은 무시된 파일을 보여 주지 않는다. `--ignored`를 붙여야 `!!` 항목이 나온다 ([chroxy #5244](https://github.com/blamechris/chroxy/issues/5244), [yoloabdo 블로그](https://yoloabdo.com/blog/git-worktree-remove-keep-branch/)).
- 강제 제거로 지운 미커밋·무시 파일은 git 객체 DB에 들어간 적이 없어 reflog로도 복구할 수 없다 ([Orchard](https://orchardgit.com/blog/clean-up-git-worktrees/)).

### 선례: 제거 전 하드 가드

- chroxy #5244: clean 판정이 무시된 파일을 놓쳐 자동 정리가 `.env.local` 등을 지웠다. 제안된 수정은 "무시된 항목이 있으면 not clean으로 보고 건너뛴다"다 ([chroxy #5244](https://github.com/blamechris/chroxy/issues/5244)).
- oh-my-codex #3897: 팀 종료 시 worktree 제거가 무시된 경로의 작업물을 지웠다. 수정 후 종료 절차는 무시된 파일이 있으면 중단하고, 런타임 소유 증거만 정리하며, `--force`로만 제거를 강행한다 ([oh-my-codex #3897](https://github.com/Yeachan-Heo/oh-my-codex/issues/3897)).
- 해당 이슈는 "재생성 가능한 무시 트리(`node_modules`, 빌드 산출물)와 사용자 작업을 구분해야 한다(allowlist 등)"고 지적한다. 이 하네스의 경우 보호 대상은 `docs/_local/{backlog,active,done}/<topic>/`처럼 경로가 정해져 있어 allowlist 문제가 단순하다 (추론).
- 오래된 셸 선례로, 표식 파일이 있는 디렉토리만 지우는 "표식 확인 후 삭제" 패턴이 있다 ([wipe-build-tree](https://svn.red-bean.com/repos/jimb-scripts/trunk/nightly/bin/wipe-build-tree)).

### `--force`의 의미

- `--force`는 안전 거부를 넘는 용도로만 쓰고 `--yes`의 동의어로 쓰지 않는다. 같은 플래그는 모든 명령에서 같은 뜻이어야 한다 ([svetzal cli-ux](https://github.com/svetzal/guidelines/blob/main/conventions/cli-ux.md)).
- 위험한 작업은 확인을 받고, 스크립트에서는 명시 플래그로 강행하게 한다 ([clig.dev](https://clig.dev/)).
- git 자체도 `remove --force` 한 번은 "unclean 거부"를, 두 번은 "lock 거부"를 넘는다. 거부 종류에 따라 단계를 나눈 사례다 ([git-worktree 문서](https://git-scm.com/docs/git-worktree)).
- 시사점(추론): 현재 `teardown.sh --force`는 "미커밋 변경 무시"를 뜻한다. 여기에 "아카이브 없음 무시"까지 얹으면 하나의 플래그가 서로 다른 두 거부를 함께 넘는다. 한 플래그로 둘지, 플래그를 나눌지는 스펙에서 결정한다.

### bash 스크립트 테스트 패턴

- bats-core는 TAP 호환 bash 테스트 프레임워크로, `setup`에서 `mktemp -d` 작업 디렉토리를 만들고 `teardown`에서 지우는 패턴을 쓴다 ([bats-core 튜토리얼](https://bats-core.readthedocs.io/en/stable/tutorial.html), [bats test_helper](https://github.com/sstephenson/bats/blob/master/test/test_helper.bash)).
- 이 저장소에는 외부 프레임워크 없이 같은 패턴을 쓰는 `provision.test.sh`(mktemp 픽스처 저장소, `check`/`pass`/`fail` 헬퍼, FAIL 1건 이상이면 exit 1)가 이미 있다. 의존성을 늘리지 않으려면 이 형식을 따르는 편이 맞다 (추론, 저장소 관찰).

### 조사 당시 결론

- 보호는 git의 clean 판정에 맡기지 말고, 스크립트가 보호 대상 경로를 직접 검사해야 한다. `docs/_local/`은 무시된 경로라 git이 막지 않는다.
- "아카이브 있음"은 디렉토리 존재가 아니라 파일 존재로 판정한다(이슈 재현 사례에서 빈 `done/`이 오판 원인이었다).
- 선례 두 건 모두 "거부 + 유실될 항목 출력 + 명시적 강행 플래그" 구조로 수렴했다.
- `--force`의 의미를 넓힐지(미커밋 + 아카이브 없음) 나눌지는 설계 결정 사항이다.
- 테스트는 기존 `provision.test.sh` 형식(`teardown.test.sh`)으로 둔다.

## C. 세션을 먼저 닫는 순서와 cmux 동작

*조사: 2026-12-04*

**현재 상태**: #85에서 반영했다. cmux 표는 0.65.2에서 직접 잰 값이라 버전이 바뀌면 다시 확인한다.

### 다른 도구의 정리 순서

- **agent-of-empires**: 삭제 순서를 `on_destroy` 훅 → tmux kill → (샌드박스) worktree 사전 정리 → 컨테이너 제거 → 호스트 worktree 제거 → 브랜치 삭제로 고정했다. 이전 순서(worktree 먼저)에서는 "cannot remove working tree", "contains modified or untracked files" 같은 간헐 실패가 났다. 단계마다 로그 이벤트를 내고 순서 테스트를 두었다 ([agent-of-empires 14c9529](https://github.com/agent-of-empires/agent-of-empires/commit/14c9529730795ec54b14e948355fb5201ed305e8)).
- **happy**: `git worktree remove --force` 직전에 작업 디렉토리가 worktree 안인 프로세스를 찾아 SIGTERM을 보낸다. macOS는 `lsof`, Linux는 `/proc/<pid>/cwd`를 쓰고, 경로를 `pwd -P`로 정규화하며, 이름 접두어만 같은 형제 디렉토리는 제외한다 ([slopus/happy#1422](https://github.com/slopus/happy/pull/1422)). 이 PR은 닫혔다(병합 여부 미확인).
- **gastown**: 종료 단계를 단계별로 강해지게 나누고(`down`, `--polecats`, `--all`, `--nuke`), 세션 프로세스에 SIGTERM을 보낸 뒤 짧은 유예 후 고아 정리를 한다 ([gastown down.go](https://github.com/steveyegge/gastown/blob/main/internal/cmd/down.go)).
- 같은 계열의 사고 보고: worktree 안에 cwd가 있는 상태에서 정리가 실패하는 문제([obra/superpowers#238](https://github.com/obra/superpowers/issues/238)), worker cwd를 정리 전에 놓아주는 수정([hermes-agent#112429](https://github.com/NousResearch/hermes-agent/pull/112429)). 두 출처는 검색 요약으로만 확인했다(본문 미열람).

### git worktree는 프로세스를 보지 않는다

- `git worktree remove`는 작업 트리에 변경이 있을 때만 거부하고, 깨끗하면 안에 프로세스가 있어도 즉시 지운다(git 2.54, macOS 실측) ([joxo](https://joxo.ai/blog/remove-git-worktree-while-agent-runs)).
- 지워진 디렉토리 안에 남은 프로세스는 `pwd`만 옛 경로를 출력하고, `git status`·파일 쓰기·`node`·`npm`은 모두 실패한다. 에이전트는 이 상태에서 재시도하거나 엉뚱한 오류를 보고한다 (같은 출처).
- 브랜치는 남으므로 커밋된 작업은 보존되고, `--force`로 지운 미커밋 변경은 사라진다 (같은 출처).
- 사용 중 판정 방법: `lsof -d cwd` 결과를 `pwd -P`로 정규화한 경로와 `(/|$)` 앵커로 대조한다 (같은 출처, happy#1422와 일치).

### cmux의 닫기 동작 (로컬 실측, cmux 0.65.2)

출처는 이 저장소 세션에서 실행한 실험이다. 실험용 workspace를 만들어 확인한 뒤 모두 닫았다.

| 상황 | 명령 | 결과 |
|---|---|---|
| workspace의 유일한 surface에서 `sleep` 실행 중 | `close-surface --surface <ref>` | `Error: invalid_state: Cannot close the last surface`, 종료 코드 1 |
| 같은 workspace | `close-workspace --workspace <ref>` | `Error: confirmation_required: 워크스페이스에서 프로세스가 실행 중입니다. --force로 다시 시도하세요`, 종료 코드 1 |
| 셸이 프롬프트에서 대기(Ctrl+C로 `sleep` 종료 후) | `close-workspace` (`--force` 없음) | `OK workspace:<N>`, 종료 코드 0 |
| 실행 중 프로세스 있음 | `close-workspace --force` | `OK workspace:<N>`, 종료 코드 0, 해당 tty 소멸(프로세스 종료) |
| 이미 닫힌 ref | `close-workspace` / `tree --workspace` | `Error: Workspace ref not found: <ref>`, 종료 코드 1 |
| Claude Code가 입력 대기 중 | `list-status --workspace <ref>` | `claude_code=Idle icon=pause.circle.fill ...` |
| Claude Code 입력 대기 중 | `close-workspace` (`--force` 없음) | `confirmation_required`, 종료 코드 1 |
| Claude Code가 폴더 신뢰 확인 화면 | `list-status` | `program_status=claude-code · trust this folder icon=bell.fill ...` |
| 작업 중인 Claude Code(이 세션) | `list-status` | `claude_code=Running ... work=running` |

추가 관찰:

- `close-workspace --help`에는 `--force`가 나오지 않지만, 거부 메시지가 `--force`를 안내하고 실제로 동작했다. `close-surface --help`에는 `--force`("Close even when a live process would be killed")가 있다.
- `tree --json`의 surface 항목에 `tty`(예: `ttys006`)가 있어 `ps -t <tty>`로 그 surface의 프로세스를 볼 수 있다.
- 거부(`confirmation_required`)와 대상 없음(`not found`)이 같은 종료 코드 1이다. 종료 코드만으로는 구분할 수 없다.
- 확인 대화를 띄울지 판단하는 기준은 셸 통합이 보고하는 셸 상태(`prompt`/`running`)다. 프롬프트에서 쉬는 셸은 확인 없이 닫히고, 명령이 돌고 있으면 확인을 요구한다 ([cmux#1386](https://github.com/manaflow-ai/cmux/pull/1386)). Claude Code는 셸에서 실행 중인 명령이므로 입력 대기 중에도 "running"으로 취급된다(실측과 일치).
- 사이드바에서 바쁜 workspace를 닫을 때 확인을 묻는 변경이 진행 중이다 ([cmux#47466](https://github.com/manaflow-ai/cmux/pull/47466), open). 닫기가 거부된 workspace가 사이드바에서 숨는 버그 보고도 있다 ([cmux#34356](https://github.com/manaflow-ai/cmux/issues/34356), open).

### Claude Code 유휴 판정

- Claude Code의 `idle_prompt` 알림은 60초 타이머 휴리스틱이라 지연과 오탐이 있다는 기능 요청이 있었다(stale로 닫힘) ([claude-code#32634](https://github.com/anthropics/claude-code/issues/32634)). 턴 종료를 즉시 알리려면 Stop 훅을 쓰는 우회가 제안됐다 (같은 출처의 코멘트).
- cmux는 Claude Code 래퍼가 훅을 자동 주입해 workspace 상태(`claude_code=Running`/`Idle`, 또는 신뢰·권한 확인 같은 입력 요청 상태)를 기록한다 (`cmux hooks --help`, 위 실측). 이 값은 Stop 훅 기반이라 타이머 휴리스틱보다 즉각적이다(추론: 실측 15초 안에 `Idle`로 바뀌었다).
- 화면 기반 판정(`cmux read-screen`)도 가능하지만, 프롬프트 모양은 Claude Code 버전에 따라 바뀔 수 있어 상태 값보다 불안정하다(추론).

### 조사 당시 결론

- teardown 순서를 "세션 종료 → 종료 확인 → worktree 제거"로 바꾼다. 선례(agent-of-empires)와 실패 양상(joxo)이 이 순서를 지지한다.
- 세션 종료 실패는 worktree 제거 전에 오류로 멈춘다. cmux는 거부와 대상 없음을 같은 종료 코드로 내므로, "이미 닫힘"은 `tree --workspace <ref>`(또는 workspace 목록) 재조회 결과로만 판정한다.
- 입력 대기 중인 Claude Code도 `--force` 없이는 닫히지 않는다. 강제 종료 전에 `list-status`의 `claude_code=Idle`로 유휴를 확인하고, `Running`이거나 입력 요청 상태면 사용자에게 묻거나 멈춘다.
- workspace에 surface가 하나뿐이면 `close-surface`는 항상 `invalid_state`로 실패한다. `flow-worktree` start가 만드는 workspace 방식 세션은 `close-workspace`로 닫아야 한다.
- 세션 ref를 모를 때(사용자가 `--workspace`/`--surface`를 주지 않음)의 보조 수단으로, worktree 경로 안에 cwd가 있는 프로세스를 `lsof -d cwd`로 찾아 제거를 막을 수 있다.
