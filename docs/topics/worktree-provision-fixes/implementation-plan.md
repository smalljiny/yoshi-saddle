# Implementation Plan: worktree-provision-fixes

## Overview

`wf-worktree-context`의 `provision.sh`가 가진 두 결함을 고친다. #120: 5단계가 main `dev-context.json`을 통째로 복사해 worktree 사본에 다른 토픽이 남는 문제를, `dev-context.js`에 새 명령 `scope-topic`을 추가하고 5단계가 hub CLI로 그 명령을 실행하게 해서 고친다(Story 1–2). #118: 7단계가 무조건 `pnpm install`을 실행하고 8단계가 lockfile을 되돌리다 `set -e`로 멈추는 문제를, 추적 lockfile로 패키지 관리자를 정해 고정 설치하고 8단계를 없애서 고친다(Story 3). 이어서 두 스킬 문서(`wf-worktree-context`, `meta-dev-context`)에 바뀐 동작과 명령 계약을 반영하고(Story 4), 스펙 Open Question 3의 선택으로 `flow-worktree` 시작이 성공했을 때도 설치 WARN을 보여 준다(Story 5, 따로 빼거나 되돌릴 수 있는 작은 변경).

**참조 문서 처리**: 스펙 §3이 변경 대상으로 적은 `docs/specs/worktree-provisioning.md`(5단계·7–8단계 서술, 51–71행의 `current_topic` 쓰기 설명, 122행의 시나리오 목록)는 이 계획의 Story로 만들지 않는다. 구현이 끝난 뒤 문서 단계가 스펙과 구현을 대조해 `docs/specs/`를 갱신하고 같은 커밋에서 토픽 폴더를 지우는 것이 계약(`.claude/skills/flow-docs/SKILL.md` Step 5–8)이고 기존 관례(직전 토픽의 `docs: topic-docs 참조 문서 추가` 커밋)다. 구현 Story에서 먼저 고치면 문서 단계의 대조 기준과 어긋난 이중 수정이 된다.

**Open Question 정리**:
- OQ1 (소스로 확인, 실행 확인은 Story 3 T3.5): `yarnpkg/berry` 기본 브랜치의 `packages/plugin-essentials/sources/commands/install.ts` 기준으로 Yarn Berry는 `--frozen-lockfile`을 `--immutable`의 하위 호환 별칭으로 받는다(경고만 출력). Yarn 1과 Berry 모두 `yarn install --frozen-lockfile`을 쓰고 `.yarnrc.yml` 분기는 두지 않는다. 실제 Berry 실행은 아직 하지 않았다. T3.5에서 실패하면 Story 3을 커밋하지 않고 멈춰 Berry 명령 분기를 다시 정한다.
- OQ2 (이 계획에서 결정): 설치 WARN은 모두 `[7] WARN `으로 시작하는 한 줄이며 stderr로 낸다. 고정 설치가 실패하면 실패한 명령, "lockfile이 `package.json`과 맞지 않을 수 있음", worktree에서 다시 실행할 명령, lockfile 갱신 명령(`<pm> install`)과 "lockfile을 커밋" 안내를 한 줄에 담는다. 정확한 문구는 Story 3 T3.2의 표다. 예전 8단계가 자동으로 되돌리던 "알려진 stale lockfile drift"는 이 안내를 보고 사용자가 lockfile을 갱신·커밋해 해결한다.
- OQ3 (이 계획에서 결정, 2026-12-16 사용자 승인): **정상 경로에서도 설치 WARN을 보여 준다.** `flow-worktree` S3 블록이 로그에서 `[7] WARN ` 줄을 뽑아 출력하고, 검증을 통과하면 S6 보고 뒤에 안내 메시지와 그 줄들을 그대로 보여 준다. 근거: 이번 수정으로 설치 건너뜀(lockfile 없음·복수·명령 없음)과 고정 설치 실패가 "계속 진행하는 정상 결과"가 되어, 지금 S3처럼 실패할 때만 로그를 보여 주면 사용자는 `node_modules` 없는 worktree에서 세션을 시작하고 테스트가 실패한 뒤에야 원인을 찾는다. 변경은 `flow-worktree` SKILL.md와 메시지 카탈로그 2개에 한정되며 `provision.sh`의 동작·게이트 규칙은 바꾸지 않는다. Story 1–4는 Story 5에 의존하지 않으므로 Story 5만 따로 되돌릴 수 있다.

## Spec Reference
> Based on: `docs/topics/worktree-provision-fixes/spec.md`
> Decision record: `docs/topics/worktree-provision-fixes/spec-decisions.md` (R1-1, R2-1 반영)

## Story List

