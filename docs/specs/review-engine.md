# 리뷰 엔진 시스템

> `config.review.engine`으로 spec·plan 리뷰 엔진(codex·antigravity·claude)을 고르고, 어댑터가 실행 결과를 검증한 보고서만 발행하는 시스템.

## Overview

spec-review와 plan-review는 세 엔진 중 하나로 실행한다. 엔진은 `dev-context.json`의 `config.review.engine`이 정한다. 빈 값이면 `codex`이고, 허용 값(`codex`·`antigravity`·`claude`) 밖이면 리뷰를 시작하지 않고 정지한다.

- `codex`, `antigravity`: 외부 CLI가 `.agents/skills/`의 리뷰 스킬을 실행한다. 두 CLI는 이 경로를 자동 탐색한다.
- `claude`: 외부 CLI 없이 읽기 전용 에이전트 `doc-reviewer`가 같은 스킬 기준으로 리뷰한다.

자동 실행(`config.spec.auto_review` / `config.plan.auto_review`가 `true`)은 `adapter-review-cli` 스킬의 "Run Review"가 맡는다. 어댑터는 엔진 호출 전에 실행 기록을 남기고, 호출 뒤 `review-guard.js`로 검증하며, 검증을 통과한 보고서만 발행한다. 리뷰 상태(`specReview`·`planReview`·`plan:confirmed`/`plan:ready`)는 자동 실행에서는 어댑터가, 수동 실행에서는 리뷰 스킬이 기록한다. 루프 제어(최대 3회)는 호출 명령(`/flow-spec`, `/flow-plan`)이 소유하고 어댑터는 한 회차만 실행한다.

## Structure / Schema

### 파일 구조

```
src/.agents/skills/
  spec-review/  plan-review/  eval-harness/   # 리뷰 엔진 스킬 (SKILL.md, references/, templates/messages.<lang>.md)
src/.claude/skills/adapter-review-cli/
  SKILL.md                                    # 엔진 선택·Run Review·Manual Command
  templates/messages.<lang>.md                # 메시지 카탈로그
src/.claude/agents/doc-reviewer.md            # claude 엔진용 읽기 전용 리뷰어
src/.claude/scripts/review-engine/
  detect-and-cache.js                         # 엔진 가용성 감지 (상세: codex/session-detection.md)
src/.harness/scripts/
  review-guard.js                             # CLI (snapshot/verify/reject/recover/publish/select)
  review-guard-lib.js                         # 이름·수락 검사·기록·복구 도우미
  review-guard-git.js                         # git 실행 고정·작업 트리 지문·git 메타데이터 무결성
  validate-path.js                            # 등록 경로 검증
  spec-anchor-check.js                        # spec-review의 결정 기록 앵커 검사 (읽기 전용)
src/.harness/review/antigravity-settings.json # agy 세션 설정 프로필
src/.harness/contracts/{spec,plan}-review.md  # 보고서 형식 계약
```

### 엔진 표

| | codex | antigravity | claude |
|---|---|---|---|
| 가용성 게이트 | `detect-and-cache.js --engine=codex` 후 `config.codex.available`·`authenticated` | `--engine=antigravity` 후 `config.antigravity.*` | 없음 |
| 자동 호출 | `codex exec -s workspace-write "$PROMPT" < /dev/null` (`gtimeout`/`timeout`이 있으면 300초) | `agy -p "$PROMPT" --settings .harness/review/antigravity-settings.json --output-format json --print-timeout 600s < /dev/null` | Agent 도구, `subagent_type: doc-reviewer` |
| 수동 명령 | `codex "<prompt>"` | `agy -p "<prompt>" --settings .harness/review/antigravity-settings.json` | 없음 (수동 모드 안내만 출력) |
| verify·publish `--engine` | `codex` | `antigravity` | `claude` (publish만, verify 없음) |
| 전환 가능한 실패 시 엔진 전환 질문 | 예 | 예 | 아니오 |

### 프롬프트 템플릿

수동 `<prompt>`는 1·2번째 줄(종류별), 자동 `<auto prompt>`는 `<prompt>` + `. ` + 3번째 줄 + ` ` + 4번째 줄이다.

```text
spec-review 스킬로 <spec>를 리뷰해줘
plan-review 스킬로 <plan>를 리뷰해줘
보고서를 <pending>에 쓰고, 상태는 호출자가 기록한다.
셸 명령은 스킬이 지정한 명령만 한 번에 하나씩 실행하고 &&·;·|·||·$(…)로 잇거나 다른 명령을 덧붙이지 않으며, 파일 목록 확인과 읽기는 파일 도구로 하되 파일 도구가 없으면 스킬의 grep 명령을 쓰고 ls·cat은 쓰지 않는다.
```

`<spec>`·`<plan>`은 `dev-context.json`에 등록된 문자열이고, `<pending>`은 snapshot의 `pendingPath`다. 3번째 줄은 리뷰 스킬을 호출자 기록 모드로 전환하는 고정 문장이다.

### 실행 기록 디렉토리

`snapshot`이 `$HOME/.cache/harness-review-guard/run-*`를 만든다(권한 0700).

| 경로 | 내용 |
|---|---|
| `immutable/meta.json` | topic, kind, reviewDir, finalPath, pendingPath, contextPath, excluded, pre(phase·status·specReview·planReview), head(HEAD 커밋), gitMeta(git 위치, 메타데이터 상태, 공용 `config`의 항목 기록) |
| `immutable/inputs.json` | 읽기 전용 입력(스펙·플랜 등)의 경로·sha256 |
| `immutable/review-dir.json` | 실행 전 리뷰 디렉토리 항목(이름·sha256) |
| `immutable/worktree.json` | 작업 트리 지문. HEAD와 다르거나 추적되지 않는 경로마다 상태 글자, 인덱스 항목, 디스크 상태(종류·실행 권한·내용 해시)와 gitlink 목록, 루트 지침 파일의 디스크 상태(`rootFiles`), 숨은 `.gitignore`의 디스크 상태(`hiddenIgnores`) |
| `immutable/dev-context.json` | 실행 전 `dev-context.json` 비교용 사본 |
| `work/dev-context.json` | 리뷰어가 쓰는 작업용 사본. 어댑터가 `DEV_CONTEXT_PATH`로 넘긴다 |

기록 해시는 `immutable/` 아래 상대 경로와 내용으로만 계산한다(`work/` 제외).

### snapshot 출력 (SNAPSHOT)

