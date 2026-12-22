// adapter-firecrawl.test.js — adapter-firecrawl 스킬의 셸 블록을 가짜 curl로 실행해 오류 처리를 검사
// SKILL.md의 bash 블록을 그대로 꺼내 zsh·bash에서 돌린다. 네트워크와 API 키는 쓰지 않는다.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

// 이 파일은 <root>/.harness/scripts/ 에 있다 (src/ 원본과 self-sync 사본 모두 같은 구조).
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SKILL = readFileSync(join(ROOT, '.claude/skills/adapter-firecrawl/SKILL.md'), 'utf8').replaceAll('\r\n', '\n')

// 사용자 셸 설정이 PATH를 바꾸지 않도록 zsh는 -f로 띄운다.
const SHELLS = [['bash', []], ['zsh', ['-f']]].filter(([sh]) => spawnSync(sh, ['-c', ':']).status === 0)

// 실행 조건이 없으면 엉뚱한 이유로 실패하거나 0건으로 통과하지 않도록 이유를 적고 건너뛴다.
function skipReason() {
  if (process.platform === 'win32') return '가짜 명령이 POSIX 셸 전용이다'
  if (SHELLS.length === 0) return 'bash·zsh가 없다'
  if (spawnSync('jq', ['--version']).status !== 0) return 'jq가 없다'
  return false
}
const SKIP = skipReason()

function block(heading) {
  const at = SKILL.indexOf(`\n${heading}`)
  assert.notEqual(at, -1, `제목 없음: ${heading}`)
  const found = SKILL.slice(at).match(/```bash\n([\s\S]*?)```/)
  assert.ok(found, `bash 블록 없음: ${heading}`)
  return found[1]
}

const SEARCH = block('### /v2/search')
const SCRAPE = block('### /v2/scrape')
const START = block('#### Step 1: Start job')
const POLL = block('#### Step 2: Poll')
const RETRY = block('### HTTP 429')

// 응답 n번째는 <dir>/n.json: { code, body, exit }. body가 없으면 실제 curl처럼 -o 파일을 건드리지 않는다.
const FAKE_CURL = `#!/usr/bin/env node
const fs = require('fs'), path = require('path')
const dir = process.env.FAKE_DIR, count = path.join(dir, 'count')
const n = (fs.existsSync(count) ? Number(fs.readFileSync(count, 'utf8')) : 0) + 1
fs.writeFileSync(count, String(n))
fs.appendFileSync(path.join(dir, 'args'), JSON.stringify(process.argv.slice(2)) + '\\n')
const r = JSON.parse(fs.readFileSync(path.join(dir, n + '.json'), 'utf8'))
const out = process.argv[process.argv.indexOf('-o') + 1]
if (r.body !== undefined) fs.writeFileSync(out, r.body)
process.stdout.write(r.code)
process.exitCode = r.exit || 0
`

// 새로 만든 실행 파일은 macOS에서 첫 실행이 느려, 가짜 명령은 한 번만 만들어 함께 쓴다.
const BIN = mkdtempSync(join(tmpdir(), 'firecrawl-bin-'))
after(() => rmSync(BIN, { recursive: true, force: true }))
const STUBS = {
  curl: FAKE_CURL,
  sleep: '#!/bin/sh\n',
  // macOS mktemp는 TMPDIR을 무시할 수 있어 임시 파일 위치를 고정한다.
  mktemp: '#!/bin/sh\nPATH=/usr/bin:/bin exec mktemp "$FAKE_DIR/tmp/f.XXXXXX"\n',
}
for (const [name, body] of Object.entries(STUBS)) {
  writeFileSync(join(BIN, name), body)
  chmodSync(join(BIN, name), 0o755)
}

// 사용자 환경의 같은 이름 변수가 스킬 입력이나 PATH를 바꾸지 않게 자식 셸에 넘기지 않는다.
const NOT_INHERITED = new Set(['BASH_ENV', 'QUERY', 'URL', 'LIMIT', 'FORMATS_JSON', 'SCRAPE_FORMATS_JSON', 'JOB_ID'])

