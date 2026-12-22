# 개발용 하네스(코딩 에이전트 하네스)의 최근 동향: Research Report
*Generated: 2026-12-22 | Sources: 28 | Adapters: [adapter-exa, adapter-firecrawl] | Failed: 없음 (adapter-firecrawl 검색 4건은 HTTP 429 뒤 재시도로 성공)*

## Executive Summary
2026년 하반기의 가장 뚜렷한 흐름은 **모델에게 일하는 방법을 가르치는 구조는 줄고, 실행을 통제하고 이어 주는 구조는 늘어난다**는 것이다. 통제 실험들은 같은 모델에서 하네스를 바꿔도 성공률 차이는 대체로 작고 비용 차이는 크다고 보고한다. 다만 약한 모델, 좁은 컨텍스트, 저장소 규모의 개방형 과제에서는 하네스가 여전히 성공률을 바꾼다. 보안의 중심은 승인 프롬프트에서 분류기와 격리 환경의 조합으로 옮겨 갔고, 훅에는 실패하면 차단하는 옵션이 생겼다. 스킬·지침·도구 연결 형식은 Agentic AI Foundation으로 모이고 있다. yoshi-saddle에는 상시 지침 축소, 가드 훅의 실패 시 차단, Story마다 도는 리뷰의 효과 측정이 가장 직접적인 과제다.

**읽는 법**: 인용한 논문은 대부분 동료 심사 전 arXiv 프리프린트다. 제품 회사가 낸 수치는 본문에 표시했다. "추론"은 출처가 아니라 이 보고서의 해석이다.

## 1. 하네스는 성공률보다 비용을 더 크게 바꾼다

