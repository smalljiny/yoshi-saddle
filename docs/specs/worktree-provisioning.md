# Worktree Provisioning

> `wf-worktree-context`의 `provision.sh`가 토픽용 sibling worktree를 만들고 git이 추적하지 않는 하네스 컨텍스트를 넣는다. 시작하려면 토픽이 `plan:confirmed` 이상이고 스펙·계획·결정 기록이 기준 브랜치에 커밋돼 있어야 한다. `flow-worktree`가 이 스크립트를 한 번 실행해 결과를 판정하고, teardown에서 base 브랜치 머지 여부를 확인한다.

## Overview

토픽 하나를 `<repo>.worktrees/<topic>` 위치의 worktree(브랜치 `feature/<topic>`)에서 격리해 작업한다. 하네스(`.claude`·`.agents`·`.harness`·`AGENTS.md`)는 git이 무시하므로 새 worktree에는 들어 있지 않다. `provision.sh`가 이를 채운다. 채우는 방식은 저장소 종류에 따라 다르다.

| 저장소 | 하네스를 채우는 방식 |
|---|---|
| 하네스 원본 저장소 (`scripts/deploy-harness.sh` 파일과 `src/.claude` 디렉토리가 함께 있음) | 1b 단계: worktree 안에서 self-sync를 실행해 worktree 자신의 `src/`(base 기준)로 실파일을 만든다 |
| 배포 대상 프로젝트 | 2단계: main 작업 트리로 가는 심볼릭 링크를 넣는다. 3단계: `.harness`는 복사한다 |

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
| 2. 링크 주입 | `.claude`·`.codex`·`.agents`·`.mcp.json`·`AGENTS.md`·`CLAUDE.md`·`.serena` 중 worktree에 없는 항목만 main으로 링크한다 |
| 3. `.harness` 복사 | worktree에 없을 때만 main에서 복사한다 |
| 4. `.secrets` 복사 | main에 있고 worktree에 없을 때 복사한다 |
| 5. `docs/_local` | per-worktree 실디렉토리. main의 로컬 토픽 폴더(`docs/_local/topics/<topic>/`, 리뷰 보고서 등)와 `dev-context.json`만 없을 때 복사한다. 스펙·계획·결정 기록(`docs/topics/<topic>/`)은 base 체크아웃이 제공하므로 복사하지 않는다. main에 로컬 토픽 폴더가 없으면 빈 `docs/_local/topics/`만 둔다. `current_topic`은 실행마다 대상 토픽으로 쓴다 |
| 6. exclude | 실제로 주입·복사한 항목만 main의 공용 `.git/info/exclude`에 등록한다 |
| 7–8 | `package.json`이 있으면 `pnpm install`, `pnpm-lock.yaml` 드리프트 되돌림 |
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

`dev-context.js`는 환경 변수 `DEV_CONTEXT_PATH`를 스크립트 위치보다 먼저 쓴다. `provision.sh`의 base 읽기와 `current_topic` 쓰기는 호출마다 이 변수를 직접 지정한다. 그래서 상위 환경에 다른 값이 있어도 아래 파일만 읽고 쓴다. 격리 확인은 반대로 이 변수를 지우고(`env -u DEV_CONTEXT_PATH`) 실행해, 스크립트 위치로 상태 파일을 찾게 한다. worktree의 `.harness`가 main을 가리키는 링크면 main의 `current_topic`이 출력되어 격리 붕괴(blocker-2)가 드러난다.

| 호출 | 상태 파일 |
|---|---|
| base 읽기 | `$MAIN/docs/_local/dev-context.json` |
| `current_topic` 쓰기 (5단계) | `$WT/docs/_local/dev-context.json` |
| 격리 확인 (9단계) | 지정 없음 — `$WT/.harness/scripts/dev-context.js` 위치 기준(정상이면 `$WT/docs/_local/dev-context.json`) |

5단계 쓰기는 최상위 `current_topic`과 `updatedAt`만 바꾼다. 토픽의 `phase`·`status`와 `config`는 그대로다. 쓰기가 실패하면 스크립트가 종료하고, 다시 실행하면 쓰기를 다시 한다.

### 1b 단계

`<marker>`는 `<git-dir>/provision-self-sync.done`이다(`git -C "$WT" rev-parse --absolute-git-dir`). worktree마다 따로 있고 작업 트리 밖이다. 처음 맞는 행을 적용한다.