function run([shell, flags], script, responses, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'firecrawl-test-'))
  try {
    const tmp = join(dir, 'tmp')
    mkdirSync(tmp)
    responses.forEach((r, i) => writeFileSync(join(dir, `${i + 1}.json`), JSON.stringify(r)))
    // 셸 설정이 PATH를 바꿔 실제 curl이 잡히면 네트워크를 쓰지 않고 멈춘다.
    const guard = `[ "$(command -v curl)" = "${join(BIN, 'curl')}" ] || { echo 'fake curl not in use' >&2; exit 99; }\n`
    const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !NOT_INHERITED.has(k)))
    const res = spawnSync(shell, [...flags, '-c', guard + script], {
      encoding: 'utf8',
      timeout: 20000,
      env: {
        ...inherited, ...env,
        PATH: `${BIN}${delimiter}${process.env.PATH}`, FAKE_DIR: dir, FIRECRAWL_API_KEY: 'test-key',
      },
    })
    const count = join(dir, 'count')
    const args = join(dir, 'args')
    return {
      status: res.status, stdout: res.stdout, stderr: res.stderr,
      calls: existsSync(count) ? Number(readFileSync(count, 'utf8')) : 0,
      args: existsSync(args) ? readFileSync(args, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [],
      leftovers: readdirSync(tmp),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const json = (value, code = '200') => ({ code, body: JSON.stringify(value) })
const NET_FAIL = { code: '000', exit: 28 }
const SCRAPING = json({ status: 'scraping', data: [{ markdown: 'old' }] })
const DONE = json({ status: 'completed', data: [{ markdown: 'a\nb' }] })
const JOB = { JOB_ID: 'job-1' }
const INPUT = { QUERY: 'q', URL: 'https://example.com' }

function each(name, fn) {
  if (SKIP) return test(name, { skip: SKIP }, () => {})
  for (const shell of SHELLS) test(`${name} (${shell[0]})`, () => fn(shell))
}

each('poll: 이전 응답 뒤 네트워크가 끊기면 오래된 결과를 내지 않고 바로 실패한다', (shell) => {
  const r = run(shell, POLL, [SCRAPING, NET_FAIL, NET_FAIL, NET_FAIL, NET_FAIL], JOB)
  assert.equal(r.status, 1)
  assert.equal(r.stdout, '')
  assert.equal(r.calls, 2)
  assert.match(r.stderr, /network/i)
})

each('poll: 첫 호출의 네트워크 실패를 재시도하지 않는다', (shell) => {
  const r = run(shell, POLL, Array(5).fill(NET_FAIL), JOB)
  assert.equal(r.status, 1)
  assert.equal(r.calls, 1)
  assert.match(r.stderr, /network/i)
})

each('poll: 본문을 받다가 끊긴 200 응답을 결과로 쓰지 않는다', (shell) => {
  const r = run(shell, POLL, Array(5).fill({ ...DONE, exit: 28 }), JOB)
  assert.equal(r.status, 1)
  assert.equal(r.stdout, '')
})

each('poll: 본문이 빈 200 응답이 이전 응답을 되살리지 않는다', (shell) => {
  const r = run(shell, POLL, [SCRAPING, ...Array(4).fill({ code: '200' })], JOB)
  assert.equal(r.status, 1)
  assert.equal(r.stdout, '')
})

each('poll: 200이 아닌 나머지 응답은 상태 코드와 함께 실패한다', (shell) => {
  for (const code of ['302', '402', '410']) {
    const r = run(shell, POLL, Array(5).fill(json({ status: 'completed', data: [1] }, code)), JOB)
    assert.equal(r.status, 1, code)
    assert.equal(r.stdout, '', code)
    assert.ok(r.stderr.includes(`HTTP ${code}`), code)
    assert.equal(r.calls, 1, code)
  }
})

each('poll: 5xx와 429는 다시 폴링하고 완료 결과를 낸다', (shell) => {
  const r = run(shell, POLL, [json({}, '503'), json({}, '429'), DONE], JOB)
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(r.stdout), { status: 'completed', data: [{ markdown: 'a\nb' }] })
  assert.equal(r.calls, 3)
})

each('poll: 5회 모두 진행 중이면 받은 데이터를 partial로 낸다', (shell) => {
  const r = run(shell, POLL, Array(5).fill(SCRAPING), JOB)
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(r.stdout), { status: 'partial', data: [{ markdown: 'old' }] })
})