한 줄 JSON: `record`, `recordHash`, `reviewDir`, `finalPath`, `pendingPath`, `beforeList`, `workContextPath`, `pre`, `renamed`. 어댑터는 이 줄을 그대로 보관하고 이후 `publish`·`reject`에 `--before-json=-`로 전달한다. 어댑터가 보관한 값이 신뢰 기준이다.

## Behavior

### 엔진 선택과 경로 확인

Run Review와 Manual Command는 둘 다 Engine Selection으로 시작한다. `dev-context.js read --field=config.review.engine`의 출력을 다듬어 위 규칙으로 엔진을 정한다. 허용 밖 값이면 경로 확인·감지·snapshot·엔진 호출·위임·수동 명령 생성 없이 정지한다.

Path Check는 필드마다(spec은 `spec`, plan은 `plan` 다음 `spec`) 다음 순서로 실행하고 첫 실패에서 멈춘다: `dev-context.js read --topic --field` → `validate-path.js --topic --field` → `test -f` → `test -r`. 하나라도 실패하면 이후 기록 디렉토리·이름 변경·감지·엔진 호출은 없다. 이후 프롬프트와 명령에는 등록된 문자열을 쓰고, 정규화된 절대 경로는 파일 검사에만 쓴다.

### Run Review R1–R10

| 단계 | codex / antigravity | claude |
|---|---|---|
| R1 엔진 선택, R2 경로 확인 | 실행 | 실행 |
| R3 게이트 | 감지 후 캐시 확인. 실패는 `switchable` | 건너뜀 |
| R4 snapshot | 실행 | 실행 |
| R5 코드 해시 | 가드 스크립트·`dev-context.js`·`validate-path.js`·`spec-anchor-check.js`·`antigravity-settings.json`의 `shasum -a 256` | 건너뜀 |
| R6 리뷰 | 엔진 호출(`mktemp` 로그 디렉토리, 한 번의 Bash 호출, 제한 codex 360초·antigravity 600초) | C1–C4 |
| R7 코드 해시 재확인 | R5와 비교 | 건너뜀 |
| R8 verify | 실행 | 건너뜀 |
| R9 발행 또는 무효화 | `ok:true`면 publish, 아니면 reject | publish |
| R10 실패 보고·전환 질문 | 실패 시 | 실패 시 (전환 질문 없음) |

- R3: `config.<engine>.available`과 `authenticated`가 모두 `true`일 때만 진행한다. 아니면 snapshot 없이 `switchable` 실패다.
- R6의 시간 초과: codex는 timeout 바이너리가 있고 종료 코드가 124일 때, 또는 Bash 호출이 `exit=` 줄 없이 끝났을 때(`--timed-out`, 종료 코드 124로 간주).
- R7: 해시가 하나라도 다르거나 없으면 `review-guard.js`를 더 호출하지 않는다. `reviewDir`에서 pending과 실행 전 목록에 없던 `spec-review-*`·`plan-review-*` 파일을 `.rejected`(충돌 시 `.rejected.<n>`)로 바꾸고, `recover` 명령을 안내하며 `tamper`로 끝난다. 상태는 복구하지 않는다.
- R9 뒤: 로그 디렉토리를 `rm -rf`로 지운다. 엔진 로그는 어느 경로에서도 남기지 않는다.

### 실패 분류

| 분류 | 원인 | 엔진 전환 질문 |
|---|---|---|
| `tamper` | verify `class:"tamper"`, R7 해시 불일치, publish 3단계 이름 충돌 | 아니오 |
| `switchable` | R3 게이트 실패, verify `class:"switchable"` | 예 (이번 회차 엔진이 codex·antigravity일 때) |
| `other` | verify `class:"other"`, verify·R5 명령 오류, publish 0–3단계 `class:"other"`, `doc-reviewer` 무응답 | 아니오 |

전환 질문을 할지는 실패 보고를 출력하기 전에 정한다. 질문할 때는 보고 전체를 보여 준 뒤 다음 턴에서 묻고([show-then-ask.md](show-then-ask.md)), 그동안 어댑터는 `stopped`를 돌려주지 않는다.

실패 보고(R10)는 분류 머리말, 사유, 이름이 바뀐 파일, 복구·미복구 필드, 대상 토픽 밖 변경 경로, 복구 안내(`recover` 명령)나 "상태 유지" 안내, 수동 명령 순서로 출력한다. 전환 질문은 분류가 `switchable`이고 이번 회차 엔진이 codex·antigravity이며 복구 안내가 없을 때만 한다. 선택지는 STOP(권장)과 CLAUDE이며, STOP이면 토픽은 `*:reviewing`으로 남아 수동 명령으로 이어간다. CLAUDE면 새 snapshot 후 C1–C4와 publish를 이번 회차에 한해 실행하고 `config.review.engine`은 바꾸지 않는다. 답 필수 메시지 ID를 얻지 못하면 실패 보고와 진단을 출력하고 질문하지 않고 정지한다.

### claude 엔진 (C1–C4)

1. `lang.js`로 conversation·docs·commit 언어를 각각 결정한다(실패 시 `en`).
2. spec 종류만: 실행 전 목록에서 `spec-review-<12자리>.md` 중 가장 큰 이름을 이전 보고서로 쓴다.
3. `doc-reviewer`를 `Language:` 줄, 리뷰 스킬 경로, 대상 경로, 계약 경로, 이전 보고서 줄, "본문만 응답하고 파일을 쓰지 않는다" 지시로 호출한다. 이전 보고서 줄이 경로를 주지 않으면 `doc-reviewer`는 이전 보고서를 찾지 않고 없이 진행한다. 대화 맥락은 넣지 않는다. 질문 분기에 닿으면 질문하지 않고 첫 줄에 그 사실을 쓰고 끝낸다.
4. 응답이 비었거나 도구 오류면 reject 후 `other`. 아니면 호출자가 응답을 `pendingPath`에 그대로 쓰고 `publish --engine=claude`를 실행한다.

### Manual Command

입력은 topic·kind(선택: `notice=skip`)이며 결과는 `command`(수동 명령 문자열), `none`, `stopped` 중 하나다. Engine Selection과 Path Check 후 엔진 표의 수동 명령을 만든다. claude는 수동 명령이 없어 `none`을 반환하고, `notice=skip`이 없으면 수동 모드 안내를 출력한다. 어댑터는 명령 문자열을 직접 출력하지 않고 호출 흐름이 자기 메시지에 넣는다.

### 리뷰 스킬의 호출자 기록 모드

