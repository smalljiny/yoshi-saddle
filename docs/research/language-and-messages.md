# 언어 설정, 메시지 카탈로그, 진단 출력

*정리: 2026-12-22 | 원자료는 주제별 웹 조사 보고서이며, 각 절의 수치와 도구 동작은 조사일 기준이다.*

지시문은 영어로 두고 사용자에게 보이는 표면만 현지화하는 설계의 근거다. 카탈로그 체계의 유지 비용을 평가하는 #79에서 쓴다.

## A. 입출력 분리와 지시문 언어

*조사: 2026-11-17*

**현재 상태**: `language-resolution.md`와 `message-catalogs.md`(`docs/specs/`)에 반영했다. 언어 지시 문장의 작성 방식은 한 장면·한 모델의 측정이라 일반화하지 않는다.

### 스킬 내 입출력 분리 패턴

- 공식 스킬 구조는 `SKILL.md`(필수) + `scripts/`·`references/`·`assets/`(선택)이며, 추가 파일은 필요할 때 단계적으로 로드된다(progressive disclosure) ([Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview), [Anthropic 스킬 가이드](https://resources.anthropic.com/hubfs/The-Complete-Guide-to-Building-Skill-for-Claude.pdf)).
- Wirasm/prp의 스킬 리팩토링 가이드는 블록을 분류해 처리한다 ([Wirasm/prp](https://github.com/wirasm/prp/blob/development/plugins/prp-core/skills/prp-meta-skill/references/refactoring-skills.md)):
  - 목적·결정 로직·단계 워크플로우 → 본문(spine)에 유지
  - 출력·보고서 형식, 문서 골격 → `templates/` + **필수 읽기(mandatory-read) 지시**를 사용 지점에 배치
  - 스키마·긴 예시·엣지 케이스 → `references/` + 지연 포인터(lazy pointer)
  - 핵심 경고: "항상 필요한 출력 형식을 지연 참조로 옮기면 에이전트가 읽지 않아 출력이 조용히 바뀐다." 이것이 리팩토링 실패의 1순위 원인이다.
  - 추출은 내용을 그대로 옮기고(verbatim), 본문과 참조 사이에 중복을 남기지 않는다.
- 프롬프트 템플릿 일반론에서도 지시·예시·출력 형식을 구분된 영역으로 나누고 파일 단위로 버전 관리할 것을 권장한다 ([llmbestpractices](https://llmbestpractices.com/prompt-engineering/prompt-templates), [Agent Wranglers](https://agentwranglers.se/playbook/ai-features/prompts-as-code/prompts-in-files)). *(단일 출처 수준의 일반론으로, 하네스 맥락에서 검증된 것은 아님)*

### 사용자 언어 설정의 선례

**Claude Code 내장 설정**
- `settings.json`의 `language` 키(예: `"korean"`)는 값을 검증 없이 Claude에게 "항상 이 언어로 응답하라"는 지시로 전달한다. 응답 외에 세션 제목·음성 받아쓰기 언어에도 적용된다. 사용자·프로젝트·로컬 settings 어디에나 둘 수 있다 ([CoreCode](https://corecode.live/blog/en/claude-code-reply-language)).
- 기존에는 CLAUDE.md 지시로만 가능했으나 네이티브 옵션이 추가됐고, CLAUDE.md는 어떤 용어를 영어로 남길지 세부 조정용으로 병행할 수 있다는 메인테이너 답변이 있다 ([anthropics/claude-code#80186](https://github.com/anthropics/claude-code/issues/80186)).
- CLAUDE.md는 강제 설정이 아닌 컨텍스트라 엄격한 준수가 보장되지 않는다 ([CoreCode](https://corecode.live/blog/en/claude-code-reply-language)).

**하네스·도구 수준 선례**
- CodexSpec: 언어를 네 가지 차원으로 나눈다 ([CodexSpec](https://zts0hg.github.io/codexspec/reference/configuration)).

  | 차원 | 키 | 제어 대상 |
  |---|---|---|
  | 기본값 | `language.output` | 나머지 차원의 fallback |
  | 대화 | `language.interaction` | 대화·CLI 출력 |
  | 문서 | `language.document` | 요구사항·스펙·설계·계획 |
  | 커밋 | `language.commit` | 커밋 메시지·Git 전달물 |

  각 차원은 `output` → `en` 순으로 독립 fallback하며 `language.templates`는 `en`으로 고정한다. "템플릿은 영어로 두고, 에이전트가 설정된 언어로 상호작용 텍스트와 산출물을 쓴다."
- claude-code-harness: 사용자 대면 응답(스킬 출력, 슬래시 커맨드, 훅 메시지)은 설정된 언어를 따르고 기본값은 영어다. 우선순위는 프로젝트 설정(`harness.toml [i18n]`) < 세션 환경 변수 < 대화 중 지시 순이다. JSON 스키마 필드·계약 판정값·로그 키·식별자·Conventional Commits 접두사는 언어 설정과 무관하게 영어로 유지한다. 기계 판독 위치에 현지어가 나오면 버그로 취급한다 ([claude-code-harness](https://github.com/Chachamaru127/claude-code-harness/blob/main/docs/i18n.md)).
- 그 밖에 대화는 현지어, 코드·커밋·문서는 영어로 분리하는 도구(create-adda), Codex 산출물 언어를 `--lang ko` 등으로 지정하는 툴킷(ywc-agent-toolkit)이 있다 ([create-adda](https://github.com/Nillkabbo/create-adda), [ywc-agent-toolkit](https://github.com/yongwoon/ywc-agent-toolkit)). *(검색 스니펫 기반, 본문 미확인)*

### 지시문 언어와 지시 준수율

- 시스템 프롬프트를 번역하면 사람이 읽기에는 같은 의미여도 모델의 지시 준수가 달라진다. M-IFEval, XIFBench, Marco-Bench-MIF 등을 인용해, 영어에서 90% 지켜지던 지시가 비영어 프롬프트에서 8–22%p 떨어진다고 정리한다 ([Tian Pan](https://tianpan.co/blog/2026/06/02/the-localized-system-prompt-your-model-performs-worse-against-than-the-english-original)). *(블로그의 2차 정리이며, 수치는 원 논문별로 다르다고 저자가 명시)*
- 35개 언어 실험에서, 프롬프트를 지시·컨텍스트·예시·출력 네 부분으로 나눠 일부만 영어로 바꾸는 선택적 번역이 전체 번역이나 원어 그대로 추론하는 방식보다 일관되게 우수했다 ([Mondshine et al., NAACL 2025](https://arxiv.org/html/2502.09331v1)). *(실험 모델이 GPT-4급이 아닌 점은 논문의 한계로 명시됨)*

### 언어 지시의 작성 방식과 위치

- Claude Code에서 세션 중 응답이 영어로 바뀌는 현상을 같은 장면 100회 재생성으로 측정한 결과 ([Murooka, DEV](https://dev.to/murooka_az_dev/neither-forbidding-nor-asking-reduced-the-unwanted-behavior-defining-where-its-allowed-did-52o4)):
  - "영어 허용 항목을 나열"한 원래 문장은 영어 응답 15/100, "방금 읽은 영어에 휩쓸리지 말라"는 경고를 추가해도 19/100으로 줄지 않았다.
  - "누가 읽는가"로 영어 허용 범위를 정하는 한 문장으로 바꾸자 1/100이 됐다.
  - 같은 경고 문장도 위치에 따라 효과가 달랐다: CLAUDE.md 7/100, 훅 `additionalContext` 6/100, 응답 직전 도구 결과 안 0/100.
  - *(저자가 한 장면·한 모델(Opus 5.5, effort medium)에서만 측정했다고 명시. 일반화는 검증되지 않음)*

### 조사 당시 결론

- 워크플로우 지시문은 영어로 두고 출력 형식·메시지만 분리한다. 출력 형식은 지연 참조가 아니라 사용 지점의 **필수 읽기 지시**로 연결해야 출력이 조용히 바뀌지 않는다.
- 언어는 최소 대화·문서·커밋의 세 차원으로 나누고, 차원별 fallback을 둔다. 템플릿 원문 언어는 영어로 고정한다.
- 기계가 읽는 값(계약 필드, 판정값 `READY`/`NOT READY`, 로그 키, 커밋 접두사)은 언어 설정 대상에서 명시적으로 제외한다.
- 대화 언어는 Claude Code 네이티브 `language` 설정과 겹친다. 하네스가 같은 것을 중복 정의할지, 네이티브 설정에 위임할지 결정이 필요하다.
- 언어 지시 문장은 금지형이 아니라 "누가 읽는가" 기준의 범위 문장으로 쓴다.

## B. Claude Code의 `language` 설정과 fallback

*조사: 2026-11-18*

**현재 상태**: `lang.js`에 반영했다. managed settings와 `--settings`를 읽지 않는 차이는 `docs/specs/language-resolution.md`에 제약으로 적혀 있다.

### Claude Code 설정 우선순위와 `language`

- 우선순위(높은 순): **managed settings**(`managed-settings.json`, MDM 정책, claude.ai 콘솔의 server-managed) → **명령줄 `--settings`**(해당 세션만) → **project local** → **shared project** → **user** ([Claude Code Settings](https://code.claude.com/docs/en/settings)).
- `language` ([Settings reference](https://code.claude.com/docs/en/settings-reference)):
  - Scope: 모든 파일. Type: 문자열, 언어 이름(`"japanese"`, `"spanish"`, `"french"` 예시). 검증하지 않으며 오타도 그대로 전달된다.
  - 기본값: 미설정(세션 제목은 대화 언어를 따름). 음성 받아쓰기·세션 제목 언어에도 쓰인다.
- 사용자 사례: `/config`에서 `"Korean"`으로 바꿨으나 유지되지 않는 버그가 보고됐다(macOS, 2026-03, 이후 stale 처리) ([claude-code#34347](https://github.com/anthropics/claude-code/issues/34347)). 한국어 블로그·일본어 가이드는 `"Korean"`, `"japanese"`처럼 대소문자가 섞인 이름을 쓴다 ([corecode.live](https://corecode.live/blog/ko/claude-code-reply-language)). *(검색 스니펫 기준)*

### 언어 코드 정규화와 fallback

- `Intl.Locale`은 Unicode 로케일 식별자를 파싱하고 `baseName`·`language`·`maximize()`/`minimize()`를 제공한다 ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Locale)). 다만 `"korean"` 같은 **언어 이름**은 BCP 47 태그가 아니므로 `Intl.Locale`로 해석되지 않는다 — 이름 → 코드 대응표가 따로 필요하다.
- fallback 사슬은 정확한 로케일 → 지역 → 언어 → 보장된 기본값(`en`) 순의 결정적 순서여야 하며, 순서가 틀리면 빈 문자열이나 키 원문이 노출된다 ([i18n-l10n](https://www.i18n-l10n.com/core-i18n-architecture-locale-negotiation/fallback-chain-configuration)).

### 조사 당시 결론

- 상위 스펙의 `lang.js` conversation 결정 순서(local → project → user)는 Claude Code 우선순위의 **아래 세 단계와 순서가 같다**. managed와 `--settings`는 빠져 있다. 파일 기반 managed settings는 읽을 수 있지만 MDM·server-managed·`--settings`는 스크립트가 읽을 수 없으므로, 이 차이를 명시적으로 결정해야 한다.
- `language` 값은 검증되지 않는 자유 문자열이다. 정규화는 대소문자 무시 + 앞뒤 공백 제거 + 이름·코드 대응표가 필요하며, `Intl.Locale`만으로는 이름을 처리할 수 없다.
- 언어 규칙 블록 파서는 줄 전체 일치, 코드 펜스·들여쓰기 안 마커 무시, 중복·짝 불일치를 malformed로 처리해야 한다. CLAUDE.md·문서가 블록 예시를 코드 펜스로 보여줄 때 오인을 막는다.
- `/flow-init`의 블록 갱신은 멱등이어야 하고 블록 밖 내용을 보존해야 한다.

## C. 메시지 카탈로그

*조사: 2026-11-25*

**현재 상태**: 카탈로그 쌍 검사(ID 집합, 참조 존재, 플레이스홀더)와 잔존 한글 검사를 `i18n-check.js`로 반영했다. 유지할지 간소화할지는 #79에서 정한다.

### 에이전트 스킬과 카탈로그 선례

- 공개된 i18n 관련 Claude Code·Agent Skills 스킬은 대부분 **대상 앱**의 하드코딩 문자열을 키로 옮기고 번역 파일을 동기화하는 도구다 ([langflow frontend-i18n](https://raw.githubusercontent.com/langflow-ai/langflow/main/.agents/skills/frontend-i18n/SKILL.md), [i18n-sync](https://github.com/Khushbu-snapdevio/claude-skill-i18n-sync), [babelize/skills](https://github.com/babelize/skills)). 스킬 자신의 출력 문구를 언어별 파일로 분리한 사례는 찾지 못했다(insufficient data found).
- 하네스 단위 선례인 claude-code-harness는 카탈로그 대신 "사용자 대면 응답은 설정 언어를 따르고, 기계 판독 값(JSON 필드·계약 판정값·로그 키)과 Conventional Commits 접두사는 영어 고정"이라는 **규칙**으로 처리한다. 기계 판독 위치에 현지어가 나오면 버그로 취급하고, 미지원 언어는 "영어 fallback이 섞일 수 있다"고 명시한다 ([claude-code-harness](https://github.com/Chachamaru127/claude-code-harness/blob/main/docs/i18n.md)). 즉 런타임 번역(모델이 매번 옮김) 방식이며, 문구 재현성은 보장하지 않는다.
- glot은 "LLM이 제안하고 코드가 무엇을 쓸지 결정한다"는 원칙을 내세우며, 같은 프롬프트로 ICU 메시지를 번역했을 때 검증 없이 카탈로그에 들어간 깨진 문자열 비율이 Haiku 5.5에서 14.1%, Sonnet 5.5에서 8.8%였고 결정적 검증 후 0%였다고 보고한다 ([glot](https://glotlang.com/i18n)). 벤더 자체 벤치마크이므로 독립 검증이 필요하다(unverified, 단일 출처).

### 카탈로그 정합성 검사 패턴

- **키 일치 + 참조 존재**: moonlight-web의 `check-i18n.cjs`는 모든 locale의 키 집합이 기준 `en.json`과 같은지(누락·초과 모두 보고)와, 소스의 모든 `t('key')` 참조가 기준 카탈로그에 있는지를 확인하고 문제가 있으면 exit 1로 CI를 막는다. 런타임에 조합되는 접두사 참조(`t('stream.' + x)`)는 접두사가 카탈로그 섹션을 가리키는지만 확인해, 오탐으로 게이트 전체가 무력화되는 것을 막는다 ([moonlight-web](https://github.com/linckosz/moonlight-web/blob/c3f80ce1/frontend/scripts/check-i18n.cjs)).
- **플레이스홀더 일치가 가장 중요하다**: Opendray는 키 누락은 경고(fallback으로 영어가 나옴)로, **공유 키의 보간 토큰 불일치는 차단**(exit 1)으로 나눈다. 누락된 `{placeholder}`는 fallback으로도 구제되지 않는 실제 버그이기 때문이다. 또한 언어 간 비교로는 잡히지 않는 **관례 위반**(모든 언어가 똑같이 잘못된 `{{name}}`을 쓰는 경우)은 별도 검사가 필요하다고 지적한다 ([Opendray](https://github.com/Opendray/opendray/blob/main/scripts/check-i18n-parity.mjs)). i18n-sync도 "플레이스홀더가 빠진 번역은 리뷰에서 멀쩡해 보이지만 런타임에 깨진다"며 가장 중요한 검사로 꼽는다 ([i18n-sync](https://github.com/Khushbu-snapdevio/claude-skill-i18n-sync)).
- **보이지 않는 드리프트**: fallback 언어가 있으면 누락 키가 영어로 대체되어 "번역된 UI의 한 곳에만 영어가 나오고 아무도 알아채지 못한다" ([Opendray](https://github.com/Opendray/opendray/blob/main/scripts/check-i18n-parity.mjs)). i18next 생태계도 빌드 시점 정적 검사(`extract --ci`, `status`)와 런타임 fallback의 두 층을 권장한다 ([Locize](https://www.locize.com/blog/missing-translations)).
- **기준 언어가 원본**: i18next-cli `sync`는 기준 언어 파일을 진실의 원본으로 보고, 보조 언어에만 있는 키는 기준에 복사하지 않고 제거한다 ([Locize](https://www.locize.com/blog/missing-translations)). 키 추가는 기준 언어에서 시작한다는 규칙이다.
- **하드코딩 잔존 검사**: `i18next-cli lint`는 카탈로그로 옮기지 않은 하드코딩 문자열을 오류로 보고한다 ([Locize](https://www.locize.com/blog/missing-translations)). 카탈로그 전환이 "완료됐는지"를 검증하는 수단이다.

### 지시문 언어와 출력 언어의 분리

- 시스템 프롬프트는 "번역 가능한 문자열"이 아니라 모델을 조건화하는 계약이다. 비영어로 옮긴 지시문은 같은 모델·과제에서 지시 준수율이 8–22%p 떨어진다는 다국어 IFEval 계열 결과를 종합하며, 기본 선택지로 "지시문은 영어, 사용자 대면 표면만 현지화"를 권한다 ([Tian Pan](https://tianpan.co/blog/2026/06/02/the-localized-system-prompt-your-model-performs-worse-against-than-the-english-original)).
- 지시 언어와 출력 언어를 분리하고, **출력 언어는 코드가 결정해 명시적으로 넣으며** 모델이 입력에서 추론하게 하지 말라는 권고가 있다. 짧은 입력·혼합 언어 입력에서 추론이 실패하기 때문이다. 기계 판독 필드(키·enum)는 한 언어로 고정하고 그 사실을 명시한다 ([Belgavi.AI](https://aicassindra.com/blogs/prompt_engineering/prompt_multilingual.html)).
- 긴 출력에서 인용된 영어 구간 뒤에 영어로 미끄러지는 **언어 이탈**이 흔하므로, 긴 컨텍스트 뒤에 언어 지시를 다시 두라고 권한다 ([Belgavi.AI](https://aicassindra.com/blogs/prompt_engineering/prompt_multilingual.html), [AI Tools Guidebook](https://aitoolsguidebook.com/en/articles/model-output-language-drift/)).

### 고정 문구·플레이스홀더 재현에 관한 근거

- 형식 지시 준수(format faithfulness)는 여전히 완전하지 않으며, 검증 가능한 형식 제약을 다루는 벤치마크들이 이를 측정한다 ([FormatBench/ReFF](https://arxiv.org/html/2412.09173), [VFF](https://arxiv.org/html/2502.04498)). 다만 "카탈로그 문구를 모델이 그대로 출력하는 비율"을 직접 측정한 자료는 찾지 못했다(insufficient data found).
- 템플릿의 예시 값이 그대로 남는 "placeholder leftover"는 사람·모델 모두에서 흔한 실패 유형이다 ([HCI.TOP](https://hci.top/en/handbook/L2.03.5)).

### 조사 당시 결론

- 카탈로그 쌍 검사는 **ID 집합 일치 + 참조 존재 + 플레이스홀더 집합 일치**의 세 축으로 한다. 상위 스펙 §3.5의 `i18n-check.js`에는 플레이스홀더 일치가 빠져 있다 — 추가할 가치가 크다.
- 런타임 `en` fallback은 누락을 숨긴다. 그래서 정적 검사가 fallback의 전제 조건이다(상위 스펙의 "경고 후 계속 + 사전 검사" 결정과 일치).
- ko·en 중 **원본 언어**를 정해 키 추가는 원본에서 시작하게 하면 동기화 규칙이 단순해진다.
- 본문에 남은 사용자 대면 한국어 문자열을 찾는 **잔존 검사**가 있어야 카탈로그 전환의 완료를 객관적으로 판정할 수 있다.
- 모델이 카탈로그 문구를 얼마나 그대로 재현하는지는 공개 근거가 없다. 대표 메시지 몇 개로 실제 출력을 확인하는 검증 단계를 스펙에 두는 것이 안전하다.

## D. 스크립트 진단 출력

*조사: 2026-11-18*

**현재 상태**: 스크립트와 훅의 출력을 영어로 통일해 반영했다. 훅 출력 경로는 [CLI와 훅 계약](cli-and-hook-contracts.md) A절이 더 정확하다.

### 진단 출력의 언어

- docsrs-cli: stdout의 JSON·기술 내용과 `error.message`는 항상 영어("에이전트가 안정된 영어로 파싱한다, JSON 필드는 절대 현지화하지 않는다"), stderr의 사람용 진행·진단 문장만 현지화, 기술 로그는 영어 전용 ([docsrs-cli](https://docs.rs/docsrs-cli/latest/docsrs_cli/i18n/index.html)).
- Pithy: 오류 메시지는 운영자 진단과 모든 클라이언트의 fallback을 겸하므로 영원히 영어로 두고 번역하지 않는다. 클라이언트는 함께 오는 안정 코드(`domain/reason`)를 번역 키로 써서 자기 문자열을 렌더링한다 ([Pithy](https://pithy.sh/docs/build/language-and-locale/what-stays-english)).
- CLI Agent Spec §57: OS·런타임 오류 문구가 로케일에 따라 번역되면, 문구를 패턴 매칭하는 에이전트가 비영어 환경에서 조용히 실패한다. 해결책은 기계용 코드와 로케일 메시지의 분리 ([CLI Agent Spec](https://cli-agent-spec.github.io/challenges/01-critical-ecosystem-runtime-agent-specific/57-medium-locale-errors)).
- Anthropic: 에이전트 도구의 오류 응답은 "불투명한 오류 코드나 트레이스백" 대신 구체적이고 실행 가능한 개선 방법을 전달하도록 작성한다 ([Anthropic](https://www.anthropic.com/research/writing-tools-for-agents)). 코드만 내는 것은 모델에게 충분하지 않다는 뜻이다.

### 메시지 변경에 강한 테스트

- Node.js는 오류 메시지를 semver에서 분리하고, 버전 간 안정적인 `ERR_*` 코드를 `err.code`에 둔다. 메시지 문구는 개선될 수 있다 ([Node.js 오류 체계](https://readoss.com/en/nodejs/node/permissions-errors-and-web-platform-apis-in-nodejs)).
- 테스트에서는 종료 코드를 단언하고, 형식화된 문자열보다 구조화된 데이터를 단언하라고 권한다 ([errorhandling](https://errorhandling.go.phpboyscout.uk/how-to/test-error-handling)).

### 조사 당시 결론

- 스크립트 진단 출력은 영어로 통일하는 것이 선례와 일치한다. 모델이 읽는 출력이고, 사람에게는 모델이 대화 언어로 전달한다.
- 메시지는 코드만이 아니라 "무엇이 잘못됐고 어떻게 고치는지"를 담은 문장이어야 한다.
- 테스트가 문구 전체에 의존하면 이번 같은 언어 변경 때마다 깨진다. 안정 식별자(코드 접두사 등)나 종료 코드를 단언하면 이후 문구 개선에도 견딘다. 다만 코드 체계 도입은 범위를 키운다.
- 훅 출력은 모델 전달 경로(exit 2 stderr, `additionalContext`, SessionStart stdout)에 있는 것만 실제로 모델이 읽는다. 언어 변경 대상의 우선순위를 정할 때 참고할 수 있다.