each('poll: 5회째도 5xx나 429면 상태를 알리고 실패한다', (shell) => {
  for (const [code, expected] of [['503', /HTTP 503/], ['429', /rate limit/]]) {
    const r = run(shell, POLL, Array(5).fill(json({ error: 'server detail' }, code)), JOB)
    assert.equal(r.status, 1, code)
    assert.equal(r.stdout, '', code)
    assert.equal(r.calls, 5, code)
    assert.match(r.stderr, expected)
    assert.match(r.stderr, /server detail/)
  }
})

each('poll: 401·403은 인증 오류로 바로 실패한다', (shell) => {
  for (const code of ['401', '403']) {
    const r = run(shell, POLL, Array(5).fill(json({ error: 'bad key' }, code)), JOB)
    assert.equal(r.status, 1, code)
    assert.equal(r.stdout, '', code)
    assert.equal(r.calls, 1, code)
    assert.match(r.stderr, /authentication failed/)
    assert.match(r.stderr, /bad key/)
  }
})

each('poll: failed·cancelled 작업과 데이터 없는 timeout은 stdout 없이 실패한다', (shell) => {
  for (const [status, calls] of [['failed', 1], ['cancelled', 1], ['scraping', 5]]) {
    const r = run(shell, POLL, Array(5).fill(json({ status, data: [] })), JOB)
    assert.equal(r.status, 1, status)
    assert.equal(r.stdout, '', status)
    assert.equal(r.calls, calls, status)
  }
})

each('crawl 시작: 끊긴 200 응답과 id 없는 200 응답은 폴링 없이 실패한다', (shell) => {
  const cut = run(shell, `${START}\n${POLL}`, [{ ...json({ id: 'job-1' }), exit: 28 }, DONE], INPUT)
  assert.equal(cut.status, 1)
  assert.equal(cut.calls, 1)
  assert.match(cut.stderr, /HTTP 000/)
  const noId = run(shell, `${START}\n${POLL}`, [json({ success: true }), DONE], INPUT)
  assert.equal(noId.status, 1)
  assert.equal(noId.calls, 1)
  assert.match(noId.stderr, /job id/)
})

each('crawl 시작: 네트워크 실패와 HTTP 오류의 상태 코드를 알린다', (shell) => {
  for (const [res, expected] of [[NET_FAIL, 'HTTP 000'], [{ code: '502', body: '' }, 'HTTP 502'], [json({ error: 'x' }, '402'), 'HTTP 402']]) {
    const r = run(shell, START, [res], INPUT)
    assert.equal(r.status, 1, expected)
    assert.equal(r.stdout, '', expected)
    assert.ok(r.stderr.includes(expected), `${expected}: ${r.stderr}`)
  }
})

each('crawl: 두 단계를 한 셸에서 실행해도 임시 파일이 남지 않는다', (shell) => {
  const r = run(shell, `${START}\n${POLL}`, [json({ success: true, id: 'job-1' }), DONE], INPUT)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(JSON.parse(r.stdout).status, 'completed')
  assert.deepEqual(r.leftovers, [])
})

