# adapter-firecrawl 스킬

> Firecrawl REST API v2를 Bash curl로 직접 호출하는 search-adapter 스킬. `skill-registry`의 `[search-adapter, firecrawl]` 태그로 로드되며, MCP 없이 `$FIRECRAWL_API_KEY` 환경변수만으로 웹 검색·스크래핑·크롤링을 수행한다.

## 개요

`adapter-firecrawl`은 `skill-registry` 어댑터 패턴 계약을 구현한 첫 번째 search-adapter 스킬이다. Claude가 직접 curl 명령을 실행해 Firecrawl API를 호출하므로 MCP 서버 의존성이 없다. `/v2/search`, `/v2/scrape`, `/v2/crawl` 세 연산을 지원하며, 모든 결과를 공통 스키마(`query / results / source / operation`)로 정규화한다.

## 구조

```
.claude/skills/adapter-firecrawl/
├── SKILL.md    # 어댑터 절차 정의
└── templates/  # 사용자 메시지 카탈로그 (ko·en)
```

### frontmatter

| 필드 | 값 |
|------|----|
| `version` | `7` |
| `name` | `adapter-firecrawl` |
| `origin` | `harness` |
| `capabilities` | `[search-adapter, firecrawl]` |

### 필수 섹션 (어댑터 계약)

| 섹션 | 내용 |
|------|------|
| `## When to Activate` | `$FIRECRAWL_API_KEY` 설정 여부, skill-registry 쿼리 조건, MCP 공존 시 비활성화 |
| `## Search Procedure` | `/v2/search`, `/v2/scrape`, `/v2/crawl` curl 템플릿 |
| `## Response Format` | 공통 스키마 + snippet 매핑 규칙 + title fallback |
| `## Rate Limits & Error Handling` | API 키 미설정, 429 재시도, 401/403, 그 밖의 4xx, 5xx, 네트워크 실패·timeout, 예상 밖 200 본문, 잘못된 입력값, 폴링 실패 |

## 동작

### 연산별 절차

**`/v2/search`** — 키워드 기반 웹 검색

- 입력: `QUERY` (필수), `LIMIT` (선택, 기본값 10)
- jq `--arg`/`--argjson`으로 사용자 입력을 안전하게 JSON 직렬화 후 curl 전달
- 응답 필드: `data.web[].title`, `data.web[].url`, `data.web[].description` (`data`는 소스별 객체, `data.web`이 없으면 빈 배열로 본다)

**`/v2/scrape`** — 단일 URL 마크다운 추출

- 입력: `URL` (필수), `FORMATS_JSON` (선택, 기본값 `["markdown"]`)
- 응답 필드: `data.metadata.title`, `data.metadata.sourceURL`, `data.markdown`

**`/v2/crawl`** — 다중 페이지 크롤 (2단계)

- 두 단계를 한 번의 Bash 호출로 실행한다(timeout 480000ms). `JOB_ID`는 별도 호출로 전달되지 않으며, 비어 있으면 Step 2가 요청 없이 실패한다. Step 1이 stderr에 남긴 작업 id로 Step 2만 다시 실행할 수 있다
- Step 1: POST로 잡 시작 → `JOB_ID` 추출 (HTTP 상태 코드 가드 포함)
- Step 2: 10초 간격, 최대 5회 폴링 (GET `/v2/crawl/<job-id>`)
- 폴링 루프에서 네트워크 실패·401/403·그 밖의 4xx는 즉시 종료하고, 429·5xx·해석할 수 없는 JSON·`status` 없는 응답은 남은 횟수 안에서 다시 폴링한다
- 폴링마다 응답 파일을 비워 이전 폴링의 응답이 결과로 나가지 않게 한다
- 완료 응답에 `next`가 있으면(응답이 10MB를 넘을 때) 최대 5쪽을 더 받아 `data`를 합친다. 빈 쪽을 만나면 완료로 끝낸다. 429는 한 번만 다시 시도한다
- 이어 받기에 실패하거나 쪽이 더 남으면 받은 데이터를 `partial`로 내고 이유를 stderr에 적는다. `next`가 `api.firecrawl.dev`의 해당 작업 주소가 아니면 API 키를 보내지 않도록 요청하지 않는다
- 5회 내 미완료: `data` 비어 있지 않으면 partial 반환, 비어 있으면 timeout 에러