### [x] Story 1: dev-context.js에 scope-topic 명령 추가
- **Type**: infra
- **Goal**: `dev-context.js scope-topic --topic=<t>`가 상태 파일의 `topics`에 `<t>`만 남기고 `current_topic`을 `<t>`로 두며 나머지 최상위 키를 유지하고, `<t>`가 없으면 종료 코드 3으로 끝나게 한다(스펙 §2 목표 4).
- **Tasks**:
  - [x] T1.1 — Write failing scope-topic tests in dev-context.test.js
    - 새 `describe('scope-topic')`. 픽스처는 토픽 `a`·`b`, `current_topic: 'b'`, `config: { git: { baseBranch: 'integ' } }`, 임의 최상위 키 `extra: 1`
    - 성공: 종료 코드 0, stdout 빈 출력, `Object.keys(ctx.topics)`가 `['a']`, `ctx.topics.a`가 실행 전과 deepEqual, `current_topic === 'a'`, `config`·`extra`가 실행 전과 deepEqual, `updatedAt`이 ISO 문자열로 갱신됨
    - 원본 보존(정규화하지 않음): 대상 토픽이 `currentTask`만 가지면(`currentStory` 없음) 실행 뒤에도 `currentTask`가 그대로이고 `currentStory`가 생기지 않음. `config`가 없으면 실행 뒤에도 없고, 객체가 아니면(`config: 'x'`) 값이 그대로임. 세 픽스처 모두 `topics`·`current_topic`·`updatedAt`을 뺀 최상위 키와 대상 토픽 항목이 실행 전과 deepEqual
    - 멱등: 같은 명령 두 번 실행 뒤 `topics`·`current_topic`·`config`가 첫 실행 결과와 같음
    - 대상 토픽이 이미 유일한 토픽이고 `current_topic`이 `null`이어도 `current_topic`이 `a`가 됨
    - 없는 토픽: `--topic=ghost` → 종료 코드 3, stderr `scope-topic: topic 'ghost' not found`, 파일 바이트 불변
    - 상태 파일 없음: 종료 코드 3, 파일이 생기지 않음
    - `--topic` 누락: 종료 코드 2, stderr `scope-topic: --topic required`
    - 알 수 없는 서브커맨드의 `Available:` 목록에 `scope-topic`이 있음(1074행 테스트 옆에 assertion 추가)
  - [x] T1.2 — Register scope-topic in the validation test command table
    - `dev-context.validation.test.js`의 `TOPIC_COMMANDS`(119–126행)에 `'scope-topic': (n) => ['scope-topic', \`--topic=${n}\`]` 추가 → 이름 규칙(exit 2, 상태 파일을 읽기 전 검사)과 `Object.hasOwn` 조회(`toString`·미등록 이름 → exit 3 `scope-topic: topic '<n>' not found`)가 기존 루프로 검증된다
    - 이름 검사 순서: "name rule is checked before the state file is read" 테스트(363–366행)에 `scope-topic` 사례를 추가한다. 상태 파일이 `{broken`일 때 `scope-topic --topic=constructor` → 종료 코드 2, stderr `scope-topic: invalid topic name '`으로 시작, 파일 바이트 불변
    - `missing required arguments` 표(142–157행)에 `['scope-topic']` 추가
    - `remove-topic`과 같은 존재 규칙: 값이 객체가 아닌 항목(`topics: { bad: 'x' }`)도 키가 있으면 존재로 본다 → `scope-topic --topic=bad`는 종료 코드 0, `topics`가 `{ bad: 'x' }`, `current_topic === 'bad'` (테스트 1개 추가)
  - [x] T1.3 — Implement the scope-topic case in dev-context.js
    - `remove-topic`(578–596행)과 같은 순서: `--topic` 필수(exit 2) → `requireValidTopicName('scope-topic', topic)` → 상태 읽기 → 토픽이 없으면 `fail(EXIT_RULE, \`scope-topic: topic '${topic}' not found\`)`
    - 상태는 `readContext()`가 아니라 원본 파싱 결과(`parseContextFile()`)로 읽는다. `readContext()`는 `currentTask`를 `currentStory`로 옮기고 없거나 객체가 아닌 `config`를 `{}`로 바꾸므로(122–147행) 스펙 §2 목표 4의 유지 조건에 맞지 않는다. 옛 필드 변환은 지금처럼 다음 쓰기 명령이 한다. 파일이 없거나(`null`) `topics`가 객체가 아니면 토픽이 없는 것으로 본다
    - 존재 판정은 `Object.hasOwn(topics, topic)`
    - 새 객체로 조립한다(불변 패턴): `writeContext({ ...raw, topics: { [topic]: raw.topics[topic] }, current_topic: topic })`. 이름 규칙이 `__proto__`·`constructor`·`prototype`을 이미 거부하므로 예약 키가 들어가지 않는다
    - 없는 토픽일 때 `writeContext`를 호출하지 않는다(파일 불변, 상태 파일이 없으면 만들지 않음)
    - 718행 `unknown subcommand` 메시지의 `Available:` 목록에 `scope-topic` 추가
    - 파일 길이가 800행을 넘지 않는지 확인(현재 720행)
  - [x] T1.4 — Run both dev-context test files
- **Completion Criteria**:
  - [x] T1.1·T1.2 테스트를 먼저 작성해 실패를 확인한 뒤 구현한다(구현 전 `node --test src/.harness/scripts/dev-context.test.js`가 scope-topic 케이스에서 실패)
  - [x] `node --test src/.harness/scripts/dev-context.test.js src/.harness/scripts/dev-context.validation.test.js` 종료 코드 0
  - [x] 기존 `remove-topic`·`set-field`·`resolve-base` 테스트가 수정 없이 통과한다(위 명령에 포함)
  - [x] 손상된 상태 파일에 잘못된 `--topic`을 준 `scope-topic`이 종료 코드 2와 이름 오류로 끝나고 파일 바이트가 그대로임을 테스트가 확인한다(위 명령에 포함)
  - [x] 원본 보존 픽스처 3개(`currentTask`만 있는 토픽, `config` 없음, 객체가 아닌 `config`)의 테스트가 통과한다(위 명령에 포함)
  - [x] 없는 토픽에서 파일 바이트가 바뀌지 않음을 테스트가 확인한다(`expectExit`의 `assertUnchanged` 또는 바이트 비교)
  - [x] `wc -l src/.harness/scripts/dev-context.js` 결과 800 미만
