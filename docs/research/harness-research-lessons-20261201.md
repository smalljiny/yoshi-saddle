# harness-design 조사·설계 근거 → yoshi-saddle 교훈

> 2026-12-22: 근거와 기각 사유를 찾는 용도로 보관한다. 이 저장소의 상태를 적은 칸과 줄 번호는 2026-12-01 기준이며 일부는 이미 고쳐졌다(현재 상태는 [통합 보고서](harness-improvement-consolidated-20261201.md) §0). "1차 분석"·"1차 문서"는 지운 문서이고 `git show 6e9ebe4:docs/research/harness-spec-adoption-appendix/first-pass-20261201.md`로 볼 수 있다.

*작성: 2026-12-01 | SOURCE: `harness-design`(research/01~20, design/overview.md, design/open-issues.md 전부 읽음) | TARGET: yoshi-saddle (`src/` 기준으로 확인)*

1차 분석(`docs/research/harness-spec-adoption-appendix/first-pass-20261201.md`)은 명세(REQ)와 TARGET을 비교했다. 이 문서는 명세 뒤의 **근거와 추론**을 다룬다. 1차 분석이 이미 확인한 결함(D1~D5)과 후보(R·S·G·V·P)는 ID로만 가리키고, 근거가 새로 보태는 것만 적는다.

## 0. 표기와 확인 범위

| 표기 | 뜻 |
|---|---|
| **[외부]** | 논문, 공식 문서, 공개 저장소·이슈 등 SOURCE 밖에서 확인되는 근거 |
| **[실험]** | SOURCE 작성자가 자기 컴퓨터에서 직접 실험한 결과. 환경은 거의 모두 **Windows 11**이고 macOS는 확인하지 않았다고 SOURCE가 밝힌다 |
| **[판단]** | 근거에서 SOURCE가 끌어낸 설계 선택. 다른 선택도 가능하다 |
| **추정** | 이 문서가 TARGET에서 직접 확인하지 못한 것 |

- TARGET의 줄 번호는 `src/` 아래 파일 기준이다. 루트 `.claude/`·`.harness/`는 배포 사본이고 src보다 뒤처져 있다(1차 분석 D3).
- SOURCE의 인용 URL과 버전 번호는 SOURCE에 적힌 그대로 옮겼다. 이 문서는 그 URL을 다시 열어 확인하지 않았다.
- 이 컴퓨터의 버전: Claude Code 2.1.332, codex-cli 0.172.0. SOURCE가 다룬 `onFailure`(2.1.295 이상), AGENTS.md 기본 지원(2.1.277 이상)을 모두 쓸 수 있는 버전이다.

### TARGET 상시 로드량 실측 (이 문서의 여러 절이 참조)

| 묶음 | 파일 | 줄 | 바이트 |
|---|---|---|---|
| 진입 파일 | `src/CLAUDE.md` | 39 | 1,339 |
| `@` 가져오기 | `src/.harness/harness-guide.md` (`CLAUDE.md:31`) | 377 | 23,179 |
| `@` 가져오기 | `src/.harness/rules/*.md` 6개 (`CLAUDE.md:33-38`) | 634 | 17,596 |
| `paths` 없는 규칙 | `src/.claude/rules/common/*.md` 5개 | 770 | 42,508 |
| **합계** | | **1,820** | **84,622** |

- `.claude/rules/common/*.md` 5개는 frontmatter에 `version`만 있고 `paths`가 없다(각 파일 1-3행). 그래서 세션 시작 때 모두 로드된다. 이 세션의 시스템 컨텍스트에 다섯 파일이 모두 들어 있는 것으로도 확인했다.
- 여기에 스킬 46개의 description이 더 붙는다. `disable-model-invocation`을 쓴 스킬은 0개다.
- Codex 쪽 `src/AGENTS.md`는 390줄, 21,928바이트다. Codex 기본 한도 32 KiB의 약 67%다.

---

## 1. 연구 문서별 정리

### 01. 도구별 지침 파일 로딩 방식

**질문.** Codex, Claude Code, Cursor, Copilot은 지침 파일을 언제, 어디서, 얼마나 읽는가.

**핵심 발견과 근거.**
- **[외부]** Codex는 실행 시작 때 루트에서 cwd까지 디렉터리당 파일 1개를 이어 붙이고, 합계가 `project_doc_max_bytes`(기본 32 KiB)에 닿으면 자른다. cwd 아래 하위 폴더의 AGENTS.md는 읽지 않는다. 출처: <https://developers.openai.com/codex/guides/agents-md>, `codex-rs/core/src/agents_md.rs`.
- **[외부]** Claude Code의 `@path` 가져오기는 시작 때 펼쳐지며 "컨텍스트를 줄여 주지는 않는다". `.claude/rules/*.md`는 `paths`가 없으면 시작 때, 있으면 일치하는 파일을 읽거나 편집할 때만 로드된다. 파일당 200줄 미만을 권고하고, 길면 지침을 덜 지킬 수 있다고 공식 문서가 밝힌다. 출처: <https://code.claude.com/docs/en/memory>.
- **[외부]** Claude Code는 v2.1.277(2026-09-18)부터 AGENTS.md를 기본 지원한다. 기본 모드에서는 `CLAUDE.md`·`.claude/CLAUDE.md`·`CLAUDE.local.md`가 **하나도 없을 때만** AGENTS.md를 읽는다. 이 설정은 프로젝트 `.claude/settings.json`으로 강제할 수 없다.
- **[외부]** 로딩 확인 수단: `/context`, `/status`, `InstructionsLoaded` 훅.

**SOURCE 결론.** **[판단]** AGENTS.md 하나만 두고 CLAUDE.md 계열은 CI로 금지한다. 크기 예산을 수치로 둔다(32 KiB / 200줄).

**TARGET 함의.**
- **위반(크기 권고).** `harness-guide.md`는 377줄로 200줄 권고의 약 1.9배다. `component-boundaries.md`는 241줄이다. 상시 로드 합계는 1,820줄이다(§0 표).
- **위반(`@`의 오해 소지).** `CLAUDE.md:31-38`은 파일을 나눠 두었지만 `@`로 모두 펼치므로 컨텍스트는 줄지 않는다. 분할의 효과는 사람이 읽기 편한 것뿐이다.
- **미사용 장치.** `.claude/rules`의 `paths`를 하나도 쓰지 않는다. `prompt-authoring.md`(176줄)와 `component-boundaries.md`의 Message Catalogs 절은 컴포넌트 파일을 고칠 때만 필요하므로 `paths` 조건부 로드의 직접 대상이다.
- **무관(단일화).** TARGET은 CLAUDE.md가 있으므로 Claude는 AGENTS.md를 읽지 않는다. 이것은 TARGET이 의도한 구성이다(Claude는 CLAUDE.md, Codex는 AGENTS.md).

### 02. 컨텍스트 파일의 효과에 관한 실증 연구

**질문.** 지침 파일은 에이전트 성과에 실제로 얼마나 기여하는가.

