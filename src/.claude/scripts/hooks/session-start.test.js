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
const DETECT_STUB = `import { appendFileSync } from 'node:fs'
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

function runHook(root, extraEnv = {}) {
  const result = spawnSync(process.execPath, [HOOK], {
    cwd: root,
    env: { ...process.env, PWD: root, DETECT_LOG: join(root, 'detect.log'), ...extraEnv },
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
