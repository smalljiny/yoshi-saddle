---
version: 7
name: adapter-firecrawl
description: Search-adapter skill that calls Firecrawl REST API v2 via Bash curl. Loaded by skill-registry with [search-adapter, firecrawl] tags. Requires $FIRECRAWL_API_KEY. Provides /v2/search, /v2/scrape, and /v2/crawl operations.
origin: harness
capabilities: [search-adapter, firecrawl]
---

# adapter-firecrawl

Targets Firecrawl REST API v2 at `https://api.firecrawl.dev/v2/`. v1 was shut down on 2026-12-17 and returns HTTP 410 for every operation.

## Language and messages

Before the first user-facing message, run `node .harness/scripts/lang.js resolve --kind=conversation` once.
If it exits non-zero or its stdout is not exactly `ko` or `en`, use `en`.
In the same step, Read the catalogs this file references: `.claude/skills/adapter-firecrawl/templates/messages.<lang>.md` for the chosen language and `.claude/skills/adapter-firecrawl/templates/messages.en.md`.
Resolve each reference token with the chosen language. If any catalog file or ID is missing, Read `.claude/rules/common/component-boundaries.md` (Message Catalogs > Failure Policy) and follow it.

Before printing each message, look its ID up in the catalog text you read. When the ID is absent from both the chosen-language file and the `en` file, the output for that token is exactly `[missing message: <ID>]` (or `[missing catalog: <path>]` when the `en` file is missing): do not compose replacement wording, do not paraphrase the step's intent, and do not ask a question of your own in its place. For a message that does not take an answer, print that diagnostic in the message's position and continue. For an answer-required ID, follow the answer-required check below.

## When to Activate

**Activate when:**
- `$FIRECRAWL_API_KEY` environment variable is set
- skill-registry query `[search-adapter, firecrawl]` requests this adapter
- Web search, scraping, or crawling is needed and Firecrawl API access is available

**Do NOT activate when:**
- `$FIRECRAWL_API_KEY` is unset or empty — see Rate Limits & Error Handling
- MCP Firecrawl tool is already configured — use existing deep-research skill or MCP path instead
- Firecrawl Batch API or Map API is required — outside this skill's scope

## Search Procedure

All requests include `Authorization: Bearer $FIRECRAWL_API_KEY` and `--max-time 30`.

Every curl call sets the HTTP code to `000` when curl itself fails (connection error, timeout, or a transfer cut off mid-body), so a truncated body is never read as a result even if the server had already sent 200.

`$FIRECRAWL_API_KEY` appears as a `-H` argument, which other users of a shared system can see via `ps aux`. On shared servers, inject the key via `curl -K -`.

Use `jq -cn --arg val "$VALUE" '{field: $val}'` to safely escape user input before passing to curl. Each block builds the request body first and stops without sending a request when `jq` rejects an input value.

HTTP 200 alone is not success. The search and scrape blocks print the body to stdout only when it is one JSON object whose `success` is not `false` and whose `data` is an object. A search with zero results returns `data.web: []` and passes this check.

### /v2/search — Web Search

**Input parameters:**
- `QUERY` (string, required): search query
- `LIMIT` (integer, optional, default 10): number of results to return

**curl template:**
```bash
BODY=$(jq -cn --arg q "$QUERY" --argjson lim "${LIMIT:-10}" '
  if $q == "" then error("QUERY is empty")
  elif ($lim | type) == "number" and $lim >= 1 and $lim == ($lim | floor) then {"query": $q, "limit": $lim}
  else error("LIMIT must be a positive integer") end') || {
  echo "Error: invalid request input (QUERY or LIMIT)." >&2
  exit 1
}
RESP_FILE=$(mktemp)
trap 'rm -f "$RESP_FILE"' EXIT
HTTP_CODE=$(curl -s --max-time 30 -X POST https://api.firecrawl.dev/v2/search \
  -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
  -H "Content-Type: application/json" \
  -o "$RESP_FILE" -w "%{http_code}" \
  -d "$BODY") || HTTP_CODE="000"

if [ "$HTTP_CODE" != "200" ]; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl request failed (HTTP $HTTP_CODE)." >&2
  exit 1
fi
if ! jq -es 'length == 1 and (.[0] | type == "object" and .success != false and (.data | type) == "object")' "$RESP_FILE" >/dev/null 2>&1; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl returned an unexpected response body (HTTP 200)." >&2
  exit 1
fi
cat "$RESP_FILE"
```

