// check-skill-versions.test.mjs — 출처 표 점검 명령의 시험 (node:test)
//
// Usage: node --test scripts/check-skill-versions.test.mjs
//
// 시험마다 임시 저장소를 만들고 점검 스크립트를 복사해 실행한다.
// node --import 로 fetch 와 현재 시각을 바꾸므로 네트워크를 쓰지 않고 날짜에 따라 결과가 달라지지 않는다.
import { afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = 'scripts/check-skill-versions.mjs'
const NOW = '2026-06-30T12:00:00Z'
const HEADER = '| Kind | Name | Version | Checked | Source |\n|---|---|---|---|---|'
const FASTIFY = '| npm | fastify | 5.1.0 | 2026-06-30 | https://fastify.dev/ |'
const NPM = 'https://registry.npmjs.org'
const PYPI = 'https://pypi.org/pypi'

// 응답: 문자열은 최신 버전, 숫자는 HTTP 상태, 'throw' 와 'dns' 는 연결 실패, 'hang' 은 응답 없음, 객체는 본문
const PRELOAD = `
import { appendFileSync } from 'node:fs'
const { now, responses, log } = JSON.parse(process.env.STUB)
Date.now = () => Date.parse(now)
const timeout = AbortSignal.timeout.bind(AbortSignal)
AbortSignal.timeout = (ms) => {
  if (!(ms > 0 && ms <= 30000)) throw new Error('unexpected timeout ' + ms)
  return timeout(20)
}
globalThis.fetch = async (url, options) => {
  appendFileSync(log, url + '\\n')
  if (!options?.signal) throw new Error('no time limit')
  if (options.redirect !== 'error') throw new Error('redirects are followed')
  const value = responses[url]
  if (value === undefined || value === 'throw') throw new TypeError('fetch failed')
  if (value === 'dns') throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } })
  if (value === 'hang') {
    const keepAlive = setTimeout(() => {}, 5000)
    await new Promise((_, reject) => options.signal.addEventListener('abort', () => {
      clearTimeout(keepAlive)
      reject(options.signal.reason)
    }))
  }
  if (typeof value === 'number') return new Response('{}', { status: value })
  if (typeof value === 'object') return Response.json(value)
  return Response.json(url.includes('pypi.org') ? { info: { version: value } } : { version: value })
}
`

let dir

const at = (...parts) => join(dir, ...parts)

function putSkill(name, body) {
  mkdirSync(at('src/.claude/skills', name), { recursive: true })
  writeFileSync(at('src/.claude/skills', name, 'SKILL.md'), `---\nname: ${name}\n---\n\n# ${name}\n\n${body}\n`)
}

const table = (...rows) => `## Sources\n\n${[HEADER, ...rows].join('\n')}`
const putRows = (name, ...rows) => putSkill(name, table(...rows))
const row = (kind, name, version, checked = '2026-06-30') => `| ${kind} | ${name} | ${version} | ${checked} | https://example.com/ |`

function run({ args = [], responses = {}, now = NOW } = {}) {
  const log = at('fetch.log')
  rmSync(log, { force: true })
  const result = spawnSync(process.execPath, ['--import', pathToFileURL(at('preload.mjs')).href, at(SCRIPT), ...args], {
    encoding: 'utf8',
    cwd: tmpdir(),
    env: { ...process.env, STUB: JSON.stringify({ now, responses, log }) },
  })
  if (result.error) throw result.error
  const urls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  return { status: result.status, lines: result.stdout.trim().split('\n'), stderr: result.stderr, urls }
}

const offline = (options = {}) => run({ ...options, args: ['--offline'] })

// 스킬 하나의 표가 invalid 한 줄로만 나오고 1로 끝나는지 확인한다
function assertInvalid(reason, options) {
  const { status, lines } = offline(options)
  assert.equal(lines.length, 1, lines.join('\n'))
  assert.match(lines[0], /^stack-a: invalid: /)
  assert.match(lines[0], reason)
  assert.equal(status, 1)
}

function assertClean({ status, lines }) {
  assert.deepEqual(lines, ['1 skill(s) checked, no problems found.'])
  assert.equal(status, 0)
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'skill-versions-')))
  mkdirSync(at('scripts'))
  cpSync(join(REPO, SCRIPT), at(SCRIPT))
  writeFileSync(at('preload.mjs'), PRELOAD)
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('표의 형식 (--offline)', () => {
  test('올바른 표는 문제가 없다', () => {
    putSkill('stack-a', `${table(
      FASTIFY,
      row('npm', '@fastify/jwt', '10.0.0-rc.1'),
      row('pypi', 'langchain', '1.7.1'),
      row('pypi', 'pytz', '2026.1'),
      row('doc', 'OpenAI models', '-'),
    )}\n\nNot verified: real API calls.`)
    assertClean(offline())
  })

  test('CRLF 파일도 읽는다', () => {
    putSkill('stack-a', table(FASTIFY).replaceAll('\n', '\r\n'))
    assertClean(offline())
  })

  test('표가 없는 새 스킬은 invalid 다', () => {
    putRows('stack-a', FASTIFY)
    putSkill('stack-new', 'No table here.')
    const { status, lines } = offline()
    assert.deepEqual(lines, ['stack-new: invalid: no "## Sources" section'])
    assert.equal(status, 1)
  })

  test('SKILL.md 가 없는 스킬은 invalid 다', () => {
    mkdirSync(at('src/.claude/skills/stack-a'), { recursive: true })
    assertInvalid(/SKILL\.md/)
  })

  test('코드 블록 안의 표는 출처 표가 아니다', () => {
    putSkill('stack-a', `\`\`\`markdown\n${table(FASTIFY)}\n\`\`\``)
    assertInvalid(/no "## Sources" section/)
  })

  test('Sources 가 둘이면 invalid 다', () => {
    putSkill('stack-a', `${table(FASTIFY)}\n\n${table(FASTIFY)}`)
    assertInvalid(/more than one/)
  })

  test('Sources 뒤에 다른 절이 있으면 invalid 다', () => {
    putSkill('stack-a', `${table(FASTIFY)}\n\n## More`)
    assertInvalid(/last section/)
  })

  test('제목 행이나 행이 없으면 invalid 다', () => {
    putSkill('stack-a', `## Sources\n\n${HEADER.replace('Checked', 'Date')}\n${FASTIFY}`)
    assertInvalid(/header/)
    putSkill('stack-a', `## Sources\n\n${HEADER.replace('Kind | Name', 'Kind,Name')}\n${FASTIFY}`)
    assertInvalid(/header/)
    putSkill('stack-a', '## Sources')
    assertInvalid(/header/)
    putSkill('stack-a', `## Sources\n\n${HEADER.split('\n')[0]}\n${FASTIFY}`)
    assertInvalid(/header/)
    putSkill('stack-a', table())
    assertInvalid(/no rows/)
  })

  test('빈 줄로 끊긴 행을 조용히 넘기지 않는다', () => {
    putSkill('stack-a', `${table(FASTIFY)}\n\n${row('npm', 'zod', '4.0.0')}`)
    assertInvalid(/outside the table/)
  })

  test('표 뒤에는 빈 줄과 Not verified 줄만 온다', () => {
    const bare = 'npm | zod | 4.0.0 | 2026-06-30 | https://example.com/'
    for (const after of [bare, `\n${bare}`, 'Not verified: joined to the table.', '\nMore\n----', '\n  ## More', '\n##\tMore']) {
      putSkill('stack-a', `${table(FASTIFY)}\n${after}`)
      const { status, lines } = offline()
      assert.match(lines[0], /^stack-a: invalid: a line is outside the table: /, after)
      assert.equal(status, 1)
    }
  })

  test('한 줄로 쓴 백틱 세 개는 코드 블록을 열지 않는다', () => {
    putSkill('stack-a', `\`\`\` x \`\`\`\n\n${table(FASTIFY)}`)
    assertClean(offline())
  })

  for (const [title, line, reason] of [
    ['열이 모자란 행', '| npm | fastify | 5.1.0 | 2026-06-30 |', /5 columns/],
    ['열이 남는 행', `${FASTIFY} extra |`, /5 columns/],
    ['모르는 Kind', row('gem', 'rails', '8.0.0'), /Kind/],
    ['형식이 틀린 npm 이름', row('npm', '../evil', '1.0.0'), /Name/],
    ['뒤에 경로가 붙은 npm 이름', row('npm', 'fastify/../evil', '1.0.0'), /Name/],
    ['형식이 틀린 pypi 이름', row('pypi', 'a/b', '1.0.0'), /Name/],
    ['빈 doc 이름', row('doc', '', '-'), /Name/],
    ['범위로 적은 npm 버전', row('npm', 'fastify', '5.x'), /Version/],
    ['두 버전 사이로 적은 npm 버전', row('npm', 'fastify', '5.1.0 - 6.0.0'), /Version/],
    ['두 조건으로 적은 pypi 버전', row('pypi', 'langchain', '1.7.1,<2'), /Version/],
    ['부 버전이 없는 pypi 버전', row('pypi', 'langchain', '1'), /Version/],
    ['버전을 적은 doc 행', row('doc', 'Node.js', '26'), /Version/],
    ['형식이 틀린 날짜', row('npm', 'fastify', '5.1.0', '30/06/2026'), /Checked/],
    ['없는 날짜', row('npm', 'fastify', '5.1.0', '2026-02-30'), /Checked/],
    ['https 가 아닌 주소', FASTIFY.replace('https:', 'http:'), /Source/],
  ]) {
    test(`${title}은 invalid 다`, () => {
      putRows('stack-a', line)
      assertInvalid(reason)
    })
  }

  test('미래 날짜는 UTC+14 의 오늘보다 뒤인 날짜다', () => {
    putRows('stack-a', row('npm', 'fastify', '5.1.0', '2026-07-01'))
    assertInvalid(/future/, { now: '2026-06-30T09:59:59Z' })
    assertClean(offline({ now: '2026-06-30T10:00:00Z' }))
  })

  test('stack-prompt 와 stack- 이 아닌 스킬은 제외한다', () => {
    putRows('stack-a', FASTIFY)
    putSkill('stack-prompt', 'No table.')
    putSkill('wf-tdd', 'No table.')
    assertClean(offline())
  })

  test('제어 문자와 보이지 않는 글자를 그대로 출력하지 않는다', () => {
    for (const char of ['\u001b', '\u202e', '\u200b', '\u2028']) {
      putRows('stack-a', row(`npm${char}x`, 'fastify', '5.1.0'))
      const { lines } = offline()
      assert.match(lines[0], /npm\?x/)
    }
  })
})