for (const [name, script] of [['search', SEARCH], ['scrape', SCRAPE], ['429 재시도', RETRY]]) {
  each(`${name}: 성공하면 본문을 stdout으로 낸다`, (shell) => {
    const r = run(shell, script, [json({ data: { markdown: 'a\nb' } })], INPUT)
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(JSON.parse(r.stdout), { data: { markdown: 'a\nb' } })
  })

  each(`${name}: 오류 본문은 stderr로만 내고 실패한다`, (shell) => {
    const r = run(shell, script, [json({ error: 'no credits' }, '402')], INPUT)
    assert.equal(r.status, 1)
    assert.equal(r.stdout, '')
    assert.match(r.stderr, /no credits/)
    assert.match(r.stderr, /HTTP 402/)
  })

  each(`${name}: 본문을 받다가 끊긴 200 응답은 실패한다`, (shell) => {
    const r = run(shell, script, [{ code: '200', body: '{"data":', exit: 28 }], INPUT)
    assert.equal(r.status, 1)
    assert.equal(r.stdout, '')
  })
}

each('429 재시도: 429는 다시 시도하고, 이어진 네트워크 실패에 이전 본문을 섞지 않는다', (shell) => {
  const ok = run(shell, RETRY, [json({ error: 'slow down' }, '429'), json({ data: { web: [] } })], INPUT)
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(ok.calls, 2)
  const bad = run(shell, RETRY, [json({ error: 'slow down' }, '429'), NET_FAIL], INPUT)
  assert.equal(bad.status, 1)
  assert.equal(bad.calls, 2)
  assert.doesNotMatch(bad.stderr, /slow down/)
  assert.match(bad.stderr, /HTTP 000/)
})

for (const [name, script] of [['search', SEARCH], ['scrape', SCRAPE], ['429 재시도', RETRY]]) {
  each(`${name}: 200이어도 본문이 결과 형식이 아니면 stdout 없이 실패한다`, (shell) => {
    const bodies = ['', '<html>gateway</html>', '{"success":false,"error":"x"}', '{"success":false,"data":{}}', '{"success":true}', '{"data":[]}', 'null', '{"data":{}}{"data":{}}']
    for (const body of bodies) {
      const r = run(shell, script, [{ code: '200', body }], INPUT)
      assert.equal(r.status, 1, body)
      assert.equal(r.stdout, '', body)
      assert.ok(r.stderr.includes(body), body)
      assert.match(r.stderr, /unexpected response/i, body)
    }
  })
}

each('search: 결과가 0건인 응답은 성공한다', (shell) => {
  for (const data of [{ web: [] }, {}]) {
    const r = run(shell, SEARCH, [json({ success: true, data })], INPUT)
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(JSON.parse(r.stdout).data, data)
  }
})

each('잘못된 LIMIT·formats 값이면 요청하지 않고 실패한다', (shell) => {
  const cases = [
    ...[SEARCH, RETRY, START].flatMap((b) => ['abc', '"5"', '0', '-1', '1.5'].map((LIMIT) => [b, { LIMIT }])),
    [SEARCH, { QUERY: '' }], [RETRY, { QUERY: '' }], [SCRAPE, { URL: '' }], [START, { URL: '' }],
    ...['markdown', '"markdown"', '{}'].flatMap((f) => [[SCRAPE, { FORMATS_JSON: f }], [START, { SCRAPE_FORMATS_JSON: f }]]),
  ]
  for (const [script, env] of cases) {
    const label = JSON.stringify(env)
    const r = run(shell, script, [json({ success: true, id: 'job-1', data: {} })], { ...INPUT, ...env })
    assert.equal(r.status, 1, label)
    assert.equal(r.calls, 0, label)
    assert.equal(r.stdout, '', label)
    assert.match(r.stderr, /invalid request input/i, label)
  }
})