**Raw response fields** (`data` is an object keyed by source; web results are in `data.web`, treat a missing `data.web` as an empty array):
- `data.web[].title` — page title
- `data.web[].url` — page URL
- `data.web[].description` — search result snippet

---

### /v2/scrape — Single URL Scraping

**Input parameters:**
- `URL` (string, required): target URL to scrape
- `FORMATS_JSON` (JSON array string, optional, default `'["markdown"]'`): response formats

**curl template:**
```bash
FORMATS_JSON=${FORMATS_JSON:-'["markdown"]'}
BODY=$(jq -cn --arg u "$URL" --argjson fmt "$FORMATS_JSON" '
  if $u == "" then error("URL is empty")
  elif ($fmt | type) == "array" then {"url": $u, "formats": $fmt}
  else error("FORMATS_JSON must be a JSON array") end') || {
  echo "Error: invalid request input (URL or FORMATS_JSON)." >&2
  exit 1
}
RESP_FILE=$(mktemp)
trap 'rm -f "$RESP_FILE"' EXIT
HTTP_CODE=$(curl -s --max-time 30 -X POST https://api.firecrawl.dev/v2/scrape \
  -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
  -H "Content-Type: application/json" \
  -o "$RESP_FILE" -w "%{http_code}" \
  -d "$BODY") || HTTP_CODE="000"

if [ "$HTTP_CODE" != "200" ]; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl request failed (HTTP $HTTP_CODE)." >&2
  exit 1
fi
if ! jq -es 'length == 1 and (.[0] | type == "object" and .success != false and (.data | type) == "object")' "$RESP_FILE" >/dev/null 2>&1; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl returned an unexpected response body (HTTP 200)." >&2
  exit 1
fi
cat "$RESP_FILE"
```

**Raw response fields:**
- `data.metadata.title` — page title
- `data.metadata.sourceURL` — original URL
- `data.markdown` — full page content in Markdown

---

### /v2/crawl — Multi-page Crawl (2 steps)

**Input parameters:**
- `URL` (string, required): crawl start URL
- `LIMIT` (integer, optional, default 10): max pages to crawl
- `SCRAPE_FORMATS_JSON` (JSON array string, optional, default `'["markdown"]'`): passed as `scrapeOptions.formats` in the request body

**Note:** Suited for small crawls (≤10 pages). The 5-poll / 50-second budget may be exhausted for larger sites; partial results are returned in that case.

Run Step 1 and Step 2 in one Bash call: concatenate both blocks in order, because `$JOB_ID` does not survive into a separate call. Set the Bash tool `timeout` to `480000` for that call; the default of 120 seconds is shorter than the worst case (about 430 seconds). Step 1 prints the job id to stderr; when Step 2 fails or is cut off, set `JOB_ID` to that id and run Step 2 alone instead of starting a second crawl.

#### Step 1: Start job (POST)

```bash
SCRAPE_FORMATS_JSON=${SCRAPE_FORMATS_JSON:-'["markdown"]'}
BODY=$(jq -cn --arg u "$URL" --argjson lim "${LIMIT:-10}" --argjson fmt "$SCRAPE_FORMATS_JSON" '
  if $u == "" then error("URL is empty")
  elif ($lim | type) != "number" or $lim < 1 or $lim != ($lim | floor) then error("LIMIT must be a positive integer")
  elif ($fmt | type) != "array" then error("SCRAPE_FORMATS_JSON must be a JSON array")
  else {"url": $u, "limit": $lim, "scrapeOptions": {"formats": $fmt}} end') || {
  echo "Error: invalid request input (URL, LIMIT, or SCRAPE_FORMATS_JSON)." >&2
  exit 1
}
CRAWL_RESP_FILE=$(mktemp)
trap 'rm -f "$CRAWL_RESP_FILE"' EXIT
HTTP_CODE=$(curl -s --max-time 30 -X POST https://api.firecrawl.dev/v2/crawl \
  -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
  -H "Content-Type: application/json" \
  -o "$CRAWL_RESP_FILE" -w "%{http_code}" \
  -d "$BODY") || HTTP_CODE="000"

if [ "$HTTP_CODE" != "200" ]; then
  cat "$CRAWL_RESP_FILE" >&2
  echo "Error: Firecrawl request failed (HTTP $HTTP_CODE) while starting the crawl." >&2
  exit 1
fi
JOB_ID=$(jq -rs 'if length == 1 and (.[0] | type == "object" and .success != false and (.id | type) == "string") then .[0].id
  else empty end' "$CRAWL_RESP_FILE" 2>/dev/null)
if [ -z "$JOB_ID" ]; then
  cat "$CRAWL_RESP_FILE" >&2
  echo "Error: Firecrawl did not return a job id" >&2
  exit 1
fi
rm -f "$CRAWL_RESP_FILE"
echo "Crawl job id: $JOB_ID" >&2
```

