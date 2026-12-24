# Worktree Provisioning

> `wf-worktree-context`의 `provision.sh`가 토픽용 sibling worktree를 만들고 git이 추적하지 않는 하네스 컨텍스트를 넣는다. 시작하려면 토픽이 `plan:confirmed` 이상이고 스펙·계획·결정 기록이 기준 브랜치에 커밋돼 있어야 한다. `flow-worktree`가 이 스크립트를 한 번 실행해 결과를 판정하고, teardown에서 base 브랜치 머지 여부를 확인한다.

## Overview

토픽 하나를 `<repo>.worktrees/<topic>` 위치의 worktree(브랜치 `feature/<topic>`)에서 격리해 작업한다. 하네스(`.claude`·`.agents`·`.harness`·`AGENTS.md`)는 git이 무시하므로 새 worktree에는 들어 있지 않다. `provision.sh`가 이를 채운다. 채우는 방식은 저장소 종류에 따라 다르다.

| 저장소 | 하네스를 채우는 방식 |
|---|---|
| 하네스 원본 저장소 (`scripts/deploy-harness.sh` 파일과 `src/.claude` 디렉토리가 함께 있음) | 1b 단계: worktree 안에서 self-sync를 실행해 worktree 자신의 `src/`(base 기준)로 실파일을 만든다 |
| 배포 대상 프로젝트 | 2단계: `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md`를 main에서 복사하고, `.codex`·`.mcp.json`·`.serena`는 main으로 가는 심볼릭 링크로 넣는다. 3단계: `.harness`를 복사한다 |

원본 저장소에서 실파일을 만드는 이유는 두 가지다. worktree 세션이 main의 미병합 하네스 변경을 읽지 않게 한다. 그리고 worktree에서 self-sync를 실행해도 링크를 거쳐 main의 루트 사본을 덮어쓰지 않게 한다.

## Structure / Schema

```
src/.claude/skills/wf-worktree-context/
├── SKILL.md                  프로비저닝 매니페스트와 절차
└── scripts/
    ├── provision.sh          프로비저닝 (멱등)
    ├── provision.test.sh     임시 git 저장소 기반 셸 테스트
    ├── teardown.sh           토픽 제거 가드 + 사용 중 판정 + worktree 제거 (sync-back 없음)
    └── teardown.test.sh      teardown 셸 테스트 (docs/specs/worktree-teardown.md)
src/.claude/skills/flow-worktree/
├── SKILL.md                  start(S1–S6)·teardown(T1–T8)
└── templates/messages.{en,ko}.md
```

`provision.sh <topic> [--base <branch>] [--main <path>]` 실행 단계:

| 단계 | 동작 |
|---|---|
| 인자 검증 | 토픽 이름은 값 전체가 `A-Za-z0-9_-`이고 `-`로 시작하지 않아야 한다(줄바꿈이 든 값도 거부). `null`은 예약어로 거부한다. 위반하면 `invalid topic name`, 종료 코드 2 |
| base 결정 | `--base`가 `-`로 시작하거나 `A-Za-z0-9._/-` 밖의 문자를 포함하면 `invalid base branch`, 종료 코드 2. 그다음 main 상태 파일을 대상으로 `resolve-base --topic=<topic> [--explicit=<base>]`를 호출해 base를 정한다(토픽 기록 → `--base` → `config.git.baseBranch`, 기본값 없음). 미설정이면 `/flow-setup git` 또는 `--base` 안내와 함께, 그 밖의 실패(충돌·규칙 위반 등)는 stderr와 함께 `resolve-base`의 종료 코드로 끝난다 |
| 1. worktree 생성 | 없을 때만 base에서 `feature/<topic>`으로 만든다. base 브랜치가 없으면 `--base` 안내와 토픽 기록 수정 명령(`set-field --topic=<topic> --field=baseBranch`)을 출력하고 종료 코드 2(아무것도 기록하지 않음). 있으면 먼저 `topic-docs.js check --topic=<topic> --ref=<base>`로 토픽 문서(스펙·계획, 있으면 결정 기록)가 base에 커밋돼 있고 main 작업 트리와 같은지 확인한다. 확인이 실행되지 못하면(`topic-docs check failed to run`) 또는 커밋되지 않았으면(`topic documents of '<topic>' are not committed to '<base>'`) 확인 출력을 stderr에 쓰고 worktree를 만들지 않은 채 종료 코드 3으로 끝난다. 통과하면 worktree를 만든 뒤 `resolve-base --topic=<topic> --pin --explicit=<base>`로 토픽에 고정한다(생성이 실패하면 고정하지 않음). 이미 있으면 기존 worktree와 브랜치를 그대로 쓴다 |
| 1b. self-sync | 하네스 원본 저장소에서만 실행한다(아래 Behavior) |
| 2. 복사와 링크 주입 | `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md`는 복사하고 `.codex`·`.mcp.json`·`.serena`는 main으로 링크한다. git이 추적하는 항목은 넣지 않는다. main을 가리키는 기존 링크는 복사본으로 바꾼다(아래 Behavior) |
| 3. `.harness` 복사 | worktree에 없을 때만(끊어진 링크도 있는 것으로 본다) main에서 `.harness/runtime/.venv`를 빼고 복사한다. 임시 이름 `.harness.provision-tmp`로 복사한 뒤 이름을 바꾸므로, 끊긴 실행이 불완전한 `.harness`를 남기지 않는다. 남은 임시 사본은 다음 실행이 지운다 |
| 4. `.secrets` 복사 | main에 있고 worktree에 없을 때 복사한다. 2단계와 같은 방식의 임시 폴더에서 복사한 뒤 이름을 바꾸므로, 실패하거나 끊긴 실행이 불완전한 `.secrets`를 남기지 않는다 |
| 5. `docs/_local` | per-worktree 실디렉토리. main의 로컬 토픽 폴더(`docs/_local/topics/<topic>/`, 리뷰 보고서 등)와 `dev-context.json`만 없을 때 복사한다. 스펙·계획·결정 기록(`docs/topics/<topic>/`)은 base 체크아웃이 제공하므로 복사하지 않는다. main에 로컬 토픽 폴더가 없으면 빈 `docs/_local/topics/`만 둔다. 사본이 있으면 실행마다 hub의 `dev-context.js scope-topic --topic=<topic>`으로 사본에 대상 토픽만 남기고 `current_topic`을 대상 토픽으로 둔다(`[5] state copy scoped to <topic>`). 사본에 대상 토픽이 없으면 종료 코드 3으로 멈추고 사본은 바꾸지 않는다. 쓰기 전에 worktree의 `docs`·`docs/_local`·`docs/_local/topics`·`docs/_local/topics/<topic>`·`docs/_local/dev-context.json`이 심볼릭 링크인지 확인하고, 하나라도 링크면 `[5] symlink found: <항목> — run teardown, then provision again`을 stderr에 내고 종료 코드 1로 끝난다(링크를 거쳐 main 상태 파일의 토픽을 지우지 않게 한다) |
| 6. exclude | 주입 후보 가운데 지금 미추적으로 드러나는 항목을 main의 공용 `.git/info/exclude`에 등록한다(아래 Behavior) |
| 7. 의존성 설치 | `package.json`이 있으면 worktree에서 git이 추적하는 lockfile로 패키지 관리자를 정해 고정 설치한다(아래 Behavior). 없으면 `[7] no package.json — install skip`. 이어서 worktree의 하네스 Python 환경을 설치한다(아래 Behavior) |
| 9. 검증 출력 | 격리 확인(worktree 상태 파일의 `current_topic`)과 `git status --short` |

출력 형식(영어 고정, `flow-worktree` S3이 파싱한다):

```
[wf-worktree-context] base=<value> branch=feature/<topic>
=== isolation probe (worktree .harness → worktree dev-context) ===
<current_topic>
=== worktree git status (expect clean) ===
<git status --short lines>

[wf-worktree-context] provisioned: <path>
```

## Behavior

### 상태 파일 고정

`dev-context.js`는 환경 변수 `DEV_CONTEXT_PATH`를 스크립트 위치보다 먼저 쓴다. `provision.sh`의 base 읽기와 상태 사본 정리(`scope-topic`)는 호출마다 이 변수를 직접 지정한다. 그래서 상위 환경에 다른 값이 있어도 아래 파일만 읽고 쓴다. 격리 확인은 반대로 이 변수를 지우고(`env -u DEV_CONTEXT_PATH`) 실행해, 스크립트 위치로 상태 파일을 찾게 한다. worktree의 `.harness`가 main을 가리키는 링크면 main의 `current_topic`이 출력되어 격리 붕괴(blocker-2)가 드러난다.

| 호출 | 상태 파일 |
|---|---|
| base 읽기 | `$MAIN/docs/_local/dev-context.json` |
| 상태 사본 정리 (5단계, hub의 `$MAIN/.harness/scripts/dev-context.js`) | `$WT/docs/_local/dev-context.json` |
| 격리 확인 (9단계) | 지정 없음 — `$WT/.harness/scripts/dev-context.js` 위치 기준(정상이면 `$WT/docs/_local/dev-context.json`) |

5단계 정리는 worktree의 `.harness` 사본이 아니라 hub CLI로 실행한다. 사본은 `scope-topic`이 없는 옛 버전일 수 있지만, hub CLI는 실행 중인 `provision.sh`와 같은 배포본이다. 정리는 `topics`에 대상 토픽만 남기고(항목 값은 그대로), `current_topic`을 대상 토픽으로 두고, `updatedAt`을 갱신한다. `config`와 그 밖의 최상위 키는 정규화 없이 그대로 둔다. 그래서 worktree에서 `/flow-done`이 토픽을 지우면 `current_topic`이 다른 토픽이 아니라 `null`이 된다. 정리가 실패하면 스크립트가 종료하고, 다시 실행하면 정리를 다시 한다. 옛 `.harness` 사본을 가진 worktree도 재실행으로 상태가 정리되며, 사본 자체는 바꾸지 않는다(9단계 격리 확인은 읽기만 하므로 옛 사본으로 동작한다).