- **Done**: f33d20b3982f7a729d14a55208005582141658cb
- **Commit**: `feat(script): 토픽 하나만 남기는 dev-context scope-topic 명령 추가`
  ```
  상태 파일의 topics 에 지정 토픽만 남기고 current_topic 을 그 토픽으로 둔다.
  config 와 그 밖의 최상위 키는 유지하고, 토픽이 없으면 종료 코드 3 으로 끝나며 파일을 바꾸지 않는다.
  worktree 상태 사본 정리에 쓴다 (#120).
  ```

### [x] Story 2: provision.sh 5단계가 상태 사본을 대상 토픽으로 좁히기
- **Type**: infra
- **Goal**: 5단계가 `current_topic` 쓰기(`set-field`) 대신 실행마다 hub의 `dev-context.js scope-topic`을 worktree 사본에 실행해, worktree가 자기 토픽만 갖게 한다(스펙 §2 목표 5).
- **Dependency**: Story 1 커밋 뒤에 실행한다. 하네스 원본 저장소 시나리오(A·B·I 등)는 픽스처 main의 `.harness`를 이 저장소 `HEAD`의 `src/`에서 만든다(`provision.test.sh` 372·379행 `git archive HEAD`). Story 1이 커밋되지 않으면 hub CLI에 `scope-topic`이 없어 그 시나리오가 실패한다.
- **Tasks**:
  - [x] T2.1 — Add failing scope scenarios to provision.test.sh
    - 헬퍼 `add_topic <dev-context.json> <name>`(다른 토픽 항목 추가)와 `topic_keys <dev-context.json>`(정렬한 `topics` 키를 쉼표로 출력)
    - (S1) 배포 대상 픽스처, main 상태 파일에 `demo-topic`·`other-topic`, `current_topic=other-topic` → 종료 코드 0, worktree 사본 `topic_keys`가 `demo-topic`, worktree `current_topic`이 `demo-topic`, worktree 사본 `config.git.baseBranch`가 `integ`, main 상태 파일의 `topic_keys`가 `demo-topic,other-topic`이고 main `current_topic`이 `other-topic`(불변), stdout에 `[5] state copy scoped to demo-topic`
    - (S1b) S1 뒤 worktree에서 `DEV_CONTEXT_PATH=<wt 사본> node "$WT/.harness/scripts/dev-context.js" remove-topic --topic=demo-topic` → worktree `current_topic` 빈 출력(null)
    - (S2) 기존 worktree 재실행 정리: S1과 같은 픽스처로 프로비저닝 → worktree 사본에 `other-topic` 다시 추가하고 `current_topic=other-topic`으로 바꿈 → 재실행 → 종료 코드 0, `topic_keys`가 `demo-topic`, `current_topic`이 `demo-topic`
    - (S3) 옛 `.harness` 사본: S2 worktree의 `$WT/.harness/scripts/dev-context.js`에서 `case 'scope-topic':`을 `case 'scope-topic-absent':`로 바꾸고(`sed`, 바뀌었는지 `grep -c`로 확인) 다른 토픽을 다시 추가 → 이 시점의 `$WT/.harness` 전체를 `$WORK` 아래에 복사 → 재실행 → 종료 코드 0, `topic_keys`가 `demo-topic`, 격리 확인 줄이 `demo-topic`, `diff -r <복사본> "$WT/.harness"` 종료 코드 0과 빈 출력(옛 사본이 한 바이트도 바뀌지 않음)
    - (S4) 대상 토픽이 없는 사본: S1 뒤 worktree 사본에서 `remove-topic --topic=demo-topic` → 사본 바이트 저장 → 재실행 → 종료 코드 3, stderr에 `scope-topic: topic 'demo-topic' not found`, 사본 바이트 불변, stdout에 `provisioned:` 줄 없음
    - 머리말 시나리오 목록(9–51행)에 S1–S4를 추가하고 (I)의 설명(44행)을 "current_topic 이 대상 토픽으로, 대상 토픽 항목과 config 유지"로 고친다
  - [x] T2.2 — Replace the step-5 current_topic write with a hub scope-topic call
    - 242–245행을 다음으로 바꾼다: 사본이 있으면 `DEV_CONTEXT_PATH="$WT/docs/_local/dev-context.json" node "$MAIN/.harness/scripts/dev-context.js" scope-topic --topic="$TOPIC"` 실행 후 `echo "[5] state copy scoped to $TOPIC"`. `set -e`가 실패(종료 코드 3 등)를 그대로 스크립트 종료 코드로 넘긴다
    - 주석: hub CLI를 쓰는 이유(worktree `.harness` 사본은 옛 버전일 수 있고 hub는 실행 중인 `provision.sh`와 같은 배포본), `resolve_base`와 같은 `DEV_CONTEXT_PATH` 고정 형태
    - 234행 주석 "current_topic 격리"를 "대상 토픽만 남김"으로, 머리말 종료 코드 주석(30–31행)에 3의 새 경우(worktree 사본에 대상 토픽 없음) 추가
    - 9단계 격리 확인(279행)은 바꾸지 않는다(worktree `.harness`로 실행, 읽기 전용)
  - [x] T2.3 — Run provision.test.sh and confirm existing scenarios still pass
    - 기존 (C)·(I)·(H)·(A) 등은 픽스처 토픽이 하나라 결과가 같아야 한다