| 상태 | 동작 |
|---|---|
| worktree의 `.claude`·`.agents`·`.harness`·`AGENTS.md`·`CLAUDE.md` 중 하나라도 심볼릭 링크 | 링크인 항목 이름과 teardown 뒤 다시 프로비저닝하라는 안내를 stderr에 내고 종료 코드 1 |
| `<marker>`가 있음 | `[1b] self-sync marker exists — skip` |
| 그 외 | 아래 순서 1~4 |

1. `bash "$WT/scripts/deploy-harness.sh" --no-backup`: `deploy-harness.sh`는 스크립트 위치로 대상 루트를 정하므로 worktree에 self-sync한다.
2. `CLAUDE.md`가 worktree의 HEAD에 있으면 `git checkout HEAD -- CLAUDE.md`로 인덱스와 작업 트리를 되돌린다. HEAD에 없으면 self-sync 결과를 둔다.
3. main에 `.claude/settings.local.json`이 있으면 worktree 쪽 파일이나 링크를 지운 뒤 복사한다.
4. `<marker>`를 만든다.

순서 중 하나가 실패하면 표식 없이 종료하고, 다음 실행이 순서 1부터 다시 한다. 1b가 만든 항목은 2·3단계의 존재 검사가 건너뛰므로, 공용 exclude에 새로 등록되지 않는다.

### flow-worktree start (S1–S6)

S1은 토픽 이름이 `^[a-zA-Z0-9_-]+$`에 맞지 않거나, `-`로 시작하거나, `null`이면 `INVALID_TOPIC_NAME`을 출력하고 중단한다. `provision.sh`와 같은 규칙이라 S3 전에 막힌다.

S2는 토픽의 `phase:status`를 읽어 `plan:confirmed`, `impl:in-progress`, `review:in-progress`, `docs:generated`, `pr:created`이면 S3으로 진행하고, `spec:*`(`spec:confirmed` 포함)·`plan:ready`·`plan:reviewing`이거나 그 밖의 값이면 `PLAN_NOT_CONFIRMED`를 출력하고 중단한다. 스펙·계획·결정 기록은 계획 확정 때 기준 브랜치에 커밋되며, S3의 `provision.sh`가 새 worktree를 만들기 전에 그 커밋을 확인한다.

S3은 `--base` 값이 주어지면 `^[A-Za-z0-9._/-]+$`이고 `-`로 시작하지 않는지 먼저 확인한다. 그다음 `provision.sh`를 한 번 실행한다. 실행, `mktemp` 로그 읽기, 판정 값(`RC`·`WT`·`BASE`·`PROBE`·`STATUS`) 출력, 실패 시 로그 전문 출력, 로그 삭제를 Bash 호출 한 번으로 끝낸다.

| 판정 | 동작 |
|---|---|
| `RC` = 3, 로그에 토픽 문서 미커밋 줄(`topic documents of '<topic>' are not committed to …` 또는 `topic-docs check failed to run …`)이 있음(`DOCS=uncommitted`) | 로그를 보여 준 뒤 `DOCS_NOT_COMMITTED`를 출력하고 중단. worktree는 만들어지지 않았다 |
| 그 밖의 `RC` ≠ 0 | 로그를 보여 주고 중단 |
| `RC` = 0, `PROBE` ≠ 토픽 또는 `STATUS`가 비어 있지 않음 | 로그를 보여 주고 S4 전에 중단 |
| 그 외 | S4로 진행 |

S4는 세션을 띄울 곳을 정한다. `--surface <ref>`가 있으면 그 surface에 `cd <WT> && claude`를 보낸다(S5, caller surface와 같으면 중단). 없으면 새 workspace를 만든다. `cmux identify`로 caller workspace ref를 얻고, `workspace-group list`에서 그 ref를 멤버로 가진 그룹을 찾는다. 그룹이 있으면 `new-workspace --group <g> --group-placement afterCurrent --group-reference <caller>`로 그 그룹 안 caller 바로 뒤에, 없으면 그룹 밖에 만든다. 새 workspace는 이름이 토픽, 작업 디렉토리가 `WT`이고 `--command claude`로 세션을 바로 띄운다. focus는 옮기지 않는다. cmux 0.65.2의 `new-workspace`는 `OK workspace:<N>` 한 줄을 출력하며, 이 ref를 얻지 못하면 출력을 보여 주고 수동 폴백(`READY_MANUAL`)으로 끝난다.