### 2단계 복사와 링크

"추적한다"는 worktree에서 `git ls-files -- <항목>`이 한 줄 이상 출력한다는 뜻이다. 작업 트리에 파일이 있는지는 보지 않으므로, 추적 파일을 지워 둔 상태에서 재실행해도 다시 넣지 않는다.

복사 항목(`.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md`)은 항목마다 처음 맞는 행을 적용한다.

| 상태 | 동작 |
|---|---|
| main에 없음(끊어진 링크는 있는 것으로 본다) | 건너뜀 |
| worktree에서 git이 추적함 | 건너뜀 |
| main의 항목이 링크 | worktree에 없으면 main으로 가는 링크를 넣고, 있으면 그대로 둔다. worktree의 항목이 main을 가리키는 링크이면 실행마다 `[2] WARN` 한 줄을 stderr에 낸다 |
| worktree의 항목이 `<main>/<항목>`을 가리키는 링크 | 복사한 뒤 링크와 바꾼다. 링크를 끝까지 따라간 곳으로 판정하므로 상대 경로나 다른 표기도 해당한다 |
| worktree에 있음(파일, 폴더, 다른 곳을 가리키거나 끊어진 링크) | 건너뜀 |
| worktree에 없음 | 복사 |

링크 항목(`.codex`·`.mcp.json`·`.serena`)은 main에 있고, git이 추적하지 않으며, worktree에 없을 때만 링크를 넣는다.

`.claude`를 복사할 때 최상위의 `sessions`·`checkpoints.log`·`worktrees`는 빼고 `settings.local.json`은 넣는다. 사본의 모든 실제 폴더에는 소유자 쓰기 권한을 더하고, 나머지 권한은 main과 같게 둔다.

복사는 worktree 루트의 임시 폴더에서 한다. 기록 파일은 `<git-dir>/provision-tmp-path`이고 폴더 이름 한 줄을 담는다.

1. 기록 파일이 있으면 적힌 이름이 `.provision-tmp.`로 시작하고 `/`가 없으며 링크가 아닌 폴더일 때만 그 폴더를 지운다. 지우기 전에 그 안의 폴더에 소유자 쓰기 권한을 준다. 그다음 기록 파일을 지운다. 기록되지 않은 `.provision-tmp.*`는 지우지 않는다.
2. 복사하거나 바꿀 항목이 있으면 `mktemp -d`로 `.provision-tmp.<난수>`를 만들고 이름을 기록한다. 폴더 안에 `*` 한 줄을 담은 `.gitignore`를 두어, 끊겨서 남아도 사본이 `git status`에 드러나지 않게 한다. 폴더를 만들지 못하면 아무것도 바꾸지 않고 종료 코드 1로 끝난다.
3. 모든 사본을 임시 폴더에 완성한 뒤, 항목마다 기존 링크를 지우고 최종 이름으로 바꾼다. 복사 중에 끊기면 기존 링크가 남고, 링크를 지운 뒤에 끊기면 다음 실행이 다시 복사한다.
4. 임시 폴더와 기록 파일을 지운다.

git 추적 확인이 실패하거나 폴더 이름을 기록하지 못해도 종료 코드 1로 끝난다.

출력은 `[2] copied:`, `[2] converted:`(바꾼 항목이 있을 때만), `[2] symlinks injected:`로 나눈다.

### 6단계 제외 목록 등록

후보는 2단계의 일곱 항목과 `.harness`, `.secrets`다. 다음 세 조건이 모두 맞는 후보를 등록한다. 이번 실행에서 넣었는지는 보지 않으므로, 등록 전에 끊긴 실행도 재실행으로 채워진다.

1. main에 있다. 복사 항목 네 개는 끊어진 링크도 있는 것으로 본다.
2. worktree에서 git이 추적하지 않는다(2단계와 같은 정의).
3. worktree에서 `git ls-files --others --exclude-standard --directory --no-empty-directory -- <항목>`이 한 줄 이상 출력한다. `--no-empty-directory`가 없으면 안의 파일이 모두 무시되는 폴더(`.gitignore`의 `.claude/*` 등)도 출력돼, 등록한 뒤에는 `!.claude/settings.json`처럼 다시 포함한 파일이 가려진다.

2단계부터 6단계 전까지 실패하거나 HUP·INT·TERM 신호로 끝나면, 끝나기 전에 그때까지 넣은 후보를 같은 기준으로 등록한다. 출력은 stderr에 쓰고 종료 코드는 바꾸지 않는다(신호는 129·130·143). `kill -9`처럼 스크립트가 처리할 수 없는 종료는 재실행이 채운다.

다음 항목은 `git status`에 남는다.