describe('버전 비교', () => {
  const check = (kind, name, version, latest) => {
    putRows('stack-a', row(kind, name, version))
    const url = kind === 'npm' ? `${NPM}/${name}/latest` : `${PYPI}/${name}/json`
    return run({ responses: { [url]: latest } })
  }

  for (const [kind, name] of [['npm', 'fastify'], ['pypi', 'langchain']]) {
    test(`${kind}: 주 버전이 오르면 outdated 다`, () => {
      const { status, lines } = check(kind, name, '9.9.9', '10.0.0')
      assert.deepEqual(lines, [`stack-a: outdated: ${kind} ${name} 9.9.9, latest is 10.0.0`])
      assert.equal(status, 1)
    })

    test(`${kind}: 1.x 의 부 버전 차이는 문제가 없다`, () => assertClean(check(kind, name, '1.2.3', '1.10.0')))

    test(`${kind}: 0.x 의 부 버전 차이는 outdated 다`, () => {
      const { status, lines } = check(kind, name, '0.9.0', '0.10.0')
      assert.match(lines[0], /^stack-a: outdated: /)
      assert.equal(status, 1)
    })

    test(`${kind}: 0.x 의 패치 차이와 더 낮은 최신 버전은 문제가 없다`, () => {
      assertClean(check(kind, name, '0.9.0', '0.9.7'))
      assertClean(check(kind, name, '0.9.0', '0.8.0'))
      assertClean(check(kind, name, '2.0.0', '1.9.0'))
    })
  }
})

