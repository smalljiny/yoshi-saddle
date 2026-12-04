// dev-context.validation.test.js — 입력 검증·종료 코드 테스트 (node:test + node:assert)
// 실제 dev-context.json을 건드리지 않도록 테스트마다 임시 경로를 쓴다.
// 이후 Story는 이 파일에 describe 블록을 더한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(__dirname, 'dev-context.js')

const SPEC_PATH = 'docs/_local/backlog/t/spec.md'

// spec §3.4 종료 코드
const EXIT_ERROR = 1
const EXIT_USAGE = 2
const EXIT_RULE = 3

// 테스트마다 바뀌는 경로라 이 파일의 테스트는 동시 실행하지 않는다.
let CTX_PATH = null

// 종료 코드·stdout·stderr를 그대로 돌려준다(실패해도 throw하지 않음).
function runRaw(...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
  })
}

// 성공해야 하는 준비 단계용.
function runOk(...args) {
  const r = runRaw(...args)
  assert.equal(r.status, 0, `setup failed: ${args.join(' ')}\n${r.stderr}`)
  return r
}

// 상태 파일을 파싱해 돌려준다.
function readCtx() {
  return JSON.parse(readFileSync(CTX_PATH, 'utf8'))
}

// 상태 파일 바이트(없으면 null).
function snapshotBytes() {
  return existsSync(CTX_PATH) ? readFileSync(CTX_PATH) : null
}

// 실행 전 스냅샷과 비교해 파일이 바뀌지 않았는지 확인한다.
function assertUnchanged(before) {
  if (before === null) {
    assert.equal(existsSync(CTX_PATH), false, 'state file must still be absent')
    return
  }
  assert.ok(existsSync(CTX_PATH), 'state file must still exist')
  assert.ok(readFileSync(CTX_PATH).equals(before), 'state file bytes must be unchanged')
}

// 토픽을 spec:drafting으로 등록한 상태 파일을 직접 쓴다(CLI 프로세스를 띄우지 않음).
// topics에 넘긴 값으로 토픽 항목을 덮어쓸 수 있다(손상 항목 시나리오용).
function seedTopic(topic = 't', { topics = {} } = {}) {
  const now = '2026-12-04T00:00:00.000Z'
  const ctx = {
    current_topic: topic,
    topics: {
      [topic]: {
        phase: 'spec', status: 'drafting', spec: SPEC_PATH,
        specReview: null, plan: null, planReview: null, currentStory: null,
        createdAt: now, updatedAt: now,
      },
      ...topics,
    },
    config: {},
    updatedAt: now,
  }
  writeFileSync(CTX_PATH, JSON.stringify(ctx, null, 2) + '\n', 'utf8')
}

// 같은 명령을 상태 파일이 없을 때와 시드했을 때 모두 실행해 종료 코드와 파일 불변을 확인한다.
function expectExitBoth(code, args) {
  for (const seeded of [false, true]) {
    test(`${args.join(' ')} (${seeded ? 'seeded' : 'no state file'})`, () => {
      if (seeded) seedTopic()
      expectExit(code, args)
    })
  }
}

// 시드한 상태 파일에서만 실행한다.
function expectExitSeeded(code, args) {
  test(args.join(' '), () => {
    seedTopic()
    expectExit(code, args)
  })
}

// 실패 명령을 실행하고 종료 코드와 파일 불변을 함께 확인한다.
// stderr를 주면 정규식과 맞는지도 확인한다.
function expectExit(code, args, { stderr } = {}) {
  const before = snapshotBytes()
  const r = runRaw(...args)
  assert.equal(r.status, code, `expected exit ${code} for: ${args.join(' ')}\nstderr: ${r.stderr}`)
  if (stderr) assert.match(r.stderr, stderr)
  assertUnchanged(before)
  return r
}