- main에 없는 후보. 이 스크립트가 넣은 사본인지 알 수 없다.
- 일부 파일만 추적하는 폴더. 이름으로 등록하면 그 폴더의 새 파일이 가려진다.
- `.gitignore`가 `!/.mcp.json`처럼 다시 포함한 후보. 등록은 하지만 `.gitignore`가 제외 목록보다 우선한다.
- 하네스 원본 저장소에서 `.gitignore`가 무시하지 않는 1b의 다섯 항목. 후보에서 뺀다.

등록 위치는 main에서 `git rev-parse --git-common-dir`로 찾은 폴더의 `info/exclude`다. 등록할 후보가 있을 때만 폴더와 파일을 만들고, 마지막 줄에 개행이 없으면 먼저 붙인다. 이름 한 줄(끝에 `/` 없음)로 쓰며, 같은 줄이 있으면 더하지 않는다. git 확인이 실패하거나 파일을 만들거나 읽지 못하면 종료 코드 1로 끝난다. 출력은 `[6] shared exclude ensured: <항목들>` 또는 `[6] no injected items to exclude`다.

### 7단계 의존성 설치

worktree 루트에서 `git -C "$WT" ls-files -- <file>` 출력이 후보 이름과 정확히 같은 lockfile만 추적 lockfile로 본다(같은 이름의 디렉터리는 제외). 추적되지 않는 lockfile은 판별에 쓰지 않고 지우지도 않는다.

| 추적 lockfile | 고정 설치 명령 | lockfile 갱신 명령(안내용) |
|---|---|---|
| `pnpm-lock.yaml` | `pnpm install --frozen-lockfile` | `pnpm install` |
| `package-lock.json` | `npm ci` | `npm install` |
| `yarn.lock` | `yarn install --frozen-lockfile` | `yarn install` |
| `bun.lock`·`bun.lockb` | `bun install --frozen-lockfile` | `bun install` |

고정 설치는 lockfile을 쓰지 않으므로, 예전 8단계(lockfile 드리프트 되돌림)는 없다. Yarn Berry(4.19.0 확인)도 `--frozen-lockfile`을 폐기 경고와 함께 받아들인다. 명령은 위치 매개변수로 두고 `"$@"`로 실행해 셸의 단어 분리에 의존하지 않는다(zsh에서도 같다). 설치 출력은 버리고 결과만 한 줄로 낸다. 성공하면 `[7] <명령> done`(stdout)이고, 아래 경우는 `[7] WARN ` 한 줄을 stderr로 내고 다음 단계로 계속한다(종료 코드는 바뀌지 않는다).

| 경우 | WARN 내용 |
|---|---|
| 추적 lockfile 없음 | 설치 건너뜀, 수동 설치 안내 |
| 서로 다른 관리자의 lockfile이 둘 이상 | 해당 lockfile 목록, 한 관리자만 남기거나 수동 설치 안내 |
| 관리자 명령이 PATH에 없음 | 관리자 설치 뒤 worktree에서 실행할 고정 설치 명령 |
| 고정 설치 실패(lockfile과 `package.json` 불일치 등) | worktree에서 같은 명령으로 오류 확인, lockfile이 오래됐으면 갱신 명령 실행 뒤 lockfile 커밋 |

예전 프로비저닝이 남긴 추적되지 않는 lockfile(예: `pnpm-lock.yaml`)이 있는 worktree는 다시 실행해도 종료 코드 0이지만 9단계 `git status`에 그 파일이 나와 S3 검증에서 멈춘다. 사용자 파일이 아님을 확인하고 지운 뒤 다시 실행한다.

### 7단계 하네스 Python 환경

worktree의 `.harness/runtime/setup.sh`를 실행해 `.harness/runtime/.venv`를 만든다(`docs/specs/infrastructure/harness-uv-runtime.md`). 가상환경은 경로에 묶여 있어 main에서 복사하지 않는다. 이미 준비됐으면 바뀌지 않으므로 재실행마다 불러도 된다.

| 상태 | 동작 |
|---|---|
| 이번 실행의 1b가 self-sync를 불렀음 | 실행하지 않는다. self-sync가 이미 설치했다 |
| `.harness`가 링크 | 실행하지 않는다. main의 환경을 바꾸게 된다 |
| `setup.sh`가 없음(옛 버전) | 실행하지 않는다 |
| 성공 | `[7] harness Python environment ready` |
| 실패 | `[7] WARN harness Python environment setup failed: <원인>; to repair it, run: <복구 명령>`을 stderr로 내고 계속한다 |

### 1b 단계

`<marker>`는 `<git-dir>/provision-self-sync.done`이다(`git -C "$WT" rev-parse --absolute-git-dir`). worktree마다 따로 있고 작업 트리 밖이다. 처음 맞는 행을 적용한다.

| 상태 | 동작 |
|---|---|
| worktree의 `.claude`·`.agents`·`.harness`·`AGENTS.md`·`CLAUDE.md` 중 하나라도 심볼릭 링크 | 링크인 항목 이름과 teardown 뒤 다시 프로비저닝하라는 안내를 stderr에 내고 종료 코드 1 |
| `<marker>`가 있음 | `[1b] self-sync marker exists — skip` |
| 그 외 | 아래 순서 1~4 |