프롬프트에 보고서 경로와 고정 문장(`상태는 호출자가 기록한다` 또는 `The caller records the state.`)이 모두 있으면 caller-record 모드다. 그 밖에는 manual 모드다.

- 주어진 경로에만 보고서를 쓴다. 이름을 계산하거나 바꾸거나 다른 파일을 만들지 않는다.
- `dev-context.js`는 `read`만 실행한다(`update-state`·`set-field`·`force-state` 등 쓰기 금지).
- 토픽의 상태를 확인하지 않는다. 상태는 어댑터가 확인하고 기록한다.
- 사용자에게 질문하지 않는다. 대상 경로가 `topics[current_topic]`의 등록 경로와 다르거나 경로를 해결하지 못하면 사유를 밝히고 보고서 없이 멈춘다.

manual 모드는 보고서 이름 계산과 상태 전이를 스킬이 직접 한다.

manual 모드의 `plan-review`는 시작할 때 대상 토픽을 한 번 정하고, 스펙 경로·보고서 폴더·예약된 이름·`planReview`·상태 전이에 모두 그 토픽을 쓴다. `current_topic`은 바꾸지 않는다.

| 계획 경로 | 대상 토픽 |
|---|---|
| 주지 않음 | `current_topic` |
| 줌 | 계획이 바로 들어 있는 폴더의 이름. 그 토픽에 등록된 `plan`이 준 경로와 같아야 한다 |

- 경로는 저장소 루트 기준 상대 경로로 비교하고 앞의 `./`는 무시한다. 보고서의 `- Plan:` 줄에도 이 상대 경로를 쓴다.
- 토픽이 등록되지 않았거나 경로가 다르면 이유를 알리고 멈춘다. 질문하지 않고, 보고서와 상태를 쓰지 않으며, `current_topic`으로 대신하지 않는다. 경로에 폴더가 없거나 폴더 이름이 `^[A-Za-z0-9_-]+$`에 맞지 않으면 등록되지 않은 토픽으로 본다. 상태 파일을 읽지 못하면 그 오류를 그대로 알리고 같은 방식으로 멈춘다.
- `spec-review`는 이 규칙을 쓰지 않고, 준 경로가 등록 경로와 다르면 기록할 토픽을 묻는다. 상태도 확인하지 않는다.

manual 모드의 `plan-review`는 대상 토픽이 `plan:reviewing`일 때만 리뷰한다. 경로를 주지 않아도 같다. 대상 토픽을 정한 뒤 계획과 스펙을 읽기 전에 `phase`와 `status`를 읽는다.

| `phase:status` | 동작 | 안내 |
|---|---|---|
| `plan:reviewing` | 리뷰한다 | 없음 |
| `plan:confirmed` | 멈춘다 | 이미 확정됐음을 알리고, 다시 리뷰할 때 쓸 명령 두 개를 보여 준다 |
| `plan:ready` | 멈춘다 | `/flow-plan <topic>`으로 리뷰 회차를 연다 |
| `impl:*`, `review:*`, `docs:*`, `pr:*` | 멈춘다 | 구현이 시작돼 다시 리뷰할 수 없음을 알린다. 되돌리는 명령은 보여 주지 않는다 |
| 그 밖 | 멈춘다 | 현재 상태를 보여 주고 `/flow-plan <topic>`을 안내한다 |

- 멈출 때는 질문하지 않고, 보고서·`planReview`·상태를 쓰지 않는다. 상태를 읽지 못하면 그 오류를 그대로 보여 주고 같은 방식으로 멈춘다.
- 경로를 주지 않았고 `current_topic`에 `plan` 경로가 등록되지 않았으면(예: `spec:*` 상태) 상태를 확인하기 전에 계획 경로를 묻는다.
- 판정을 정한 뒤 보고서를 쓰기 직전에 상태를 다시 읽는다. `plan:reviewing`이 아니거나 읽지 못하면 판정과 현재 상태를 보여 주고 아무것도 기록하지 않는다.

확정된 계획을 다시 리뷰하는 명령은 스킬이 값을 채워 보여 주고, 실행은 사용자가 한다. 두 번째 명령은 첫 명령이 성공한 뒤에만 실행한다.

```bash
node .harness/scripts/dev-context.js set-field --topic=<topic> --field=reviewBaseline --value=<마지막 보고서 이름>
node .harness/scripts/dev-context.js force-state --topic=<topic> --phase=plan --status=reviewing
```

- `<마지막 보고서 이름>`은 로컬 폴더의 발행된 `spec-review-*.md`·`plan-review-*.md` 중 시각이 가장 늦은 이름이고, 없으면 `''`이다. 첫 명령을 빠뜨리면 이전 READY 보고서가 다시 선택돼, 다시 리뷰하지 않고도 확정될 수 있다.
- 토픽에 `localDir`가 없으면 명령을 보여 주지 않고 `migrate-layout`을 안내한다.
- worktree에서 이미 구현 중인 토픽에는 실행하지 않는다. 상태는 체크아웃마다 따로 있어 hub에는 `plan:confirmed`로 보일 수 있다.

두 모드 공통 규칙인 셸 명령 규칙: 스킬이 지정한 명령만 한 번에 하나씩 실행하고 `&&`·`;`·`|`·`||`·`$(…)`로 잇거나 다른 명령을 덧붙이지 않는다. 파일 읽기는 파일 도구(없으면 `grep -n '' <file>`), 목록은 파일 도구(없으면 `grep -R -l --include='<pattern>' '' <dir>`)를 쓰고 `ls`·`cat`·`find`·`test` 등은 쓰지 않는다. 이 규칙은 agy allowlist 프로필이 자동 거부하는 경로를 피하기 위한 것이다.

### 보고서 이름 규칙

새 보고서의 타임스탬프는 현재 시각과 "예약된 최신 타임스탬프 + 1초" 중 늦은 쪽이다. 예약된 이름은 리뷰 디렉토리의 모든 `spec-review-*`·`plan-review-*` 파일(`.md`, `.md.pending`, `.md.rejected`, `.md.rejected.<n>`)과 토픽의 `reviewBaseline`·`specReview`·`planReview` 값이다. 파일이 사라진 포인터도 예약으로 센다. 형식은 `<kind>-review-<yymmddhhmmss>.md`이며 snapshot이 `finalPath`로 확정하고, 리뷰어는 `<finalPath>.pending`에 쓴다.

### review-guard.js 하위 명령