- **Completion Criteria**:
  - [x] S3에서 재실행 전후의 worktree `.harness` 사본이 `diff -r`로 같고, 대상 토픽만 남으며 격리 확인 줄이 `demo-topic`이다(provision.test.sh 실행에 포함)
  - [x] T2.1 시나리오를 먼저 추가해 수정 전 `provision.sh`에서 S1·S2·S3·S4 중 하나 이상이 FAIL임을 확인한다
  - [x] `bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh` 종료 코드 0, 마지막 줄 `all tests passed`
  - [x] 기존 시나리오 (C)·(C2)·(I)·(H)·(A) 결과가 유지된다(main `current_topic` 불변, blocker-2 검출, `DEV_CONTEXT_PATH` 미끼 불변) — 위 테스트 실행에 포함
  - [x] `grep -n 'set-field --field=current_topic' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 종료 코드 1, 출력 없음
  - [x] `grep -n 'MAIN/.harness/scripts/dev-context.js" scope-topic' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 종료 코드 0, 1줄
  - [x] 9단계 격리 확인이 그대로다: `grep -cF 'env -u DEV_CONTEXT_PATH node "$WT/.harness/scripts/dev-context.js" read --field=current_topic' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 출력 `1`
  - [x] `bash -n src/.claude/skills/wf-worktree-context/scripts/provision.sh` 종료 코드 0
- **Done**: 95f22813aa5ec79f9f8a0b9eac7f99a743baeae7
- **Commit**: `fix(skill): worktree 상태 사본에 대상 토픽만 남기도록 프로비저닝 수정`
  ```
  main 상태 파일을 통째로 복사한 뒤 current_topic 만 바꾸던 5단계를, 실행마다
  hub 의 dev-context.js scope-topic 으로 사본을 대상 토픽으로 좁히도록 바꾼다.
  worktree 에서 토픽을 제거하면 current_topic 이 다른 토픽이 아니라 null 이 된다.
  옛 .harness 사본을 가진 기존 worktree 도 재실행으로 정리된다 (#120).
  ```

### [x] Story 3: provision.sh 7단계 패키지 관리자 판별·고정 설치, 8단계 제거
- **Type**: infra
- **Goal**: 7단계가 worktree에서 git이 추적하는 lockfile로 패키지 관리자를 정해 고정 설치하고, 판별 불가·명령 없음·설치 실패는 WARN으로 계속하며, 8단계를 없앤다(스펙 §2 목표 1·2·3).
- **Dependency**: Story 2 커밋 뒤에 실행한다. 완료 기준의 회귀 확인이 Story 2의 S1–S4를 포함하고, 같은 두 파일(`provision.sh`·`provision.test.sh`)을 고친다.
- **Tasks**:
  - [x] T3.1 — Add failing lockfile scenarios with stub package managers to provision.test.sh
    - 스텁: `$WORK/stub-bin/{pnpm,npm,yarn,bun}` 각각 `printf '%s %s\n' "$(basename "$0")" "$*" >> "$STUB_LOG"` 후 `exit "${STUB_RC:-0}"`. 스텁은 파일을 만들지 않는다
    - 제한 PATH: `$WORK/tools-bin`에 `node`·`git` 실행 파일 링크(`command -v`로 찾음)를 두고 `PATH="<stub dir>:$WORK/tools-bin:/usr/bin:/bin"`으로 실행하는 `run_prov_path` 헬퍼. 스텁 디렉토리는 시나리오별로 고른다
    - 픽스처 헬퍼 `make_pm_fixture <dir> <tracked files...>`: `make_deployed_fixture` 뒤 `package.json`(`{}`)과 지정 lockfile(내용 고정 문자열)을 main에 커밋하고 그다음 `git branch integ`
    - (R1) `pnpm-lock.yaml` → 스텁 로그 정확히 `pnpm install --frozen-lockfile`, 종료 코드 0, worktree status clean
    - (R2) `package-lock.json` → `npm ci`
    - (R3) `yarn.lock` → `yarn install --frozen-lockfile`
    - (R4) `bun.lock`만(R4a), `bun.lockb`만(R4b), 둘 다(R4c) 추적 → 세 경우 모두 스텁 로그 전체가 정확히 `bun install --frozen-lockfile` 한 줄(R4c는 같은 관리자라 복수로 보지 않음)
    - (R5) `package.json`만 추적 → 스텁 로그 비어 있음, stderr에 `[7] WARN no tracked lockfile`, 종료 코드 0
    - (R6) `pnpm-lock.yaml`·`package-lock.json` 추적 → 스텁 로그 비어 있음, stderr에 `[7] WARN tracked lockfiles of more than one package manager`, 종료 코드 0
    - (R7) `bun.lock` 추적, `bun` 스텁이 없는 디렉토리 → stderr에 `[7] WARN bun not found in PATH`, 종료 코드 0. 사전 확인: 제한 PATH에서 `command -v bun`이 실패해야 하며, 성공하면(시스템 `/usr/bin`·`/bin`에 bun 존재) `SKIP R7`을 출력하고 판정하지 않는다
    - (R8) `package-lock.json`, `STUB_RC=1` → 스텁 로그 `npm ci`, stderr에 `[7] WARN npm ci failed`와 `npm install`, 종료 코드 0, stdout에 `=== isolation probe`와 `[wf-worktree-context] provisioned:` 줄(뒤 단계 진행)
    - (R9) #118 잔여물: `package-lock.json` 추적 픽스처로 프로비저닝 → worktree에 추적되지 않는 `pnpm-lock.yaml`(고정 내용) 생성 → 스텁 로그를 비움 → 재실행 → 종료 코드 0, 재실행 뒤 스텁 로그 전체가 정확히 `npm ci` 한 줄(잔여 파일을 판별에 쓰지 않음), 파일 내용 불변, stdout의 `=== worktree git status` 구역에 `?? pnpm-lock.yaml`
    - (R10) 후보와 이름이 같은 디렉터리: `package-lock.json/example`과 루트 `yarn.lock` 추적(R10a) → 스텁 로그 정확히 `yarn install --frozen-lockfile` 한 줄, WARN 없음. `package-lock.json/example`만 추적(R10b) → 스텁 로그 비어 있음, R5와 같은 WARN, 종료 코드 0
    - WARN 검사 헬퍼 `expect_warn <stderr 파일> <조각...>`: `[7] WARN `으로 시작하는 줄이 정확히 한 줄이고 그 줄이 모든 조각을 포함하는지 확인한다. 조각은 T3.2 표의 문구다(`<wt>`는 worktree 경로)
      - R5·R10b: `no tracked lockfile`, `install skipped`, `Install dependencies manually in <wt>`
      - R6: `more than one package manager`, `pnpm-lock.yaml`, `package-lock.json`, `install skipped`, `install manually in <wt>`
      - R7: `bun not found in PATH`, `install skipped`, `run in <wt>: bun install --frozen-lockfile`
      - R8: `npm ci failed`, `run it in <wt> to see the error`(고정 설치 재실행), `run npm install there`(lockfile 갱신), `commit the updated lockfile`(갱신분 커밋)
    - 설치에 성공하는 R1–R4·R9에서는 `[7] WARN ` 줄이 없음
    - (R0) `package.json` 없음(기존 배포 대상 픽스처) → 스텁 로그 비어 있음, stdout에 `[7] no package.json`
    - 모든 R 시나리오에서 stdout·stderr에 `[8]`이 없음
    - 머리말 시나리오 목록에 R0–R10 추가
  - [x] T3.2 — Replace step 7 with tracked-lockfile detection and frozen install
    - 판별: 후보 `pnpm-lock.yaml`(pnpm) `package-lock.json`(npm) `yarn.lock`(yarn) `bun.lock`·`bun.lockb`(bun)마다 `[ "$(git -C "$WT" ls-files -- "$f")" = "$f" ]`이면 추적. 인덱스가 돌려준 경로가 worktree 루트의 후보 이름과 정확히 같을 때만 인정한다(`--error-unmatch`의 종료 코드만 보면 후보와 이름이 같은 디렉터리의 하위 파일에도 성공한다). 추적 파일 목록(`LOCKS`)과 중복 없는 관리자 목록(`PMS`)을 공백 구분 문자열로 모은다(연상 배열·`mapfile` 금지)
    - 명령 표: pnpm → `pnpm install --frozen-lockfile`, npm → `npm ci`, yarn → `yarn install --frozen-lockfile`, bun → `bun install --frozen-lockfile`. 갱신 명령: `pnpm install`·`npm install`·`yarn install`·`bun install`
    - 실행: `( cd "$WT" && <cmd> >/dev/null 2>&1 )` 성공 시 stdout `[7] <cmd> done`. 명령 문자열은 고정 리터럴만 쓰고 사용자 입력을 보간하지 않는다
    - WARN 문구(OQ2 결정, 모두 stderr 한 줄, `[7] WARN ` 접두):

      | 경우 | 문구 |
      |---|---|
      | 추적 lockfile 없음 | `[7] WARN no tracked lockfile (pnpm-lock.yaml, package-lock.json, yarn.lock, bun.lock, bun.lockb) — install skipped. Install dependencies manually in $WT.` |
      | 관리자 둘 이상 | `[7] WARN tracked lockfiles of more than one package manager ($LOCKS) — install skipped. Keep one package manager's lockfile, or install manually in $WT.` |
      | 명령 없음 | `[7] WARN $PM not found in PATH — install skipped. Install $PM, then run in $WT: $CMD` |
      | 설치 실패 | `[7] WARN $CMD failed (the lockfile may not match package.json) — run it in $WT to see the error. If the lockfile is stale, run $UPDATE_CMD there and commit the updated lockfile.` |

    - `package.json`이 없으면 지금처럼 `[7] no package.json — install skip`
    - 판별·실행을 함수로 나눠 각 함수가 50행을 넘지 않게 한다(`detect_lockfiles`, `install_deps` 등)
  - [x] T3.3 — Delete step 8 and update the step-7 comments
    - 269–273행(8단계 블록) 삭제. 7단계 주석을 "추적 lockfile 로 관리자 판별 → 고정 설치(lockfile 을 쓰지 않음), 판별 불가·명령 없음·실패는 WARN 후 계속"으로
    - 추적되지 않는 lockfile은 판별에 쓰지 않고 지우거나 옮기지 않는다는 주석(9단계 git status에 드러나 시작 검증이 멈춘다)
  - [x] T3.4 — Run provision.test.sh and the dev-context tests together
  - [x] T3.5 — Run the planned yarn command once with a real Yarn Berry release
    - 저장소 밖 임시 디렉토리에서 npm 패키지 `@yarnpkg/cli-dist` 4.x를 받아 쓴다(네트워크 필요, `provision.test.sh`에는 넣지 않음). 의존성 하나(`is-number` `7.0.0`)를 가진 `package.json`으로 일반 `install`을 실행해 유효한 `yarn.lock`을 만든다
    - 설치 산출물을 지운 뒤 `install --frozen-lockfile` → 종료 코드 0, `yarn.lock` 해시 불변
    - `package.json`의 버전만 `6.0.0`으로 바꿔 `install --frozen-lockfile` → 0이 아닌 종료 코드, `yarn.lock` 해시 불변
    - `CI` 환경 변수가 없는 상태에서 실행한다(CI에서는 Berry가 `--immutable`을 기본으로 켜서 별칭의 효과를 구분할 수 없다)
    - 완료 보고서에 Berry 버전, 실행한 명령, 종료 코드, 해시 비교 결과를 적는다
- **Completion Criteria**:
  - [x] T3.1 시나리오를 먼저 추가해 수정 전 `provision.sh`에서 R2·R5·R9 등이 FAIL임을 확인한다
  - [x] `bash src/.claude/skills/wf-worktree-context/scripts/provision.test.sh` 종료 코드 0, 마지막 줄 `all tests passed`(R7은 bun이 시스템 경로에 있을 때만 `SKIP R7`)
  - [x] `node --test src/.harness/scripts/dev-context.test.js src/.harness/scripts/dev-context.validation.test.js` 종료 코드 0
  - [x] T3.5의 실제 Yarn Berry 4.x 실행에서 유효한 lockfile은 종료 코드 0, 맞지 않는 lockfile은 0이 아닌 종료 코드이고, 두 경우 모두 `yarn.lock` 해시가 그대로다. 실행하지 못했거나 결과가 다르면 이 Story를 커밋하지 않는다
  - [x] R4a·R4b·R4c가 각각 `bun install --frozen-lockfile` 한 번만 부르고, R10a는 yarn만 선택하며 R10b는 설치를 건너뛴다(provision.test.sh 실행에 포함)
  - [x] R5–R8·R10b에서 `[7] WARN ` 줄이 정확히 한 줄이고 T3.2 표의 이유와 수동 안내 조각을 모두 포함한다(`expect_warn`, provision.test.sh 실행에 포함)
  - [x] Story 2의 S1–S4와 기존 시나리오가 함께 통과한다(provision.test.sh 실행에 포함)
  - [x] 미추적 lockfile 보존: R9가 재실행 직전에 비운 스텁 로그의 전체 내용이 `npm ci` 한 줄인지, 종료 코드 0, 파일 내용 불변, `?? pnpm-lock.yaml` 표시를 확인한다(provision.test.sh 실행에 포함)
  - [x] `grep -nE '\[8\]|checkout -- pnpm-lock.yaml' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 종료 코드 1, 출력 없음
  - [x] `grep -cE 'declare -[aA]|mapfile|readarray' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 출력 `0`, 종료 코드 1(`grep -c`는 0건이면 `0`을 출력하고 1로 끝난다)
  - [x] 함수 길이: `awk '/^[a-z_]+\(\) *\{/{n=$1; s=NR} /^\}/{if (n != "") {print n, NR-s+1; n=""}}' src/.claude/skills/wf-worktree-context/scripts/provision.sh` 출력에 새 판별·설치 함수가 있고 각 행 수가 50 이하
  - [x] `bash -n src/.claude/skills/wf-worktree-context/scripts/provision.sh` 종료 코드 0
- **Done**: 24da2c27279d98adffe6f86895573e8742da1035
- **Commit**: `fix(skill): 추적 lockfile로 패키지 관리자를 정해 고정 설치하도록 수정`
  ```
  package.json 이 있으면 무조건 pnpm install 을 실행하고 pnpm-lock.yaml 을 되돌리던
  7·8단계를 바꾼다. git 이 추적하는 lockfile 로 pnpm·npm·yarn·bun 을 정해 고정 설치하고,
  lockfile 이 없거나 여러 관리자 것이거나 명령이 없거나 설치가 실패하면 수동 설치
  안내를 WARN 으로 내고 계속한다. 고정 설치는 lockfile 을 쓰지 않으므로 되돌리기 단계를
  없앤다. 추적되지 않는 lockfile 은 판별에 쓰지 않고 지우지 않는다 (#118).
  ```

### [x] Story 4: wf-worktree-context·meta-dev-context 스킬 문서 갱신
- **Type**: config
- **Goal**: 두 스킬 문서가 Story 1–3의 동작(상태 사본 범위, 설치 방식, 미추적 lockfile 복구)과 `scope-topic` 명령 계약을 설명하게 한다(스펙 §3 SKILL.md 2행, §2 목표 2의 복구 한 줄).
- **Tasks**:
  - [x] T4.1 — Update the wf-worktree-context manifest rows and step summary
    - `src/.claude/skills/wf-worktree-context/SKILL.md` frontmatter `version` 17 → 18
    - 매니페스트 `docs/_local/dev-context.json` 행(37행): "`current_topic` 은 실행마다 대상 토픽으로 쓴다" → 실행마다 hub `dev-context.js scope-topic` 으로 사본에 대상 토픽만 남기고 `current_topic` 을 대상 토픽으로 둔다, `config` 유지, worktree 에서 토픽을 제거하면 `current_topic` 이 null, 사본에 대상 토픽이 없으면 종료 코드 3 으로 멈추고 사본은 바뀌지 않음. `DEV_CONTEXT_PATH` 고정 대상 설명을 "base 결정과 사본 범위 정리"로
    - `node_modules` 행(38행): 추적 lockfile별 관리자와 고정 설치 명령 4개(스펙 §2 목표 1과 같음, 표의 셀 안에 나열), lockfile 없음·복수·명령 없음·설치 실패는 WARN 후 계속, 추적되지 않는 lockfile 은 판별에 쓰지 않음
    - Step 2 스크립트 수행 요약(63행): "`current_topic` 기록" → "대상 토픽만 남기는 상태 사본 정리", "`pnpm install`(package.json 있으면) → 알려진 stale lockfile drift revert" → "추적 lockfile 기준 고정 설치(package.json 있으면)"
    - Step 3 git status 항목(72행)에 복구 한 줄: git status 에 `?? pnpm-lock.yaml` 같은 추적되지 않는 lockfile 이 보이면 예전 프로비저닝이 남긴 파일일 수 있으니, 사용자 파일이 아님을 확인하고 지운 뒤 다시 실행한다(스크립트는 지우지 않는다)
    - 문체는 해당 섹션의 기존 문장과 맞추고, 인라인 코드·큰따옴표 안에 한글을 넣지 않는다(`i18n-check` residual 방지)
  - [x] T4.2 — Document the scope-topic contract in meta-dev-context
    - `src/.claude/skills/meta-dev-context/SKILL.md` frontmatter `version` 10 → 11
    - CLI Reference의 `remove-topic` 절(65–71행) 뒤에 `scope-topic` 절: 동작(대상 토픽만 남김, `current_topic` = 대상, `config`·기타 최상위 키 유지, `updatedAt` 갱신), 존재 판정(`Object.hasOwn`, `remove-topic` 과 같음), 종료 코드(`--topic` 누락·이름 규칙 위반 2, 없는 토픽 3 + stderr `scope-topic: topic '<name>' not found` + 파일 불변), 호출 예시(`DEV_CONTEXT_PATH=<copy> node <hub>/.harness/scripts/dev-context.js scope-topic --topic=<name>`)
    - `/flow-worktree` 호출 맵 표(238–243행)에 행 추가: 프로비저닝 5단계(worktree 상태 사본 대상) → `scope-topic --topic=<name>` (hub CLI, `DEV_CONTEXT_PATH` 로 사본 지정)
  - [x] T4.3 — Run the i18n check and grep checks on both skill files
- **Completion Criteria**:
  - [x] `grep -n '^version: 18$' src/.claude/skills/wf-worktree-context/SKILL.md` 1줄, `grep -n '^version: 11$' src/.claude/skills/meta-dev-context/SKILL.md` 1줄
  - [x] 플래그 없는 설치 명령이 없다: `grep -oE 'pnpm install( --frozen-lockfile)?' src/.claude/skills/wf-worktree-context/SKILL.md | grep -vc -- '--frozen-lockfile'` 출력 `0`, 종료 코드 1(0건일 때의 `grep -c` 종료 코드)
  - [x] 매니페스트 행: `grep -E '^\| `node_modules` ' src/.claude/skills/wf-worktree-context/SKILL.md` 1줄이며 `pnpm install --frozen-lockfile`·`npm ci`·`yarn install --frozen-lockfile`·`bun install --frozen-lockfile`을 모두 포함한다
  - [x] 단계 요약: `grep '^스크립트가 수행' src/.claude/skills/wf-worktree-context/SKILL.md` 1줄이며 "추적 lockfile 기준 고정 설치"를 포함한다
  - [x] 옛 되돌리기 서술이 없다: `grep -nE 'stale lockfile|drift revert' src/.claude/skills/wf-worktree-context/SKILL.md` 종료 코드 1, 출력 없음
  - [x] `grep -c 'scope-topic' src/.claude/skills/wf-worktree-context/SKILL.md` 1 이상, `grep -c 'scope-topic' src/.claude/skills/meta-dev-context/SKILL.md` 2 이상
  - [x] `grep -n 'pnpm-lock.yaml' src/.claude/skills/wf-worktree-context/SKILL.md` 출력에 Step 3 복구 줄이 포함된다
  - [x] `node src/.harness/scripts/i18n-check.js` 종료 코드 0
  - [x] 문서의 명령 표·종료 코드가 Story 1–3 구현과 일치한다(`provision.sh`의 설치 명령 리터럴 4개와 `dev-context.js`의 `scope-topic` 메시지를 grep 으로 대조)
- **Done**: 8bb57c88a45aa93e44c5e8fbd8d2118bd3e90866
- **Commit**: `docs(skill): worktree 프로비저닝·dev-context 스킬에 설치·상태 범위 반영`
  ```
  worktree 프로비저닝 스킬의 매니페스트·단계 요약을 추적 lockfile 기반 고정 설치와
  대상 토픽만 남기는 상태 사본으로 고치고, 미추적 lockfile 이 남은 worktree 의
  복구 방법을 적는다. dev-context 스킬에 scope-topic 명령 계약을 추가한다.
  ```

### [ ] Story 5: flow-worktree 시작 성공 시 설치 WARN 표시 (OQ3 선택, 분리 가능)
- **Type**: config
- **Goal**: `flow-worktree` 시작이 검증을 통과한 정상 경로에서도 `provision.sh`의 `[7] WARN ` 줄과 안내 메시지를 보고 뒤에 보여 준다. 실패 경로·게이트 판정은 바꾸지 않는다.
- **Dependency**: Story 3 커밋 뒤에 실행한다(Story 3이 정한 `[7] WARN ` 줄 형식을 읽는다).
- **Tasks**:
  - [ ] T5.1 — Extract [7] WARN lines in the S3 block and print them as a bounded section
    - `src/.claude/skills/flow-worktree/SKILL.md` frontmatter `version` 17 → 18
    - S3 블록(84–99행)에 `INSTALL_WARN=$(grep '^\[7\] WARN ' "$LOG" || true)`를 `rm -f "$LOG"` 전에 추가하고 `printf 'INSTALL_WARN_BEGIN\n%s\nINSTALL_WARN_END\n' "$INSTALL_WARN"` 출력. 판정 조건(94행)은 바꾸지 않는다
    - "블록이 로그에서 읽는 값" 목록(101–107행)에 `INSTALL_WARN`: `[7] WARN ` 으로 시작하는 줄 전부(설치 건너뜀·실패 안내, `provision.sh` 7단계 출력) 추가
    - S3 판정 표 4행(검증 통과)에 "`INSTALL_WARN_BEGIN`·`INSTALL_WARN_END` 사이 내용을 S6 에 넘긴다" 추가. 1–3행은 그대로(실패 시 로그 전문이 이미 보인다)
  - [ ] T5.2 — Print the install warning after the S6 report when lines exist
    - S6: `INSTALL_WARN_BEGIN`·`INSTALL_WARN_END` 사이가 비어 있지 않으면, `READY`(workspace 방식이면 `TEARDOWN_WORKSPACE_HINT` 뒤) 또는 수동 폴백 `READY_MANUAL` 뒤에 새 메시지 `INSTALL_WARNINGS`를 참조 토큰으로 출력하고 그 줄들을 그대로 보여 준다. 비어 있으면 아무것도 출력하지 않는다
    - 새 메시지 ID `INSTALL_WARNINGS`(플레이스홀더 없음)를 `src/.claude/skills/flow-worktree/templates/messages.en.md`에 먼저, 이어서 `messages.ko.md`에 추가
      - en: `Dependencies were not installed in the worktree. Install them as the lines below describe before running tests:`
      - ko: `worktree 에 의존성을 설치하지 않았습니다. 테스트를 실행하기 전에 아래 안내대로 설치하세요:`
  - [ ] T5.3 — Check the S3 block shell syntax and run the i18n check
    - S3 블록을 SKILL.md에서 추출해 스크래치 파일로 옮기고(`<topic>`을 `demo-topic`으로 치환) `bash -n` 으로 구문 확인
  - [ ] T5.4 — Run the extracted S3 block against a stub provision.sh and trace the S6 text
    - 스크래치 디렉토리의 `.claude/skills/wf-worktree-context/scripts/provision.sh`에 고정 로그를 내는 스텁을 두고 그 디렉토리에서 추출한 블록을 실행한다. 스텁은 실제 형식의 `provisioned:`·`base=`·`=== isolation probe`·`=== worktree git status` 줄을 stdout에, WARN 줄을 stderr에 낸다
    - 사례와 기대 결과:

      | 사례 | 스텁 로그 | 블록 출력 | S3 판정·S6 서술을 따랐을 때의 보고 |
      |---|---|---|---|
      | W1 | 종료 코드 0, probe `demo-topic`, status 비어 있음, `[7] WARN first`·`[7] WARN second` | `INSTALL_WARN_BEGIN`·`INSTALL_WARN_END` 사이에 두 줄이 이 순서로 있음, `=== provision log ===` 없음 | `READY`(수동 폴백이면 `READY_MANUAL`) 뒤에 `INSTALL_WARNINGS` 한 번, 이어서 두 줄을 순서대로 |
      | W2 | W1에서 WARN 줄 없음 | 두 표지 사이가 빈 줄, `=== provision log ===` 없음 | `INSTALL_WARNINGS`와 WARN 줄 없음 |
      | W3 | W1에서 종료 코드 1 | `=== provision log ===`와 로그 전문(WARN 두 줄 포함) | 로그 전문을 보여 주고 중단, `INSTALL_WARNINGS` 없음 |
      | W4 | W1에서 status `?? pnpm-lock.yaml` | W3과 같음 | W3과 같음 |

    - 블록 출력은 실행해서 확인하고, 보고 열은 모델이 따르는 서술이므로 S3 판정 표와 S6 문장을 사례별로 따라가 확인한 뒤 근거 줄을 완료 보고서에 적는다
- **Completion Criteria**:
  - [ ] `grep -n '^version: 18$' src/.claude/skills/flow-worktree/SKILL.md` 1줄
  - [ ] `grep -c '^## INSTALL_WARNINGS$' src/.claude/skills/flow-worktree/templates/messages.en.md` 출력 `1`, 같은 명령의 `messages.ko.md` 결과도 `1`
  - [ ] `grep -c 'INSTALL_WARN_BEGIN' src/.claude/skills/flow-worktree/SKILL.md` 2 이상(블록 출력과 판정 서술)
  - [ ] S3 블록 구문 확인(T5.3의 `bash -n`) 종료 코드 0
  - [ ] T5.4의 W1–W4에서 추출한 블록의 실행 출력이 표의 "블록 출력"과 같다
  - [ ] T5.4의 W1(`READY`·`READY_MANUAL` 두 경로)–W4에서 S3 판정 표와 S6 서술이 표의 "보고"와 같은 결과를 지시한다: W1은 안내 한 번과 모든 WARN 줄, W2는 생략, W3·W4는 로그 전문만. 근거 줄 번호를 완료 보고서에 적는다
  - [ ] S3 판정 표의 실패 행(문서 미커밋, RC≠0, 검증 실패)과 94행 조건식이 변경 전과 같다(`git diff` 에서 해당 줄 변경 없음)
  - [ ] `node src/.harness/scripts/i18n-check.js` 종료 코드 0
- **Commit**: `feat(skill): worktree 시작 성공 시 의존성 설치 경고 표시`
  ```
  프로비저닝이 설치를 건너뛰거나 고정 설치가 실패해도 계속 진행하므로, 검증을 통과한
  경우에도 설치 경고 줄을 보고 뒤에 보여 준다. 실패 경로와 검증 조건은 그대로다.
  ```