each('입력값이 요청 본문에 그대로 들어간다', (shell) => {
  const QUERY = `a "b" $(id) \`id\` 'c'`
  const sent = (r) => JSON.parse(r.args[0][r.args[0].indexOf('-d') + 1])
  const ok = [json({ success: true, id: 'job-1', data: {} })]
  for (const b of [SEARCH, RETRY]) assert.deepEqual(sent(run(shell, b, ok, { ...INPUT, QUERY, LIMIT: '3' })), { query: QUERY, limit: 3 })
  assert.deepEqual(sent(run(shell, SCRAPE, ok, INPUT)), { url: INPUT.URL, formats: ['markdown'] })
  assert.deepEqual(sent(run(shell, START, ok, INPUT)), { url: INPUT.URL, limit: 10, scrapeOptions: { formats: ['markdown'] } })
})

each('poll: JOB_ID가 없으면 요청하지 않고 실패한다', (shell) => {
  const r = run(shell, POLL, [DONE], { JOB_ID: '' })
  assert.equal(r.status, 1)
  assert.equal(r.calls, 0)
  assert.match(r.stderr, /JOB_ID/)
})

const nextUrl = (skip) => `https://api.firecrawl.dev/v2/crawl/job-1?skip=${skip}`
const page = (n, next) => json({ status: 'completed', data: [{ markdown: `p${n}` }], ...(next === undefined ? {} : { next }) })

each('poll: 완료 응답의 next를 끝까지 따라가 합친다', (shell) => {
  const r = run(shell, POLL, [page(1, nextUrl(1)), page(2, nextUrl(2)), page(3, null)], JOB)
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.status, 'completed')
  assert.deepEqual(out.data.map((d) => d.markdown), ['p1', 'p2', 'p3'])
  assert.ok(!('next' in out))
  assert.ok(r.args[1].includes(nextUrl(1)) && r.args[2].includes(nextUrl(2)))
  for (const args of r.args) {
    assert.ok(args.includes('Authorization: Bearer test-key'))
    assert.equal(args[args.indexOf('--max-time') + 1], '30')
  }
  assert.deepEqual(r.leftovers, [])
})

each('poll: next 쪽이 비어 있으면 next가 남아 있어도 완료로 끝낸다', (shell) => {
  const r = run(shell, POLL, [page(1, nextUrl(1)), json({ status: 'completed', data: [], next: nextUrl(1) })], JOB)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls, 2)
  assert.equal(JSON.parse(r.stdout).status, 'completed')
})

each('poll: next 쪽을 받지 못하면 받은 데이터를 partial로 내고 이유를 알린다', (shell) => {
  const failures = [NET_FAIL, json({ error: 'x' }, '500'), { code: '200', body: '' }, { code: '200', body: '<html>' }, json({ status: 'completed' }), { ...page(2), exit: 28 }, json({ success: false, error: 'x', data: [] }), json({ error: 'x' }, '401')]
  for (const bad of failures) {
    const label = JSON.stringify(bad)
    const r = run(shell, POLL, [page(1, nextUrl(1)), bad], JOB)
    assert.equal(r.status, 0, label)
    assert.deepEqual(JSON.parse(r.stdout), { status: 'partial', data: [{ markdown: 'p1' }] }, label)
    assert.match(r.stderr, /incomplete/i, label)
  }
})

each('poll: 다른 주소의 next에는 API 키를 보내지 않는다', (shell) => {
  for (const next of ['https://evil.example/v2/crawl/job-1?skip=1', 'https://api.firecrawl.dev.evil.example/v2/crawl/job-1?skip=1', 'http://api.firecrawl.dev/v2/crawl/job-1?skip=1', 'https://api.firecrawl.dev/v2/crawl/other?skip=1', 'https://api.firecrawl.dev/v2/crawl/job-10?skip=1']) {
    const r = run(shell, POLL, [page(1, next), page(2)], JOB)
    assert.equal(r.calls, 1, next)
    assert.equal(JSON.parse(r.stdout).status, 'partial', next)
    assert.match(r.stderr, /incomplete/i, next)
  }
})