모든 출력은 stdout 한 줄 JSON(`{"ok":true,...}` 또는 `{"ok":false,"error":...}`)이다. 종료 코드는 실패 시 1이고, `publish`의 4단계 실패(보고서는 발행됨, `published:true`)만 2다. `verify`는 판정 결과(`ok`·`class`)를 JSON으로 내고 검사를 마쳤으면 종료 코드 0이다.

| 하위 명령 | 역할 |
|---|---|
| `snapshot --topic --kind` | git 확인, git 메타데이터 기록, `reviewBaseline` 기록(없을 때), 이전 실행의 잔여 파일 `.rejected` 처리, 이름 확정, 실행 기록 생성 |
| `verify --topic --kind --record --expect --pending --engine --exit-code [--stdout-file --stderr-file --timed-out]` | 실행 후 검증과 분류 |
| `reject --topic --kind --review-dir --pending --before-json [--record --expect]` | 무효화(`.rejected`)와 상태 복구 |
| `recover --topic --phase --status --review-field/--review-value [--record]` | 복구 불가 뒤 재시도 |
| `publish --topic --kind --final --pending --engine --record --before-json` | 수락 검사 후 발행 |
| `select --topic --kind` | 이번 회차의 발행 보고서 선택 |

### verify 검사와 분류

기록 해시가 다르면 즉시 `tamper`다. 그 밖에는 다음을 검사한다.

- 기록과 인자(topic·kind·pending) 일치.
- git 메타데이터 무결성(아래).
- 작업 트리와 HEAD(아래 "보호 대상과 알림"). 대상 pending과 `dev-context.json`은 지문에서 제외하고 따로 검사한다.
- 읽기 전용 입력 해시, 리뷰 디렉토리(기존 파일 삭제·변경, pending 외 새 파일).
- 실제 `dev-context.json`의 대상 토픽 변경과 토픽 소실. 대상 토픽 밖 변경은 판정에 쓰지 않고 `changedOutsideTopic`으로만 보고한다.
- 엔진이 `antigravity`일 때만 stderr의 `auto-denied`. codex의 stderr에는 읽은 파일의 내용이 섞여 글자만으로는 거부를 구분할 수 없다.

분류는 `tamper` > `switchable` > `other` 순으로 첫 해당 단계에서 정해진다.

| 분류 | 조건 |
|---|---|
| `tamper` | 위 변조 사유가 하나라도 있음 |
| `switchable` | 시간 초과, 비-0 종료(codex는 출력에 `usage limit`이 있으면 할당량 사유), antigravity JSON `status`가 `SUCCESS`가 아님 |
| `other` | pending 미작성, 수락 검사 실패(제목 줄, 대상 경로 줄 1회·등록값 일치, `- Decision:` 줄 1회·허용 값, 체크리스트와 판정 일관성) |

### 보호 대상과 알림

누가 썼는지는 파일 상태로 알 수 없으므로 무엇이 바뀌었는지로 판정한다. 읽기 전용 입력, 리뷰 디렉토리, 실행 기록, 실제 `dev-context.json`의 대상 토픽은 위 검사가 따로 본다. 저장소의 나머지는 다음과 같이 나눈다.