describe('오래된 날짜', () => {
  for (const kind of ['npm', 'doc']) {
    const version = kind === 'npm' ? '5.1.0' : '-'
    const responses = { [`${NPM}/fastify/latest`]: '5.1.0' }

    test(`${kind}: 90일은 문제가 없다`, () => {
      putRows('stack-a', row(kind, 'fastify', version, '2026-04-01'))
      assertClean(run({ responses }))
    })

    test(`${kind}: 91일은 stale 이다`, () => {
      putRows('stack-a', row(kind, 'fastify', version, '2026-03-31'))
      const { status, lines } = run({ responses })
      assert.deepEqual(lines, [`stack-a: stale: ${kind} fastify was checked 91 days ago (2026-03-31)`])
      assert.equal(status, 1)
      assertClean(offline())
    })
  }
})

describe('조회와 종료 코드', () => {
  test('--offline 은 fetch 를 부르지 않는다', () => {
    putRows('stack-a', FASTIFY)
    assert.deepEqual(offline().urls, [])
    assert.deepEqual(run({ responses: { [`${NPM}/fastify/latest`]: '5.1.0' } }).urls, [`${NPM}/fastify/latest`])
  })

  test('범위가 있는 npm 이름을 인코딩하고 pypi 이름을 정규화한다', () => {
    putRows('stack-a', row('npm', '@fastify/jwt', '10.0.0'), row('pypi', 'Typing_Extensions', '4.0.0'))
    const responses = { [`${NPM}/%40fastify%2Fjwt/latest`]: '10.0.0', [`${PYPI}/typing-extensions/json`]: '4.0.0' }
    const result = run({ responses })
    assertClean(result)
    assert.deepEqual(result.urls.toSorted(), Object.keys(responses).toSorted())
  })

  test('형식이 틀린 이름과 doc 행은 조회하지 않고, 같은 패키지는 한 번만 조회한다', () => {
    putRows('stack-a', row('npm', '../evil', '1.0.0'), row('doc', 'Models', '-'), FASTIFY)
    putRows('stack-b', FASTIFY)
    const { status, urls } = run({ responses: { [`${NPM}/fastify/latest`]: '5.1.0' } })
    assert.deepEqual(urls, [`${NPM}/fastify/latest`])
    assert.equal(status, 1)
  })

  for (const [title, value, reason] of [
    ['연결 실패', 'throw', /fetch failed/],
    ['주소를 찾지 못함', 'dns', /ENOTFOUND/],
    ['응답 없음', 'hang', /time/],
    ['HTTP 오류', 404, /HTTP 404/],
    ['버전이 없는 본문', { name: 'fastify' }, /unexpected/],
    ['버전이 아닌 값', 'latest', /unexpected/],
  ]) {
    test(`${title}는 unchecked 이고 2로 끝난다`, () => {
      putRows('stack-a', FASTIFY)
      const { status, lines } = run({ responses: { [`${NPM}/fastify/latest`]: value } })
      assert.equal(lines.length, 1)
      assert.match(lines[0], /^stack-a: unchecked: npm fastify: /)
      assert.match(lines[0], reason)
      assert.equal(status, 2)
    })
  }

  test('outdated 와 unchecked 가 함께 있으면 1로 끝난다', () => {
    putRows('stack-a', FASTIFY, row('npm', 'zod', '4.0.0'))
    const { status, lines } = run({ responses: { [`${NPM}/fastify/latest`]: '6.0.0' } })
    assert.deepEqual(lines.map((line) => line.split(': ')[1]).toSorted(), ['outdated', 'unchecked'])
    assert.equal(status, 1)
  })

  test('모르는 인자와 없는 스킬 폴더는 2로 끝난다', () => {
    const missing = offline()
    assert.equal(missing.status, 2)
    assert.match(missing.stderr, /^check-skill-versions: /)
    putRows('stack-a', FASTIFY)
    const unknown = run({ args: ['--online'] })
    assert.equal(unknown.status, 2)
    assert.match(unknown.stderr, /Usage: /)
    assert.deepEqual(unknown.urls, [])
  })

  test('점검할 스킬이 없으면 2로 끝난다', () => {
    putSkill('stack-prompt', 'No table.')
    assert.equal(offline().status, 2)
  })
})
