# 리뷰 루프의 수렴, 재개, 엔진 선택

*정리: 2026-12-22 | 원자료는 주제별 웹 조사 보고서이며, 각 절의 수치와 도구 동작은 조사일 기준이다.*

스펙·계획 리뷰 루프를 고칠 때 쓰는 외부 근거와 실측이다. 이 저장소의 리뷰 147건을 분석한 결과는 [리뷰 이력 분석](review-loop-history-20261201.md)에 있다.

## A. 리뷰 루프의 수렴

*조사: 2026-11-28*

**현재 상태**: 차단 기준(B1–B5), 결정 기록, 조기 경보로 일부 반영했다. 처방별 효과는 아직 재지 않았고 #72에서 실험한다.

### 반복 리뷰는 저절로 수렴하지 않는다

- ReviewConverge(프리프린트, 2026-07): 고정된 산출물을 6회 반복 리뷰한 840개 궤적에서, 기억 없는 리뷰어는 54%만 올바른 고정점에 도달했고 대화 기억을 준 리뷰어는 73%였다. churn·진동·안정화 시간이 크게 줄었지만 회차별 F1은 반복해도 오르지 않았다 — "수렴 효과이지 정확도 효과가 아니다" ([ReviewConverge](https://doi.org/10.5281/zenodo.21420576)). 단일 출처이며 인용 0건이므로 미검증으로 표시한다.
- Writer→Critic 루프는 보통 `max_iterations` 정수 하나로 끝나는데, 이는 내용 변화와 무관한 "구문적 kill-switch"라 쉬운 입력에는 낭비, 어려운 입력에는 절단이 된다. 연속 초안의 의미 변화가 임계값 아래로 k회 머물고 품질이 더 오르지 않으면 멈추는 의미 기반 조기 중단을 제안한다 ([Semantic Early-Stopping](https://arxiv.org/html/2606.27009v1)).
- 실무 블루프린트도 "루프가 수렴하지 않고 진동한다 — 최대 반복 상한을 강제하라", "모호한 루브릭은 일관되지 않은 점수를 낸다 — 구체적 통과 기준을 쓰라"를 대표 실패 모드로 든다 ([AgentBlueprints](https://agentblueprints.dev/blueprints/evaluator-optimizer/)).
- 같은 종류의 결함이 리뷰를 계속 통과하면, 리뷰 회차를 늘릴 게 아니라 상류(작성 지침·체크리스트·결정적 게이트)를 고쳐야 한다 ([duck-critic loop protocol](https://github.com/aktsmm/agent-skills/blob/HEAD/duck-critic/references/loop-protocol.md)).

### 지적 심각도 구분

- Google eng-practices는 지적에 `Nit`·`Optional`·`FYI` 같은 심각도를 붙이라고 권한다. 라벨이 없으면 작성자가 모든 지적을 필수로 해석한다 ([Google eng-practices](https://google.github.io/eng-practices/review/reviewer/comments.html)).
- Conventional Comments는 `<label> [decorations]: <subject>` 형식과 `blocking`·`non-blocking` 장식을 정의한다. 기계가 파싱할 수 있고, `nitpick`·`thought`·`note`는 본래 non-blocking이다 ([Conventional Comments](https://conventionalcomments.org/)). 여러 실무 가이드가 "모든 지적은 blocking 또는 non-blocking 중 하나"라는 같은 이분법을 쓴다 ([Graphite](https://graphite.com/guides/blocking-comments-vs-nitpicks), [Propel](https://www.propelcode.ai/blog/blocking-vs-non-blocking-code-review-comments)).
- LLM 리뷰 루프에 적용한 사례: 리뷰어가 지적마다 `block`·`should-fix`·`nice-to-have`를 붙이고, 별도 판정자가 `cosmetic`·`minor`·`impactful`·`blocking` 4단계로 다시 매겨 impactful 이상만 작성자에게 돌려보낸다. 돌려보내지 않은 지적은 기록으로 남기고, 다음 회차 리뷰어에게 "이 지적은 돌려보내지 않았고 이유는 이것"이라고 알려 재제기를 막는다 ([Obversa: Know When to Stop](https://obversa.ai/docs/patterns/judge-stops-the-loop)).

### 결정 기록과 재론 방지

- ADR은 결정 하나와 그 맥락·대안·결과를 기록한다. 재론은 "ADR의 어느 가정이 바뀌었는가"에 답할 수 있을 때만 정당하다 — 바뀐 가정이 없으면 논의도 없다 ([iampavel](https://iampavel.com/leadership/technical-decision-making/)). AWS·Google Cloud·Azure 가이드도 ADR의 효용으로 같은 논의 반복 방지를 든다 ([AWS](https://docs.aws.amazon.com/pdfs/prescriptive-guidance/latest/architectural-decision-records/architectural-decision-records.pdf), [Google Cloud](https://docs.cloud.google.com/architecture/architecture-decision-records), [Azure](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)).
- 리뷰 루프 프로토콜 사례: 2회차부터 리뷰어 입력에 "직전 지적 + 무엇을 바꿨는가"를 넣고, 각 지적을 수용·이월·기각으로 분류하며, 이월은 근거와 함께 기록한다. "PASS_WITH_NOTES"는 작성자가 남은 note를 명시적으로 수용·이월하기로 결정한 경우에만 멈출 수 있다 ([duck-critic loop protocol](https://github.com/aktsmm/agent-skills/blob/HEAD/duck-critic/references/loop-protocol.md)).

### 스펙 단계와 구현 세부의 경계

- RFC 절차는 초안 단계의 빈칸을 Open Questions로 허용하고 "정해지지 않은 답을 지어내지 않는다"를 원칙으로 둔다. 리뷰 중에는 댓글 이력이 아니라 문서 자체가 제안을 진술하도록 유지하고, 결정은 별도 섹션에 기록한다. 명세 변경은 별도 구현 PR에서 한다 ([Ambient Context Protocol RFC process](https://www.ambientcontextprotocol.com/rfcs/process/)).
- 구현으로 충분히 표현되는 것은 RFC를 건너뛰고 바로 코드 리뷰로 가라는 실무 지침도 있다 ([Attentive Engineering](https://tech.attentive.com/articles/rfc-process-for-teams)). LLVM RFC 절차도 구현 PR 리뷰에서 제안의 추가 변경이 드러날 수 있음을 전제한다 ([LLVM](https://llvm.org/docs/RFCProcess.html)).
- 단계 게이트에서는 "이 게이트를 통과할 만큼 충분한" 기준을 사전에 구체적·측정 가능하게 합의하라고 권한다 ([monday.com gate review](https://monday.com/blog/project-management/gate-review/)).

### 반복 횟수와 체감 수익

- Self-Refine은 피드백·개선을 정지 조건까지 반복하며, 개선 폭이 첫 회에 가장 크고 이후 체감한다(예: Code Opt +5.0 → +0.9 → +0.9) ([Self-Refine](https://arxiv.org/abs/2303.17651), [AIWG 요약](https://docs.aiwg.io/pages/references--REF-015-self-refine-iterative-refinement.html)). 실무 요약은 N=2–4를 작업 범위로, N=3에서 시작하라고 권한다 ([go4-llm-design-patterns](https://github.com/jlldavies/go4-llm-design-patterns/blob/main/patterns/R8-Self-Refine.md)). 정지 조건은 "더 개선할 것이 없다는 자기 판단" 또는 "고정 예산" 두 가지다 ([agentwiki](https://agentwiki.org/self_refine)).

### 조사 당시 결론

- 리뷰 판정에 심각도를 넣는다: blocking 지적만 NOT READY를 만든다. non-blocking은 기록하고 진행한다.
- 지적 처분(수용·이월·기각)을 결정 기록으로 남기고 다음 리뷰 입력에 넣는다. 재제기는 "어떤 가정·근거가 바뀌었는가"를 댈 때만 허용한다.
- 리뷰어에게 직전 보고서와 변경분을 준다(무상태 리뷰어는 진동이 크다 — 단, 근거는 단일 프리프린트).
- 반복 상한과 정지 신호를 둔다: 고정 상한(2–4회) 외에, 새 지적이 직전 수정분에 몰리면 멈추고 사람에게 범위 점검을 맡긴다.
- 스펙 단계는 정해지지 않은 답을 Open Questions로 허용하고, 구현으로 확정할 세부는 계획·테스트 단계로 넘긴다.

## B. 중단된 단계의 재개

*조사: 2026-12-16*

**현재 상태**: #62에서 `/flow-review`의 회차 폴더와 완료 기록(`reviewReport`)으로 반영했다. 같은 원칙이 `/flow-verify`의 기록(#64)과 리뷰 뒤 코드 변경(#128)에 남아 있다.

### 재개 지점은 완료가 기록된 경계이고, 중단된 단계는 처음부터 다시 실행된다

- LangGraph는 체크포인트를 노드 경계(super-step)에만 남긴다. 중단이나 재시도 뒤에는 해당 노드가 함수 처음부터 다시 실행되고, 중단 전의 부수 효과도 다시 일어난다. 문서는 노드를 재실행해도 안전하게 설계하라고 하며 멱등 키, upsert, 쓰기 전 읽기 확인을 권한다([LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api)).
- Functional API 문서도 재개가 멈춘 줄에서 이어지지 않고 체크포인트 경계로 돌아가 다시 실행된다고 적는다([LangGraph Functional API](https://docs.langchain.com/oss/python/langgraph/functional-api)).
- AWS Durable Execution SDK의 기본값은 "재시도마다 최소 한 번(at-least-once)"이다. 시작 체크포인트를 남기고 바로 단계를 실행하므로, 중단되면 재생 때 그 단계가 다시 실행된다. 이 방식은 멱등 작업에만 안전하다([AWS Durable Execution — Idempotency](https://docs.aws.amazon.com/durable-execution/patterns/best-practices/idempotency/)).
- 같은 SDK의 "재시도마다 최대 한 번(at-most-once)"은 시작 체크포인트가 기록된 것을 확인한 뒤에 실행한다. 중단되면 재실행하지 않고 `StepInterrupted` 오류로 사람이나 상위 로직에 넘긴다(같은 출처).
- **추론**: 하네스의 `/flow-review`가 리뷰어를 호출하기 전에 `review:in-progress`로 전이하는 것은 "시작 체크포인트"에 해당한다. 그런데 재진입 관문이 이 상태를 받지 않아서, 최소 한 번 재실행도 최대 한 번의 명시적 중단 처리도 아닌 "막힘"이 된다.

### 진행 중 상태만으로는 결과를 알 수 없다: 세 상태 모델

- Prof Rod는 체크포인트가 "작업이 의도한 것"을 기록할 뿐 "외부에서 실제로 일어난 것"은 기록하지 않는다고 정리한다. 그래서 외부 작업마다 `ready`(결정됨) → `sent_unknown`(시작됐고 결과 미확인) → `confirmed`(결과 기록됨) 세 상태를 두고, `sent_unknown`은 호출 **전에** 기록하라고 한다. `sent_unknown`에서 재개하면 다른 일을 하기 전에 결과를 먼저 조회한다([Prof Rod](https://www.profrod.ai/articles/resume-an-agent-job-without-repeating-its-side-effects)).
- LoopX는 외부 효과가 `running`이거나 결과를 모르면 같은 식별자로 결과를 대조(reconcile)하고, 같은 효과를 그냥 다시 시작하지 말라고 한다. 결과 조회가 불가능하거나 모호하면 실패로 닫는다(fail closed)([LoopX](https://loopx-project.github.io/loopx/docs/book/en/chapters/core-state-machines/)).
- LoopX는 또 `running`을 저장하는 상태가 아니라 실행 기록에서 파생되는 값으로 다룬다. 완료 증거 없이 `done`으로 표시하는 것을 금지된 전이로 명시한다(같은 출처).
- 사가 오케스트레이터 설계도 모든 단계를 "시도 전에 기록하고, 시도 후에 확인"하는 전이로 두어, 복구를 "마지막으로 기록된 상태를 읽고 다음 동작을 정하는 일"로 만든다([Chirag Hasija — Saga Orchestrator](https://chiraghasija.cc/posts/design-distributed-saga-orchestrator-system-design/)). 단일 출처이므로 미검증으로 표시한다.
- **추론**: `review:in-progress`는 지금 "리뷰가 시작됨"과 "리뷰가 끝남" 두 뜻을 함께 가진다. `/flow-docs` 관문이 이 상태만 보고 통과시키는 것은 LoopX가 금지하는 "완료 증거 없는 완료 처리"와 같은 형태다.

### 재진입 판정에 산출물 존재를 쓴다

- OpenArmature의 "출력이 있으면 우회" 패턴은 노드를 감싼 미들웨어가 실행 전에 출력(파일, DB 행 등)이 있는지 확인하고, 있으면 그 출력을 결과로 돌려주며 노드를 건너뛴다. 확인 비용이 싸고, 같은 키에 대해 작업이 멱등일 때 맞는 패턴이다. 재실행을 강제할 필드를 두라는 주의도 있다([OpenArmature](https://openarmature.ai/patterns/bypass-if-output-exists/)).
- 같은 방식이 여러 파이프라인 도구에 있다: 단계별 guard 식으로 완료된 단계를 건너뛰는 워크플로우([Swamp Manual](https://swamp-club.com/manual/how-to/make-workflows-idempotent)), 산출물이 이미 있으면 단계를 건너뛰는 `skip_if_exists` 옵션([gremlins #966](https://github.com/xbrianh/gremlins/issues/966)), 단계가 끝날 때마다 체크포인트를 쓰고 그 지점부터 재개하는 빌드 루프([Context Foundry](https://contextfoundry.dev/crash-recovery.html)).
- **추론**: #62의 제안 1("`review:in-progress`이면서 이번 리뷰의 보고서가 없으면 리뷰어 호출부터 다시 한다")과 제안 2("`/flow-docs`가 리뷰 보고서 존재를 확인한다")는 이 패턴의 직접 적용이다. 하네스에는 이미 `review-guard.js select`가 "이번 회차의 보고서"를 기준선(`reviewBaseline`)으로 골라 주는 선례가 있다.

### 에이전트 워크플로우의 세션 간 재개

- AWS AI-DLC는 진행 상태를 모두 디스크에 저장해, 여러 하네스 세션에 걸쳐 재개·재실행·건너뛰기를 할 수 있게 한다([AI-DLC Session Management](https://awslabs.github.io/aidlc-workflows/guide/11-session-management/)).
- orc는 LLM 에이전트가 다단계 워크플로우를 스스로 관리하면 단계를 건너뛰거나 진행을 꾸며 낸다고 보고, 결정적 상태 머신이 단계를 진행시키는 방식을 택한다([orc](https://github.com/jorge-barreto/orc)). 단일 출처이므로 미검증으로 표시한다.
- **추론**: 하네스도 상태 전이를 `dev-context.js`가 맡는 결정적 구조다. 그래서 재진입 판정 규칙을 스킬 본문의 지시보다 스크립트(상태 + 산출물 조회)에 두는 편이 이 흐름과 맞는다.

### 회차 수를 기록에서 센다

- 지속 실행 엔진은 진행을 메모리 변수가 아니라 영구 저장소의 완료 기록으로 판단한다. 그래서 프로세스가 재시작돼도 같은 결과가 나온다([DBOS — Durable Execution](https://www.dbos.dev/durable-execution), [Temporal — Durable Execution](https://docs.temporal.io/durable-execution)).
- **추론**: #62의 제안 4(자동 리뷰 루프의 `attempt`를 호출 단위 변수가 아니라 발행된 보고서 파일 수로 센다)는 이 원칙을 그대로 적용한 것이다. 다만 이 사안을 다룬 하네스 전용 선례는 찾지 못했다.

### 조사 당시 결론

- 진입 관문은 `phase:status` 하나가 아니라 "상태 + 이번 회차 산출물이 있는가"로 판정한다. "진행 중인데 산출물이 없음"은 막을 상태가 아니라 이어 갈 상태다.
- "진행 중" 상태를 완료의 증거로 쓰지 않는다. 다음 단계 관문(`/flow-docs`)은 앞 단계의 산출물(리뷰 보고서)을 직접 확인한다.
- 중단된 단계는 처음부터 다시 실행된다고 가정하고, 그 재실행이 안전한지(이미 쓴 파일, 이미 바꾼 상태) 단계별로 확인한다.
- 횟수·회차 같은 진행 정보는 대화 안의 변수가 아니라 디스크의 기록(보고서 파일, `dev-context`)에서 계산한다.
- 결과를 판정할 수 없으면(보고서가 손상됨, 기준선이 없음 등) 추측으로 통과시키지 않고 멈춘다(fail closed).

## C. 리뷰 엔진: Codex와 Antigravity CLI

*조사: 2026-11-29*

**현재 상태**: `adapter-review-cli`로 반영했고 스킬은 `.agents/skills`로 옮겼다. 실측은 agy 1.5.18 기준이며, 1.5.20에서 다시 잰 보장 범위는 `docs/specs/review-engine.md`가 우선한다. #124(보조 리뷰에 agy 사용)와 #127(제한 시간)에서 쓴다.

### 헤드리스 실행과 결과 판정

- `agy -p`는 프롬프트 하나를 실행하고 끝난다. 응답은 stdout, 진단·권한 안내는 stderr로 나뉜다 ([Headless mode](https://antigravity.google/docs/cli/headless/)).
- `--output-format json`은 `status`(`SUCCESS` 등)·`response`·`error`·`usage`를 담은 봉투 하나를 출력한다. `--json-schema`로 구조화 출력도 강제할 수 있다 ([Headless mode](https://antigravity.google/docs/cli/headless/)).
- 응답을 만들지 못하면 non-zero로 끝나고 이유를 stderr에 쓴다 ([Headless mode](https://antigravity.google/docs/cli/headless/)). 다만 1.5.1에서 print 타임아웃이 exit 3으로 보고되는 등 종료 코드 세부는 버전마다 달랐다는 외부 보고가 있다 ([antigravity-for-claude-code #115](https://github.com/yuting0624/antigravity-for-claude-code/issues/115)).
- `--print-timeout` 기본값은 0s(턴 완료까지 대기)다(로컬 `agy --help`, 1.5.18). 일부 치트시트는 5m으로 적어 버전에 따라 다르다 ([cheatsheets.zip](https://cheatsheets.zip/antigravity-cli)).
- 헤드리스에서 모델이 `ask_question` 도구를 부르면 빈 답으로 자동 처리되는 버그가 1.5.18에서 열려 있다 ([issue #1896](https://github.com/google-antigravity/antigravity-cli/issues/1896)). 리뷰 스킬 안의 일반 텍스트 질문은 답 없이 진행될 수 있다.

### 권한과 격리

- 권한은 `action(target)` 형식의 Deny > Ask > Allow 규칙으로 평가한다. 대상 액션은 `read_file`·`write_file`·`command`·`read_url`·`mcp` 등이다 ([Permissions](https://antigravity.google/docs/permissions/)).
- 실행 모드: `default`(파일 쓰기·명령 모두 확인), `accept-edits`(워크스페이스 파일 편집 자동 승인, 명령은 확인), `auto`(편집 자동 승인, 명령은 샌드박스 안에서 실행하고 밖 명령은 자동 판정), `plan`. 1.5.7부터 `agy -p`는 `agentMode`가 없으면 `auto`로 시작한다 ([Execution modes](https://antigravity.google/docs/cli/modes/), [Headless mode](https://antigravity.google/docs/cli/headless/)).
- 설정 키 `toolPermission`·`allowNonWorkspaceAccess`(기본 false)·`enableTerminalSandbox`·`permissions`가 있고 CLI 플래그 `--settings`는 저장하지 않는 세션 전용 설정을 받는다 ([CLI reference](https://antigravity.google/docs/cli/reference/), 로컬 `agy --help`).
- 터미널 샌드박스는 macOS에서 `sandbox-exec`(Seatbelt)로 셸 명령만 격리하고 프로젝트 폴더·임시 디렉토리는 쓰기를 허용한다 ([Terminal sandbox](https://antigravity.google/docs/sandbox/)). `--sandbox`는 터미널만 제한하고 내장 파일 도구는 별개라는 사용자 보고가 있다 ([Google AI Developers Forum](https://discuss.ai.google.dev/t/per-session-cli-flag-or-env-var-for-allownonworkspaceaccess/177813)).
- 로컬 실측(agy 1.5.18, macOS):
  - `auto` + `enableTerminalSandbox: true` + `allowNonWorkspaceAccess: false`: 홈 디렉토리 쓰기가 셸·파일 도구 모두 성공했다.
  - `accept-edits` + `toolPermission: request-review` + `permissions.allow: ["command(date)"]`: 워크스페이스 안 파일 쓰기와 허용 명령은 성공, 워크스페이스 밖 파일 쓰기와 허용 밖 명령은 soft-deny로 거부됐다. 이때 JSON `status`는 `SUCCESS`였다.
- Windows에서 특정 `command(...)` allow 규칙이 무시되는 버그 보고가 있다 ([issue #619](https://github.com/google-antigravity/antigravity-cli/issues/619)).

### 스킬·컨텍스트 탐색

- Antigravity CLI는 워크스페이스 폴더부터 저장소 루트까지 각 단계의 `AGENTS.md`·`GEMINI.md`·`.agents/`를 읽는다. 하위 폴더는 재귀 탐색하지 않는다 ([Customization discovery](https://antigravity.google/docs/customization-discovery?tab=cli)). 스킬은 `.agents/skills/<skill>/SKILL.md` 형식이다 ([Agent skills](https://antigravity.google/docs/skills.md)).
- Codex CLI는 실행 위치부터 저장소 루트까지의 `.agents/skills`와 `~/.agents/skills`를 탐색한다. 프로젝트 `.codex/skills`도 아직 읽지만 구형 위치다 ([Harness Notes](https://harnessnotes.com/skills/discovery)). `.agents/skills` 지원은 2026-02에 병합됐다 ([Codex PR #10317](https://github.com/openai/codex/pull/10317)).
- Claude Code는 `.agents/skills`를 읽지 않는다. Cursor는 `.agents/skills`와 `.codex/skills`를 모두 읽어, 두 위치에 같은 스킬이 있으면 중복된다 ([Harness Notes](https://harnessnotes.com/skills/discovery)).
- 로컬 실측: 저장소 루트에서 `agy -p --mode plan`은 `AGENTS.md`만 자동 로드했고, 그 스킬 표를 따라 `.codex/skills/spec-review/SKILL.md`를 찾았다.

### 다중 엔진 어댑터 선례

- Agent Validator는 리뷰 게이트를 로컬 CLI 어댑터(claude·codex·gemini·copilot·cursor·opencode)로 보내고, 설정의 `cli.default_preference` 순서와 어댑터별 `model`·`thinking_budget`을 둔다. 환경 변수로 리뷰어를 덮어쓸 때 매핑되지 않은 CLI는 다른 리뷰어로 폴백하지 않고 즉시 실패한다 ([Agent Validator](https://www.codagent.dev/docs/agent-validator/reviews-and-adapters)).
- agentbridge·llm-cli-gateway 등은 설치·로그인된 여러 코딩 에이전트 CLI(Antigravity 포함)를 하나의 인터페이스로 묶는다 ([agentbridge](https://github.com/rodolfonobrega/agentbridge), [llm-cli-gateway](https://llm-cli-gateway.dev/)).

### 조사 당시 결론

- 호출 계층만 엔진별로 나누면 된다: `codex exec -s workspace-write` ↔ `agy -p --settings <strict profile> --output-format json`.
- agy의 기본 `auto` 모드는 리뷰어 격리로 쓰기 어렵다. `accept-edits` + `request-review` + 명령 allowlist 프로필을 세션 설정으로 고정한다.
- soft-deny는 `status: SUCCESS`로 끝날 수 있으므로, 성공 판정은 "새 리뷰 파일 생성"(현재 방식)과 stderr 거부 안내 검사로 한다.
- 엔진을 쓸 수 없을 때 다른 엔진으로 자동 폴백하지 않는 선례가 있다.
- 스킬을 `.agents/skills`로 옮기면 두 엔진이 같은 스킬을 자동 탐색한다. Claude Code와는 충돌하지 않는다.