each('poll: next는 5쪽까지만 따라가고 남으면 partial로 낸다', (shell) => {
  const r = run(shell, POLL, Array.from({ length: 8 }, (_, i) => page(i + 1, nextUrl(i + 1))), JOB)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls, 6)
  const out = JSON.parse(r.stdout)
  assert.equal(out.status, 'partial')
  assert.equal(out.data.length, 6)
})

each('poll: 완료 응답에 data 배열이 없거나 success가 false면 stdout 없이 실패한다', (shell) => {
  for (const body of [{ status: 'completed' }, { success: false, status: 'completed', error: 'x', data: [] }, { status: 'completed', data: { a: 1 } }]) {
    const label = JSON.stringify(body)
    const r = run(shell, POLL, [json(body)], JOB)
    assert.equal(r.status, 1, label)
    assert.equal(r.stdout, '', label)
    assert.ok(r.stderr.includes(label), label)
    assert.match(r.stderr, /unexpected response/i, label)
  }
})

each('poll: 완료된 쪽이 0개면 빈 결과로 성공한다', (shell) => {
  const r = run(shell, POLL, [json({ status: 'completed', data: [] })], JOB)
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(r.stdout), { status: 'completed', data: [] })
})

each('poll: status가 없는 응답이 이어지면 본문을 알리고 실패한다', (shell) => {
  const r = run(shell, POLL, Array(5).fill(json({ success: false, error: 'Job expired' })), JOB)
  assert.equal(r.status, 1)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /Job expired/)
})

each('poll: 이어 받기의 429는 한 번만 다시 시도한다', (shell) => {
  const limited = json({ error: 'slow down' }, '429')
  const ok = run(shell, POLL, [page(1, nextUrl(1)), limited, page(2, null)], JOB)
  assert.equal(ok.calls, 3)
  assert.equal(JSON.parse(ok.stdout).status, 'completed')
  const bad = run(shell, POLL, [page(1, nextUrl(1)), limited, limited, page(2, null)], JOB)
  assert.equal(bad.calls, 3)
  assert.equal(JSON.parse(bad.stdout).status, 'partial')
  assert.match(bad.stderr, /slow down/)
})

each('crawl 시작: 작업 id를 stderr에 남긴다', (shell) => {
  const r = run(shell, START, [json({ success: true, id: 'job-1' })], INPUT)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /job-1/)
})

each('crawl 시작: 200이어도 본문이 작업 생성 형식이 아니면 폴링 없이 실패한다', (shell) => {
  const bodies = ['{"success":false,"id":"job-1"}', '{"id":123}', '{"id":{}}', '{"id":""}', '{"id":"a"}{"id":"b"}', '["job-1"]', '<html>', '']
  for (const body of bodies) {
    const r = run(shell, `${START}\n${POLL}`, [{ code: '200', body }, DONE], INPUT)
    assert.equal(r.status, 1, body)
    assert.equal(r.calls, 1, body)
    assert.equal(r.stdout, '', body)
    assert.ok(r.stderr.includes(body), body)
    assert.match(r.stderr, /job id/, body)
  }
})

each('poll: 5회째 진행 중 응답의 형식이 틀리면 partial로 내지 않는다', (shell) => {
  const bodies = ['{"status":"scraping","data":"abc"}', '{"status":"scraping","data":{"a":1}}', '{"status":"scraping","data":5}', '{"success":false,"status":"scraping","data":[1]}', '{"status":"scraping","data":[1]}{"status":"scraping","data":[2]}']
  for (const body of bodies) {
    const r = run(shell, POLL, Array(5).fill({ code: '200', body }), JOB)
    assert.equal(r.status, 1, body)
    assert.equal(r.stdout, '', body)
    assert.ok(r.stderr.includes(body), body)
    assert.match(r.stderr, /unexpected response/i, body)
  }
})