beforeEach(() => {
  CTX_PATH = join(tmpdir(), `dev-context-validation-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
})

afterEach(() => {
  if (CTX_PATH) {
    rmSync(CTX_PATH, { force: true, recursive: true }) // Story 2의 디렉토리 경로 케이스 대비
    rmSync(CTX_PATH + '.tmp', { force: true })
  }
  CTX_PATH = null
})

describe('exit 2: usage and input errors', () => {
  describe('missing required arguments', () => {
    const cases = [
      ['register-topic', `--spec=${SPEC_PATH}`],
      ['register-topic', '--topic=t'],
      ['update-state', '--phase=spec', '--status=reviewing'],
      ['update-state', '--topic=t', '--status=reviewing'],
      ['update-state', '--topic=t', '--phase=spec'],
      ['set-field', '--value=x'],
      ['set-field', '--field=spec'],
      ['set-field', '--field=spec', `--value=${SPEC_PATH}`],
      ['read'],
      ['read', '--field=phase'],
      ['remove-topic'],
      ['force-state', '--phase=spec', '--status=drafting'],
      ['force-state', '--topic=t', '--status=drafting'],
      ['force-state', '--topic=t', '--phase=spec'],
    ]
    for (const args of cases) expectExitBoth(EXIT_USAGE, args)
  })

  describe('unknown or missing subcommand', () => {
    expectExitBoth(EXIT_USAGE, ['foo'])
    expectExitBoth(EXIT_USAGE, [])
  })

  describe('config path format errors and reserved segments', () => {
    for (const field of ['config.a', 'config.a.b.c', 'config', 'config.__proto__.x', 'config.ns.prototype']) {
      expectExitBoth(EXIT_USAGE, ['set-field', `--field=${field}`, '--value=x'])
      expectExitBoth(EXIT_USAGE, ['read', `--field=${field}`])
    }
  })

  describe('config array value errors', () => {
    // 줄바꿈 원소는 JSON 이스케이프(\n)로 넣는다. 실제 줄바꿈 값 파싱은 Story 3에서 다룬다.
    for (const value of ['[a]', '[1]', '["a\\nb"]']) {
      expectExitBoth(EXIT_USAGE, ['set-field', '--field=config.ns.key', `--value=${value}`])
    }
  })

  describe('--topic with a global field', () => {
    expectExitSeeded(EXIT_USAGE, ['read', '--topic=t', '--field=current_topic'])
    expectExitSeeded(EXIT_USAGE, ['read', '--topic=t', '--field=config.ns.key'])
    expectExitSeeded(EXIT_USAGE, ['set-field', '--topic=t', '--field=current_topic', '--value=t'])
    expectExitSeeded(EXIT_USAGE, ['set-field', '--topic=t', '--field=config.ns.key', '--value=x'])
  })

  describe('protected and reserved fields', () => {
    for (const field of ['phase', 'status', '__proto__', 'constructor', 'prototype']) {
      expectExitSeeded(EXIT_USAGE, ['set-field', '--topic=t', `--field=${field}`, '--value=x'])
    }
  })

  describe('force-state reserved topic names', () => {
    for (const topic of ['__proto__', 'constructor', 'prototype']) {
      expectExitSeeded(EXIT_USAGE, ['force-state', `--topic=${topic}`, '--phase=spec', '--status=drafting'])
    }
  })
})

describe('exit 3: rule rejections', () => {
  // spec:drafting → plan:ready 전이
  expectExitSeeded(EXIT_RULE, ['update-state', '--topic=t', '--phase=plan', '--status=ready'])
  // 이미 있는 토픽 등록
  expectExitSeeded(EXIT_RULE, ['register-topic', '--topic=t', `--spec=${SPEC_PATH}`])
  // 알 수 없는 상태
  expectExitSeeded(EXIT_RULE, ['force-state', '--topic=t', '--phase=bogus', '--status=state'])
  // --allow-unsafe-force 없는 순방향 점프
  expectExitSeeded(EXIT_RULE, ['force-state', '--topic=t', '--phase=plan', '--status=ready'])

  describe('topic not found', () => {
    const cases = [
      ['read', '--topic=missing', '--field=phase'],
      ['set-field', '--topic=missing', '--field=spec', `--value=${SPEC_PATH}`],
      ['update-state', '--topic=missing', '--phase=spec', '--status=reviewing'],
      ['remove-topic', '--topic=missing'],
      ['force-state', '--topic=missing', '--phase=spec', '--status=drafting'],
    ]
    for (const args of cases) expectExitBoth(EXIT_RULE, args)
  })
})

describe('exit 1: corrupted or unreadable state file', () => {
  const COMMANDS = [
    ['read', '--field=current_topic'],
    ['set-field', '--field=config.a.b', '--value=x'],
    ['register-topic', '--topic=t', `--spec=${SPEC_PATH}`],
  ]

  // 한 줄 stderr, 접두사, 스택 프레임 없음을 함께 확인한다.
  function assertOneLineError(stderr, prefix) {
    const lines = stderr.split('\n')
    assert.equal(lines.length, 2, `stderr must be exactly one line: ${JSON.stringify(stderr)}`)
    assert.equal(lines[1], '', 'stderr must end with a newline')
    assert.ok(lines[0].startsWith(prefix), `stderr must start with ${JSON.stringify(prefix)}: ${JSON.stringify(stderr)}`)
    assert.ok(!stderr.includes('    at '), 'stderr must not contain a stack frame')
  }

  const CONTENTS = ['{broken', '[]', 'null', '"str"', '42']
  for (const content of CONTENTS) {
    for (const args of COMMANDS) {
      test(`${args.join(' ')} with state file ${content}`, () => {
        writeFileSync(CTX_PATH, content, 'utf8')
        const r = expectExit(EXIT_ERROR, args)
        assertOneLineError(r.stderr, `dev-context: cannot parse ${CTX_PATH}: `)
      })
    }
  }

  for (const args of COMMANDS) {
    test(`${args.join(' ')} with DEV_CONTEXT_PATH pointing at a directory`, () => {
      mkdirSync(CTX_PATH)
      const r = runRaw(...args)
      assert.equal(r.status, EXIT_ERROR, `stderr: ${r.stderr}`)
      assertOneLineError(r.stderr, `dev-context: cannot parse ${CTX_PATH}: `)
      assert.equal(existsSync(CTX_PATH + '.tmp'), false)
    })
  }

  test('write failure (parent path is a regular file) exits 1 with one-line stderr', () => {
    const parentFile = CTX_PATH + '.parent'
    writeFileSync(parentFile, 'not a directory', 'utf8')
    const ctxPath = join(parentFile, 'dev-context.json')
    try {
      const r = spawnSync(process.execPath, [SCRIPT, 'register-topic', '--topic=t', `--spec=${SPEC_PATH}`], {
        encoding: 'utf8',
        env: { ...process.env, DEV_CONTEXT_PATH: ctxPath },
      })
      assert.equal(r.status, EXIT_ERROR, `stderr: ${r.stderr}`)
      assertOneLineError(r.stderr, `dev-context: cannot write ${ctxPath}: `)
      assert.equal(readFileSync(parentFile, 'utf8'), 'not a directory')
    } finally {
      rmSync(parentFile, { force: true })
    }
  })

  describe('missing state file keeps default creation', () => {
    test('read --field=current_topic prints an empty line and exits 0', () => {
      const r = runRaw('read', '--field=current_topic')
      assert.equal(r.status, 0, `stderr: ${r.stderr}`)
      assert.equal(r.stdout, '\n')
      assert.equal(existsSync(CTX_PATH), false)
    })

    test('register-topic creates the state file', () => {
      runOk('register-topic', '--topic=t', `--spec=${SPEC_PATH}`)
      const ctx = readCtx()
      assert.equal(ctx.topics.t.phase, 'spec')
      assert.equal(existsSync(CTX_PATH + '.tmp'), false)
    })
  })
})

describe('valueless string options and newline values', () => {
  describe('valueless string options exit 2 before touching the state file', () => {
    const cases = [
      ['set-field', '--topic=t', '--field=spec', '--value'],
      ['read', '--topic', '--field=phase'],
      ['register-topic', '--topic=t3', '--spec'],
      ['read', '--field'],
      ['set-field', '--field', '--value=x'],
      ['update-state', '--topic=t', '--phase', '--status=reviewing'],
      ['update-state', '--topic=t', '--phase=spec', '--status'],
      ['force-state', '--topic=t', '--phase=plan', '--status', '--allow-unsafe-force'],
      ['foo', '--topic'],
    ]
    for (const args of cases) expectExitBoth(EXIT_USAGE, args)

    test('stderr names the subcommand and the valueless option', () => {
      seedTopic()
      expectExit(EXIT_USAGE, ['set-field', '--topic=t', '--field=spec', '--value'], {
        stderr: /^set-field: --value requires a value\n$/,
      })
    })
  })

  test('a real newline in --topic is parsed and rejected (current_topic unchanged)', () => {
    seedTopic()
    // 줄바꿈 값이 파싱되지 않으면 --topic이 없는 것으로 처리되어 exit 0으로 통과한다.
    expectExit(EXIT_USAGE, ['set-field', '--topic=a\nb', '--field=current_topic', '--value=x'], {
      stderr: /^set-field: .*topic/,
    })
    const ctx = readCtx()
    assert.equal(ctx.current_topic, 't')
  })

  describe('boundaries: values given with = are present', () => {
    test('--value=true stays the string "true"', () => {
      seedTopic()
      runOk('set-field', '--topic=t', '--field=plan', '--value=true')
      const ctx = readCtx()
      assert.equal(ctx.topics.t.plan, 'true')
    })

    test('--value= (empty string) is a value: set-field --field=config.a.b exits 0', () => {
      const r = runRaw('set-field', '--field=config.a.b', '--value=')
      assert.equal(r.status, 0, `stderr: ${r.stderr}`)
    })
  })

  test('--allow-unsafe-force stays a valueless flag (forward force-state exits 0)', () => {
    seedTopic()
    runOk('force-state', '--topic=t', '--phase=plan', '--status=ready', '--allow-unsafe-force')
    const ctx = readCtx()
    assert.equal(ctx.topics.t.phase, 'plan')
    assert.equal(ctx.topics.t.status, 'ready')
  })
})