1. `bash "$WT/scripts/deploy-harness.sh" --no-backup`: `deploy-harness.sh`는 스크립트 위치로 대상 루트를 정하므로 worktree에 self-sync한다. 하네스 Python 환경도 여기서 설치하며, 설치가 실패해도 멈추지 않고 `[deploy-harness] warning: runtime setup failed`로 시작하는 한 줄로 알린다. 하네스의 것이 아닌 `.harness/runtime/.venv`가 있으면 self-sync가 멈춘다. 그 폴더를 옮기거나 지우고 다시 실행한다.
2. `CLAUDE.md`가 worktree의 HEAD에 있으면 `git checkout HEAD -- CLAUDE.md`로 인덱스와 작업 트리를 되돌린다. HEAD에 없으면 self-sync 결과를 둔다.
3. main에 `.claude/settings.local.json`이 있으면 worktree 쪽 파일이나 링크를 지운 뒤 복사한다.
4. `<marker>`를 만든다.

순서 중 하나가 실패하면 표식 없이 종료하고, 다음 실행이 순서 1부터 다시 한다. 1b가 만든 항목은 2·3단계의 존재 검사가 건너뛴다. 6단계는 이 저장소 형태에서 1b의 다섯 항목을 후보에서 빼므로 공용 exclude에 등록하지 않는다. 이 항목들은 저장소의 `.gitignore`가 무시해야 한다.

### flow-worktree start (S1–S6)

S1은 토픽 이름이 `^[a-zA-Z0-9_-]+$`에 맞지 않거나, `-`로 시작하거나, `null`이면 `INVALID_TOPIC_NAME`을 출력하고 중단한다. `provision.sh`와 같은 규칙이라 S3 전에 막힌다.

S2는 토픽의 `phase:status`를 읽어 `plan:confirmed`, `impl:in-progress`, `review:in-progress`, `docs:generated`, `pr:created`이면 S3으로 진행하고, `spec:*`(`spec:confirmed` 포함)·`plan:ready`·`plan:reviewing`이거나 그 밖의 값이면 `PLAN_NOT_CONFIRMED`를 출력하고 중단한다. 스펙·계획·결정 기록은 계획 확정 때 기준 브랜치에 커밋되며, S3의 `provision.sh`가 새 worktree를 만들기 전에 그 커밋을 확인한다.

S3은 `--base` 값이 주어지면 `^[A-Za-z0-9._/-]+$`이고 `-`로 시작하지 않는지 먼저 확인한다. 그다음 `provision.sh`를 한 번 실행한다. 실행, `mktemp` 로그 읽기, 판정 값(`RC`·`WT`·`BASE`·`PROBE`·`STATUS`·`INSTALL_WARN`) 출력, 실패 시 로그 전문 출력, 로그 삭제를 Bash 호출 한 번으로 끝낸다. 이 호출의 시간 제한은 600초(`timeout: 600000`)다. 의존성 설치, 하네스 Python 환경의 잠금 대기(최대 300초), 첫 Python 내려받기가 기본 제한을 넘을 수 있다.

| 판정 | 동작 |
|---|---|
| `RC` = 3, 로그에 토픽 문서 미커밋 줄(`topic documents of '<topic>' are not committed to …` 또는 `topic-docs check failed to run …`)이 있음(`DOCS=uncommitted`) | 로그를 보여 준 뒤 `DOCS_NOT_COMMITTED`를 출력하고 중단. worktree는 만들어지지 않았다 |
| 그 밖의 `RC` ≠ 0 | 로그를 보여 주고 중단 |
| `RC` = 0, `PROBE` ≠ 토픽 또는 `STATUS`가 비어 있지 않음 | 로그를 보여 주고 S4 전에 중단 |
| 그 외 | S4로 진행. `INSTALL_WARN`(로그의 `[7] WARN ` 줄과 `[deploy-harness] warning: runtime setup failed` 줄 전부)을 S6에 넘긴다 |

S4는 세션을 띄울 곳을 정한다. `--surface <ref>`가 있으면 그 surface에 `cd <WT> && claude`를 보낸다(S5, caller surface와 같으면 중단). 없으면 새 workspace를 만든다. `cmux identify`로 caller workspace ref를 얻고, `workspace-group list`에서 그 ref를 멤버로 가진 그룹을 찾는다. 그룹이 있으면 `new-workspace --group <g> --group-placement afterCurrent --group-reference <caller>`로 그 그룹 안 caller 바로 뒤에, 없으면 그룹 밖에 만든다. 새 workspace는 이름이 토픽, 작업 디렉토리가 `WT`이고 `--command claude`로 세션을 바로 띄운다. focus는 옮기지 않는다. cmux 0.65.2의 `new-workspace`는 `OK workspace:<N>` 한 줄을 출력하며, 이 ref를 얻지 못하면 출력을 보여 주고 수동 폴백(`READY_MANUAL`)으로 끝난다.

