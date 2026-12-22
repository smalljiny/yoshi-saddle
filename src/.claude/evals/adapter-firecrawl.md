## EVAL: adapter-firecrawl
버전: 5
마지막 실행: 2026-04-24

### Capability Evals

1. [CAPABILITY] SKILL.md 파일이 존재한다
   - Command: `test -f .claude/skills/adapter-firecrawl/SKILL.md`

2. [CAPABILITY] search-adapter capabilities 필드가 올바르게 선언되어 있다
   - Command: `grep -q "capabilities: \[search-adapter, firecrawl\]" .claude/skills/adapter-firecrawl/SKILL.md`

3. [CAPABILITY] 필수 operation 섹션 3개가 모두 기술되어 있다 (/v2/search, /v2/scrape, /v2/crawl)
   - Command: `bash -c "for op in '/v2/search' '/v2/scrape' '/v2/crawl'; do grep -q \"### \$op\" .claude/skills/adapter-firecrawl/SKILL.md || exit 1; done"`

### Regression Evals

1. [REGRESSION] Response schema 표준 필드(query, results, source, operation)가 유지되어 있다
   - Baseline: 3ec4da7
   - Command: `bash -c "for key in '\"query\"' '\"results\"' '\"source\"' '\"operation\"'; do grep -q \"\$key\" .claude/skills/adapter-firecrawl/SKILL.md || exit 1; done"`

2. [REGRESSION] 종료된 v0·v1 엔드포인트를 호출하지 않고, search 결과를 `data.web[]`에서 읽는다
   - Command: `bash -c "! grep -qE 'api\.firecrawl\.dev/v[01]/' .claude/skills/adapter-firecrawl/SKILL.md && grep -qF 'data.web[].url' .claude/skills/adapter-firecrawl/SKILL.md"`

3. [REGRESSION] 네트워크 실패·HTTP 오류·예상 밖 200 본문을 결과로 내지 않고, 입력값 검사와 crawl `next` 처리가 유지되어 있다 (가짜 curl로 셸 블록 실행, 네트워크 미사용)
   - Command: `node --test .harness/scripts/adapter-firecrawl.test.js`