| 연구 | 비교 | 성공률 | 비용·토큰 |
|---|---|---|---|
| [HarnessTax](https://arxiv.org/abs/2612.05657) (12월) | 모델 8개 × Claude Code·Codex·Pi | 유의한 차이가 드묾 | Terminal-Bench 4.0에서 Fable 5 사용 시 Claude Code가 Pi의 2.1배 |
| [What Does a Harness Buy?](https://arxiv.org/abs/2610.04433v2) (11월 개정) | 모델 7개 × Claude Code·mini-SWE-agent·OpenCode | 일관된 1위 없음. 하네스 교체로 바뀌는 과제 수가 단순 재실행과 비슷함 | 모델에 따라 10% 미만에서 3~4배 |
| [The Scaffold Effect](https://arxiv.org/abs/2607.22585) (6월) | 모델 2개 × Goose·OpenCode·OpenHands-SDK | 0~8%p | 해결 과제당 토큰 최대 40배 |

- HarnessTax는 추가 비용의 상당 부분이 시스템 프롬프트, 도구 정의, 누적 컨텍스트를 호출마다 다시 보내는 데서 나온다고 본다. Codex에서 서브에이전트를 켜면 Terminal-Bench 2.0 비용이 3.0배가 됐지만 성공률은 오르지 않았다([HarnessTax](https://arxiv.org/abs/2612.05657)).
- **반례도 분명하다.** 컨텍스트 창을 20,480토큰으로 좁힌 실험에서는 오래된 도구 출력을 줄이고 정체를 감지하는 하네스가 169개 과제 중 완전 해결을 43개에서 72개로 늘렸다([Same Model, Different Harness](https://arxiv.org/abs/2608.26218)). 특정 모델·하네스 조합에서는 OpenCode가 8~9점 뒤지거나 14점 앞서기도 했다([What Does a Harness Buy?](https://arxiv.org/abs/2610.04433v2)).
- 공개 순위표만으로는 하네스의 우열을 말하기 어렵다. Terminal-Bench 2.0과 SWE-bench Verified를 감사한 연구는 상위 20개 항목 중 어느 것도 "이 하네스가 특정 모델에 더 유리하다"는 비교를 뒷받침하지 못한다고 결론지었다([Leaderboard Audit](https://arxiv.org/abs/2612.00693)).

## 2. 모델이 강해질수록 가르치는 구조를 걷어낸다
- Anthropic은 Opus 5·Fable 5급 모델에서 Claude Code 시스템 프롬프트를 80% 넘게 줄였고, 코딩 평가에서 측정 가능한 손실이 없었다고 밝혔다([claude.dev](https://claude.dev/blog/unhobbling-agent-harnesses)). 회사 자체 발표다.
- 같은 글은 구조별 비용 증가를 제시한다. 재확인 지시 약 23%, 도구 호출마다 리뷰 약 89%, 전문 에이전트 위임 의무화 약 55%, "더 주의하라"는 강조 약 11%다. 성능 이득은 없었다고 한다([claude.dev](https://claude.dev/blog/unhobbling-agent-harnesses)). **소규모 자체 벤치마크이고 코딩이 아닌 고객 지원 과제라서 코딩에 수치를 그대로 옮기면 안 된다.**
- OpenCode·Codex·Mistral Vibe에서는 도구당 설명이 정점 대비 평균 53% 짧아졌고, `grep` 같은 전용 도구가 셸로 합쳐졌다. 반면 에이전트 루프 코드는 20~46배로 늘었다. 늘어난 것은 비동기 실행, 내구성, 압축, 권한이다([Arize](https://arize.com/blog/the-evolution-of-the-internals-of-coding-agent-harnesses)).
- 극단적인 예는 Microsoft 연구진의 Freehand다. 셸, 모델이 편집하는 메모리, 사용량 표시만 주고 11개 설정 모두에서 제조사 하네스를 평균 5.1점 앞섰으며 비용은 45% 낮았다고 보고한다. 하위 모델에서는 결과가 뒤집혔다([Freehand](https://pith.science/paper/2612.02442)). 샌드박스와 권한 기능이 없어 제품 하네스와 동등한 비교는 아니다([Arize](https://arize.com/blog/the-evolution-of-the-internals-of-coding-agent-harnesses)).
- Apple·EPFL 연구도 자율 ML 엔지니어링에서 정교한 하네스가 최소 하네스의 단일 세션보다 낫지 않았다고 한다([Autonomous MLE](https://arxiv.org/abs/2609.40303)).

**무엇이 남는가.** 구성 요소별 실험은 "모두 제거"가 아니라 조건부 유지를 가리킨다.

| 구성 요소 | 결과 | 출처 |
|---|---|---|
| 계획 | 약한 모델에는 정확도 보조, 강한 모델에는 비용 절감 | [Empirical Study](https://arxiv.org/abs/2609.20804) |
| 컨텍스트 관리 | 창이 좁을수록 가치가 큼. 규칙 기반 생략 뒤 LLM 요약 순서가 가장 효율적 | [Empirical Study](https://arxiv.org/abs/2609.20804) |
| 과제 전용 서브에이전트, 구조화된 도구 | 저장소 생성 과제에서 가장 안정적으로 개선 | [Beyond the Model](https://arxiv.org/abs/2609.32459) |
| 범용 서브에이전트, 컨텍스트 압축 | 같은 과제에서 성능을 떨어뜨릴 수 있음 | [Beyond the Model](https://arxiv.org/abs/2609.32459) |

컨텍스트 압축은 두 연구의 결론이 갈린다. **추론**: 창이 부족할 때는 필요하고, 여유가 있을 때는 정보를 잃는 손해가 더 클 수 있다.

## 3. AGENTS.md·CLAUDE.md는 짧고 고유한 규칙에만 효과가 있다
- ETH Zurich·LogicStar 연구(9월 개정)는 컨텍스트 파일이 대체로 성공률을 높이지 않으면서 추론 비용을 평균 20% 넘게 늘린다고 보고한다. 에이전트는 지시를 잘 따랐지만 저장소 개요는 도움이 되지 않았고, 비표준 관행을 적는 데는 유용했다([Evaluating AGENTS.md](https://arxiv.org/html/2602.11988v3)).
- Claude Code와 Codex로 288회 실행한 연구도 정확도 변화를 측정하지 못했다. 실패 원인은 저장소 지식 부족이 아니라 구현 능력이었다([Two-Agent Ablation](https://arxiv.org/abs/2607.27250)).
- 상충하는 결과도 있다. PR 124개를 쓴 1월 연구에서는 AGENTS.md가 있을 때 실행 시간 중앙값이 28.64%, 출력 토큰이 16.58% 낮았다([Impact of AGENTS.md](https://arxiv.org/abs/2601.20404)). 정확도가 아니라 효율을 잰 결과다.

## 4. 오래 도는 작업: 재개, 목표 기반 종료, 마지막 검증
- 2026년 3월 Anthropic은 계획자·생성자·평가자 세 에이전트 구조를 장시간 개발용으로 제시했다([Anthropic](https://www.anthropic.com/research/harness-design-long-running-apps)). 12월 글에서는 Opus 4.6부터 평가자를 중간 단계마다가 아니라 **완성본에 한 번** 돌리는 방식으로 옮겼다고 설명한다([claude.dev](https://claude.dev/blog/unhobbling-agent-harnesses)).
- 제품 기능도 같은 방향이다. Claude Code 2.1.345는 실패하거나 멈춘 워크플로우를 끝난 에이전트의 재실행 없이 이어 간다([Claude Code changelog](https://code.claude.com/docs/en/changelog)). Codex 0.178.0에서는 `/goal`을 단독 실행한 뒤 과제를 보낼 수 있고 `/persistent`로 지속 모드를 켠다([Codex 0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)).
- 병렬 실행은 에이전트마다 git worktree와 브랜치를 나누는 방식이 흔하다. 다만 worktree는 조직상의 경계일 뿐 파일 접근 권한을 막지 않으며, 범위·의존·공유 파일·최종 검사를 먼저 정하라는 조언이 따른다([AiOrch](https://aiorch.ai/guides/parallel-coding-agents)). 도구 판매사의 가이드이고 효과를 측정한 자료는 찾지 못했다.
- 스펙 주도 개발 도구는 포화 상태다. 한 비교 글은 주요 에이전트와 함께 쓰는 도구 8개를 다뤘다([Stackness](https://stackness.dev/blog/spec-driven-development-tools-for-coding-agents-openspec-spec-kit-and-four-new-frameworks-compared)). 다른 글은 도구를 가르는 기준이 "완료를 에이전트의 판단으로 확인하는가, 기계 검사로 확인하는가"라고 본다([Dark Factory](https://darkfactory.education/guides/spec-driven-development-tools)). 후자도 관련 제품을 파는 회사의 글이다.
- 이 구분은 Böckeler의 분류와 맞닿는다. 테스트·린터 같은 계산적 검사는 싸고 안정적이어서 변경마다 돌릴 수 있고, AI 리뷰 같은 추론적 검사는 비싸고 결과가 흔들린다([martinfowler.com](https://martinfowler.com/articles/harness-engineering.html)).

## 5. 보안: 승인 프롬프트에서 분류기와 격리로
- Claude Code의 auto mode는 8월 14일부터 Pro·Max·Team의 기본값이 됐다. 근거로 제시된 Anthropic 내부 시험에서 사람은 심어 둔 위험 명령의 13.6%만 잡았고 분류기는 89%를 막았다([CSA](https://labs.cloudsecurityalliance.org/research/csa-research-note-claude-code-automode-prompt-injection-2026)).
- 그러나 8월 26일 공개된 공격은 개별로는 무해해 보이는 단계를 이어 auto mode에서 코드 실행에 성공했다(5회 중 3회, 변형은 5회 중 4회). Anthropic은 auto mode가 보안 경계가 아니라 최선 노력 기능이라고 답했다([CSA](https://labs.cloudsecurityalliance.org/research/csa-research-note-claude-code-automode-prompt-injection-2026)).
- Anthropic의 기업용 가이드도 권한 검사와 제한된 실행 환경을 겹쳐 쓰라고 한다([Claude 보안 가이드](https://claude.com/resources/articles/enterprise-guide-to-securing-coding-agents)). Docker는 셸 명령뿐 아니라 파일 편집, MCP 서버, **훅**까지 격리 범위에 들어가야 한다고 지적한다([Docker](https://www.docker.com/blog/how-to-sandbox-claude-code)). 샌드박스 제품을 파는 회사의 글이다.
- 훅은 **실패 시 차단**을 고를 수 있게 됐다. Claude Code는 2.1.295(10월 8일)부터 `onFailure: "block"`으로 훅이 시작하지 못하거나, 시간을 넘기거나, 예상 밖 코드로 끝날 때 동작을 막는다([Claude Code changelog](https://code.claude.com/docs/en/changelog)). Codex도 0.173.0(12월 2일)에 같은 옵션을 넣었다([Codex 0.173.0](https://github.com/openai/codex/releases/tag/rust-v0.173.0)).

## 6. 표준: 공용 형식이 중립 재단으로 모인다
- 10월 22일 Agentic AI Foundation이 Agent Skills(Anthropic), Open Responses(OpenAI), OpenEnv(Hugging Face), OpenSandbox(Alibaba)를 받아 프로젝트가 1년 만에 3개에서 10개로 늘었다. MCP와 AGENTS.md도 여기에 있다([Linux Foundation](https://www.linuxfoundation.org/press/agentic-ai-foundation-announces-four-new-projects-agent-skills-open-responses-openenv-and-opensandbox)).
- Anthropic은 70개 넘는 플랫폼이 Agent Skills를 지원한다고 밝혔고, 다음 단계로 버전 릴리스와 보안 지침을 제안했다([Anthropic](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)). 회사 자체 수치다.
- **추론**: 스킬과 지침 파일은 이식성이 커지는 반면, 훅·권한·워크플로우는 아직 제품마다 다르다. 공유 규칙과 제품별 어댑터를 나누는 구조가 유리하다.

## 7. 하네스를 자동으로 고치는 시도는 아직 검증이 부족하다
자동 하네스 진화는 피드백과 추론 예산을 맞추면 Terminal-Bench 2.1에서 단순한 test-time scaling을 넘지 못했고 일반화도 제한적이었다. 장기 게임 과제에서는 이득이 있었다([Rethinking Harness Evolution](https://arxiv.org/pdf/2607.12227)). 하네스를 고쳤다면 같은 예산의 기준선과 따로 떼어 둔 과제로 비교해야 한다는 뜻이다.

## 8. yoshi-saddle에 주는 시사점
2026-12-22에 저장소를 확인한 결과와 대조했다. 권고는 모두 **추론**이다.

| 우선순위 | 현재 상태 (확인) | 관련 동향 | 권고 |
|---|---|---|---|
| 1 | 상시 로드 지침 13개 파일, 106,299바이트. 이 중 `harness-guide.md`가 35,774바이트 (#71 제목의 91.9KB보다 큼) | §1, §3 | 구조 개요와 드문 절차는 필요할 때 읽게 옮기고, 고유 규칙만 상시 로드한다 |
| 2 | `settings.json` 훅에 `onFailure` 설정이 없음. `pr-merge-guard.js`는 fail-closed로 문서화됨 | §5 | 훅 프로세스 자체가 실패하면 기본적으로 통과하므로 이 훅에 `onFailure: "block"`을 검토한다. 최소 버전 2.1.295가 필요하다 |
| 3 | `/flow-impl`이 Story마다 `code-reviewer`를 부르고 `/flow-review`가 다시 전체를 리뷰함 | §2, §4 | 없애기 전에 #72의 실험으로 Story별 리뷰가 최종 리뷰에서 놓칠 결함을 얼마나 잡는지 잰다 |
| 4 | `stack-*`를 뺀 지침에 대문자 강조어가 든 줄이 34개 | §2 | `prompt-authoring.md` 규칙 3에 맞춰 정리한다. 명령·예시의 정당한 사용은 가려낸다 |
| 5 | 배포 설정에 `sandbox` 항목이 없음 | §5 | `/flow-impl --all`처럼 무인으로 도는 경로부터 격리 실행을 문서화한다 |

**유지할 근거가 있는 것**: 상태와 산출물로 재개하는 구조(§4), 테스트·빌드 같은 기계적 검증 게이트(§4), Claude와 Codex가 공유하는 규칙·스킬 구조(§6).

## Key Takeaways
- 하네스 변경의 기본 지표를 성공률 하나가 아니라 **성공률과 해결 과제당 비용**으로 잡고, 변경 없는 재실행과 함께 비교한다.
- 새 모델이 나올 때마다 지침을 더하기보다 **빼 보고 측정**한다. 약한 모델을 쓰는 에이전트에는 같은 삭제를 그대로 적용하지 않는다.
- 상시 지침에는 모델이 코드에서 알아낼 수 없는 고유 규칙만 둔다.
- 추론적 리뷰는 완성본에 집중하고, 매 단계 검증은 테스트·타입 검사 같은 기계 검사에 맡긴다.
- auto mode와 명령 거부 목록을 보안 경계로 보지 않는다. 격리 환경과 실패 시 차단하는 훅을 함께 쓴다.

## Sources
1. [HarnessTax](https://arxiv.org/abs/2612.05657) — 모델 8개·제품 하네스 3개의 성공률과 비용 비교
2. [What Does a Harness Buy? Tokens, Mostly](https://arxiv.org/abs/2610.04433v2) — 재실행 변동과 비교한 하네스 효과
3. [The Scaffold Effect in Coding Agents](https://arxiv.org/abs/2607.22585) — 오픈소스 하네스 3개의 토큰 차이
4. [Same Model, Different Harness](https://arxiv.org/abs/2608.26218) — 좁은 컨텍스트에서의 하네스 효과
5. [Leaderboard Audit](https://arxiv.org/abs/2612.00693) — 공개 순위표로 하네스 우위를 판정할 수 있는지 감사
6. [An Empirical Study of Harness Design](https://arxiv.org/abs/2609.20804) — 계획·도구·컨텍스트 관리의 요소별 실험
7. [Beyond the Model](https://arxiv.org/abs/2609.32459) — 모델 능력과 과제 유형에 따른 하네스 효과
8. [Freehand](https://pith.science/paper/2612.02442) — 최소 하네스 실험의 초록과 자동 리뷰 (arXiv 2612.02442)
9. [How Much of a Harness Does a Strong Agent Need](https://arxiv.org/abs/2609.40303) — 자율 ML 엔지니어링에서의 최소 하네스
10. [Rethinking the Evaluation of Harness Evolution](https://arxiv.org/pdf/2607.12227) — 자동 하네스 진화의 재평가
11. [Evaluating AGENTS.md](https://arxiv.org/html/2602.11988v3) — 컨텍스트 파일의 성공률·비용 효과
12. [Do Context Files Help Coding Agents?](https://arxiv.org/abs/2607.27250) — 에이전트 2개, 288회 실행 절제 실험
13. [On the Impact of AGENTS.md Files](https://arxiv.org/abs/2601.20404) — 실행 시간·토큰 효과
14. [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses) — Anthropic의 하네스 안티패턴 정리
15. [Harness design for long-running apps](https://www.anthropic.com/research/harness-design-long-running-apps) — 계획자·생성자·평가자 구조
16. [Evolution of coding agent harnesses](https://arize.com/blog/the-evolution-of-the-internals-of-coding-agent-harnesses) — 오픈소스 하네스 3개의 내부 변화
17. [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) — 가이드·센서, 계산적·추론적 검사 분류
18. [CSA research note](https://labs.cloudsecurityalliance.org/research/csa-research-note-claude-code-automode-prompt-injection-2026) — auto mode 우회 사례 분석
19. [Enterprise guide to securing coding agents](https://claude.com/resources/articles/enterprise-guide-to-securing-coding-agents) — 계층형 보안 가이드
20. [How to Sandbox Claude Code](https://www.docker.com/blog/how-to-sandbox-claude-code) — 격리가 덮어야 할 범위
21. [Claude Code changelog](https://code.claude.com/docs/en/changelog) — 버전별 공식 변경 이력
22. [Codex 0.173.0](https://github.com/openai/codex/releases/tag/rust-v0.173.0) — 훅 `onFailure` 추가
23. [Codex 0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0) — `/goal`, 지속 모드
24. [Linux Foundation 발표](https://www.linuxfoundation.org/press/agentic-ai-foundation-announces-four-new-projects-agent-skills-open-responses-openenv-and-opensandbox) — AAIF 신규 프로젝트 4개
25. [Donating Agent Skills](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation) — Agent Skills 기증과 채택 현황
26. [SDD tools compared](https://stackness.dev/blog/spec-driven-development-tools-for-coding-agents-openspec-spec-kit-and-four-new-frameworks-compared) — 스펙 주도 도구 8개 비교
27. [SDD field guide](https://darkfactory.education/guides/spec-driven-development-tools) — 검증 방식 기준의 도구 비교
28. [Parallel coding agents](https://aiorch.ai/guides/parallel-coding-agents) — worktree 병렬 실행 가이드

## Methodology
Searched 14 queries (어댑터 2개로 28회 검색, 고유 URL 약 200개). Adapters used: adapter-exa, adapter-firecrawl. Adapters failed: 없음. adapter-firecrawl은 검색 4건이 HTTP 429로 실패한 뒤 간격을 두고 재시도해 성공했다.

Sub-questions investigated: (1) 하네스의 정의와 설계 원칙의 변화, (2) 주요 제품의 하반기 변화, (3) 장시간·병렬 실행, (4) 효과에 관한 실증 연구, (5) 보안·표준·스펙 주도 개발. Sources analyzed: 28.

**한계**
- 논문은 초록과 도입부 중심으로 읽었고 실험을 재현하지 않았다. Freehand는 논문 요약 페이지로, Agent Skills 기증 글은 검색 어댑터의 요약으로 확인했다.
- Cursor, Antigravity, OpenCode의 하반기 변화는 신뢰할 만한 1차 자료를 충분히 확인하지 못해 다루지 않았다(insufficient data found).
- 병렬 worktree 운영의 생산성 효과를 측정한 자료는 찾지 못했다.
- 조사 범위와 독자는 사용자에게 따로 확인하지 않고, 2026년 하반기와 이 하네스의 운영자로 가정했다.
