// session-start.test.js — SessionStart 훅의 엔진별 감지 호출 통합 테스트
// 임시 저장소 루트에 감지 스크립트 stub을 두고 호출 인자 로그로 어떤 감지가 실행됐는지 확인한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'session-start.js')
const DETECT_REL = '.claude/scripts/review-engine/detect-and-cache.js'

// 호출 인자 한 줄을 로그에 덧붙이는 감지 스크립트 stub
// DETECT_MODE=exit3 이면 기록 뒤 exit 3, throw 이면 기록 뒤 예외로 끝난다.
// DETECT_MODE=slow 이면 300ms 기다린 뒤 기록한다.
const DETECT_STUB = `import { appendFileSync } from 'node:fs'
if (process.env.DETECT_MODE === 'slow') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
appendFileSync(process.env.DETECT_LOG, JSON.stringify(process.argv.slice(2)) + '\\n')
if (process.env.DETECT_MODE === 'exit3') process.exit(3)
if (process.env.DETECT_MODE === 'throw') throw new Error('stub failure')
`

function makeRepo(config) {
  const root = join(realpathSync(tmpdir()), `session-start-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(join(root, dirname(DETECT_REL)), { recursive: true })
  mkdirSync(join(root, 'docs/_local'), { recursive: true })
  writeFileSync(join(root, DETECT_REL), DETECT_STUB, 'utf8')
  writeFileSync(join(root, '.claude/scripts/package.json'), '{"type":"module"}', 'utf8')
  if (config !== undefined) {
    writeFileSync(join(root, 'docs/_local/dev-context.json'),
      JSON.stringify({ current_topic: null, topics: {}, config }, null, 2), 'utf8')
  }
  return root
}

// 부모 세션에서 상속된 CLAUDE_PROJECT_DIR을 지운 환경. 필요한 케이스는 extraEnv로 명시한다.
function baseEnv() {
  const { CLAUDE_PROJECT_DIR: _omit, ...rest } = process.env
  return rest
}

function runHook(root, extraEnv = {}, cwd = root) {
  const result = spawnSync(process.execPath, [HOOK], {
    cwd,
    env: { ...baseEnv(), PWD: root, DETECT_LOG: join(root, 'detect.log'), ...extraEnv },
    encoding: 'utf8',
    timeout: 30000,
  })
  if (result.error) throw result.error
  return result
}

function detectCalls(root) {
  const p = join(root, 'detect.log')
  if (!existsSync(p)) return []
  return readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
}

describe('session-start 엔진 감지', () => {
  let root
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  test('config.review.engine 미설정이면 codex 감지만 호출한다', () => {
    root = makeRepo({})
    const r = runHook(root)
    assert.equal(r.status, 0)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('engine이 codex이면 codex 감지만 호출한다', () => {
    root = makeRepo({ review: { engine: 'codex' } })
    runHook(root)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('engine이 claude이면 antigravity 감지를 호출하지 않는다', () => {
    root = makeRepo({ review: { engine: 'claude' } })
    runHook(root)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('engine이 antigravity이면 codex 감지 뒤 antigravity 감지를 추가로 호출한다', () => {
    root = makeRepo({ review: { engine: 'antigravity' } })
    const r = runHook(root)
    assert.equal(r.status, 0)
    assert.deepEqual(detectCalls(root), [[], ['--engine=antigravity']])
  })

  test('dev-context.json이 없어도 codex 감지는 호출한다', () => {
    root = makeRepo(undefined)
    runHook(root)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('dev-context.json 파싱 오류여도 codex 감지만 호출하고 0으로 끝난다', () => {
    root = makeRepo({})
    writeFileSync(join(root, 'docs/_local/dev-context.json'), '{broken', 'utf8')
    const r = runHook(root)
    assert.equal(r.status, 0)
    assert.deepEqual(detectCalls(root), [[]])
  })

  for (const mode of ['exit3', 'throw']) {
    test(`감지 스크립트가 실패(${mode})해도 두 감지를 모두 호출하고 훅은 0으로 끝난다`, () => {
      root = makeRepo({ review: { engine: 'antigravity' } })
      const r = runHook(root, { DETECT_MODE: mode })
      assert.equal(r.status, 0)
      assert.deepEqual(detectCalls(root), [[], ['--engine=antigravity']])
    })
  }

  for (const [label, review] of [['문자열', 'x'], ['engine 숫자', { engine: 1 }], ['null', null]]) {
    test(`review 값이 잘못된 형태(${label})면 antigravity 감지를 호출하지 않는다`, () => {
      root = makeRepo({ review })
      const r = runHook(root)
      assert.equal(r.status, 0)
      assert.deepEqual(detectCalls(root), [[]])
    })
  }
})

function writeContext(root, context) {
  writeFileSync(join(root, 'docs/_local/dev-context.json'), JSON.stringify(context, null, 2), 'utf8')
}

const TOPIC_CONTEXT = {
  current_topic: 't1',
  topics: {
    t1: { phase: 'impl', currentStory: 'Story 3', plan: 'docs/topics/t1/implementation-plan.md' },
  },
  config: {},
}

const EXPECTED_LINES = [
  '[Context restore] Topic: t1 | phase: impl',
  '[Context restore] Next Story: Story 3',
  '  → Continue with /flow-impl.',
  '[Context restore] Plan file: docs/topics/t1/implementation-plan.md',
]

describe('session-start 루트 결정', () => {
  let root
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  test('케이스 A: CLAUDE_PROJECT_DIR가 가리키는 루트를 하위 디렉토리 cwd·PWD보다 우선한다', () => {
    root = makeRepo({})
    writeContext(root, TOPIC_CONTEXT)
    const sub = join(root, 'nested/dir')
    mkdirSync(sub, { recursive: true })
    const r = runHook(root, { CLAUDE_PROJECT_DIR: root, PWD: sub }, sub)
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\[Context restore\] Topic: t1/)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('케이스 B: CLAUDE_PROJECT_DIR가 없으면 process.cwd() 기준이다(PWD는 쓰지 않음)', () => {
    root = makeRepo({})
    writeContext(root, TOPIC_CONTEXT)
    const other = join(root, 'elsewhere')
    mkdirSync(other, { recursive: true })
    const r = runHook(root, { PWD: other }, root)
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\[Context restore\] Topic: t1/)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('케이스 C: 토픽이 있으면 stdout은 비어 있지 않은 평문이다', () => {
    root = makeRepo({})
    writeContext(root, TOPIC_CONTEXT)
    const r = runHook(root)
    assert.equal(r.status, 0)
    assert.notEqual(r.stdout, '')
    assert.throws(() => JSON.parse(r.stdout))
  })

  test('케이스 D: 감지는 훅이 끝나기 전에 동기로 끝난다', () => {
    root = makeRepo({})
    const r = runHook(root, { DETECT_MODE: 'slow' })
    assert.equal(r.status, 0)
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('케이스 E: 기존 출력 문구 네 줄을 그대로 낸다', () => {
    root = makeRepo({})
    writeContext(root, TOPIC_CONTEXT)
    const r = runHook(root)
    assert.equal(r.status, 0)
    assert.deepEqual(r.stdout.split('\n').filter(line => line !== ''), EXPECTED_LINES)
  })
})

// 받은 인자와 cwd를 로그에 남기고, 정한 출력과 종료 코드로 끝나는 어긋남 검사 stub
const DRIFT_STUB = `import { appendFileSync } from 'node:fs'
appendFileSync(process.env.DRIFT_LOG, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }) + '\\n')
if (process.env.DRIFT_SLOW) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20000)
process.stderr.write('stub noise\\n')
process.stdout.write(process.env.DRIFT_OUTPUT)
process.exitCode = Number(process.env.DRIFT_EXIT)
`
const PLAIN_OUTPUT = EXPECTED_LINES.join('\n') + '\n'
const SYNC_COMMAND = 'bash scripts/deploy-harness.sh'
const MANIFEST = '.harness/.deploy-manifest.json'
const LEFTOVER_WARNING = /^Files removed from src\/ earlier may remain .*check them yourself\.$/m
const NO_DRIFT = { total: 0, changed: 0, missing: 0, leftover: 0, examples: [] }
const NO_UNCHECKED = { total: 0, examples: [] }
const ONE_DRIFT = {
  total: 1, changed: 1, missing: 0, leftover: 0,
  examples: [{ kind: 'changed', path: 'CLAUDE.md', notRegular: false }],
}

function makeSourceRepo(context = TOPIC_CONTEXT) {
  const root = makeRepo({})
  writeContext(root, context)
  mkdirSync(join(root, 'scripts'), { recursive: true })
  mkdirSync(join(root, 'src/.claude'), { recursive: true })
  writeFileSync(join(root, 'scripts/deploy-harness.sh'), '', 'utf8')
  writeFileSync(join(root, 'scripts/check-root-drift.mjs'), DRIFT_STUB, 'utf8')
  return root
}

function runDrift(root, exitCode, output, extraEnv = {}) {
  return runHook(root, {
    DRIFT_LOG: join(root, 'drift.log'),
    DRIFT_EXIT: String(exitCode),
    DRIFT_OUTPUT: typeof output === 'string' ? output : JSON.stringify(output) + '\n',
    ...extraEnv,
  })
}

// 알림이 있는 출력의 공통 조건을 확인하고 알림 문구를 돌려준다.
function noticeOf(root, r) {
  assert.equal(r.status, 0)
  assert.equal(r.stderr, '')
  assert.deepEqual(detectCalls(root), [[]])
  const output = JSON.parse(r.stdout)
  const notice = output.systemMessage
  assert.deepEqual(output, {
    systemMessage: notice,
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: `${notice}\n${EXPECTED_LINES.join('\n')}`,
    },
  })
  return notice
}

describe('session-start 루트 사본 어긋남 알림', () => {
  let root
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  for (const missing of ['scripts/deploy-harness.sh', 'scripts/check-root-drift.mjs', 'src/.claude']) {
    test(`${missing}가 없으면 검사하지 않고 출력이 그대로다`, () => {
      root = makeSourceRepo()
      rmSync(join(root, missing), { recursive: true })
      const r = runDrift(root, 1, { drift: ONE_DRIFT, unchecked: NO_UNCHECKED })
      assert.equal(r.status, 0)
      assert.equal(r.stdout, PLAIN_OUTPUT)
      assert.equal(existsSync(join(root, 'drift.log')), false)
      assert.deepEqual(detectCalls(root), [[]])
    })
  }

  test('코드 0: 프로젝트 루트에서 --json으로 검사하고 평문을 그대로 낸다', () => {
    root = makeSourceRepo()
    const sub = join(root, 'nested')
    mkdirSync(sub)
    const env = {
      CLAUDE_PROJECT_DIR: root,
      DRIFT_LOG: join(root, 'drift.log'),
      DRIFT_EXIT: '0',
      DRIFT_OUTPUT: JSON.stringify({ drift: NO_DRIFT, unchecked: NO_UNCHECKED }),
    }
    const r = runHook(root, env, sub)
    assert.equal(r.status, 0)
    assert.equal(r.stdout, PLAIN_OUTPUT)
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'drift.log'), 'utf8')), { args: ['--json'], cwd: root })
    assert.deepEqual(detectCalls(root), [[]])
  })

  test('코드 0이고 토픽이 없으면 출력이 없다', () => {
    root = makeSourceRepo({ current_topic: null, topics: {}, config: {} })
    const r = runDrift(root, 0, { drift: NO_DRIFT, unchecked: NO_UNCHECKED })
    assert.equal(r.status, 0)
    assert.equal(r.stdout, '')
  })

  test('코드 1: 개수, 파일 예시, 맞추는 명령, 직접 고친 내용이 사라진다는 경고를 알린다', () => {
    root = makeSourceRepo()
    const drift = {
      total: 7, changed: 6, missing: 1, leftover: 0,
      examples: [
        { kind: 'changed', path: 'CLAUDE.md', notRegular: false },
        { kind: 'missing', path: '.claude/agents/planner.md', notRegular: false },
      ],
    }
    const notice = noticeOf(root, runDrift(root, 1, { drift, unchecked: NO_UNCHECKED }))
    assert.match(notice, /^7 harness root path\(s\) differ from src\/$/m)
    assert.match(notice, /^ {2}changed: CLAUDE\.md$/m)
    assert.match(notice, /^ {2}missing: \.claude\/agents\/planner\.md$/m)
    assert.ok(notice.includes(SYNC_COMMAND))
    assert.match(notice, /edits made directly in the root copies are lost/)
    assert.match(notice, /^ {2}\.\.\. and 5 more$/m)
    assert.doesNotMatch(notice, /could not be checked|check it yourself|earlier/)
  })

  test('코드 1: 확인하지 못한 항목의 개수와 이유, 일반 파일이 아닌 경로의 안내를 더한다', () => {
    root = makeSourceRepo()
    const drift = { ...ONE_DRIFT, examples: [{ kind: 'changed', path: 'AGENTS.md', notRegular: true }] }
    const unchecked = { total: 4, examples: [{ path: '.claude/a.md', reason: 'cannot be read (EACCES)' }] }
    const notice = noticeOf(root, runDrift(root, 1, { drift, unchecked }))
    assert.match(notice, /changed: AGENTS\.md \(not a regular file\)/)
    assert.match(notice, /check it yourself/)
    assert.match(notice, /^4 item\(s\) could not be checked/m)
    assert.match(notice, /\.claude\/a\.md: cannot be read \(EACCES\)/)
    assert.deepEqual(notice.match(/^ {2}\.\.\. and .*$/gm), ['  ... and 3 more'])
    assert.doesNotMatch(notice, /earlier/)
  })

  test('코드 1: 매니페스트도 확인하지 못했으면 옛 파일이 남을 수 있다고 알린다', () => {
    root = makeSourceRepo()
    const unchecked = { total: 1, examples: [{ path: MANIFEST, reason: 'not valid JSON' }] }
    const notice = noticeOf(root, runDrift(root, 1, { drift: ONE_DRIFT, unchecked }))
    assert.match(notice, LEFTOVER_WARNING)
    assert.equal(notice.split(SYNC_COMMAND).length, 2)
  })

  test('코드 2: 매니페스트를 확인하지 못했으면 다시 만드는 명령을 알린다', () => {
    root = makeSourceRepo()
    const unchecked = { total: 1, examples: [{ path: MANIFEST, reason: 'not found' }] }
    const notice = noticeOf(root, runDrift(root, 2, { drift: NO_DRIFT, unchecked }))
    assert.match(notice, /^1 item\(s\) could not be checked/m)
    assert.ok(notice.includes(`${MANIFEST}: not found`))
    assert.ok(notice.includes(SYNC_COMMAND))
    assert.match(notice, LEFTOVER_WARNING)
    assert.doesNotMatch(notice, /differ from src|and \d+ more/)
  })

  test('코드 2: 매니페스트가 아니면 명령을 알리지 않는다', () => {
    root = makeSourceRepo()
    const unchecked = { total: 1, examples: [{ path: 'src/', reason: 'list-src failed: EACCES' }] }
    const notice = noticeOf(root, runDrift(root, 2, { drift: NO_DRIFT, unchecked }))
    assert.ok(notice.includes('src/: list-src failed: EACCES'))
    assert.doesNotMatch(notice, LEFTOVER_WARNING)
    assert.ok(!notice.includes(SYNC_COMMAND))
  })

  const valid = { drift: ONE_DRIFT, unchecked: NO_UNCHECKED }
  const failures = [
    ['다른 종료 코드', 3, { ...valid, unchecked: { total: 1, examples: [{ path: 'src/', reason: 'x' }] } }],
    ['코드 2와 빈 출력', 2, ''],
    ['코드 1과 JSON이 아닌 출력', 1, 'not json'],
    ['null', 1, 'null'],
    ['빈 객체', 1, {}],
    ['examples가 배열이 아님', 1, { ...valid, drift: { ...ONE_DRIFT, examples: 'x' } }],
    ['examples 항목이 null', 1, { ...valid, drift: { ...ONE_DRIFT, examples: [null] } }],
    ['path가 문자열이 아님', 1, { ...valid, drift: { ...ONE_DRIFT, examples: [{ kind: 'changed', path: 1 }] } }],
    ['total이 숫자가 아님', 2, { drift: NO_DRIFT, unchecked: { total: '1', examples: [] } }],
    ['reason이 없음', 2, { drift: NO_DRIFT, unchecked: { total: 1, examples: [{ path: 'src/' }] } }],
    ['코드 1인데 다른 파일이 없음', 1, { drift: NO_DRIFT, unchecked: NO_UNCHECKED }],
    ['코드 2인데 확인하지 못한 항목이 없음', 2, { drift: NO_DRIFT, unchecked: NO_UNCHECKED }],
  ]
  for (const [label, exitCode, output] of failures) {
    test(`검사 실패(${label})면 검사하지 못했다는 한 줄을 알린다`, () => {
      root = makeSourceRepo()
      const notice = noticeOf(root, runDrift(root, exitCode, output))
      assert.match(notice, /^Could not check .*$/)
    })
  }

  test('검사가 5초를 넘으면 끝내고 검사하지 못했다는 한 줄을 알린다', () => {
    root = makeSourceRepo()
    const start = Date.now()
    const notice = noticeOf(root, runDrift(root, 1, valid, { DRIFT_SLOW: '1' }))
    assert.match(notice, /^Could not check .*$/)
    assert.ok(Date.now() - start < 10000)
  })

  test('토픽이 없으면 additionalContext에 알림만 있다', () => {
    root = makeSourceRepo({ current_topic: null, topics: {}, config: {} })
    const output = JSON.parse(runDrift(root, 1, valid).stdout)
    assert.equal(output.hookSpecificOutput.additionalContext, output.systemMessage)
  })

  test('길이 제한을 넘어도 알림이 잘리지 않는다', () => {
    const topics = { t1: { phase: 'impl', plan: 'p'.repeat(5000) } }
    root = makeSourceRepo({ current_topic: 't1', topics, config: {} })
    const output = JSON.parse(runDrift(root, 1, valid).stdout)
    const context = output.hookSpecificOutput.additionalContext
    assert.ok(context.startsWith(`${output.systemMessage}\n[Context restore] Topic: t1`))
    assert.match(context, /truncated/)
  })
})