S6의 `READY` 메시지에서 `{branch}`는 S3이 읽은 요청 base다. 이미 있는 worktree를 다시 프로비저닝했다면 처음 만들 때 쓴 base와 다를 수 있다. `{target}`은 surface ref이거나, 새 workspace ref와 그룹 이름이다. workspace로 띄웠으면 teardown에서 `--workspace <ref>`로 그 workspace를 닫을 수 있다고 함께 안내한다. teardown은 이 값이 `workspace:<숫자>` 형식이고 caller workspace가 아닐 때만 세션 종료 절차로 닫으며(worktree가 사용 중이면 제거 전에, 아니면 제거 뒤에), 이름으로 workspace를 찾아 닫지는 않는다. 절차는 `docs/specs/worktree-teardown.md`에 있다.

S6은 `INSTALL_WARN`이 비어 있지 않으면 마지막 보고(`READY` 뒤, workspace 방식이면 `TEARDOWN_WORKSPACE_HINT` 뒤, 수동 폴백이면 `READY_MANUAL` 뒤) 다음에 `INSTALL_WARNINGS`를 한 번 출력하고 그 줄들을 고치지 않고 순서대로 보여 준다. 검증이 실패한 경로는 로그 전문에 WARN 줄이 이미 들어 있으므로 따로 보여 주지 않는다.

### flow-worktree teardown (T3)

teardown의 토픽 제거 가드·종료 코드·`[result]` 줄과 T2·T4·T6·T8은 `docs/specs/worktree-teardown.md`에 있다.

T3은 블록 안에서 `MAIN`을 다시 정한다. 그다음 main 상태 파일을 대상으로 `resolve-base --topic=<topic>`(고정 없음)을 호출해 base를 정한다. 미설정이면 `BASE_UNSET=1`을 출력하고 `/flow-setup git` 안내와 함께, 그 밖의 실패면 `BASE_ERROR=<stderr 첫 줄> (exit <코드>)`를 출력하고, 둘 다 git을 실행하지 않고 T4 전에 중단한다. 성공하면 이 값으로 `fetch origin "$BASE"`, `merge-base --is-ancestor ... "origin/$BASE"`, `"$BASE"`를 실행하고 `BASE`·`MERGED` 값을 출력한다. 머지되지 않았으면 `NOT_MERGED_WARN`에 `{base}`로 같은 값을 넣어 경고하고, worktree는 제거하되 브랜치는 남긴다.

### 테스트

`bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`는 `mktemp -d` 아래 픽스처 저장소에서 `provision.sh`를 실행한다. FAIL이 하나라도 있으면 종료 코드 1이다. `PROVISION=<path>`로 대상 스크립트를 바꿀 수 있다.

| 픽스처 | 케이스 |
|---|---|
| 배포 대상 형태 | C(설정 base, 복사본·링크, 격리), C2(`.harness` 링크 회귀를 격리 확인이 드러냄), D(base 미설정이면 `develop`이 있어도 기본값 없이 종료 코드 3), S1–S4(다른 토픽 제거, 재실행 정리, 옛 `.harness` 사본에서도 hub CLI로 정리, 대상 토픽 없음 → 종료 코드 3·사본 불변), S5a·S5b(`docs/_local`·상태 사본이 main 링크 → 종료 코드 1·main 상태 파일 불변), E(`--base` 우선), E2·E3(잘못된 base 거부), L(`null` 거부), L2(줄바꿈 토픽 거부), R0–R10b(7단계: 관리자별 고정 설치 명령, lockfile 없음·복수·명령 없음·설치 실패 WARN, 추적되지 않는 lockfile 무시·보존, 같은 이름 디렉터리 제외, 8단계 출력 없음; 관리자 명령은 PATH 스텁), R11(zsh로 설치 함수를 실행해도 명령을 인자 목록으로 실행; zsh가 없으면 SKIP), V1–V11(가짜 uv로 하네스 Python 환경: `.venv`를 뺀 복사와 설치, 추적된 `.harness`, 복사 중단과 재실행, 링크, 옛 버전, uv 없음, 깨진 설치 출력, 끊긴 설치의 git 제외, 시작 안내의 경고 추출), X1–X23(2·4단계: 최초 복사와 권한, 없는 항목, 빼는 이름, 링크 변환과 표기, 추적 항목 유지, 끊긴 실행의 정리와 재복사, 잘못된 기록 파일, 기록되지 않은 임시 폴더 유지, `mktemp`·git 확인 실패, main의 항목이 링크이거나 끊어진 링크, 읽기 전용 폴더, `.secrets` 복사 실패와 끊김), Y1–Y9·Y12–Y17(6단계: 추적하는 `.harness`·`.secrets`, 등록 전 중단 뒤 재실행, main에 없는 후보, 추적 파일 수정 유지, 추적·무시 항목과 후보가 아닌 파일과 내용이 모두 무시되는 폴더, 일부 추적 폴더, 개행 없는 제외 목록, 없는 제외 목록과 `.git` 파일, 다시 포함한 항목, git·파일 실패의 종료 코드, 끊어진 링크, 5단계나 신호로 멈췄을 때의 등록, 새 제외 목록의 권한) |
| 하네스 원본 저장소 (이 저장소 HEAD의 `src/`·`scripts/`) | A(최초 프로비저닝), B(재실행 건너뜀), B2(기존 HEAD 유지), H(`DEV_CONTEXT_PATH` 미끼), I(`current_topic`이 대상 토픽, 대상 항목과 `config` 유지), F·J(링크 오류), G·G2(`settings.local.json` 교체), K·M(`CLAUDE.md` 추적 여부), N(표식 삭제 뒤 복원), W1–W4(self-sync의 환경 설치 1회, 하네스의 것이 아닌 `.venv`에서 중단과 재실행, uv 없음, 끊긴 설치의 git 제외), Y10(`.gitignore`가 다섯 항목을 무시하면 제외 목록 불변), Y11(무시하지 않아도 다섯 항목은 등록하지 않고 `.mcp.json`만 등록) |