#### Step 2: Poll for completion (GET)

Poll interval: **10 seconds**, max attempts: **5**

```bash
if [ -z "${JOB_ID:-}" ]; then
  echo "Error: JOB_ID is empty. Run Step 1 and Step 2 in one Bash call, or set JOB_ID to the id Step 1 printed." >&2
  exit 1
fi
POLL_FILE=$(mktemp)
RESULT_FILE=$(mktemp)
MERGE_FILE=$(mktemp)
trap 'rm -f "$POLL_FILE" "$RESULT_FILE" "$MERGE_FILE"' EXIT
for i in $(seq 1 5); do
  sleep 10
  : > "$POLL_FILE"
  POLL_HTTP=$(curl -s --max-time 30 -X GET "https://api.firecrawl.dev/v2/crawl/$JOB_ID" \
    -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
    -o "$POLL_FILE" -w "%{http_code}") || POLL_HTTP="000"
  if [ "$POLL_HTTP" = "000" ]; then
    echo "Error: Firecrawl network error or timeout during crawl polling." >&2
    exit 1
  fi
  if [ "$POLL_HTTP" = "401" ] || [ "$POLL_HTTP" = "403" ]; then
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl API authentication failed (HTTP $POLL_HTTP)." >&2
    exit 1
  fi
  if [ "$POLL_HTTP" = "429" ]; then
    if [ "$i" -lt 5 ]; then sleep 4; continue; fi
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl rate limit exceeded during crawl polling." >&2
    exit 1
  fi
  if [ "$POLL_HTTP" -ge 500 ]; then
    if [ "$i" -lt 5 ]; then continue; fi
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl server error (HTTP $POLL_HTTP) during crawl polling." >&2
    exit 1
  fi
  if [ "$POLL_HTTP" != "200" ]; then
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl request failed (HTTP $POLL_HTTP) during crawl polling." >&2
    exit 1
  fi
  STATUS_RESPONSE=$(cat "$POLL_FILE")
  STATUS=$(printf '%s\n' "$STATUS_RESPONSE" | jq -r '.status // empty' 2>/dev/null)
  if [ -z "$STATUS" ]; then
    if [ "$i" -lt 5 ]; then continue; fi
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl returned an unexpected response body during crawl polling." >&2
    exit 1
  fi
  if [ "$STATUS" = "completed" ]; then break; fi
  if [ "$STATUS" = "failed" ] || [ "$STATUS" = "cancelled" ]; then
    printf '%s\n' "$STATUS_RESPONSE" >&2
    exit 1
  fi
  if [ "$i" -eq 5 ]; then
    if ! jq -es 'length == 1 and (.[0] | type == "object" and .success != false and (.data == null or (.data | type) == "array"))' "$POLL_FILE" >/dev/null 2>&1; then
      cat "$POLL_FILE" >&2
      echo "Error: Firecrawl returned an unexpected response body during crawl polling." >&2
      exit 1
    fi
    PARTIAL_COUNT=$(printf '%s\n' "$STATUS_RESPONSE" | jq '.data // [] | length')
    if [ "$PARTIAL_COUNT" -gt 0 ]; then
      printf '%s\n' "$STATUS_RESPONSE" | jq '{status:"partial", data:(.data // [])}'
    else
      echo '{"status":"timeout","data":[]}' >&2
      exit 1
    fi
  fi
done

# A completed response larger than 10 MB is split; .next points to the rest.
if [ "$STATUS" = "completed" ]; then
  if ! jq -es 'length == 1 and (.[0] | type == "object" and .success != false and (.data | type) == "array")' "$POLL_FILE" >/dev/null 2>&1; then
    cat "$POLL_FILE" >&2
    echo "Error: Firecrawl returned an unexpected response body for the completed crawl." >&2
    exit 1
  fi
  cp "$POLL_FILE" "$RESULT_FILE"
  INCOMPLETE=""
  RETRIED=""
  PAGES=0
  NEXT=$(jq -r '.next // empty' "$RESULT_FILE")
  while [ -n "$NEXT" ]; do
    case "$NEXT" in
      "https://api.firecrawl.dev/v2/crawl/$JOB_ID?"*) ;;
      *) INCOMPLETE="unexpected next URL"; break ;;
    esac
    if [ "$PAGES" -ge 5 ]; then INCOMPLETE="more than 5 follow-up pages"; break; fi
    : > "$POLL_FILE"
    POLL_HTTP=$(curl -s --max-time 30 -X GET "$NEXT" \
      -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
      -o "$POLL_FILE" -w "%{http_code}") || POLL_HTTP="000"
    if [ "$POLL_HTTP" = "429" ] && [ -z "$RETRIED" ]; then RETRIED=1; sleep 4; continue; fi
    if [ "$POLL_HTTP" != "200" ]; then
      cat "$POLL_FILE" >&2
      INCOMPLETE="HTTP $POLL_HTTP on a follow-up page"
      break
    fi
    PAGES=$((PAGES + 1))
    if ! jq -s 'if length == 2 and (.[1] | type == "object" and .success != false and (.data | type) == "array") then .[0] + {data: (.[0].data + .[1].data)}
        else error("unexpected page") end' "$RESULT_FILE" "$POLL_FILE" > "$MERGE_FILE" 2>/dev/null; then
      cat "$POLL_FILE" >&2
      INCOMPLETE="unexpected response body on a follow-up page"
      break
    fi
    cp "$MERGE_FILE" "$RESULT_FILE"
    # An empty page ends the data even when .next is still present.
    NEXT=$(jq -r 'if (.data | length) == 0 then empty else (.next // empty) end' "$POLL_FILE")
  done
  if [ -n "$INCOMPLETE" ]; then
    echo "Warning: crawl results are incomplete ($INCOMPLETE)." >&2
    jq '{status: "partial", data: .data}' "$RESULT_FILE"
  else
    jq 'del(.next)' "$RESULT_FILE"
  fi
fi
```