S6의 `READY` 메시지에서 `{branch}`는 S3이 읽은 요청 base다. 이미 있는 worktree를 다시 프로비저닝했다면 처음 만들 때 쓴 base와 다를 수 있다. `{target}`은 surface ref이거나, 새 workspace ref와 그룹 이름이다. workspace로 띄웠으면 teardown에서 `--workspace <ref>`로 그 workspace를 닫을 수 있다고 함께 안내한다. teardown은 이 값이 `workspace:<숫자>` 형식이고 caller workspace가 아닐 때만 세션 종료 절차로 닫으며(worktree가 사용 중이면 제거 전에, 아니면 제거 뒤에), 이름으로 workspace를 찾아 닫지는 않는다. 절차는 `docs/specs/worktree-teardown.md`에 있다.

### flow-worktree teardown (T3)

teardown의 토픽 제거 가드·종료 코드·`[result]` 줄과 T2·T4·T6·T8은 `docs/specs/worktree-teardown.md`에 있다.

T3은 블록 안에서 `MAIN`을 다시 정한다. 그다음 main 상태 파일을 대상으로 `resolve-base --topic=<topic>`(고정 없음)을 호출해 base를 정한다. 미설정이면 `BASE_UNSET=1`을 출력하고 `/flow-setup git` 안내와 함께, 그 밖의 실패면 `BASE_ERROR=<stderr 첫 줄> (exit <코드>)`를 출력하고, 둘 다 git을 실행하지 않고 T4 전에 중단한다. 성공하면 이 값으로 `fetch origin "$BASE"`, `merge-base --is-ancestor ... "origin/$BASE"`, `"$BASE"`를 실행하고 `BASE`·`MERGED` 값을 출력한다. 머지되지 않았으면 `NOT_MERGED_WARN`에 `{base}`로 같은 값을 넣어 경고하고, worktree는 제거하되 브랜치는 남긴다.

### 테스트

`bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh`는 `mktemp -d` 아래 픽스처 저장소에서 `provision.sh`를 실행한다. FAIL이 하나라도 있으면 종료 코드 1이다. `PROVISION=<path>`로 대상 스크립트를 바꿀 수 있다.

| 픽스처 | 케이스 |
|---|---|
| 배포 대상 형태 | C(설정 base, 링크·복사본, 격리), C2(`.harness` 링크 회귀를 격리 확인이 드러냄), D(`develop` 폴백), E(`--base` 우선), E2·E3(잘못된 base 거부), L(`null` 거부), L2(줄바꿈 토픽 거부) |
| 하네스 원본 저장소 (이 저장소 HEAD의 `src/`·`scripts/`) | A(최초 프로비저닝), B(재실행 건너뜀), B2(기존 HEAD 유지), H(`DEV_CONTEXT_PATH` 미끼), I(`current_topic`만 갱신), F·J(링크 오류), G·G2(`settings.local.json` 교체), K·M(`CLAUDE.md` 추적 여부), N(표식 삭제 뒤 복원) |

하네스 원본 저장소 케이스는 원본 저장소 밖에서 실행하면 SKIP한다.

## Constraints

- macOS 전용이다(cmux·심볼릭 링크 의존).
- `--base`로 지정한 브랜치의 `scripts/deploy-harness.sh`를 실행하므로, base는 신뢰하는 브랜치여야 한다.
- 수정 전 `provision.sh`로 만든 worktree(하네스 링크가 남은 worktree)는 자동 변환하지 않는다. teardown 뒤 다시 프로비저닝한다.
- 재실행 시 base는 요청 값을 출력할 뿐이고, 기존 worktree의 base와 비교하지 않는다.
- teardown T3은 시작 때 쓴 `--base`가 아니라 설정값을 기준으로 머지 여부를 확인한다. 미머지는 경고만 내고 제거를 막지 않는다. 설정값이 base 규칙에 맞지 않으면 제거 전에 멈춘다.
- 5단계 쓰기가 실패한 뒤 재실행하면, 이미 주입된 항목은 6단계 exclude 등록 대상에서 빠진다.