하네스 원본 저장소 케이스는 원본 저장소 밖에서 실행하면 SKIP한다.

## Constraints

- macOS 전용이다(cmux·심볼릭 링크 의존).
- `--base`로 지정한 브랜치의 `scripts/deploy-harness.sh`를 실행하므로, base는 신뢰하는 브랜치여야 한다.
- 하네스 원본 저장소에서 다섯 항목 중 하나라도 링크인 worktree는 자동 변환하지 않는다. teardown 뒤 다시 프로비저닝한다. 배포 대상 형태에서는 복사 항목 네 개 가운데 main의 같은 항목을 가리키는 링크만 재실행이 복사본으로 바꾼다. `.harness` 링크는 바꾸지 않는다.
- 재실행 시 base는 요청 값을 출력할 뿐이고, 기존 worktree의 base와 비교하지 않는다.
- teardown T3은 시작 때 쓴 `--base`가 아니라 설정값을 기준으로 머지 여부를 확인한다. 미머지는 경고만 내고 제거를 막지 않는다. 설정값이 base 규칙에 맞지 않으면 제거 전에 멈춘다.
- 2단계의 복사본은 main 하네스의 이후 변경을 따라가지 않는다. 재실행도 이미 있는 복사본을 바꾸지 않는다.
- worktree의 `.claude`·`.agents`·`AGENTS.md`·`CLAUDE.md` 사본에서 바꾼 내용은 main에 반영되지 않고 worktree와 함께 지워진다. 세션 로그(`.claude/sessions/`), `.claude/skills/learned/`에 만든 스킬, `settings.local.json`에 더한 권한이 해당한다. 제외 목록에 등록된 항목이라 teardown이 알리지 않으므로, 남길 것은 teardown 전에 main으로 옮긴다.
- 같은 worktree에 대한 `provision.sh`의 동시 실행은 보장하지 않는다. 잠금이 없어 한 실행이 다른 실행의 임시 폴더를 지울 수 있다. 실행이 모두 끝난 뒤 한 번 더 실행한다.
- `.codex`·`.mcp.json`·`.serena`는 링크라서, 세션이 셸로 읽으면 권한 창이 뜰 수 있다.
- 2단계와 4단계가 복사하는 폴더 가운데 main에서 소유자 쓰기 권한이 없는 폴더(하위 폴더 포함)는 worktree의 사본에서 소유자 쓰기 권한이 더해진다.
- `.gitignore`가 `.claude/*`를 무시하고 `!.claude/settings.json`으로 그 파일만 다시 포함하는 저장소에서, main의 `settings.json`이 아직 커밋되지 않았으면 6단계가 `.claude`를 등록해 그 파일이 main에서도 `git status`에 나오지 않는다. 먼저 커밋하거나 `git add -f`로 추가한다.
- 3단계의 복사가 실패하거나 끊기면 임시 사본 `.harness.provision-tmp`가 `git status`에 나타난다. 다음 실행이 지운다.
- worktree 사본에서 대상 토픽이 이미 제거됐으면(`/flow-done` 뒤 재실행) 5단계가 종료 코드 3으로 멈춘다. 이때 worktree는 이미 있으므로 teardown으로 진행한다.
- 7단계는 worktree 루트의 `package.json`만 본다(하위 디렉터리만 있는 모노레포는 대상이 아니다). Node 패키지 관리자가 아닌 도구(Deno 등)는 판별하지 않는다.
- 고정 설치는 패키지의 라이프사이클 스크립트(`preinstall`·`postinstall`·`prepare` 등)를 실행한다. 신뢰하는 브랜치를 전제로 한다.
- `npm ci`는 재실행 때마다 `node_modules`를 지우고 다시 설치한다.

## Decisions