When a completed crawl has a `next` URL, the block follows it for up to 5 more pages and merges their `data`. It retries a 429 once per crawl. If a page cannot be fetched, more pages remain, or the URL is not this job's URL on `api.firecrawl.dev`, it prints the pages received so far with `"status": "partial"` and the reason on stderr. Report a `partial` result to the caller as incomplete. This applies to every follow-up failure, including 401, 403, 429, 5xx, and network failures: the rules under Rate Limits & Error Handling that propagate an error cover only the start call and polling before `completed`.

**Raw response fields:**
- `data[].metadata.title` — title of each page
- `data[].metadata.sourceURL` — URL of each page
- `data[].metadata.description` — meta description of each page
- `data[].markdown` — Markdown body of each page

## Response Format

Normalize all operation results into the following standard schema:

```json
{
  "query": "<original query or URL>",
  "results": [
    {
      "title": "<page title>",
      "url": "<page URL>",
      "snippet": "<summary text>"
    }
  ],
  "source": "firecrawl",
  "operation": "search"
}
```

`operation` is one of `"search"`, `"scrape"`, or `"crawl"`.

For crawl polling outcomes, an additional `"status"` field is included: `"completed"`, `"partial"`, or `"timeout"`. Partial and timeout responses still conform to the above schema; `results` may be empty for `"timeout"`.

### Snippet mapping rules

| Operation | Raw field | Extraction |
|-----------|-----------|------------|
| `/search` | `data.web[].description` | Use `description` as-is |
| `/scrape` | `data.markdown` | First 300 characters of `markdown` |
| `/crawl` | `data[].metadata.description` or `data[].markdown` | Use `metadata.description` if present; otherwise first 300 characters of `markdown` |

### Title fallback rule

When `title` is missing or empty, extract the domain from the URL:

```bash
# Preserves subdomains, strips scheme / port / path
jq -r '.url | capture("^[a-z]+://(?<host>[^/:]+)").host'
```

Example: `https://docs.example.com/guide` → `docs.example.com`

## Rate Limits & Error Handling

### Missing $FIRECRAWL_API_KEY

Abort immediately and return {{msg:KEY_MISSING}} to the caller.

### HTTP 429 (Rate limit exceeded)