### 반환 스키마

```json
{
  "query": "<원본 쿼리 또는 URL>",
  "results": [
    { "title": "<제목>", "url": "<URL>", "snippet": "<요약>" }
  ],
  "source": "firecrawl",
  "operation": "search | scrape | crawl"
}
```

crawl 폴링 결과에는 `"status": "completed" | "partial" | "timeout"` 필드가 추가된다.

### snippet 매핑 규칙

| 연산 | 원시 필드 | 추출 방식 |
|------|-----------|-----------|
| `/search` | `data.web[].description` | 그대로 사용 |
| `/scrape` | `data.markdown` | 앞 300자 |
| `/crawl` | `data[].metadata.description` 또는 `data[].markdown` | description 우선, 없으면 markdown 앞 300자 |

title이 없으면 URL의 도메인(호스트)을 fallback으로 사용한다.

### 오류 처리 정책

| 상황 | 처리 |
|------|------|
| `$FIRECRAWL_API_KEY` 미설정 | 즉시 중단 + 안내 메시지 |
| HTTP 429 | 지수 백오프(2s, 4s) 최대 3회 재시도 후 에러 전파 |
| HTTP 401/403 | 즉시 에러 전파 (재시도 없음) |
| 그 밖의 HTTP 4xx (402·410 등) | 즉시 에러 전파 (재시도 없음). 빈 결과로 처리하지 않는다 |
| HTTP 5xx | search·scrape·crawl 시작은 즉시 에러 전파 (재시도 없음). crawl 폴링은 남은 횟수 안에서 다시 폴링하고 5회째도 5xx면 에러 전파 |
| 네트워크 실패·timeout | 연결 실패, `--max-time 30` 초과, 본문 수신 중 끊김은 에러 반환 (폴링 포함 재시도 없음). 먼저 받은 200 상태나 이전 폴링 데이터를 결과로 쓰지 않는다 |
| 예상 밖의 200 본문 | search·scrape는 본문이 JSON 객체 하나이고 `success`가 `false`가 아니며 `data`가 객체일 때만 성공이다. 완료된 crawl은 `success`가 `false`가 아니고 `data`가 배열이어야 한다. crawl 시작은 비어 있지 않은 문자열 `id`가 있어야 하고, 5회째에도 진행 중인 응답은 `data`가 배열일 때만 partial로 낸다. 아니면 에러 전파 (재시도 없음). 결과 0건(`data.web: []`)은 성공이다 |
| 잘못된 입력값 | `QUERY`·`URL`이 비었거나 `LIMIT`이 양의 정수가 아니거나 formats가 JSON 배열이 아니면 요청하지 않고 에러 반환 |
| crawl 완료 뒤 이어 받기 실패 | 위 행보다 우선한다. 401·429·5xx·네트워크 실패를 포함해, 받은 데이터를 `partial`로 반환하고 이유를 stderr에 적는다 |
| crawl 폴링 5회 실패 | partial(data 있음) 또는 timeout 에러(data 없음) |

오류 본문과 메시지는 stderr로, 성공한 결과만 stdout으로 낸다. 이 정책은 `.harness/scripts/adapter-firecrawl.test.js`가 스킬의 셸 블록을 가짜 `curl`로 실행해 zsh와 bash에서 검사한다.

## 로드 방법

```
skill-registry에 [search-adapter, firecrawl] 태그로 쿼리하면 이 스킬이 반환된다.
```

직접 로드:

```
Load `.claude/skills/adapter-firecrawl/SKILL.md` and follow its process.
```

## 제약사항

- **v2 API 고정**: `https://api.firecrawl.dev/v2/` 대상. v1은 2026-12-17에 종료돼 모든 연산이 HTTP 410을 반환한다
- **MCP 도구 코드 없음**: curl 직접 호출만 사용. MCP 환경은 기존 deep-research 경로 사용
- **Batch API / Map API 미포함**: 단순 search·scrape·crawl에 집중
- **캐싱 없음**: 응답 캐싱은 호출측 커맨드 책임
- **crawl 예산**: 5회 폴링 × 10초 = 최대 50초. 대규모 사이트는 partial 결과가 반환될 수 있음