| Decision | Rationale |
|---|---|
| 관리자 판별 근거: 추적 lockfile만 사용 | 설치된 명령으로 판별하면 기기마다 결과가 달라진다. lockfile은 저장소가 정한 사실이다 |
| 설치 방식: 고정 설치 | lockfile을 바꾸지 않으므로 되돌리기 단계와 추적되지 않는 파일이 생기지 않는다 |
| lockfile 없음·복수: 설치를 건너뛰고 WARN | 근거 없이 관리자를 고르지 않는다. 사용자가 수동 설치한다 |
| 고정 설치 실패: 일반 설치로 대체하지 않고 WARN | 대체하면 lockfile 변경과 되돌리기가 다시 필요하다. 수동 설치 안내로 충분하다 |
| 추적되지 않는 남은 lockfile: 지우지 않고 S3 게이트(git status clean)에 맡김 | 사용자 파일을 자동 삭제하지 않는다. 예전 버그가 남긴 일회성 잔여물이라 수동 삭제 안내로 충분하다 |
| `packageManager` 필드: 쓰지 않음 | lockfile이 없을 때 설치하면 새 lockfile이 생긴다 |
| 상태 사본 정리 위치: `dev-context.js scope-topic` 명령 | 입력 검증·원자적 쓰기·단위 테스트를 재사용하고 셸 안 JSON 처리를 피한다 |
| 정리 시점: provision 실행마다 | 기존 worktree도 재실행으로 정리되고, 예전 `current_topic` 쓰기를 대체한다 |
| `scope-topic` 실행 CLI: hub의 `dev-context.js` + `DEV_CONTEXT_PATH` | worktree `.harness` 사본은 옛 버전일 수 있다. hub CLI는 실행 중인 `provision.sh`와 같은 배포본이라 명령이 항상 있다 |
| 권한 창 해결: 링크 대신 복사 | Claude Code의 권한 동작에 의존하지 않고, 접근 범위가 그대로이며, 손으로 띄운 세션에도 적용된다. 2026-12-24 실측(`2.1.358 (Claude Code)`, 기본 권한 모드, worktree에서 `grep -c MARKER .claude/skills/x/SKILL.md`): 복사는 성공(출력 `1`, `permission_denials` 빈 배열), 링크 대조는 차단(허용된 작업 폴더 밖이라는 오류, `permission_denials`에 같은 명령) |
| `--add-dir`: 쓰지 않음 | 기동 명령에 의존하고, `acceptEdits`에서 원본 하네스 파일의 편집까지 묻지 않게 만든다 |
| 로컬 설정에 추가 폴더 등록: 쓰지 않음 | Claude Code 2.1.358 실측에서 듣지 않았다 |
| 사본 폴더의 권한: 소유자 쓰기 권한을 더함 | 읽기 전용 폴더는 macOS에서 다른 폴더로 옮길 수 없고 `git worktree remove`가 지우지 못한다. 옮기기 전에 맞추므로 끊겨도 권한이 어긋나지 않는다 |
| 복사본으로 바꿀 링크의 판정: 따라간 끝이 main의 항목과 같은지 | 링크 문자열의 표기가 달라도 같은 원본을 읽으면 같은 권한 창이 뜬다 |
| 복사 범위: 하네스 배포물 4개 | 세션이 셸로 읽는 파일이다. `.codex`·`.mcp.json`·`.serena`는 도구가 직접 읽고 쓰는 설정과 캐시다 |
| 기존 worktree: 재실행이 링크를 복사로 바꿈 | 진행 중인 토픽을 끝내지 않고 고칠 수 있다. main의 같은 항목을 가리키는 링크만 바꾼다 |
| 세션 로그: 복사하지 않음 | 로그는 main 세션의 기록이고 크기가 계속 커진다. worktree의 로그는 worktree와 함께 지워진다 |
| 등록 기준: 지금 드러나는 미추적 후보 | 끊긴 실행에서도 같은 결과가 나오고, 추적·무시 항목이 자동으로 빠진다 |
| 임시 사본 위치: worktree 루트의 임시 폴더, 이름은 git 디렉토리에 기록 | worktree 안이라 이름 바꾸기가 항상 한 번에 끝난다. 기록된 이름만 지우므로 사용자 파일을 건드리지 않는다 |
| 임시 폴더를 숨기는 방법: 폴더 안의 `.gitignore` | 공용 제외 목록에 줄을 더하지 않고, 강제 종료로 남은 폴더도 숨긴다 |
| 6단계 전 실패·신호: 종료 직전에 등록 | 사본에는 `settings.local.json`과 `.secrets`가 있어, 드러난 채로 두면 커밋될 수 있다 |
| 원본 저장소 형태의 등록: 1b의 다섯 항목은 등록하지 않음 | 이름 패턴이 `src/.claude` 같은 하위 경로에도 맞아 새 파일을 가린다 |
| 제외 목록 파일이 없을 때: 만든다 | 건너뛰면 `git status`가 깨끗하지 않아 시작 검증이 멈춘다 |