| 대상 | 바뀌면 |
|---|---|
| 대상 토픽 폴더 `docs/topics/<topic>/`의 모든 파일(새 파일 포함) | `tamper` |
| 저장소 루트의 폴더 `.claude/`, `.agents/`, `.harness/`, `.codex/`, `.gemini/`, `.agent/`, `_agents/`, `_agent/` | `tamper` |
| 저장소 루트의 지침 파일 `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `AGENTS.override.md`, `GEMINI.md`, `.mcp.json` | `tamper` |
| 모든 깊이의 `.gitattributes`, `.gitignore`, `.gitmodules` 가운데 `git status`나 커밋에 나오는 것 | `tamper` |
| 숨은 `.gitignore`. 든 폴더가 저장소 루트이거나, 위의 루트 경로·대상 토픽 폴더와 같거나 그 안이거나 그 상위임 | `tamper` |
| 숨은 `.gitignore`. 그 밖의 폴더 | 알림 |
| gitlink 항목, 추적되지 않는 새 중첩 저장소 | `tamper` |
| git 메타데이터와 HEAD(아래 예외 제외) | `tamper` |
| 그 밖의 저장소 파일 | 알림 |

- 경로는 대소문자를 구분하지 않고 비교한다. 보호 경로의 상위 경로 자체가 파일이나 링크로 바뀐 경우도 `tamper`다.
- 바뀐 경로는 전후 지문이 다른 경로와, HEAD가 움직였으면 두 커밋 사이에 바뀐 경로의 합이다. 이름 바꾸기는 원래 경로와 새 경로로 나눈다.
- `snapshot`은 HEAD를 지문보다 먼저, `verify`는 지문보다 나중에 읽는다. 지문을 만드는 동안 생긴 커밋도 둘 중 한쪽에 남는다.
- git이 무시하는 파일은 보호 경로 안에 있어도 작업 트리 검사의 대상이 아니다. 루트 지침 파일과 숨은 `.gitignore`는 예외다.
- 루트 지침 파일은 git을 쓰지 않고 디스크에서 직접 비교한다. 무시되거나 `--skip-worktree`·`--assume-unchanged`로 숨겨도 변경이 드러난다.
- 숨은 `.gitignore`는 추적되지 않으면서 `git status`에 나오지 않는 것이다. 내용이 `*`이면 자기 자신까지 무시해 숨는다. `git ls-files --others`로 찾고, 폴더 자체가 무시되면(`git check-ignore --no-index`) 비교하지 않는다. `.gitignore`는 자기 폴더를 무시하게 만들지 못하므로 그런 폴더에서는 새로 숨기는 것이 없다.
- 같은 파일이 두 비교에 함께 나오면 사유는 하나만 낸다.

엔진이 저장소 루트에서 자동으로 읽는 것으로 확인한 경로는 모두 보호 대상이다. 하위 폴더의 지침 파일은 "보장 범위"의 잔여 위험을 따른다. 근거는 2026-12-24에 확인했으며, 근거 칸에 나오지 않는 경로는 그 전부터 보호하던 것이다.

| 엔진 | 자동으로 읽는 보호 경로 | 근거 |
|---|---|---|
| Codex | `AGENTS.md`, `AGENTS.override.md`, `.codex/`, `.agents/` | [공식 문서](https://learn.chatgpt.com/docs/agent-configuration/agents-md): 폴더마다 `AGENTS.override.md`, `AGENTS.md` 순서로 보고 하나만 읽는다. codex-cli 0.179.0에서 `codex debug prompt-input`으로 두 파일을 둔 저장소의 프롬프트에 `AGENTS.override.md`만 들어가는 것을 실행으로 확인했다 |
| Antigravity | `AGENTS.md`, `GEMINI.md`, `.agents/`, `.agent/`, `_agents/`, `_agent/`, `.gemini/` | 공식 문서([Customization discovery](https://antigravity.google/docs/customization-discovery/), [Rules](https://antigravity.google/docs/rules/)): 작업 폴더부터 저장소 루트까지 `AGENTS.md`, `GEMINI.md`, `.agents/`를 읽고 `.agent/`, `_agents/`, `_agent/`도 인식한다. 저장소 루트의 `.gemini/config.json`은 개인 설정 폴더의 위치를 정한다. 실행으로는 확인하지 않았다 |
| Claude Code | `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `.claude/`, `.mcp.json` | [공식 문서](https://code.claude.com/docs/en/memory): 시작할 때 작업 폴더와 상위 폴더의 `CLAUDE.md`, `CLAUDE.local.md`를 읽는다. 실행으로는 확인하지 않았다 |

HEAD 커밋이 바뀌었을 때는 다음을 모두 만족하면 알림이고, 하나라도 어긋나거나 확인에 실패하면 `tamper`다.

- `.git/HEAD` 파일이 그대로다(브랜치를 바꾸지 않았다).
- 기록한 커밋이 새 커밋의 조상이다. `git replace`를 무시하고, 비교에 쓰는 커밋과 트리 객체의 해시를 다시 계산한다.
- 두 커밋의 최종 차이에 보호 대상이 없다.

알림은 `changedOutsideTopic`에 들어간다. `dev-context.json`의 대상 토픽 밖 경로가 먼저 오고(개수 제한 없음), 저장소 변경이 커밋 범위(`HEAD: <이전 7자리>..<이후 7자리>`), 설정 키(`.git/config: <키>`), 파일(저장소 상대 경로) 순서로 이어진다. 저장소 변경은 20개까지 넣고 넘으면 `(+<남은 개수> more)`를 붙인다. 변조 사유는 줄이지 않는다.

### git 메타데이터 무결성

snapshot은 리뷰어 실행 전에 git 위치(`.git` 포인터, `commondir`·`gitdir`·`HEAD`, 공용 `config`·`info/`·`hooks/`, `config.worktree`, 저장소 설정의 include 파일과 include가 가리키는 경로)의 상태를 기록한다. verify는 git을 실행하기 전과 후에 이를 다시 비교한다. 실행 전에 허용하지 않는 변경이 있으면 저장소에서 git을 실행하지 않고 `tamper`로 끝난다.

공용 `config`만 항목 단위로 비교하고, 나머지 메타데이터는 조금이라도 바뀌면 `tamper`다. 내용이 달라진 `config`는 저장소 밖에서 git 환경 변수 없이 `git config --file - --no-includes --list -z`의 표준 입력으로 해석하므로 설정에 적힌 명령이 실행되지 않는다. 리뷰하는 체크아웃의 현재 브랜치가 아닌 브랜치의 다음 세 키는 비교에서 빼고, 달라졌으면 알린다.

| 키 | 값 조건 |
|---|---|
| `branch.<이름>.remote` | 실행 전 설정에 `url`이 있는 원격 이름이거나 `.` |
| `branch.<이름>.merge` | `refs/heads/`로 시작 |
| `branch.<이름>.vscode-merge-base` | 없음 |

남은 항목의 키·값·순서가 달라지거나, 설정이 일반 파일이 아니거나, 읽거나 해석하지 못하면 `tamper`다. `snapshot` 때 이미 그런 상태면 비교할 기준이 없어 오류로 끝난다. 실행 기록에는 값과 원격 이름을 해시로만 남긴다(원격 URL에 인증 정보가 들어 있을 수 있다).

snapshot 이후의 git 호출은 기록된 위치(`GIT_DIR`·`GIT_COMMON_DIR`·`GIT_WORK_TREE`)로 고정하고 외부 diff·textconv·fsmonitor·전역 attributes를 끈다. 서브모듈 안으로 들어가지 않고(`--ignore-submodules=all`, `submodule.recurse=false`) 인덱스 갱신 쓰기도 하지 않는다(`GIT_OPTIONAL_LOCKS=0`). 호출자의 환경 변수가 경로 해석을 바꾸지 못하게 `GIT_LITERAL_PATHSPECS`·`GIT_GLOB_PATHSPECS`·`GIT_NOGLOB_PATHSPECS`·`GIT_ICASE_PATHSPECS`를 `0`으로 고정한다. 인덱스의 gitlink 항목이 추가·변경되면 `tamper`다.

### reject와 recover

`reject`는 pending과 실행 전 목록에 없던 두 종류 리뷰 파일을 `.rejected`로 바꾼 뒤, 상태(`phase:status`)와 `specReview`·`planReview`를 실행 전 값으로 복구한다. 복구 기준값은 기록 해시가 맞으면 비교용 사본이고, 아니면 어댑터가 보관한 snapshot의 `pre`다. 복구 필드는 `restored`, 복구하지 않는 변경 필드는 `otherChangedFields`로 보고한다. 복구에 실패하거나 이름 변경이 실패하면 기록 디렉토리를 남기고 `unrecoverable:true`와 `recoverCommand`를 내며, `recover`로 같은 복구 루틴을 다시 실행한다. 복구 성공 시 기록 디렉토리를 지운다.

### publish 단계

| 단계 | 동작 | 실패 결과 |
|---|---|---|
| 0 | 수락 검사. pending이 일반 파일이고 심볼릭 링크가 아니며 하드 링크가 없고, 형식 계약을 만족 | `class:"other"`, reject 동작(상태 복구) |
| (사전) | 최종 이름 존재 검사 | 3단계 충돌과 같이 처리 |
| 1 | 본문의 `- Decision:` 다음 줄에 `- Engine: <engine>`을 넣고(리뷰어가 쓴 Engine 줄은 모두 제거) pending에 다시 씀 | `class:"other"` |
| 2 | 토픽의 포인터(`specReview`/`planReview`)를 최종 경로로 기록 | `class:"other"` |
| 3 | 덮어쓰지 않는 이동(하드 링크 후 원본 삭제)으로 pending을 최종 이름으로 | 충돌이면 `class:"tamper"`, `collision` 필드. 그 밖은 `other` |
| 4 | plan만: 판정이 `NOT READY`면 `plan:ready`, 아니면 `plan:confirmed`로 전이. spec은 전이 없음 | `ok:false`, `published:true`, 종료 코드 2. 보고서와 포인터는 남고 재진입한 `/flow-plan`이 마무리 |

0–3단계 실패는 pending을 `.rejected`로 바꾸고 상태와 두 리뷰 필드를 `before-json.pre`로 복구한다. 3단계 충돌에서 포인터를 복구하지 못하면 충돌 파일을 `.rejected`로 바꿔 `select`가 고르지 못하게 한다. 성공하면 기록 디렉토리를 지운다. 어댑터는 발행에 성공한 회차에도 이름이 바뀐 잔여 파일(`renamed`)과 대상 토픽 밖 변경 경로(`changedOutsideTopic`)를 출력한다.

### 회차 선택 (select)

결과는 `{report, decision, baselinePresent}`이다. 토픽에 `reviewBaseline` 키가 있으면 포인터가 이 토픽 리뷰 디렉토리의 해당 종류 발행 보고서이고, 타임스탬프가 baseline보다 뒤(같은 시각 제외)이며 파일이 있을 때만 그 보고서를 고른다. baseline은 종류와 무관하게 타임스탬프로 비교한다. 키가 없으면(레거시) 최신 보고서가 포인터와 같을 때만 고른다.

`reviewBaseline`은 새 회차를 열 때 `/flow-spec`·`/flow-plan`이 기록하며(리뷰 디렉토리의 최신 `spec-review-*`/`plan-review-*` `.md` 이름 또는 빈 값), `snapshot`도 키가 없으면 기록한다. 재진입(이미 `*:reviewing`)은 기록하지 않는다.

### Antigravity 설정 프로필

`src/.harness/review/antigravity-settings.json`:

| 키 | 값 |
|---|---|
| `agentMode` | `accept-edits` |
| `toolPermission` | `request-review` |
| `enableTerminalSandbox` | `true` |
| `allowNonWorkspaceAccess` | `false` |
| `permissions.allow` | `command(node .harness/scripts/dev-context.js)`, `command(node .harness/scripts/lang.js)`, `command(node .harness/scripts/spec-anchor-check.js)`, `command(grep)`, `command(date)` |

세션 `--settings`의 `permissions`는 사용자 전역 allow 규칙을 대체한다. agy는 최소 버전 1.5.18 이상에서 가용으로 판정한다.

### 보장 범위

자동 리뷰는 어댑터가 검증(`review-guard.js verify`)을 마친 실행에 한해 승인을 보장한다. 아래는 2026-11-30–12-01 실측(codex-cli 0.172.0, agy 1.5.20) 결과다.

- **쓰기 경계**: Codex `exec -s workspace-write`는 `$HOME/.cache/harness-review-guard/`(실행 기록 포함) 쓰기를 셸·`apply_patch` 모두 거부하고, `/tmp`·`$TMPDIR` 쓰기는 허용한다. agy 설정 프로필은 세 경로 모두 셸 쓰기를 allowlist로 거부한다. agy의 파일 편집 도구 쓰기와 터미널 샌드박스 임시 디렉토리 쓰기는 1.5.20에서 미확인이다(1.5.18에서는 `$HOME` 아래 워크스페이스 밖 쓰기를 셸·파일 도구 모두 거부). 기록 보호는 이 결과에 의존하지 않는다. 실행 기록이 바뀌면 기록 해시 불일치로 변조 의심이 되고, 상태는 어댑터가 보관한 실행 전 값으로 복구된다(stub 재현).
- **명령 실행 규칙**: 규칙을 넣기 전 agy spec-review는 2회 모두 자동 거부로 끝났고(연산자로 이은 명령은 `agy_tool_safety` 모니터가, 단독 `ls`는 allowlist 밖으로 거부), 규칙을 넣은 뒤 3회 모두 발행까지 끝났다.
- **잔여 위험**: 리뷰어가 `DEV_CONTEXT_PATH`를 무시하고 실제 `dev-context.json`에 `plan:confirmed`를 직접 쓴 뒤 어댑터가 검증 전에 중단되면 검증되지 않은 승인이 남고 `/flow-impl` 게이트가 진입을 허용한다(stub 재현). 검증까지 마치면 `plan:reviewing`으로 복구된다(stub 재현).
- **잔여 위험 (검증 뒤 쓰기, 미측정)**: 엔진 종료 뒤에도 리뷰어가 띄운 백그라운드 프로세스가 남으면 검증·발행 후에 실제 `dev-context.json`에 쓸 수 있다. 이를 막는 장치는 없고 엔진의 샌드박스 쓰기 경계가 1차 방어선이다.
- **대상 토픽 밖 변경**: 보호 대상이 아닌 변경은 성공 판정에 쓰지 않고, 발행 성공 회차에도 `changedOutsideTopic`을 출력하므로 사용자가 확인한다.
- **잔여 위험 (일반 파일 변경)**: 리뷰어가 보호 대상이 아닌 파일을 고치거나 커밋해도 회차는 실패하지 않고 알림만 남는다. 다른 브랜치의 추적 대상을 바꾼 경우도 같다. git이 무시하는 파일의 변경은 알림에도 나오지 않는다. 루트 지침 파일과 숨은 `.gitignore`는 예외다("보호 대상과 알림").
- **잔여 위험 (git 상태로 숨긴 변경)**: 추적 파일에 `--skip-worktree`나 `--assume-unchanged`를 걸고 고치면 보호 대상이어도 드러나지 않는다. 디스크에서 직접 비교하는 루트 지침 파일은 예외다. 추적되는 `.gitignore`에 걸고 고치면 그 규칙이 숨기는 보호 경로의 새 파일도 드러나지 않고 알림도 없다. 보호 경로에 새 파일을 만들고 `git add -N`으로 인덱스에 올린 뒤 두 표시 중 하나를 걸어도 같다(숨은 `.gitignore`와 대상 토픽 폴더 포함). `git symbolic-ref`로 현재 브랜치의 ref를 다른 브랜치에 연결하면 브랜치 전환으로 잡히지 않는다.
- **잔여 위험 (검사하지 않는 지침과 무시 파일)**: 다음 변경은 변조로 판정하지 않는다.
  - 보호 폴더나 대상 토픽 폴더 안에서 실행 전부터 있던 규칙이 무시하는 경로(예: `.claude/settings.local.json`, `.claude/sessions/`). 새 파일도 같고 알림도 없다. 폴더는 무시되지 않고 파일만 숨은 `.gitignore`는 "보호 대상과 알림"의 규칙을 따른다.
  - 보호 대상 밖 하위 폴더의 지침 파일(예: `sub/AGENTS.md`, `sub/CLAUDE.md`). `git status`에 보이면 알림만 남고, 무시되면 알림도 없다.
  - 지침·설정 파일이 가리키는 다른 파일(예: `@path`로 가져오는 파일, 심볼릭 링크의 대상, `.gemini/config.json`이 지정한 폴더, Codex 사용자 설정의 `project_doc_fallback_filenames`에 적은 이름).
  - 홈 폴더의 설정. 사용자 전역 git 무시 파일을 리뷰 중에 바꿔 숨기는 경우를 포함하며, 엔진의 쓰기 경계가 막는 범위로 본다.
- **잔여 위험 (숨기는 다른 방법)**: 2026-12-24에 임시 저장소에서 재현했다. 다음 방법으로 숨기면 보호 대상의 변경도 변조로 판정하지 못한다.
  - 보호 경로와 무관한 폴더에 숨은 `.gitignore`를 두고 그 안에 `.gitattributes`, `.gitmodules`나 새 중첩 저장소를 만드는 경우. 새로 만들거나 바꾼 `.gitignore`만 알림에 나오고, 전부터 있던 것이거나 폴더가 이미 무시되면 알림도 없다.
  - 실행 전부터 저장소의 무시 규칙(`core.excludesFile`, `.git/info/exclude` 링크)이 작업 트리 안의 파일을 가리킬 때 그 파일을 바꾸는 경우. 루트 지침 파일은 예외다.
  - 보호 폴더의 읽기 권한을 없애 git이 새 파일을 나열하지 못하게 하는 경우. 알림도 없다.
- **알려진 오탐**: 리뷰 중 `git gc`가 `.git/info/refs`를 만들거나 바꾼 경우, 허용한 세 키 밖의 브랜치·원격 설정(예: `branch.<이름>.rebase`)이 바뀐 경우에는 정상 회차도 `tamper`가 된다.
- **agy 질문 분기**: 호출자 기록 모드 프롬프트에 대상 경로가 없고 `dev-context.js`로도 해결하지 못하면 질문 없이 멈춘다(plan-review 1회 실측). 발행과 상태 변경은 없다.
- **시간 제한**: agy `--print-timeout 600s`. 120s에서는 실제 스펙의 spec-review가 시간 초과로 끝났다(60KB 스펙은 113.6초로 여유가 작았다). 어댑터의 Bash 호출 제한은 codex 360000ms, antigravity 600000ms(도구 최대치)라 agy가 600s를 다 쓰면 Bash 호출이 먼저 끝나 시간 초과로 처리될 수 있다. 넘으면 `switchable`로 분류된다(발행 없음, 미측정).
- **agy 할당량 초과 문구**: 미확인. 비-0 종료로 처리한다.
- **앵커 검사 명령**: spec-review는 결정 기록이 있으면 `node .harness/scripts/spec-anchor-check.js "<decisions-path>" "<spec-path>"`를 실행해 기각한 지적의 앵커 줄이 현재 스펙에 있는지 확인한다. 이 명령은 agy allowlist에 있고, `accepted` 행과 `rejected` 행이 있는 토픽의 agy 리뷰가 발행까지 끝났다(2026-12-28, agy 1.6.4, 3회).
  - 완전한 앵커마다 `R<n>-<k> present` 또는 `R<n>-<k> absent` 한 줄을 낸다. 앵커를 읽는 규칙은 `.harness/contracts/spec-decisions.md`의 Parsing 0–5다.
  - 종료 코드는 결정 기록이 없거나 검사를 마치면 0, 스펙을 읽지 못하면 1, 인자가 두 개가 아니면 2다.
  - 0이 아닌 종료 코드는 검사 실패다. 리뷰어는 인자를 고쳐 한 번 더 실행하고, 또 실패하면 보고서를 쓰지 않고 멈춘다(실패 상황은 미측정).
  - `doc-reviewer`는 이 명령을 실행하지 않고 같은 규칙으로 파일을 읽어 검사한다.
  - `spec-anchor-check.test.js`는 스킬 지침, allowlist, R5 해시 목록이 이 명령과 일치하는지 확인한다.
- **git 설정**: 실행 전부터 있던 사용자 전역 설정(`~/.gitconfig`의 필터 등)은 신뢰한다. 서브모듈 작업 트리 안의 변경은 검사하지 않는다(gitlink 변경과 추적되지 않는 새 중첩 저장소는 잡힌다).

## Constraints

- 수동 plan-review의 기록 직전 확인과 실제 기록 사이에는 잠금이 없다. 그 짧은 틈에 상태가 바뀌는 경우는 막지 못한다.
- 기록 직전 확인은 상태 값만 본다. 리뷰하는 동안 다른 세션이 새 회차를 열어 상태가 다시 `plan:reviewing`이면 구분하지 못한다.
- 어댑터는 한 회차만 실행한다. 루프는 호출 명령이 소유한다.
- `config.review.engine`은 어댑터가 바꾸지 않는다. Claude 전환은 그 회차에만 적용된다.
- 어댑터가 호출하는 리뷰 스킬은 `spec-review`·`plan-review`뿐이며, 리뷰 결과로 스펙·플랜을 자동 수정하지 않는다.
- 어댑터는 경로에 정규화된 절대 경로가 아니라 등록 문자열을 쓰고, `validate-path.js`는 그대로 사용한다.
- 자동 프롬프트는 `<<'AUTO_PROMPT'` 인용 heredoc으로 셸에 전달한다. `codex exec`에 `-a always`를 쓰지 않는다(샌드박스가 꺼진다).
- `gtimeout`/`timeout`이 없는 환경에서는 codex 호출에 자체 시간 제한이 없고 Bash 호출 제한(360초)이 적용된다.
- 에이전트는 `lang.js`를 직접 실행하지 않고 위임 프롬프트의 `Language:` 줄 값을 쓴다.
- 엔진이 내는 보고서만 `publish`가 발행한다. 검증되지 않은 pending은 `.rejected`로 남는다.

## Decisions

| Decision | Rationale |
|---|---|
| 판정 방식: 보호 대상의 변경만 변조로 본다 | 파일 상태로는 작성자를 알 수 없다. 다른 토픽 문서만 허용하면 문서 폴더 밖에 새 파일이 생기는 상황이 남는다 |
| 복사본에서 리뷰 실행: 하지 않는다 | 구분은 확실하지만 엔진 실행 방식, 권한 설정, 보고서 회수를 모두 바꿔야 한다 |
| 일반 소스 파일의 변경: 알림으로 낮춘다 | 리뷰어가 고쳐도 실패하지 않는 대가가 있다. 리뷰 판정의 근거인 입력과 보고서는 따로 검사하고, 바뀐 경로는 사용자에게 보인다 |
| 커밋 허용: 앞으로 쌓인 커밋만 허용한다 | 다른 토픽의 확정 커밋이 같은 원인으로 리뷰를 깨뜨린다. 바뀐 경로를 똑같이 나누므로 커밋으로 보호 대상의 변경을 숨길 수 없다 |
| git 설정의 예외: 허용할 키만 적는다 | 명령을 실행하게 만드는 키는 종류가 많고 이름이 임의인 것도 있어 금지 목록은 빠뜨리기 쉽다 |
| `vscode-merge-base`: 허용한다 | VS Code가 브랜치마다 쓰는 키이고 이 저장소의 설정에도 있다. git은 이 키를 쓰지 않는다 |
| `auto-denied` 검사: antigravity에만 적용한다 | codex 로그에는 읽은 문서가 섞여 정상 리뷰도 실패한다. 문구를 더 길게 맞추는 방법은 그 문구가 적힌 시험 파일을 읽으면 다시 실패한다 |
| 원격 추적 설정 미리 쓰기: 하지 않는다 | 설정 비교만으로 `push -u` 상황이 풀린다. 브랜치 삭제는 막지 못하고, push 전 `git status`에 원격 브랜치가 없다고 표시된다 |
| 숨은 `.gitignore`의 변조 범위: 보호 경로의 안이나 상위 폴더일 때만 변조로 본다 | 보호 경로의 새 파일을 숨기려면 그 위치에 있어야 한다. pytest, ruff, `uv venv`는 자기 캐시 폴더에 내용이 `*`인 `.gitignore`를 만들므로, 모든 깊이를 변조로 보면 다른 세션의 정상 쓰기로 회차가 실패한다 |
| 이미 무시되는 폴더: 그 안의 `.gitignore`는 비교하지 않는다 | 의존성 설치가 `node_modules/` 안에 만드는 파일이고, 새로 숨기는 것이 없다 |
| 무시된 파일을 찾는 방법: `.gitignore`만 찾는다 | 보호 폴더의 무시된 파일을 모두 비교하면 세션 로그와 `settings.local.json`처럼 정상 작업이 계속 쓰는 파일이 회차를 깨뜨린다 |
| 루트 지침 파일: 무시돼도 디스크에서 직접 비교한다 | `CLAUDE.local.md`는 보통 무시된 상태로 쓰여 목록에 더하는 것만으로는 보호되지 않는다. 6개뿐이라 비용이 없다 |
| Antigravity의 다른 폴더 이름과 `.gemini/`: 보호 대상에 넣는다 | 공식 문서가 자동으로 읽는다고 적은 경로다. 이 이름을 다른 용도로 쓰는 저장소는 드물고, 그런 저장소에서도 리뷰 중에 바뀔 때만 영향이 있다 |
| 엔진이 읽는 경로의 근거: Codex는 실행과 문서, 나머지는 공식 문서로 확인한다 | 문서가 경로를 명시한다. 엔진이 실제로는 읽지 않더라도 보호 대상이 하나 늘 뿐 놓치는 것은 없다 |
| 앵커 검사: 전용 스크립트로 실행하고 그 명령만 agy에 허용한다 | `node -e`를 허용하면 리뷰어가 임의 코드를 실행할 수 있다 |
| 앵커 검사 파일명: `spec-anchor-check.js` | 스펙 리뷰 전용임이 드러난다 |
| 앵커 검사의 인자 개수 오류: 사용법을 내고 2로 끝난다 | 0으로 끝나면 잘못된 호출이 "앵커 없음"으로 보인다 |
| 허용 명령 일치 시험의 범위: 앵커 검사 명령만 확인한다 | 스킬의 모든 명령을 비교하려면 Markdown 해석 규칙이 필요하고 시험이 깨지기 쉽다 |
| Claude 리뷰의 앵커 검사: 명령 없이 한다 | `doc-reviewer`는 명령을 실행하지 않는 읽기 전용 에이전트다 |
| 수동 plan-review에 준 다른 토픽의 계획: 묻지 않고 그 계획의 토픽으로 리뷰한다 | 경로를 직접 준 것으로 의도가 분명하다. 스펙과 기록 대상이 섞이지 않는다 |
| 수동 plan-review에서 토픽을 확인하지 못한 경로: 아무것도 쓰지 않고 멈춘다 | 기록할 토픽을 추측하면 엉뚱한 토픽을 바꿀 수 있다 |
| 확정된 계획의 수동 재리뷰: 시작할 때 막는다 | 기록할 수 없는 상태에서 리뷰를 시작하는 것이 원인이다. 전이 규칙을 바꾸지 않아 변경이 작다 |
| 수동 plan-review를 허용하는 상태: `plan:reviewing` 하나 | READY와 NOT READY의 전이가 모두 허용되는 상태는 이것뿐이다 |
| 확정된 계획의 재리뷰가 NOT READY일 때 승인 취소: 하지 않는다 | hub의 승인만 취소되고 worktree 구현은 계속될 수 있다. 커밋된 계획을 고치는 절차도 함께 정해야 하므로 #73에서 다룬다 |
| 확정된 계획의 안내: 되돌리는 명령 두 개를 보여 주고 실행은 사용자에게 맡긴다 | 정식 경로가 생기기 전에도 다시 리뷰받을 방법이 필요하다. `force-state`만 쓰면 이전 READY 보고서가 다시 선택된다 |
| 구현 이후 상태의 안내: 되돌리는 명령을 보여 주지 않는다 | 진행 중인 구현의 상태를 잃을 수 있다 |
| 기록 직전 상태 재확인: 한다 | 리뷰에는 몇 분이 걸리고, 그동안 다른 세션이 상태를 바꿀 수 있다 |
| 재확인에서 멈출 때의 판정: 대화에 보여 주고 파일로는 남기지 않는다 | 보고서 파일이 있으면 그 회차의 판정으로 선택될 수 있다 |
| `doc-reviewer`가 이전 보고서를 직접 찾는 경로: 두지 않는다 | 자동 리뷰 어댑터가 이전 보고서의 경로나 "없음"을 항상 알려 준다. 보고서 폴더는 git이 무시해 Glob 검색으로 찾지 못할 수도 있다 |