Up to 3 attempts total (1 initial + 2 retries). Wait before each retry using exponential backoff: 2s before attempt 2, 4s before attempt 3.  
If attempt 3 still returns 429, propagate the error to the caller.

Apply this pattern to any operation (example shown for `/v2/search`):

```bash
BODY=$(jq -cn --arg q "$QUERY" --argjson lim "${LIMIT:-10}" '
  if $q == "" then error("QUERY is empty")
  elif ($lim | type) == "number" and $lim >= 1 and $lim == ($lim | floor) then {"query": $q, "limit": $lim}
  else error("LIMIT must be a positive integer") end') || {
  echo "Error: invalid request input (QUERY or LIMIT)." >&2
  exit 1
}
RESP_FILE=$(mktemp)
trap 'rm -f "$RESP_FILE"' EXIT
for attempt in 1 2 3; do
  : > "$RESP_FILE"
  HTTP_CODE=$(curl -s --max-time 30 -X POST https://api.firecrawl.dev/v2/search \
    -H "Authorization: Bearer $FIRECRAWL_API_KEY" \
    -H "Content-Type: application/json" \
    -o "$RESP_FILE" -w "%{http_code}" \
    -d "$BODY") || HTTP_CODE="000"
  if [ "$HTTP_CODE" != "429" ]; then break; fi
  if [ "$attempt" -lt 3 ]; then sleep $((2 ** attempt)); fi
done
if [ "$HTTP_CODE" != "200" ]; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl request failed (HTTP $HTTP_CODE)." >&2
  exit 1
fi
if ! jq -es 'length == 1 and (.[0] | type == "object" and .success != false and (.data | type) == "object")' "$RESP_FILE" >/dev/null 2>&1; then
  cat "$RESP_FILE" >&2
  echo "Error: Firecrawl returned an unexpected response body (HTTP 200)." >&2
  exit 1
fi
cat "$RESP_FILE"
```

### HTTP 401 / 403 (Authentication error)

The API key is invalid or lacks permission. Do not retry — propagate {{msg:AUTH_FAILED}} immediately (`{http_status}`: `401` or `403`).

### Other HTTP 4xx (402, 410, and the rest)

Do not retry and do not treat the response as an empty result. Propagate {{msg:REQUEST_FAILED}} immediately. `{http_status}` is the HTTP status code; `{detail}` is the `error` field of the response body, or the status code when the field is absent. HTTP 410 with `code: "ENDPOINT_REMOVED"` means Firecrawl removed the API version this skill targets, and `replacement` names the new endpoint.

### HTTP 5xx (Server error)

For `/v2/search`, `/v2/scrape`, and the `/v2/crawl` start call, do not retry; propagate {{msg:REQUEST_FAILED}} with the same `{http_status}` and `{detail}` rules as other HTTP 4xx. During crawl polling, a 5xx response uses up one of the 5 polls; if the 5th poll also returns 5xx, propagate {{msg:REQUEST_FAILED}}.

### Network failure or timeout (HTTP code `000`)

`--max-time 30` is set on all curl calls. On a connection error, timeout, or cut-off transfer, propagate {{msg:REQUEST_FAILED}} without retrying, including during crawl polling (`{http_status}`: `000`; `{detail}`: a short description of the network error or timeout). Do not return data from an earlier poll. Exception: a failure while following `next` after `completed` returns the received pages as `partial` (see `/v2/crawl` Step 2).

### Unexpected HTTP 200 body

For `/v2/search` and `/v2/scrape`: the body is empty, not a single JSON object, has `success: false`, or lacks an object `data`. For a `completed` crawl: the body has `success: false` or lacks an array `data`. For the crawl start response, which has no `data`: the body is not a single JSON object, has `success: false`, or lacks a non-empty string `id`. For an unfinished crawl at the 5th poll: the body is not a single JSON object, has `success: false`, or has a `data` that is not an array. In these cases do not treat it as zero results; propagate {{msg:REQUEST_FAILED}} (`{http_status}`: `200`; `{detail}`: the `error` field of the body, or a short description when the field is absent).

### Invalid input value

When `QUERY` or `URL` is empty, `LIMIT` is not a positive integer, or a formats value is not a JSON array, the block exits before sending a request. Fix the value and run it again.

### /crawl polling failure (5 attempts exhausted)

After 5 polls (50 seconds total) without `status == "completed"`:
- If `data` array is non-empty → return partial results with `"status": "partial"`
- If `data` is empty → propagate a timeout error to the caller