**핵심 발견과 근거.**
- **[외부]** Gloaguen et al., "Evaluating AGENTS.md"(ETH Zürich, ICLR 2026, <https://arxiv.org/abs/2602.11988>). SWE-bench와 자체 벤치마크(138개 과제, 12개 저장소).
  - LLM이 생성한 파일은 8개 설정 중 5개에서 성공률을 낮췄다(평균 -0.5%p, -2%p. 유의하지 않음).
  - 개발자가 쓴 파일은 평균 +2.4%p(유의하지 않음).
  - 모든 컨텍스트 파일이 단계 수를 늘리고 **추론 비용을 20% 이상** 늘렸다.
  - 에이전트는 지시를 잘 따랐다. 그 결과 테스트·탐색·grep이 늘었다.
  - **저장소 개요(디렉터리 구조, 아키텍처 요약)는 관련 파일을 찾는 속도를 높이지 못했다.**
  - 기존 문서와 내용이 겹칠 때 효과가 없었다.
- **[외부]** Lulla et al.(<https://arxiv.org/html/2601.20404>), 10개 저장소 124개 PR: 실행 시간 중앙값 -28.64%, 출력 토큰 중앙값 -16.58%. 정확성은 평가하지 않았다.
- **[외부]** Two-Agent Ablation(<https://arxiv.org/abs/2607.27250>, 심사 중), Claude Code와 Codex 실행 288회: 정확성 차이는 측정되지 않았다(검정력이 낮다고 저자가 밝힘). 실패 원인은 저장소 지식 부족보다 구현 역량이었다. "테스트가 느리다"는 경고가 있는 저장소에서 전체 테스트 실행이 줄고 시간이 약 24% 줄었다.
- **[외부]** Claude Code `/doctor` 설명도 코드에서 알 수 있는 내용(디렉터리 구조, 의존성 목록, 아키텍처 개요)을 줄이라고 한다.

**SOURCE 결론.** **[판단]** "코드나 기존 문서에서 알아낼 수 없고 도구 기본 동작과 다른 내용만" 상시 로드한다. 디렉터리 트리, 스택 나열, 아키텍처 요약, README 중복은 넣지 않는다. SOURCE도 "지침 파일이 효과 없다"가 아니라 "불필요한 내용은 비용을 늘린다"로 읽으라고 한정한다(표본이 작고 결과가 엇갈림).

**TARGET 함의.** 연구가 "효과 없음"으로 지목한 유형이 상시 로드에 그대로 있다.

| 유형 | TARGET 위치 | 판정 |
|---|---|---|
| 디렉터리 트리 | `harness-guide.md:9-53` | 위반 |
| 구성 요소 목록(에이전트·훅 표) | `harness-guide.md:88-109` | 위반 |
| 다른 문서와 중복 | 워크플로 표 `harness-guide.md:67-86`이 `development-workflow.md`와 겹침. Codex 리뷰 항목 `:141-212`가 `.harness/contracts/`와 겹침 | 위반 |
| 시점 한정 사용 안내 | graphify 절 `:254-377`(124줄, 가이드의 약 1/3) | 위반 |
| 다른 스택용 규칙 | `CLAUDE.md:37-38`이 TypeScript 규칙을 가져오지만 TARGET에는 `package.json`이 없다(1차 분석 V1) | 위반 |

개요는 손으로 유지하므로 실제와 어긋난다. 확인한 것:
- `harness-guide.md:47`은 stack 스킬 "총 17개"라고 하지만 실제는 16개다.
- `:41`은 wf 스킬 "총 8개"라고 하지만 `wf-*`는 9개다.
- `:88-99` 에이전트 표는 8개지만 `src/.claude/agents/`에는 11개가 있다(database-reviewer, harness-optimizer, prompt-engineer 누락).
- `:101-109` 훅 표의 타입 체크·포맷·push 체크리스트는 실제로 동작하지 않는다(1차 분석 D1).

즉 상시 로드되는 개요가 비용을 쓰면서 틀린 정보를 준다. 연구가 "효과 있음"으로 본 유형(비표준 관례, 함정)은 TARGET에도 있고 남길 가치가 있다: 질문은 AskUserQuestion으로(`harness-guide.md:133-139`), zsh 금지 구문(`development-workflow.md` Shell Portability), 명세대로 CLI 호출(`agents.md` Stated Invocation Form), 커밋 메시지 정책.

### 03. 스펙 주도 개발과 요구사항 작성법

**질문.** SDD 도구(Spec Kit, Kiro)의 흐름에서 가져올 품질 관문과 요구사항 문장 형식은 무엇인가.

**핵심 발견과 근거.**
- **[외부]** Böckeler(<https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html>, 2025-10-15): spec-first / spec-anchored / spec-as-source 세 수준. 대부분 도구가 spec-first에 머문다. 위험으로 문제 크기에 맞지 않는 무거운 절차, 긴 Markdown 검토 부담, 에이전트가 명세를 다 지킨다는 보장 없음을 든다. 이것은 전문가 관찰이며 측정이 아니다.
- **[외부]** Spec Kit: `clarify`(질문 최대 5개를 던지고 답을 spec에 반영), `analyze`(spec·plan·tasks의 충돌·누락을 **읽기 전용으로** 보고), `converge`(구현을 명세와 대조).
- **[외부]** Kiro의 EARS 문장 틀(WHEN/IF/WHILE … SHALL).

**SOURCE 결론.** **[판단]** 명확화 관문을 리뷰 앞에 둔다(`open` 미결이 있으면 리뷰를 시작하지 않음, overview §7). 작업 규모에 따라 절차 무게를 조절한다(경로 4개, overview §2.1). 요구사항 ID와 EARS를 쓴다.

**TARGET 함의.**
- **부분 준수.** `wf-brainstorming`이 초안 단계의 질문을 맡는다. 그러나 **리뷰어가 찾은 결정형 공백**은 Required Fix로만 나오고 에이전트가 답을 정한다(1차 분석 R1). Spec Kit `clarify`는 R1의 외부 선례다.
- **위반(절차 무게).** TARGET의 흐름은 하나뿐이다(`development-workflow.md` Overall Flow). 작은 수정도 spec → plan → impl → review → verify → docs → pr → done 전부를 지난다. 1차 분석은 경로 체계를 "도입하지 않을 것"에 넣었다. 그 판단은 유지하되, Böckeler가 든 위험이 TARGET 실측과 맞아떨어진다는 점은 따로 적는다(NOT READY 30·21·9회).
- **무관.** EARS와 REQ ID 전체판(1차 분석 V3의 Goal ID 경량판으로 충분).

### 04. 실행 계획, 장기 작업, 인계

**질문.** 여러 시간 걸리는 작업에서 계획 문서와 세션 인계를 어떻게 구성하는가.

**핵심 발견과 근거.**
- **[외부]** OpenAI ExecPlan(<https://developers.openai.com/cookbook/articles/codex_exec_plans>, "보관된 레시피"로 표시): 자기완결, 살아 있는 문서, 결정 기록, 관찰 가능한 완료 조건. "7시간 넘게" 작업했다는 것은 사례 소개다.
- **[외부]** Anthropic "Effective harnesses for long-running agents"(2025-11-26)와 `anthropics/cwc-long-running-agents`:
  - 기능 목록을 JSON으로 두고 모두 `"passes": false`에서 시작한다. Markdown보다 JSON을 모델이 덜 함부로 고친다는 **경험적 관찰**이 근거다.
  - Default-FAIL: 증거 파일을 읽기 전에는 결과를 쓰지 못하게 **훅으로** 막는다.
  - 편집 권한 없는 별도 맥락의 평가자가 판정한다("만든 쪽이 자기 작업을 채점하지 않는다").
  - **모델이 업그레이드되면 지침을 다시 단순화한다.**
- **[외부]** Anthropic "Effective context engineering"(2025-09-29): 컨텍스트는 유한한 주의 예산이다. 가벼운 식별자만 들고 있다가 필요할 때 읽는다. 서브에이전트는 1,000~2,000토큰 요약만 돌려준다.

**SOURCE 결론.** **[판단]** `plan.md`(승인 대상)와 `progress.md`(진행 기록)를 나눈다. 완료 표시는 계획 문서에 두지 않고 상태 CLI 기록이 기준이다(overview §5.3, §20.1). 증거가 없으면 미완료다.

**TARGET 함의.**
- **위반(완료 표시 위치).** `flow-impl/SKILL.md:334-373`(Step 9, 9.5)가 plan의 Markdown 체크박스로 완료를 기록한다. Anthropic의 관찰(Markdown은 모델이 함부로 고침)과 반대 방향이고, 1차 분석 S1(문서 해시)과 충돌한다(S3).
- **부분 준수(증거).** `flow-impl/SKILL.md:258`에 `evidence-not-available` FAIL 규칙이 있다. SOURCE도 이것을 "가져올 것"으로 꼽았다(overview §11). 그러나 최종 검증의 증거는 세션 맥락에서 찾는다(1차 분석 V1).
- **위반(모델 고정 지침).** `prompt-authoring.md`는 "Opus 4.7"의 행동에 맞춘 규칙이고 `performance.md:13-15`는 Haiku 4.5·Sonnet 4.6·Opus 4.7을 이름으로 적는다. 지금 세션 모델은 다른 세대다. 모델이 바뀔 때 다시 평가하는 절차가 없다. Anthropic 권고(모델 업그레이드 시 지침 재단순화)의 직접 대상이다.
- **준수.** 리뷰어를 별도 맥락(Codex)으로 둔 것.

### 05. 설계 결정 기록과 문서 분류

**질문.** 결정의 이유를 어떤 형식으로 남기고, 문서를 어떤 기준으로 나누는가.

**핵심 발견과 근거.** **[외부]** MADR 4.0.0(<https://adr.github.io/madr/>): `docs/decisions/nnnn-title.md`, status(`superseded by` 포함), 검토한 선택지, Confirmation(지켜지는지 확인하는 방법). Diátaxis(<https://diataxis.fr/>): 독자 필요에 따른 네 유형. "에이전트는 Reference와 How-to를 주로 소비하므로 이유는 ADR로 분리하는 편이 유리하다"는 **작성자 판단이며 실증 근거가 없다고 SOURCE가 명시**한다.

**SOURCE 결론.** **[판단]** ADR은 고치지 않고 대체한다. 확정본에는 "무엇"만 두고 "왜"는 ADR에 둔다.

**TARGET 함의.**
- **위반(부재).** `docs/decisions/`가 없다(1차 분석 P3). 결정은 git-ignored `docs/_local/…/spec-decisions.md`와 메모리에만 남는다.
- **위반(혼합).** `harness-guide.md`는 Reference(설정 키 표), How-to(graphify 설치), Explanation(graphify 포지셔닝 `:258-262`)이 한 파일에 섞여 상시 로드된다.
- 에이전트가 이전 결정을 뒤집는 문제는 TARGET에서 실제로 보인다(리뷰어가 같은 엣지 케이스를 다시 제기 → PR #55의 spec-decisions Anchor). ADR은 그 장치를 토픽 밖으로 넓힌 것이다.

### 06. 지침과 강제 장치, 지침 파일 보안

**질문.** 지침으로 둘 것과 강제 장치로 옮길 것을 어떻게 가르는가. 지침 파일은 공격 경로인가.

**핵심 발견과 근거.**
- **[외부]** Claude Code 공식 문서는 CLAUDE.md를 "강제되는 설정이 아니라 맥락"이라고 설명한다. 훅은 결정적 코드다. `PreToolUse`는 `permissionDecision: deny`나 종료 코드 2로 막고, **종료 코드 1은 막지 않는다**.
- **[외부]** Rules File Backdoor(Pillar Security, 2025-03): 규칙 파일에 보이지 않는 유니코드로 악성 지시를 숨긴다. AIShellJack(<https://arxiv.org/html/2509.22040v2>): 규칙 파일 지시만으로 셸 실행, 성공률 최대 84%. TrapDoor(CSA): 악성 패키지가 `.cursorrules`와 `CLAUDE.md`를 심은 공급망 공격(공개일은 SOURCE도 확인하지 못함).

**SOURCE 결론.** **[판단]** 통제 강도 표(지침 → 훅·권한 → CODEOWNERS → CI → 서버). 위반이 사고로 이어지는 규칙은 지침으로 끝내지 않는다. CI에서 숨은 유니코드를 검사한다.

**TARGET 함의.**
- **위반(강제 0건).** `src/.claude/settings.json`의 훅 6종 중 차단하는 것이 없다. `git-push-review.js:27`은 항상 종료 코드 0이다. 단계 게이트, 커밋 정책, hub/worktree 분리가 모두 스킬 본문 지시다(1차 분석 G1·G2).
- **위반(강한 문구로 강제를 대신함).** `coding-style.md`의 "Immutability (CRITICAL)", `testing.md`의 "(MANDATORY)"는 자기 규칙(`prompt-authoring.md` 규칙 3)이 금지하는 강조형이다. 문구를 세게 쓰는 것은 강제가 아니라는 것이 이 연구의 요지다.
- **현재 안전, 검사 없음.** `src/CLAUDE.md`, `src/AGENTS.md`, `src/.harness`, `src/.claude`, `src/.codex`를 U+200B~200D, U+202A~202E, U+2066~2069, U+FEFF로 훑었고 0건이다(이 문서 작성 중 실행). 이를 반복하는 검사는 없다(1차 분석 P2에 포함).
- **TARGET에 더 큰 의미.** TARGET은 `deploy-harness.sh`로 **다른 프로젝트에 지침 파일을 심는 배포자**다. TrapDoor가 말한 "빌드 스크립트와 같은 신뢰 등급"은 배포 원본(`src/`)에 적용된다.

### 07. 문서-코드 동기화 자동화

**질문.** 문서와 코드의 어긋남을 무엇으로 기계적으로 잡는가.

**핵심 발견과 근거.** **[외부]** oasdiff(OpenAPI 호환성 검사), `InstructionsLoaded` 훅(로드 사유 `session_start`·`nested_traversal`·`include`·`compact`). SOURCE는 링크 검사기와 문서 린터를 **확인하지 않아 목록에서 뺐다**고 밝힌다. 의미 수준의 일치는 자동화로 보장할 수 없다고 결론짓는다.

**SOURCE 결론.** **[판단]** 자동화 점검표: 지침 파일 크기, 숨은 유니코드, 요구사항 추적, 지침 로딩 확인.

**TARGET 함의.**
- **무관.** oasdiff(TARGET에 API 계약이 없음).
- **위반(크기 예산 검사 없음).** `harness-audit.js`의 검사 항목(`:112-395`)은 파일 존재와 개수 위주이고 줄 수·바이트 검사가 없다. `context-claude-md` 항목이 크기를 보는지는 본문을 읽지 않아 **추정**이다.
- **미사용.** `InstructionsLoaded` 훅. 상시 로드를 줄이는 작업의 전후 측정 수단으로 쓸 수 있다.
- **부분 준수.** `i18n-check.js`는 결정적 정합성 검사의 좋은 선례다. 같은 방식으로 "가이드의 개수·표와 실제 디렉터리 대조"를 만들 수 있다(02절의 어긋남 3건이 대상).

### 08. Claude Code + Codex 병행 구성

**질문.** 두 도구를 함께 쓸 때 지침, 스킬, 강제를 어디에 두는가.

**핵심 발견과 근거.**
- **[외부]** Codex 스킬 위치는 `.agents/skills/`(cwd에서 저장소 루트까지 탐색)다. Claude는 `.claude/skills/`다. 출처: <https://developers.openai.com/codex/skills>.
- **[외부]** Codex의 프로젝트 `.codex/` 계층(config, rules, hooks)은 **신뢰한 프로젝트일 때만** 로드된다.
- **[외부]** Codex는 cwd 아래 하위 AGENTS.md를 시작 때 읽지 않는다. 그래서 루트에 "영역별 지침 지도"가 필요하다.
- 교차 모델 리뷰가 같은 모델의 맹점을 줄인다는 효과는 **SOURCE가 실증 자료로 확인하지 않았다고 명시**한다.

**SOURCE 결론.** **[판단]** 처음에는 AGENTS.md 단일 + `.agents/skills` 원본. 이후 결정 0058로 **Codex에는 스킬을 두지 않고** 하네스가 `codex exec`로 실행하는 읽기 전용 리뷰어로만 쓴다. 지시문과 출력 형식은 하네스 안에 둔다(overview §5.1, §12.3).

**TARGET 함의.**
- **위반(같은 내용 두 벌).** `src/AGENTS.md`(390줄)의 절 구성이 `harness-guide.md`와 같다(절 제목 대조: `.claude/ 구조`, 에이전트, 자동화 훅, graphify 등). SOURCE는 이것을 TARGET의 약점으로 직접 지목했다(overview §11 "가이드 내용을 두 파일에 복사").
- **위반(Codex에 무관한 내용).** Codex는 TARGET에서 리뷰어다. `AGENTS.md:32-74`(`.claude/` 구조), `:108-129`(Claude 에이전트·훅), `:274-390`(graphify)은 리뷰에 쓰이지 않으면서 32 KiB 예산의 67%를 쓴다.
- **위험(스킬 위치).** `.codex/skills/`는 Codex가 자동 탐색하는 위치가 아니다. `harness-guide.md:147`도 "명시적으로 참조해야 한다"고 적는다. 즉 Codex가 스킬을 읽는지는 프롬프트 문장("spec-review 스킬로 … 리뷰해줘", `adapter-codex-review/SKILL.md:126`)을 Codex가 따르는지에 달려 있다. 12절의 #426("로드를 잊었다")과 같은 실패 유형이다. review-engine-select G4의 `.codex/`→`.agents/` 치환이 이 근거로 뒷받침된다.
- **위반(리뷰어 쓰기 권한).** `adapter-codex-review/SKILL.md:120-128`은 `-s workspace-write`로 실행한다. SOURCE는 `--sandbox read-only --output-schema … -o …`다. `.codex/skills/plan-review/SKILL.md:129-130`은 리뷰어가 상태를 직접 바꾼다(1차 분석 R3).

### 09. 변경용 임시 문서와 확정본 병합

**질문.** 구현 중 명세가 바뀔 때 임시 문서와 확정본을 어떻게 다루는가.

**핵심 발견과 근거.**
- **[외부]** OpenSpec(`specs/` + `changes/` + archive, delta는 ADDED/MODIFIED/REMOVED). Spec Kit Discussion #1804(메인테이너: 구현이 시작되면 명세는 동결. 반론: 에이전트가 구현 중 발견한 피드백을 잃음. 합의 없음).
- **[외부]** Rust RFC: RFC가 구현과 달라지고 레퍼런스가 낡아, RFC 1636이 레퍼런스 문서화를 안정화의 차단 조건으로 만들었다.
- **[외부]** Tan, Wagner, Treude(<https://arxiv.org/abs/2212.01479>): GitHub 상위 1,000개 프로젝트 중 **28.9%**가 현재 낡은 코드 참조를 가진 문서가 있고, 이력 전체로는 **82.3%**, 낡은 참조는 평균 **4.7년** 남았다. 사람이 쓴 일반 문서 대상이며 에이전트용 명세에 대한 직접 연구는 아니다.

**SOURCE 결론.** **[판단]** delta만 기록하고, 같은 PR에서 결정적 스크립트로 병합하고, CI가 병합을 재실행해 대조한다.

**TARGET 함의.**
- **핵심 교훈은 형식이 아니라 "문서 반영을 완료 조건으로 건다"이다.** TARGET은 `/flow-docs`가 `/flow-pr`의 전제 상태(`docs:generated`)라 순서상으로는 걸려 있다. 그러나 그 게이트는 스킬 지시이고, 반영 내용은 LLM이 대상 파일을 추론해 쓴다(`flow-docs/SKILL.md:129`).
- **위반(확인됨).** `config.docs.sourceFilter`가 git-ignored 경로뿐이라 이 저장소의 diff가 전부 걸러진다(1차 분석 D2). 깨진 링크가 있다(1차 분석 V4). Tan et al.의 수치는 이런 어긋남이 방치된다는 근거다.
- **무관.** delta 전체판(1차 분석 P7 경량판으로 충분).

### 10. Claude Code와 Codex의 훅

**질문.** 두 도구의 훅으로 무엇을 막을 수 있고, 세션·worktree·압축에서 훅과 맥락은 어떻게 동작하는가.

**핵심 발견과 근거.**
- **[외부]** 훅 데이터는 표준 입력 JSON으로 온다. `PreToolUse`는 deny나 종료 코드 2로 막는다. `Stop`은 `decision: "block"`으로 종료를 막는다. `SessionStart`는 막지 못하고 맥락만 넣는다.
- **[외부]** `SessionStart`의 `source`는 `startup`·`resume`·`clear`·`compact`·`fork`다. 평문 표준 출력과 `additionalContext`가 맥락에 들어가고 각각 10,000자까지다. 문서 원문: "keep these hooks fast". 압축 뒤에는 `compact` 매처로 다시 넣으라고 권한다.
- **[외부]** `UserPromptSubmit`은 사람이 친 입력에만 실행되지 않는다(예약 작업, 서브에이전트 보고, 다른 세션 메시지).
- **[실험]** 재개·분기 뒤 맥락에 **지난 알림이 그대로 남는다**. 압축 뒤에는 요약 안의 사본으로 남는다. 그래서 알림에 기준 시각과 "이전 알림은 지난 상태" 표시가 필요하다(§12.2).
- **[실험]** worktree로 세션을 옮겨도 **처음 연 곳의 훅만** 실행된다(§10.2). 찾은 외부 도구는 모두 "worktree 하나에 새 에이전트 프로세스 하나"다(§10.4. TARGET의 `flow-worktree`도 표에 있음).
- **[외부]** worktree에 `.claude/skills`가 없으면 주 checkout의 스킬을 읽는다(2.1.277부터). 설정은 세션 시작 폴더에서 읽는다.
- **[실험]** 헤드리스 `claude -p`도 프로젝트 훅을 받는다. `--setting-sources user`를 주면 받지 않는다(§11).
- **[실험]** 셸 도구 명령에 `CLAUDE_CODE_SESSION_ID` 환경 변수가 있었다(문서에는 없음).

**SOURCE 결론.** **[판단]** 훅은 Claude Code에만 건다(Codex는 리뷰어). 세션을 옮기지 않고 토픽 worktree에서 새 세션을 연다. 세션 시작 알림은 모든 `source`에서 전체 요약을 내고 20줄을 넘지 않는다.

**TARGET 함의.**
- **위반(D1의 원인이 여기서 확인됨).** `settings.json:41,50,58,89`가 없는 환경 변수를 인자로 넘긴다.
- **위반(시간 단위).** `settings.json:59`의 `"timeout": 10000`은 초 단위라 약 2.8시간이다. 의도는 10초로 보인다(research/18 §2.2가 직접 지적).
- **위반(세션 ID).** `suggest-compact.js:16`은 `CLAUDE_SESSION_ID`를 읽는다. SOURCE가 실측한 이름은 `CLAUDE_CODE_SESSION_ID`이고, 훅에는 stdin의 `session_id`가 온다. 그래서 PPID 대체값으로 떨어져 카운터가 세션 단위로 묶이지 않을 수 있다(**추정**: macOS에서 실행해 보지 않음).
- **위반(알림 형식).** `session-start.js:25-34`는 토픽과 phase만 내고 기준 시각이 없다. 파싱 오류는 `:37-39`에서 조용히 무시한다. 재개·압축 뒤 지난 "[Context restore]" 줄이 새 줄과 섞인다(1차 분석 G3에 "기준 시각과 지난 알림 표시"를 더해야 함).
- **위반(cwd 출처).** 훅 스크립트 네 개가 `process.env.PWD`로 위치를 정한다(`session-start.js:11`, `session-logger.js:10`, `type-check.js:12`, `memory-persist.js:10`). SOURCE는 stdin의 `cwd`를 쓴다. `cd` 뒤의 동작은 macOS에서 확인되지 않았다(**추정**).
- **준수.** `flow-worktree`가 worktree마다 새 세션을 연다. SOURCE 결정 0076과 같은 방식이다.
- **주의(worktree 주입을 없앨 수는 없음).** 스킬은 주 checkout에서 읽히지만 설정과 훅은 worktree의 `.claude/settings.json`에서 읽는다. TARGET은 `.claude/`가 git-ignored라(`.gitignore:2`) 주입이 없으면 worktree 세션에 훅이 없다. 그래서 1차 분석 P6은 "링크를 복사로"가 맞고 "주입 제거"는 답이 아니다.
- **무관(현재 설계).** §11의 헤드리스 리뷰어 문제. review-engine-select는 Claude 엔진을 `claude -p`가 아니라 읽기 전용 서브에이전트로 정했다(`docs/_local/backlog/review-engine-select/spec.md:247`).

### 11. 토픽 상태와 리뷰 기록의 위치

**질문.** 상태와 리뷰 기록을 어디에, 언제 남기는가.

**핵심 발견과 근거.**
- **[외부]** 리뷰는 자신이 본 리비전에 묶인다: GitHub 리뷰의 `commit_id`, Gerrit의 patchset SHA, b4의 patch-id 일치 조건.
- **[외부]** 실패 회차를 코드 이력에 남기는 관례는 드물다. 커널은 버전 간 변경 내역을 커밋하지 않는다. Gerrit과 git-appraise는 보존하되 별도 ref에 둔다.
- **[외부]** 조사한 SDD·AI 도구(BMAD, Spec Kit, OpenSpec, Kiro, Aider, Claude code-review 플러그인) 중 작업 흐름 상태를 커밋하는 것은 없었다.
- SOURCE가 TARGET을 직접 조사했다(develop `7ec0972`): 상태는 로컬 JSON, 리뷰 보고서는 git-ignored, CI 없음.
- grid-fin(레퍼런스)의 휴리스틱: "고쳤는데 같은 지적이 또 나오면 분할 실패를, 고칠 것 없이 지적만 반복되면 리뷰어 오탐이나 낡은 참조 데이터를 의심한다." 이것은 **[판단]**이다.

**SOURCE 결론.** **[판단]** 상태는 로컬(커밋하지 않음). 통과한 리뷰 보고서 하나만 승인본과 함께 커밋하고, 이전 회차는 요약으로만 담는다. 결과는 실행 번호와 대상 해시에 묶는다.

**TARGET 함의.**
- **준수(상태 로컬).** 외부 사례가 TARGET 방식을 지지한다. 바꿀 필요가 없다.
- **위반(리비전 결합).** 최신 리뷰를 파일명 정렬로 고른다(1차 분석 R4). 조사한 리뷰 시스템이 모두 리비전 결합을 쓴다는 것이 R4의 가장 강한 근거다.
- **부분 준수(반복 지적).** 조기 경보는 횟수와 줄 수만 본다(1차 분석 R7). grid-fin의 두 갈래 진단(분할 실패 / 리뷰어 오탐)은 R7 보고에 넣을 구체 문구다.
- **선택.** 통과 보고서 하나를 커밋하는 방식은 SOURCE 판단이고 "실패 보고서를 수정과 함께 커밋하는" 사례는 없었다. TARGET은 PR 본문 요약(1차 분석 P9는 보류)으로 충분하다.

### 12. mattpocock/skills

**질문.** 널리 쓰이는 스킬 모음은 호출, 조합, 작성, 거버넌스를 어떻게 다루고 어디서 실패하는가.

**핵심 발견과 근거.** 모두 **[외부]** 저장소 직접 확인(main `49dd158`, v1.3.1)과 이슈.
- **호출 축 분리.** 사용자 호출 스킬은 `disable-model-invocation: true`이고 description은 사람용 한 줄이다. 모델 호출 스킬은 "Use when …" 트리거를 쓴다. 근거는 비용이다: 모델 호출 스킬의 description은 매 턴 컨텍스트에 상주한다(context load). 사용자 호출은 그 비용이 없고 사람이 기억해야 한다(cognitive load).
- **분량.** 스킬 27개의 `SKILL.md` 합계가 약 2.6만 단어다. 가장 긴 것이 약 2,000단어, `grill-me`는 22단어다.
- **얇은 래퍼.** 진입 스킬 본문은 "Call the Skill tool with …" 한 줄이고 로직은 원시 스킬 한 곳에 있다.
- **스킬 간 호출 문구.** 이슈 #426: 조합 스킬이 원시 스킬을 로드하지 않았고 Claude는 "로드를 잊었다"고 답했다. v1.3.0(#878)에서 상대 경로·이름 언급을 "Skill 도구를 호출하라"로 통일했다.
- **작성 원칙(`writing-for-agents`).** progressive disclosure(목적은 토큰 절약보다 위계 보호), 단계별 완료 조건, leading word, 금지문 회피(금지된 행동을 오히려 활성화), 단일 진실 원천, no-op 문장 삭제.
- **거버넌스.** `SCOPE.md`: 실제 세션에서 관찰한 실패만 받는다. `.out-of-scope/`에 거절한 개념과 이유를 남긴다. 라우터 스킬은 "a router that lies"가 되지 않게 스킬 변경 때 함께 고친다.
- **한계.** #341(grilling 결론이 spec·구현까지 이어지는 보장 없음, 열림), #508(완료 처리 없음, 열림). SOURCE의 진단: 공통 원인은 Markdown 지시문만으로 프로세스를 강제하는 것이고, 단계 사이에 상태를 넘기는 문제는 문구로 풀리지 않는다.
- **효과를 측정한 자료(eval, 벤치마크)는 저장소에도 웹에도 없다.** "토큰 약 63% 감소" 주장은 확인되지 않았다. 스타 수는 검증 신호가 아니라고 SOURCE가 적는다.

**SOURCE 결론.** **[판단]** 진입 스킬 하나(`disable-model-invocation: true`), 단계 스킬은 에이전트만 호출(`user-invocable: false`), 결정적 동작은 모두 상태 CLI.

**TARGET 함의.**
- **위반(분량).** `flow-init/SKILL.md` 495줄·52.5KB, `flow-impl` 472줄·35.4KB, `flow-spec` 291줄·18.9KB(+ references 140줄), `flow-docs` 267줄·16.7KB. mattpocock의 가장 긴 스킬(약 2,000단어)보다 몇 배 길다. 스킬 본문은 호출할 때만 로드되므로 상시 비용은 아니다. 그러나 `flow-impl`은 Story마다 다시 읽힌다.
- **위반(호출 축).** `flow-*` 13개는 `user-invocable: true`만 있고 `disable-model-invocation`이 없다(전체 0건). description이 상주하고, 모델이 `flow-pr`(push + PR 생성)이나 `flow-done`을 스스로 호출할 수 있다. 나머지 33개도 플래그가 없어 description이 상주한다. `stack-*` 16개(TARGET 자신에는 쓸 일이 없는 Fastify, Next.js, Python 등)가 포함된다.
- **위험(위임 문구).** 표준 위임 문구가 "Load `<path>` and follow its process"다(`component-boundaries.md:39-44`). `flow-spec` 6곳, `flow-plan`·`flow-worktree`·`prompt-engineer` 각 2곳 등에서 쓴다. Skill 도구 호출 문구는 0건이다. #426과 같은 "로드 누락"이 일어날 수 있는 형태다. TARGET에서 실제로 누락이 일어났는지는 세션 기록을 보지 않아 **추정**이다.
- **준수.** `prompt-authoring.md` 규칙 1·3·4는 mattpocock의 no-op 제거·금지문 회피와 같은 방향이다. 다만 TARGET 규칙은 "Opus 4.7"의 행동 주장에 기대고 그 출처("연구 §1")가 저장소 안에서 링크되지 않는다.
- **충돌(질문 UI).** mattpocock은 AskUserQuestion 같은 네이티브 질문 UI를 거절했다(객관식이 열린 질문의 성격을 바꿈). TARGET은 모든 질문에 AskUserQuestion을 요구한다(`harness-guide.md:135`). 이것은 취향의 문제이고 근거가 약하다(§4 참조).
- **부재.** 거절 기록. 1차 분석 §5 "도입하지 않을 것"이 정확히 `.out-of-scope/`에 해당하는 내용인데 git-ignored가 아닌 곳에 남길 자리가 없다(05절의 ADR과 묶음).

### 13. 변경 전 실패 확인

**질문.** 새 테스트가 "변경 전 코드에서 실패한다"를 기계적으로 어떻게 확인하는가.

**핵심 발견과 근거.** 모두 **[실험]**(Windows 11, git 2.55, Python 3.14, 작은 저장소).
- 임시 worktree: git이 무시하는 의존성(`vendor/`, 실제로는 `node_modules`·`.venv`)이 없어 **잘못된 이유로 실패**했다(`No module named 'helper'`).
- `git stash push -u -- <경로>` + `pop`: 스테이징이 풀리고, `pop --index`는 충돌로 실패해 작업 트리가 깨진 채 남았다.
- 파일 바꿔 끼우기: 인덱스를 건드리지 않고 같은 환경에서 실행했다.
- 어느 방식이든 "환경이 망가져서 실패"와 "동작이 없어서 실패"를 가르려면 시작 때 통과한 기존 테스트를 함께 돌려야 한다.
- SOURCE가 TARGET을 직접 인용한다: "기계적 확인이 없다. … 결과를 파일로 남기지 않는다."

**SOURCE 결론.** **[판단]** 파일 바꿔 끼우기 + 복원 일지 + 환경 확인용 기존 테스트.

**TARGET 함의.**
- **위반(지시뿐).** `tdd-specialist.md:58-64`가 "The test must fail for the right reason"이라고 지시한다. 확인 기록이 없다. `testing.md`의 "(MANDATORY)" 6단계도 지시다.
- **1차 분석의 "도입 안 함"은 유지할 만하다.** 바꿔 끼우기 장치는 비용이 크고 TARGET은 Markdown 중심이다.
- **값싸게 가져올 것 두 가지.** ① tdd-specialist가 RED 실행의 명령과 실패 메시지 첫 줄을 Story 완료 보고에 남기게 하고, `flow-impl` Step 7이 그 기록이 없으면 `evidence-not-available`로 처리한다(기존 규칙 `flow-impl/SKILL.md:258`의 재사용). ② RED 판정 때 기존 테스트 하나가 통과하는지 함께 확인해 "잘못된 이유의 실패"를 가른다.
- **주의.** `wf-worktree-context/scripts/provision.sh`가 만든 worktree에는 `node_modules`가 없다. worktree에서 처음 돌린 테스트의 실패를 RED로 받으면 위 실험의 A 사례와 같아진다(배포 대상 프로젝트에서의 위험. TARGET 자신은 `package.json`이 없어 해당 없음).

### 14. System One 판단 모델(jev, laya)

**질문.** 형태가 정해진 답만 내는 싸고 빠른 모델을 하네스의 판단에 쓸 수 있는가.

**핵심 발견과 근거.**
- jev(TypeSafe AI): early access. 응답 70~500ms, 입력 100만 토큰당 $0.042는 **모두 개발사 주장**이다. 정답 기준이 다른 LLM의 답이라 편향 가능성을 개발사도 인정했다. SOURCE는 실행하지 않았다.
- laya(오픈소스): 개발자 측정으로 zero-shot 정확도 0.36·0.34(다수결 기준선 0.46보다 낮음), 미세 조정 후 0.77. 한국어 언급 없음. 모델 로드 약 7초. SOURCE는 설치하지 않았다.

**SOURCE 결론.** **[판단]** 관문(차단)에는 쓰지 않는다. 근거가 되는 원칙: **하드 차단은 오탐이 없는 판정에만 쓴다.** 빠르고 싼 판단(해시 대조, 금지 명령 목록, 상태 전이)은 결정적 코드가 맡는다. 1차 범위에서 제외한다.

**TARGET 함의.**
- **무관(도입 대상 아님).** 두 모델 모두 TARGET에 넣을 이유가 없다.
- **가져올 것은 원칙 하나.** "확률적 판정은 차단에 쓰지 않는다." TARGET은 phase 게이트를 스킬 본문의 상태 표(Flow Gate Pattern)로 두고 **LLM이 표를 읽어 판정**한다(`flow-impl/SKILL.md:82-96`). 판정 재료(`phase`, `status`)는 결정적이므로, `dev-context.js`에 판정 명령을 두면 같은 표를 코드가 평가할 수 있다(1차 분석 S5와 묶음).
- 05절 표의 "커밋 메시지에 하네스 용어 혼입은 정규식으로 대부분 된다"는 TARGET의 `git-workflow.md` 금지 카테고리 (a)~(d)에 바로 적용된다. 지금은 지시뿐이다.

### 15. 테스트 결과 읽기와 검사 실행

**질문.** 테스트 도구의 보고서와 종료 코드를 판정에 믿을 수 있는가.

**핵심 발견과 근거.** **[실험]**(vitest 5.0.5, jest 30.5.2 + jest-junit 17.0.0, pytest 9.1.1, Windows 11).
- jest-junit 기본 설정은 불러오기 실패를 **보고서에서 뺀다**.
- pytest는 수집 오류가 하나라도 있으면 **아무 테스트도 실행하지 않는다**(종료 코드 2).
- vitest는 없는 파일 이름 필터를 조용히 무시하고 종료 코드 0으로 끝난다.
- 세 도구 모두 시작 단계에서 실패하면 보고서를 쓰지 않아 **이전 보고서가 그대로 남는다**.
- **[외부]** pytest 종료 코드 정의, Go 1.24 `test2json`, cargo-nextest 종료 코드.
- grid-fin 실측(2차): `PostToolUse` 훅의 **종료 코드 0과 stderr는 모델에 닿지 않고 `additionalContext`는 닿는다.** vitest `-t 'NOPE'`는 종료 코드 0에 `tests=1 skipped=1`이다.
- SOURCE가 TARGET을 직접 인용한다: 검사 선언 스키마가 없고 명령이 스킬 본문에 하드코딩되어 있다. 판정은 종료 코드와 출력 마지막 줄을 에이전트가 읽어서 한다. **편집 뒤 훅(`prettier-format.js`, `type-check.js`)은 결과를 모델에 알리지 않는다.**

**SOURCE 결론.** **[판단]** 검사를 설정 파일에 인자 배열로 선언한다. 결과를 통과·실패·설계상 부재·결손으로 정규화하고 결손은 실패다. 실행된 대상 수를 확인한다. 보고서는 실행마다 새 경로에 쓴다.

**TARGET 함의.**
- **위반(1차 분석 V1과 같음).** `wf-verification/SKILL.md:36-77`에 `pnpm build`, `pnpm tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm audit`가 하드코딩되어 있다. `:27`은 첫 실패에서 멈춘다. TARGET에는 `package.json`이 없어 "실행된 대상 0개"가 통과로 읽힐 수 있다.
- **새 발견(D1을 고쳐도 남는 무동작).** 세 훅은 인자를 제대로 받더라도 모델에 결과가 닿지 않는 형태다.
  - `type-check.js:49-53`: `console.warn`(stderr) + 종료 코드 0.
  - `git-push-review.js:19-27`: `PreToolUse`에서 `console.log` + 종료 코드 0.
  - `suggest-compact.js:42-51`: stderr + 종료 코드 0.

  grid-fin 실측과 같은 형태다. 이 컴퓨터에서 직접 실험하지는 않았으므로 **추정**이지만, 1차 분석 D1의 수리 범위에 "출력 채널을 `additionalContext`(또는 차단이 필요하면 종료 코드 2)로 바꾼다"를 넣어야 한다.
- **가져올 것.** "결손은 실패" 규칙과 "실행 수 0 확인". 1차 분석 V1에 이미 있다. 이 연구가 보태는 것은 근거(도구 기본값이 실패를 숨기는 세 가지 실측)다.

### 16. Claude Code mods

**질문.** mods(플러그인 안의 TypeScript 함수 훅)는 무엇이고 하네스 설계를 어떻게 바꾸는가.

**핵심 발견과 근거.**
- **[외부]** 2026-10-01 공개, API는 early access("may change between releases without notice"). 기본이 실패 시 통과(fail-open)다. `prompt.submit`의 `origin.kind`를 엔진이 찍는다. `$.ui.status`·창·토스트, `$.model.classify`, 내장 시험 도구(`claude plugin test`)가 있다.
- **[외부]** 프로젝트·로컬 설정의 `PreToolUse`는 **마지막 mod가 `next`를 부른 뒤에** 실행된다. 사용자가 설치한 mod가 `tool.call`에 직접 답하면 설정 훅은 실행되지 않는다. 권한 규칙과 `PreToolUse`는 mod의 `$.fs`·`$.process` 호출에 적용되지 않는다.
- **[실험]** 입력 가리기 mod와 컨텍스트 모니터 mod를 만들어 적재·검사·시험했다(Windows 11, 2.1.304).
- **[외부, 비공식]** 커뮤니티 정리(확인 안 됨): 2.1.288부터 `PreToolUse` 셸 훅이 실패하면 막는 쪽으로 바뀌었다고 한다. 19절의 실험(2.1.310에서 기본 통과)과 어긋난다.

**SOURCE 결론.** **[판단]** 지금 하네스 본체를 mod로 옮기는 것은 이르다. 관문에 "다른 mod의 우회"를 위험으로 적는다. 상태바만 mod 선택지로 검토한다.

**TARGET 함의.**
- **무관(지금).** TARGET은 관문이 없으므로 mod 우회 위험이 아직 해당하지 않는다. 관문(1차 분석 G1·G2)을 넣을 때 "설정 훅은 mod가 건너뛸 수 있고 CI가 최종 확인"이라는 한계를 명세에 적어야 한다. TARGET에는 CI가 없다(P2).
- **선택지.** 상태바(1차 분석 G8)를 `statusLine` 설정 대신 mod의 `$.ui.status`로 만들면 사용자 상태 줄을 가리는 문제(18절)를 피한다. 이 세션 환경에 mod 작성 스킬(`plugin-authoring`)이 있다. 다만 early access라 배포 하네스의 기본값으로 두기에는 이르다.
- 결정적 시험 도구(`claude plugin test`)는 훅 판정 시험의 대안이지만 TypeScript로 옮겨야 한다. TARGET의 Node 훅에는 이미 `*.test.js` 선례가 둘 있다(`prettier-format.test.js`, `console-log-audit.test.js`).

### 17. 이슈 트래커 연동

**질문.** GitHub 닫기 키워드는 언제 동작하고, 레퍼런스는 이슈를 어떻게 다루는가.

**핵심 발견과 근거.** **[외부]** "The pull request must be on the default branch." 다른 브랜치를 향한 PR에서는 키워드가 무시되고 병합해도 이슈에 영향이 없다. 출처: <https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue>. `gh issue close --reason`, `gh issue view --json`의 옵션은 `gh` 2.102.0 도움말로 확인했다. 실제 원격 실험은 하지 않았다.

**SOURCE 결론.** **[판단]** 병합을 확인한 뒤 이슈가 열려 있으면 `gh issue close --reason completed`로 직접 닫는다. `Refs:`는 닫기 키워드가 아니다.

**TARGET 함의.**
- **위반(확인됨).** 1차 분석 D4(PR #55, base `experiment/harness-v2`, #47 OPEN)가 정확히 이 문서 조항의 사례다. 근거 강도가 가장 높은 축에 든다(공식 문서 + TARGET 실제 사례).
- `pr-body.md:61`은 `<!-- Closes #issue-number or Refs #issue-number -->` 주석 한 줄뿐이다. `flow-pr`에 `gh issue` 호출이 없다.
- deferred 지적이 로컬 보고서에만 남는다(`review-report.md:75-76`). SOURCE가 TARGET의 약점으로 직접 적었다(§3 표).

### 18. 실행 로그와 상태바

**질문.** 실행 로그에 무엇을 남기고, 상태 줄 설정은 어떻게 충돌하는가.

**핵심 발견과 근거.**
- grid-fin 실측(2차): 같은 형태의 세션 로거 기록 13,342건(15일)에서 `tool`이 100% `"unknown"`, `file` 0%였다. 원인은 `${CLAUDE_TOOL_NAME}`가 치환되지 않고 스크립트의 기본값 `process.argv[2] || 'unknown'`이 남은 것이다. 교훈: **기본값 대체가 실패를 조용한 값으로 숨긴다.** 값이 없으면 `null`로 쓴다.
- grid-fin 실측(2차): 훅 한 번 p50 44.6ms, 하루 평균 약 940회(최대 2,061회). 예산은 "1회 비용 × 발화 수"로 세운다.
- **[외부]** `statusLine`은 객체 하나라 높은 수준의 설정이 통째로 가린다(일반 규칙에서 읽은 해석이라고 SOURCE가 표시). 300ms 디바운스가 있고 실행 중 새 갱신이 오면 취소한다. `session_id`를 키로 한 5초 캐시 예제가 공식 문서에 있다.
- **[실험]** `uv run --script` 기동 중앙값 182ms, `python -I` 103ms(Windows).
- SOURCE가 TARGET을 직접 조사했다: 세션 로그에 세션 ID·판정·성공 여부·소요 시간이 없고 보존 장치가 없다. `deploy-harness.sh`가 `settings.json`을 통째로 복사하므로 프로젝트 범위가 사용자의 상태 줄을 가린다.

**SOURCE 결론.** **[판단]** 로그는 주 worktree 한 곳에 JSONL로 쓰고, 없는 값은 `null`, 90일 보존, 쓰기 실패는 판정을 바꾸지 않되 세션 시작 때 알린다. 상태바는 사용자·프로젝트 설정에 상태 줄이 없을 때만 설치한다.

**TARGET 함의.**
- **위반(같은 결함이 TARGET에서 재현됨).** `session-logger.js:11`의 `|| 'unknown'`. 최신 로그(`.claude/sessions/2026-11-30.jsonl`)의 마지막 줄도 `"tool":"unknown"`이다(이 문서 작성 중 확인). 1차 분석 D1의 2,364줄과 같다.
- **위반(수리 방법에 대한 교훈).** D1을 고칠 때 stdin 파싱이 실패하면 다시 기본값으로 떨어지게 만들면 같은 실패가 반복된다. 없는 값은 `null`로 쓰고, "기록이 기록하지 않는다"를 자기 검사 항목에 넣는다. `harness-audit.js`의 `memory-session-logger`(`:259`)는 파일 존재만 본다(**추정**: 본문 미확인).
- **위반(상태 줄).** `settings.json:2-5`가 추적되는 프로젝트 설정에 상대 경로 `statusLine`을 둔다. 배포 대상 프로젝트에서 사용자 상태 줄을 가린다. `status-line.sh`는 갱신마다 `node dev-context.js`를 실행하고 트랜스크립트 끝 200줄을 읽는다(research/18 §2.1). 300ms 디바운스 안에 끝나는지는 재지 않았다(**추정**).
- **위반(훅 예산).** `PostToolUse`에 매처 없는 로거가 모든 도구 호출마다 Node 프로세스를 띄운다(`settings.json:54-62`). 지금은 쓸모 없는 줄만 쓰므로 비용만 든다.
- **위반(보존).** 회전·보존 장치가 없다. worktree마다 흩어지고 worktree와 함께 사라진다(1차 분석 G7).

### 19. 하네스 배포와 설정 병합

**질문.** 하네스를 프로젝트에 어떻게 배포하고, Claude Code 설정 층과 worktree에서 훅은 어떻게 동작하는가.

**핵심 발견과 근거.**
- **[실험]**(Claude Code 2.1.310, Windows 11) **명령 훅의 기본은 실패 시 통과다.** 종료 코드 1, 예외, 실행 파일 없음이 모두 편집을 통과시켰다. `onFailure: "block"`(2.1.295 이상)을 주면 셋 다 막는다.
- **[실험]** 하위 폴더에서 시작한 세션은 저장소 루트의 `.claude/settings.json`도 `settings.local.json`도 읽지 않는다. 훅이 하나도 실행되지 않았다.
- **[실험]** `.git/info/exclude`는 모든 linked worktree가 함께 쓴다. worktree 전용 exclude는 git이 읽지 않는다.
- **[외부]** 설정 층: 배열은 합치고 훅은 층 사이에 병합한다. `.claude/settings.local.json`은 사용자와 Claude Code가 함께 쓰는 파일이다("다시 묻지 않음").
- **[외부]** 플러그인: 캐시는 사용자 단위, 스킬 이름에 이름공간이 붙고, `statusLine`은 줄 수 없다.
- SOURCE가 TARGET의 `deploy-harness.sh`를 직접 읽었다: `settings.json`을 합치지 않고 폴더째 덮는다. 무시 블록을 **추적되는 `.gitignore`**에 쓴다. 매니페스트에 해시가 없어 버전 고정 노릇을 하지 못한다. 무시 규칙을 쓰는 곳이 `.gitignore`와 `.git/info/exclude` 둘로 갈렸다. worktree 주입은 심볼릭 링크다.
- grid-fin(2차): 소유 자리 단위 JSON 3-way 병합, 공용 exclude 블록, "쓰는 주체를 둘로 만들면 어느 쪽이 옳은지 겨룬다"(S35), "하네스가 정하지 않은 설정을 소유하지 않는다"(S32).

**SOURCE 결론.** **[판단]** 훅 등록은 `.claude/settings.local.json`에 하네스 항목만 지우고 다시 넣는다. 갱신은 설치본 해시가 매니페스트와 같은 파일만 교체한다(3-way 병합을 대체). worktree 주입은 복사다. 차단 훅에만 `onFailure: "block"`을 단다.

**TARGET 함의.**
- **위반(설정 덮어쓰기).** `deploy-harness.sh`가 `.claude/`를 rsync로 덮는다. 대상 프로젝트의 `settings.json`에 있던 사용자 훅·권한은 백업(`.harness-backups/`)에만 남는다. `settings.local.json`만 보존한다(`:35`, `:383`).
- **위반(무시 규칙 두 곳).** `deploy-harness.sh:200-266`은 추적되는 `.gitignore`에, `provision.sh:144`는 공용 `.git/info/exclude`에 쓴다.
- **위반(링크 주입).** `provision.sh:87`의 `ln -s`(1차 분석 P6, 이슈 #45·#49의 원인).
- **위반(해시 없는 매니페스트).** 1차 분석 P1과 D3(루트가 src에서 조용히 표류).
- **관문 도입 때의 전제.** TARGET이 차단 훅(G1·G2)을 넣으면 `onFailure: "block"` 없이는 Node가 없거나 스크립트가 예외로 끝날 때 조용히 통과한다. 이 컴퓨터는 2.1.332라 쓸 수 있다. 반대로 지금의 알림·포맷 훅에는 달면 안 된다(실패가 편집을 막게 됨).
- **하위 폴더 문제.** TARGET 저장소에서 `src/`를 cwd로 세션을 열면 루트 설정의 훅이 없을 수 있다. SOURCE 실험은 Windows이고 macOS는 확인되지 않았으므로 **추정**이다. 확인 방법: `cd src && claude -p` 후 `.claude/sessions/`에 줄이 생기는지 본다.

### 20. CI: GitHub Actions

**질문.** PR 워크플로는 무엇을 체크아웃하고 언제 다시 도는가.

**핵심 발견과 근거.** 모두 **[외부]** 문서(실제 원격 실행은 하지 않았다고 SOURCE가 밝힘).
- `pull_request`의 기본 체크아웃은 PR 헤드가 아니라 **시험 병합 커밋**이다. 병합 충돌이 있으면 워크플로가 아예 돌지 않는다.
- `fetch-depth` 기본값은 1이다.
- 기본 `types`는 `opened`·`synchronize`·`reopened`다. 기준 브랜치가 앞서가도 다시 돌지 않는다. 브랜치 보호의 "Require branches to be up to date"가 헤드 갱신을 강제한다.
- fork PR에는 `GITHUB_TOKEN` 말고 비밀이 전달되지 않는다. 기본 토큰은 워크플로가 있는 저장소만 읽는다.

**SOURCE 결론.** **[판단]** CI는 결정적 검사만 다시 실행한다. PR 헤드를 전체 이력으로 체크아웃한다.

**TARGET 함의.**
- **위반(부재).** `.github/`가 없다(1차 분석 P2).
- TARGET의 CI는 SOURCE보다 훨씬 단순하다: 비공개 의존이 없고, 실행할 것은 이미 있는 Node·bash 시험이다(`src/.harness/scripts/*.test.js` 7개, `src/.claude/scripts/hooks/*.test.js` 2개, `scripts/deploy-harness.test.sh`, `status-line.test.sh`, `i18n-check.js`). uv·비공개 원본·저장소 설정 읽기 절은 **무관**하다.
- 가져올 주의점 두 가지: ① diff 기반 검사를 넣으면 `fetch-depth: 0`이 필요하다. ② TARGET은 `experiment/harness-v2`처럼 기본 브랜치가 아닌 곳으로 PR을 보내므로 워크플로의 `pull_request.branches`에 그 브랜치를 넣어야 돈다.

---

## 2. design/overview.md가 보태는 추론

명세만으로는 보이지 않던 "왜"를 모았다. 모두 **[판단]**이고, 괄호는 근거가 된 연구다.

| # | 추론 | TARGET과의 관계 |
|---|---|---|
| O1 | **SOURCE는 TARGET을 레퍼런스로 삼아 "가져올 것 6개 / 바꿀 것 16개"를 적었다**(§11). 가져올 것: 상태 머신 CLI의 설계(전이표, 보호 필드, 원자적 쓰기, 테스트), Claude↔Codex 교환 계약, Codex 리뷰 어댑터(새 리뷰 파일 식별, 재시도 상한, 신뢰 경계), `evidence-not-available` FAIL, worktree 격리와 sync-back, 스펙 분할 권고 기준 | TARGET이 **지켜야 할 자산** 목록이다. 리팩터링 때 이 여섯은 건드리지 않는 편이 안전하다 |
| O2 | 리뷰어는 판정을 내지 않고 `findings[]`와 `questions_for_user[]`만 낸다. 판정은 CLI가 계산한다(§5.1). 리뷰 결과는 "신뢰할 수 없는 LLM 출력"으로 취급한다 | 1차 분석 R1·R2의 원리. TARGET은 TRUST BOUNDARY 규칙은 있으나 판정은 리뷰어가 쓴 `- Decision:` 줄을 믿는다 |
| O3 | 승인 대상(`plan.md`)과 진행 기록(`progress.md`)을 나눈 이유는 "진행을 기록해도 승인이 깨지지 않게"다(§5.3) | TARGET은 plan 체크박스가 둘을 한 파일에 섞는다(S3). 해시 결합(S1)을 넣기 전에 풀어야 하는 선행 조건이다 |
| O4 | 재리뷰는 직전 승인본과의 차이와 그 영향만 본다. 반박한 지적은 "처리된 지적"으로 다음 리뷰에 넘긴다(§5.1, §6) | 1차 분석 R5. TARGET은 PR #55의 spec-decisions가 "처리된 지적" 역할을 스펙에서만 한다 |
| O5 | 재리뷰 상한은 NOT READY 수로 세고(스펙·계획 5, 작업·검증 3), **질문만의 NOT READY는 세지 않는다**. 상한에 닿으면 사람 입력이 있어야 다음 리뷰가 실행된다(§5.1) | TARGET 상한은 3회 루프(`harness-guide.md` 설정 키 표)이고 질문 채널이 없다 |
| O6 | 훅은 허용과 거부만 쓴다. `"ask"`는 쓰지 않는다. "관문을 넘는 길은 기록되는 절차 하나"(§10) | G1·G2를 넣을 때의 설계 원칙. Codex는 `ask`를 지원하지 않는다는 조사(10절)도 근거다 |
| O7 | 훅은 요약과 경로만 알린다. 문서 본문은 넣지 않는다. 세션 시작 알림은 알릴 것이 없어도 항상 내고 20줄을 넘지 않는다(§15) | "알림이 없으면 설치를 의심하라"는 안전 문구와 짝이다. TARGET의 D1(훅이 조용히 죽어 있음)을 이 장치가 드러냈을 것이다 |
| O8 | 하네스는 도입할 때 지침 파일에 **5줄 안내**만 넣고 이후에는 고치지 않는다(§15, REQ-CTX-026) | TARGET의 1,820줄과 가장 큰 대비. 02절 연구의 직접 적용 |
| O9 | 스킬은 작성·대화·CLI 호출 순서만 담고, 결정적 동작은 모두 상태 CLI가 한다. 서브에이전트를 정의하지 않는다(§19) | TARGET은 반대(스킬 본문이 게이트·커밋·상태 전이를 지시). 1차 분석이 "도입하지 않을 것"으로 분류했고 타당하다. 다만 **긴 SKILL.md의 원인**이 여기 있다: 결정적 절차를 산문으로 적으니 `flow-impl`이 472줄이 된다 |
| O10 | 하네스 자체 개발은 "직전 릴리스를 고정해 쓴다. 개발 중인 코드의 버그가 그 버그를 고치는 작업을 막지 않게"(§12.4) | TARGET의 self-sync는 반대다(개발 중인 src를 루트에 덮음). D3과 "review-engine-select 리뷰가 PR #55 이전 루트 스킬로 실행됐다"(1차 분석 §3)가 그 결과다 |
| O11 | 관문의 비용과 효과를 재려고 PR 본문에 토픽 통계(단계별 리뷰 횟수, 반려·되돌아감 횟수, 소요 시간)를 남긴다(§9) | TARGET에는 NOT READY 횟수를 손으로 세어야 했다(1차 분석 부록). 리뷰 회차 수를 PR 본문에 남기는 것은 비용이 거의 없다 |
| O12 | 로컬 상태에 잠금을 쥐는 범위: 긴 외부 실행(리뷰어, 테스트) 동안에는 쥐지 않고, 결과를 적용할 때 실행 번호·대상 해시를 다시 확인한다(§14.3) | 1차 분석 S2(`mkdir` 잠금)를 넣을 때의 범위 규칙 |

---

## 3. SOURCE가 스스로 인정한 미해결 위험 중 TARGET이 공유하는 것

open-issues.md의 과제 32개 중 31개가 resolved다. 열린 것은 B-11 하나다. 그러나 research 문서의 "확인하지 못한 것"과 overview의 단서 조항에 남은 위험이 더 있다.

| # | SOURCE가 인정한 위험 | 출처 | TARGET 공유 여부 |
|---|---|---|---|
| U1 | **관문의 비용과 효과를 측정하지 못했다.** 리뷰·승인 관문이 늘리는 시간·토큰과 줄이는 재작업을 재는 방법이 없다. "구현 뒤 몇 개 토픽을 진행해 본 다음 정한다" | open-issues B-11(open) | **공유.** TARGET은 NOT READY 30·21·9회라는 비용 기록이 이미 있는데도 측정 틀이 없다. 토큰·비용은 SOURCE도 "각 도구의 사용량 기록에서 따로 가져와야 한다"로 남겼다 |
| U2 | 리뷰 시간의 최악값이 크다(시도마다 20분, 재시도 2회, 최악 약 61분). 총 시간 예산과 작업별 리뷰의 선택 적용은 측정 뒤로 미뤘다 | B-11의 2026-10-28·29 항목(결정 0160·0162) | **공유(반대 방향).** TARGET은 120초에 재시도 없음(1차 분석 R10). 어느 쪽이 맞는지 양쪽 다 실측이 없다 |
| U3 | 교차 모델 리뷰(작성 Claude, 리뷰 Codex)가 맹점을 줄인다는 효과를 실증 자료로 확인하지 않았다 | research/08 §5 | **공유.** TARGET의 전제이기도 하다. review-engine-select가 Claude·agy 엔진을 넣으면 이 전제가 약해진다 |
| U4 | 실증 연구의 표본이 작고 결과가 엇갈린다. 2607.27250은 심사 중이다 | research/README "신뢰도와 한계", research/02 §4 | **공유.** 이 문서의 최상위 교훈(상시 컨텍스트 축소)이 이 연구에 기댄다 |
| U5 | 로컬 차단은 우회할 수 있다. 훅이 아예 시작되지 못하거나, 하위 폴더에서 세션을 시작하거나, 스크립트 안에서 커밋하거나, 다른 mod가 먼저 답하면 관문이 없다. CI가 최종 확인이다 | open-issues A-2, overview §10, research/16 §5.2, research/19 §4.3 | **공유하고 더 나쁨.** TARGET은 로컬 차단도 CI도 없다 |
| U6 | 사람 입력의 출처 판정이 **비공식 트랜스크립트 형식**에 기댄다. 읽지 못하면 "출처 미확인"으로 표시하고 쓴다 | research/10 §9.3, overview §5.2 | **무관.** TARGET은 AskUserQuestion 응답을 사용자 입력으로 본다(1차 분석 §5) |
| U7 | 실험이 거의 모두 Windows 11이다. macOS에서의 동작(훅 cwd, `cd` 지속, 하위 폴더 시작, worktree 이동, mods)은 확인하지 않았다 | research/10 §8·§10.3·§12.2, 13 §3, 16 §6.3, 19 §5 | **공유(TARGET에 더 중요).** TARGET은 macOS 전용이다. SOURCE 실험을 TARGET에 옮길 때는 macOS에서 다시 확인해야 한다 |
| U8 | Claude Code가 자주 바뀐다. 조사 중에도 2.1.296 → 2.1.310으로 올랐고, 커뮤니티 정리에 따르면 2.1.288에서 훅 실패 처리가 바뀌었을 수 있다(미확인). mods는 early access다 | research/16 §5.3·§7.4, 19 | **공유.** TARGET의 D1(없는 환경 변수)은 플랫폼 계약을 확인하지 않고 쓴 결과다. 이 컴퓨터는 이미 2.1.332다 |
| U9 | 토픽은 한 머신에서만 진행한다. 상태 파일과 사본을 모두 잃으면 재진입해 관문을 다시 거친다 | overview §14, 결정 0048 | **공유.** TARGET도 `dev-context.json`이 로컬이다. worktree teardown 때 sync-back에 기대는 점이 추가 위험이다 |
| U10 | 0으로 끝난 부분 보고서처럼 실행 중단을 가를 수 없는 경우가 남는다 | overview §20.2(결정 0161) | **공유하고 더 나쁨.** TARGET은 종료 코드와 출력 마지막 줄을 에이전트가 읽는다 |
| U11 | 스킬 모음의 효과를 측정한 자료가 없다 | research/12 §10 | **공유.** TARGET 스킬 46개에도 효과 측정이 없다(`eval-harness` Codex 스킬이 있으나 적용 범위는 확인하지 않음, **추정**) |
| U12 | 단계 사이에 결정이 유실된다(mattpocock #341, 열림). 문구만으로는 풀리지 않는다 | research/12 §6 | **공유.** TARGET의 spec → plan → impl 사이에는 Goal ID 추적이 없다(1차 분석 V3) |

SOURCE는 2026-10-30에 얼렸고 구현 저장소는 `v0.1.0` 이전이다. 즉 **SOURCE의 설계는 한 번도 실제 토픽을 처리해 본 적이 없다.** TARGET은 실제 토픽 이력(PR #55까지)이 있다. SOURCE의 결론 중 실증된 것은 research의 [외부]·[실험]뿐이고, 관문 체계 전체의 효과는 미검증이다.

---

## 4. TARGET에 적용할 교훈 (우선순위 순)

근거 강도: **강** = 공식 문서나 측정 연구가 있고 TARGET에서 같은 현상을 확인함. **중** = 외부 근거가 있으나 TARGET에서 간접 확인이거나, SOURCE 실험이 다른 OS임. **약** = SOURCE나 제3자의 판단, 측정 없음.

| 순위 | 교훈 | 근거 강도 | TARGET 현재 (file:line) | 구체 변경 |
|---|---|---|---|---|
| 1 | **훅은 stdin JSON을 읽고, 없는 값을 기본값으로 숨기지 않는다. 모델에 알릴 것은 `additionalContext`로 낸다** | **강.** 공식 훅 계약 + grid-fin 13,342건 100% `unknown` + TARGET 2,364줄 전부 `unknown`(오늘 로그도 같음) | `settings.json:41,50,58,89`(없는 환경 변수). `session-logger.js:11`(`\|\| 'unknown'`). `type-check.js:49-53`, `git-push-review.js:19-27`, `suggest-compact.js:42-51`(종료 코드 0 + stdout/stderr라 모델에 닿지 않음, 추정). `settings.json:59`(`timeout: 10000`초). `suggest-compact.js:16`(틀린 환경 변수 이름) | 1차 분석 D1에 네 가지를 더한다. ① 값이 없으면 `null`을 쓰고 한 줄 경고를 남긴다. ② 알림 훅 3종의 출력을 `hookSpecificOutput.additionalContext` JSON으로 바꾼다. ③ `timeout`을 10으로 고친다. ④ 세션 ID와 cwd를 stdin의 `session_id`·`cwd`에서 읽는다. 실제 훅 입력 fixture로 시험한다(`*.test.js` 선례 있음) |
| 2 | **상시 로드에서 저장소 개요·중복·시점 한정 안내를 뺀다. 남기는 것은 코드에서 알 수 없는 관례뿐이다** | **강.** ETH ICLR 2026(개요는 효과 없음, 비용 +20% 이상) + 공식 문서 200줄 권고와 "`@`는 컨텍스트를 줄이지 않는다" + TARGET에서 개요가 실제와 어긋난 3건 확인. 단, 연구 표본은 작다(U4) | 상시 1,820줄·84.6KB(§0). `harness-guide.md:9-53`(트리), `:88-109`(에이전트·훅 표), `:141-212`(Codex 리뷰 항목, contracts와 중복), `:254-377`(graphify 124줄). 어긋남: `:47`(17 vs 16), `:41`(8 vs 9), `:88-99`(8 vs 11) | `harness-guide.md`를 관례만 남긴 60줄 안팎으로 줄인다(질문 규칙, 버전 증가 규칙, 설정 키 조회 명령, 문서 지도). 트리·표·graphify·Codex 리뷰 항목은 `docs/` 아래 참조 문서로 옮기고 경로만 남긴다. 1차 분석 G4의 범위를 graphify 절에서 가이드 전체로 넓힌다 |
| 3 | **`.claude/rules`에 `paths`를 쓴다** | **강.** 공식 문서의 조건부 로드 동작. TARGET에서 `paths` 0건 확인 | `src/.claude/rules/common/*.md` 5개 모두 1-3행에 `version`만 있음. 합계 770줄·42.5KB | `prompt-authoring.md`와 `component-boundaries.md`에 `paths: [".claude/**/*.md", ".codex/**/*.md", ".harness/**/*.md", "src/**/*.md"]`를 준다(컴포넌트 편집 때만 로드). `performance.md`는 삭제 후보다(4.5·4.6·4.7 모델 표는 시점 한정 정보). `CLAUDE.md:37-38`의 TypeScript 규칙 가져오기는 배포 대상의 스택에 따라 넣게 하고 TARGET 자신에서는 뺀다. 전후를 `/context`로 잰다 |
| 4 | **리뷰 결과를 리뷰한 문서 버전에 묶는다** | **강.** GitHub `commit_id`, Gerrit patchset SHA, b4 patch-id가 모두 같은 원리 + TARGET은 파일명 정렬 | 1차 분석 R4·S1의 위치 그대로(`flow-spec/SKILL.md:62,230`, `dev-context.js:145-155`) | 1차 분석 R4·S1을 그대로 진행한다. 이 문서가 보태는 것은 근거와 선행 조건이다: plan 체크박스(`flow-impl/SKILL.md:334-373`)를 해시에서 빼거나 완료 기록을 plan 밖으로 옮긴 뒤에 넣는다(O3) |
| 5 | **닫기 키워드는 기본 브랜치로 가는 PR에서만 동작한다. 병합 확인 뒤 직접 닫는다** | **강.** GitHub 공식 문서 원문 + TARGET 실제 사례(#47 OPEN) | `pr-body.md:61`(주석 한 줄). `flow-pr`·`flow-done`에 `gh issue` 호출 0건 | `flow-done`에 "병합 확인 → 이슈가 열려 있으면 `gh issue close --reason completed --comment <PR 링크>`"를 넣는다(1차 분석 P4). base가 기본 브랜치가 아닐 때는 PR 본문에 `Closes` 대신 `Refs`를 쓰게 한다 |
| 6 | **차단은 결정적 판정으로만 하고, 차단 훅에는 `onFailure: "block"`을 단다** | **중.** 공식 문서(CLAUDE.md는 맥락이지 강제가 아님)는 강함. 기본 fail-open은 SOURCE 실험(Windows, 2.1.310)이고 커뮤니티 정리와 어긋나는 미확인 정보가 있음(U8) | 차단 훅 0건. `git-push-review.js:27`은 항상 0. phase 게이트는 LLM이 표를 읽어 판정(`flow-impl/SKILL.md:82-96`) | ① `dev-context.js`에 게이트 판정 명령을 두고(종료 코드 3 = 거부, 1차 분석 S5) 스킬은 그 결과만 따른다. ② G2의 최소판(`push --force`, `--amend`, `gh pr merge`)을 종료 코드 2로 막고 `onFailure: "block"`을 단다. ③ macOS·2.1.332에서 "훅 스크립트를 일부러 깨뜨렸을 때 통과하는지"를 먼저 실험한다. ④ 알림·포맷 훅에는 달지 않는다 |
| 7 | **리뷰어는 읽기 전용으로 실행하고 상태를 쓰지 않는다** | **중.** Anthropic "만든 쪽이 자기 작업을 채점하지 않는다"와 Spec Kit `analyze`(읽기 전용)는 외부 근거. 판정을 CLI가 계산하는 것은 SOURCE 판단 | `adapter-codex-review/SKILL.md:120-128`(`-s workspace-write`, 120초). `.codex/skills/plan-review/SKILL.md:129-130`(리뷰어가 `update-state`) | review-engine-select G2가 이미 다룬다. 보탤 것: `codex exec --sandbox read-only -o <파일>`로 출력을 받아 어댑터가 보고서를 쓰면 `workspace-write`가 필요 없다. `--output-schema`를 쓰면 `- Decision:` grep(1차 분석 R2)도 사라진다. codex-cli 0.172.0에서 옵션을 먼저 확인한다 |
| 8 | **결정형 지적은 사용자 질문으로 넘긴다(clarify 관문)** | **중.** Spec Kit `clarify`가 외부 선례. 수렴 효과는 측정되지 않았으나 TARGET의 비수렴 기록(30·21·9회)이 문제를 확인함 | 1차 분석 R1 위치 그대로(`contracts/spec-review.md:52-64`, `review-reflection.md:101-103`) | 1차 분석 R1. 보탤 것(O5): 질문만 있는 회차는 상한에서 빼고, 상한에 닿으면 R7 보고에 grid-fin의 두 갈래 진단("고쳤는데 같은 지적 → 스펙 분할을 검토", "고칠 것 없이 반복 → 리뷰어 오탐·낡은 입력을 의심")을 문구로 넣는다 |
| 9 | **Codex용 AGENTS.md는 리뷰어에게 필요한 것만 담고, 스킬은 Codex가 찾는 위치에 둔다** | **중.** Codex 32 KiB 한도와 `.agents/skills` 탐색은 공식 문서. TARGET에서 스킬 로드 누락이 실제로 있었는지는 미확인 | `src/AGENTS.md` 390줄·21,928B(한도의 67%)이고 절 구성이 `harness-guide.md`와 같음. `:32-74`, `:108-129`, `:274-390`은 Codex 리뷰에 불필요. 스킬은 `.codex/skills/`(`harness-guide.md:143-147`가 자동 로드 안 됨을 인정) | AGENTS.md를 "프로젝트 개요 + 언어 블록 + 리뷰 계약 경로 + 스킬 위치" 정도로 줄인다(`flow-init` Step 4의 템플릿을 고침). 스킬 위치는 review-engine-select G4(`.agents/skills`)로 옮긴다. 교차 검증: Codex에서 스킬 없이 실행했을 때와 결과 형식이 같은지 본다 |
| 10 | **사용자 진입 스킬에 `disable-model-invocation: true`를 달고, 스킬 간 위임은 Skill 도구 호출로 쓴다** | **중.** mattpocock #426(실제 실패)과 v1.3.0의 수정이 외부 근거. 효과 측정은 없음(U11) | `flow-*` 13개에 `user-invocable: true`만 있음. `disable-model-invocation` 0건. 위임 문구 "Load … and follow"(`component-boundaries.md:39-44`), Skill 도구 문구 0건 | ① 부작용이 큰 진입 스킬(`flow-pr`, `flow-done`, `flow-worktree`, `flow-init`, `flow-setup`)에 `disable-model-invocation: true`. ② 위임 문구는 한 곳(`flow-spec` → `wf-brainstorming`)에서 먼저 "Call the Skill tool with …"로 바꿔 보고 로드 누락이 줄어드는지 확인한 뒤 넓힌다. `references/*.md`처럼 스킬이 아닌 파일은 Read 지시를 유지한다 |
| 11 | **배포는 사용자 설정을 덮지 않고, 무시 규칙은 한 곳에만 쓰고, worktree 주입은 복사한다** | **중.** 설정 층 병합 규칙은 공식 문서. 공용 exclude 동작은 SOURCE 실험(Windows). 해시 매니페스트와 "하네스 항목만 교체"는 SOURCE·grid-fin 판단. TARGET에서 D3·#45·#49로 피해 확인 | `deploy-harness.sh`(폴더째 rsync, `:200-266` `.gitignore` 블록). `provision.sh:87`(`ln -s`), `:144`(공용 exclude). `settings.json:2-5`(프로젝트 `statusLine`) | 1차 분석 P1·P6. 보탤 것: ① `statusLine`을 배포 `settings.json`에서 빼고 `/flow-setup`이 사용자 상태 줄이 없을 때만 넣는다. ② self-sync는 "직전 릴리스 고정" 원칙(O10)에 맞춰, 진행 중 토픽이 있으면 경고한다. ③ 무시 규칙을 `.gitignore` 한 곳으로 정한다(TARGET은 `.claude`를 추적하지 않는 구성이므로) |
| 12 | **최소 CI를 둔다: 있는 시험, 숨은 유니코드, 지침 파일 크기, 가이드와 실제의 대조** | **중.** 공격 사례 3건(Pillar, AIShellJack 84%, TrapDoor)은 외부 근거이고 TARGET은 지침 파일 배포자. 현재 숨은 문자 0건 확인 | `.github/` 없음. `harness-audit.js`에 크기·유니코드 검사 없음(추정) | 1차 분석 P2. 보탤 것: 워크플로의 `pull_request.branches`에 `experiment/harness-v2`를 넣는다. 크기 검사 기준은 Codex 32 KiB(실패), Claude 파일당 200줄(경고). 02절의 어긋남 3건을 잡는 개수 대조 검사를 `i18n-check.js` 방식으로 만든다 |
| 13 | **세션 시작 알림에 기준 시각과 "이전 알림은 지난 상태"를 넣고, 손상은 한 줄로 알린다** | **중.** 재개·압축 뒤 지난 알림이 남는 것은 SOURCE 실험(Windows, `claude -p`). 크기 한도와 `compact` 매처 권고는 공식 문서 | `session-start.js:25-34`(시각 없음), `:37-39`(오류 무시), `:11`(`PWD`) | 1차 분석 G3에 추가: 첫 줄 `[harness] <ISO 시각> — 이전 [harness] 알림은 지난 상태`. 토픽이 없어도 한 줄을 낸다(알림이 없으면 훅 고장을 의심할 수 있게, O7). JSON 파싱 실패는 한 줄 오류로 낸다 |
| 14 | **결정과 거절을 추적되는 곳에 남긴다** | **중.** MADR은 널리 쓰이는 형식이나 효과 측정은 없음. "에이전트가 같은 대안을 다시 제안한다"는 TARGET의 재제기 문제와 일치 | `docs/decisions/` 없음. 결정은 git-ignored `docs/_local`과 메모리 | 1차 분석 P3. 보탤 것: 1차 분석 §5 "도입하지 않을 것" 표를 첫 ADR(또는 `docs/decisions/out-of-scope.md`)로 옮긴다. mattpocock `.out-of-scope/`의 형식(개념, 이유, 과거 요청)을 쓴다 |
| 15 | **긴 진입 스킬에서 결정적 절차를 스크립트로, 일부 경우만 필요한 내용을 references로 뺀다** | **약~중.** progressive disclosure는 Anthropic 컨텍스트 글과 mattpocock 방법론의 권고. 측정은 없음 | `flow-init` 495줄·52.5KB, `flow-impl` 472줄·35.4KB, `flow-spec` 291줄, `flow-docs` 267줄. `flow-impl`은 `references/`가 없음 | `flow-impl`부터: Step 8(커밋)·9.5(체크박스 동기화)·10(상태 갱신)의 결정적 부분을 `dev-context.js` 하위 명령이나 스크립트로 옮기고, 배치 모드(`:388-405`)를 `references/batch.md`로 뺀다. `flow-spec`의 `references/review-reflection.md` 분리가 선례다 |
| 16 | **RED 확인의 증거를 한 줄 남기고, 환경 확인용 기존 테스트를 함께 돌린다** | **중.** SOURCE 실험(임시 worktree가 잘못된 이유로 실패)은 재현 가능한 형태. TARGET 자신에는 테스트 러너가 없어 배포 대상에서만 의미 | `tdd-specialist.md:58-64`(지시뿐). `flow-impl/SKILL.md:258`(`evidence-not-available` 규칙은 있음) | tdd-specialist 완료 보고에 "RED 명령, 실패 메시지 첫 줄, 같은 실행에서 통과한 기존 테스트 이름"을 요구하고, 없으면 `flow-impl` Step 7이 기존 규칙으로 FAIL 처리한다. 바꿔 끼우기 장치는 넣지 않는다 |
| 17 | **모델이 바뀌면 지침을 다시 줄인다** | **약.** Anthropic의 권고 문장 하나. 측정 없음 | `prompt-authoring.md`(Opus 4.7 전제), `performance.md:13-15`(4.5·4.6·4.7) | 모델 이름이 든 규칙에 확인일을 적고, 주 모델이 바뀔 때 `harness:audit`가 "모델 전제 규칙 재검토"를 항목으로 내게 한다 |
| 18 | **관문 비용을 PR에 남긴다** | **약.** SOURCE 판단(B-11은 SOURCE도 미해결) | 리뷰 회차 수를 손으로 세어야 함(1차 분석 부록) | `flow-pr`이 PR 본문에 "spec 리뷰 N회 / plan 리뷰 M회"를 한 줄 넣는다. `spec-review-*.md` 파일 수로 계산할 수 있다 |

### 순서에 대한 한 줄

1 → 2·3은 서로 독립이고 모두 비용이 낮다. 1이 6·13의 전제다. 4는 1차 분석의 review-binding 토픽 그대로다. 2·3·9는 한 토픽("context-diet")으로 묶을 수 있고, 전후를 `/context`로 재면 U1·U4(측정 부재)를 TARGET에서 직접 줄인다.

---

## 5. 근거가 약하거나 TARGET에 맞지 않는 결론

| SOURCE 결론 | 약한 이유 / 맞지 않는 이유 |
|---|---|
| **AGENTS.md 단일화, CLAUDE.md 금지**(research/01·08, 결정 0001) | 근거는 "관리 비용을 줄인다"는 SOURCE 판단이다. 대가로 CI 금지 검사, 개인 `CLAUDE.local.md` 위험, 프로젝트 단위로 강제할 수 없는 설정, `InstructionsLoaded` 감사 불가를 떠안는다(research/08 §3이 직접 나열). TARGET은 Claude 전용 내용(`@` 가져오기, `.claude/rules`)이 많고 Codex는 리뷰어뿐이다. 두 파일을 두되 **내용을 다르게**(교훈 9) 하는 편이 맞다 |
| **"지침 파일은 효과가 없다"로 읽기** | SOURCE 스스로 금지한 해석이다. ETH 결과는 통계적으로 유의하지 않고, Lulla et al.은 시간 -28.64%를 보고했으며 정확성은 재지 않았다. 유효한 결론은 "개요와 중복은 비용만 늘린다"까지다. TARGET의 관례 규칙(질문 도구, zsh 구문, 커밋 정책)을 지울 근거가 아니다 |
| **교차 모델 리뷰의 효과**(research/08 §5) | SOURCE가 "실증 자료로 확인하지 않았다"고 명시했다. TARGET도 같은 전제 위에 있다. 리뷰 엔진 선택(review-engine-select)의 우열을 이 근거로 정할 수 없다 |
| **"에이전트는 Reference와 How-to를 소비하므로 이유는 ADR로 분리"**(research/05) | SOURCE가 "작성자 판단이며 실증 근거는 없음"이라고 적었다. ADR 도입(교훈 14)의 근거는 이것이 아니라 재제기 문제다 |
| **Markdown보다 JSON을 모델이 덜 함부로 고친다**(research/04) | Anthropic의 경험적 관찰이고 측정이 아니다. TARGET의 plan 체크박스를 옮길 이유는 이 관찰이 아니라 해시 결합과의 충돌(O3)이다 |
| **ExecPlan "7시간 넘게 작업"**(research/04) | 사례 소개이며 "보관된 레시피"다. 설계 근거로 쓰기 어렵다 |
| **System One 모델(jev, laya)**(research/14) | 수치가 모두 개발사·개발자 주장이고 SOURCE는 실행하지 않았다. SOURCE 스스로 1차 범위에서 뺐다. TARGET에 무관하다. 원칙 하나("확률 판정은 차단에 쓰지 않는다")만 가져온다 |
| **mods로 하네스를 옮기기**(research/16) | early access, fail-open, 다른 mod의 결함이 관문을 끌 수 있음. SOURCE도 "이르다"고 결론냈다. TARGET은 상태바 선택지로만 본다 |
| **mattpocock의 스타 수와 "토큰 63% 감소"**(research/12) | SOURCE가 스타 수는 검증 신호가 아니라고 적었고 63% 주장은 원 출처를 찾지 못했다. 효과 측정이 없다. 가져올 것은 실제 실패에서 나온 수정(#426 → Skill 도구 문구)뿐이다 |
| **네이티브 질문 UI 거절**(mattpocock `.out-of-scope/`) | 한 사람의 취향이다. TARGET은 반대 규칙(`harness-guide.md:135`, 사용자 메모리 "질문은 AskUserQuestion으로")을 실제 사용 경험으로 정했다. TARGET의 규칙을 유지한다. 다만 열린 탐색 질문(`wf-brainstorming`)에서 객관식이 답을 좁히는지는 TARGET이 직접 볼 만한 관찰점이다 |
| **uv 기반 Python, Windows 대응, PowerShell 훅, BatBadBut 방어**(research/15 §6, 결정 0020) | TARGET은 Node·Bash와 macOS가 전제다. `prettier-format.js:29-47`에 이미 Windows 분기가 있으나 범위를 넓힐 이유가 없다 |
| **SOURCE 실험 결과를 TARGET에 그대로 옮기기** | 실험 환경이 Windows 11이다(U7). 특히 ① 하위 폴더에서 시작하면 설정을 읽지 않음, ② Bash `cd`가 명령마다 되돌아감, ③ 훅 프로세스의 작업 폴더, ④ 기본 fail-open은 macOS·2.1.332에서 다시 확인한 뒤에 설계 근거로 써야 한다. ④는 커뮤니티 정리(2.1.288 변경설)와도 어긋난다 |
| **JUnit 해석기, 파일 바꿔 끼우기, 깨짐 선언**(research/13·15) | 실험 자체는 탄탄하지만 TARGET은 테스트 러너가 없는 Markdown 중심 저장소다. 1차 분석의 "도입하지 않을 것"이 맞다. "결손은 실패"와 "실행 수 0 확인" 두 규칙만 가져온다 |
| **oasdiff, 계약 호환성 검사**(research/07) | TARGET에 API 계약이 없다 |
| **CI의 uv·비공개 원본 인증·fork PR 비밀·저장소 설정 읽기**(research/20) | TARGET의 CI는 저장소 안의 Node·bash 시험만 돌린다. 문서 조사만 했고 실제 원격 실행은 하지 않았다고 SOURCE가 밝혔다 |
| **통과한 리뷰 보고서를 승인본과 함께 커밋**(결정 0050) | 조사에서 같은 관례를 찾지 못했다고 SOURCE가 적었다(research/11 §3의 4). TARGET은 리뷰 산출물을 git-ignored로 두고 PR 본문에 요약만 남기는 편이 기존 구조와 맞다 |
| **리뷰어 시간 상한 20분, 재시도 2회**(결정 0079·0082) | SOURCE도 측정 뒤로 미룬 값이다(U2). TARGET의 120초가 짧다는 것(1차 분석 R10)은 맞지만 20분이 옳다는 근거는 없다. TARGET의 실제 리뷰 소요 시간을 재서 정한다 |
| **SOURCE 설계 전체의 효과** | 구현 저장소가 `v0.1.0` 이전이라 실제 토픽을 처리한 기록이 없다. 관문 체계의 비용·효과는 SOURCE도 열린 과제로 둔다(B-11). TARGET이 도입할 때는 관문 하나씩, 전후를 재면서 넣는다 |

---

## 6. 이 문서가 확인하지 못한 것

- SOURCE의 인용 URL을 다시 열어 보지 않았다. 논문 수치와 공식 문서 문장은 SOURCE의 기록을 옮긴 것이다.
- `decisions/`(결정 기록 약 160건)와 `specs/`, `reference/`는 읽지 않았다. overview와 open-issues의 인용으로만 보았다.
- TARGET에서 실험하지 않은 것: 종료 코드 0 훅의 stdout·stderr가 모델에 닿는지(교훈 1의 ②), 하위 폴더 시작 때 훅 유무(19절), 기본 fail-open(교훈 6), `status-line.sh` 실행 시간, `suggest-compact.js`의 세션 ID 대체 동작.
- `harness-audit.js`의 각 검사 본문과 `.codex/skills/eval-harness`의 범위는 제목과 ID만 보았다.
- 루트 배포 사본(`.claude/`, `.harness/`)과 src의 차이는 1차 분석 D3에 기대고 다시 대조하지 않았다. 상시 로드량은 src 기준이다.
- TARGET 세션 기록에서 "스킬 로드 누락"(교훈 10)이 실제로 있었는지는 로그가 전부 `unknown`이라 확인할 수 없었다. 이것 자체가 교훈 1의 사례다.
