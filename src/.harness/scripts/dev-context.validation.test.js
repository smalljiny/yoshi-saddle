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

const SPEC_PATH = 'docs/topics/t/spec.md'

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

// 한 줄 stderr, 접두사, 스택 프레임 없음을 함께 확인한다.
function assertOneLineError(stderr, prefix = '') {
  const lines = stderr.split('\n')
  assert.equal(lines.length, 2, `stderr must be exactly one line: ${JSON.stringify(stderr)}`)
  assert.equal(lines[1], '', 'stderr must end with a newline')
  assert.ok(lines[0].startsWith(prefix), `stderr must start with ${JSON.stringify(prefix)}: ${JSON.stringify(stderr)}`)
  assert.ok(!stderr.includes('    at '), 'stderr must not contain a stack frame')
}

// --topic을 받는 서브커맨드별 명령 생성기.
const TOPIC_COMMANDS = {
  'register-topic': (n) => ['register-topic', `--topic=${n}`, `--spec=${SPEC_PATH}`],
  read: (n) => ['read', `--topic=${n}`, '--field=phase'],
  'update-state': (n) => ['update-state', `--topic=${n}`, '--phase=spec', '--status=reviewing'],
  'set-field': (n) => ['set-field', `--topic=${n}`, '--field=spec', `--value=${SPEC_PATH}`],
  'remove-topic': (n) => ['remove-topic', `--topic=${n}`],
  'force-state': (n) => ['force-state', `--topic=${n}`, '--phase=spec', '--status=drafting'],
  'scope-topic': (n) => ['scope-topic', `--topic=${n}`],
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
      ['scope-topic'],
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

describe('topic name rule (spec §3.2)', () => {
  const BAD_NAMES = ['bad name/../x', '-x', 'null', '__proto__', 'constructor', 'prototype', 'a\nb', 'a.b', 'ㄱ']

  describe('every --topic subcommand rejects invalid names with exit 2', () => {
    // 이름 규칙은 순수 판정이므로 모든 이름은 register-topic 하나로, 모든 서브커맨드는 대표 이름 하나로 확인한다.
    const cases = [
      ...BAD_NAMES.map((name) => TOPIC_COMMANDS['register-topic'](name)),
      ...Object.values(TOPIC_COMMANDS).map((make) => make('constructor')),
    ]
    for (const args of cases) {
      for (const seeded of [false, true]) {
        test(`${JSON.stringify(args)} (${seeded ? 'seeded' : 'no state file'})`, () => {
          if (seeded) seedTopic()
          const r = expectExit(EXIT_USAGE, args)
          assertOneLineError(r.stderr, `${args[0]}: invalid topic name '`)
        })
      }
    }

    test('newline in the name is escaped in stderr', () => {
      const r = expectExit(EXIT_USAGE, ['register-topic', '--topic=a\nb', `--spec=${SPEC_PATH}`])
      assert.equal(r.stderr, "register-topic: invalid topic name 'a\\nb'\n")
    })

    test('name rule is checked before the state file is read (corrupt file still exits 2)', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, ['read', '--topic=constructor', '--field=phase'])
    })

    test('scope-topic checks the name rule before reading a corrupt state file', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      const r = expectExit(EXIT_USAGE, ['scope-topic', '--topic=constructor'])
      assert.ok(r.stderr.startsWith("scope-topic: invalid topic name '"), r.stderr)
    })
  })

  describe('valid names pass', () => {
    for (const name of ['a', 'A_b-1', '_x', '9', 'null-x', 'nullx']) {
      test(`register-topic --topic=${name} exits 0`, () => {
        runOk('register-topic', `--topic=${name}`, `--spec=${SPEC_PATH}`)
        assert.equal(readCtx().current_topic, name)
      })
    }
  })

  describe('set-field --field=current_topic value', () => {
    for (const value of ['bad/name', '', '-x', '__proto__', 'constructor', 'a\nb']) {
      test(`--value=${JSON.stringify(value)} exits 2 and keeps current_topic`, () => {
        seedTopic()
        const r = expectExit(EXIT_USAGE, ['set-field', '--field=current_topic', `--value=${value}`], {
          stderr: /^set-field: invalid topic name '.*' for current_topic\n$/,
        })
        assertOneLineError(r.stderr)
        assert.equal(readCtx().current_topic, 't')
      })
    }

    test('--value=null stores JSON null', () => {
      seedTopic()
      runOk('set-field', '--field=current_topic', '--value=null')
      assert.equal(readCtx().current_topic, null)
    })

    test('a valid name is stored', () => {
      seedTopic()
      runOk('set-field', '--field=current_topic', '--value=other_1')
      assert.equal(readCtx().current_topic, 'other_1')
    })
  })

  describe('global-field --topic rejection still exits 2', () => {
    expectExitSeeded(EXIT_USAGE, ['set-field', '--topic=bad/name', '--field=current_topic', '--value=t'])
    expectExitSeeded(EXIT_USAGE, ['read', '--topic=bad/name', '--field=current_topic'])
    expectExitSeeded(EXIT_USAGE, ['set-field', '--topic=t', '--field=config.ns.key', '--value=x'])
  })
})

describe('topic lookup uses own keys only (Object.hasOwn)', () => {
  // 상속 속성 이름과 미등록 이름을 서브커맨드마다, 나머지 상속 이름은 read로 확인한다.
  const lookupCommands = Object.entries(TOPIC_COMMANDS).filter(([k]) => k !== 'register-topic').map(([, make]) => make)
  const cases = [
    ...lookupCommands.flatMap((make) => [make('toString'), make('no-such-topic')]),
    TOPIC_COMMANDS.read('hasOwnProperty'),
    TOPIC_COMMANDS.read('valueOf'),
  ]
  for (const args of cases) {
    const name = args[1].slice('--topic='.length)
    test(`${args.join(' ')} exits 3 with "not found"`, () => {
      seedTopic()
      expectExit(EXIT_RULE, args, { stderr: new RegExp(`^${args[0]}: topic '${name}' not found\\n$`) })
    })
  }

  test('register-topic --topic=toString succeeds (inherited name is not an existing topic)', () => {
    seedTopic()
    runOk('register-topic', '--topic=toString', `--spec=${SPEC_PATH}`)
    const ctx = readCtx()
    assert.ok(Object.hasOwn(ctx.topics, 'toString'))
    assert.equal(ctx.topics.toString.phase, 'spec')
  })

  describe('register-topic duplicate check is key existence', () => {
    for (const [label, raw] of [['null', null], ['false', false], ['0', 0], ['empty string', ''], ['string', 'x']]) {
      test(`existing ${label} value → exit 3, value kept, no state suffix`, () => {
        seedTopic('t', { topics: { bad: raw } })
        expectExit(EXIT_RULE, ['register-topic', '--topic=bad', `--spec=${SPEC_PATH}`], {
          stderr: /^register-topic: topic 'bad' already exists\n$/,
        })
        const ctx = readCtx()
        assert.ok(Object.hasOwn(ctx.topics, 'bad'))
        assert.equal(ctx.topics.bad, raw)
      })
    }

    test('existing object value keeps the state suffix', () => {
      seedTopic()
      expectExit(EXIT_RULE, ['register-topic', '--topic=t', `--spec=${SPEC_PATH}`], {
        stderr: /^register-topic: topic 't' already exists \(current spec:drafting\)\n$/,
      })
    })
  })

  test('remove-topic removes a key whose value is falsy (hasOwn existence)', () => {
    seedTopic('t', { topics: { bad: null } })
    runOk('remove-topic', '--topic=bad')
    assert.equal(Object.hasOwn(readCtx().topics, 'bad'), false)
  })

  test('scope-topic keeps a non-object entry whose key exists (hasOwn existence)', () => {
    seedTopic('t', { topics: { bad: 'x' } })
    runOk('scope-topic', '--topic=bad')
    const ctx = readCtx()
    assert.deepEqual(ctx.topics, { bad: 'x' })
    assert.equal(ctx.current_topic, 'bad')
  })
})

describe('read checks every input before reading the state file', () => {
  // 손상된 상태 파일이어도 입력 오류는 exit 2로 먼저 끝난다.
  const cases = [
    [['read', '--topic=t', '--field=current_topic'], /^read: current_topic is a global field/],
    [['read', '--topic=t', '--field=config.ns.key'], /^read: config\.\* is a global field/],
    [['read', '--field=config.a'], /^read: config path must be/],
  ]
  for (const [args, stderr] of cases) {
    test(`${args.join(' ')} on a corrupted state file`, () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, args, { stderr })
    })
  }
})

describe('non-object topic entries (spec §3.5)', () => {
  // CTX_PATH는 테스트마다 바뀌므로 테스트 안에서 부른다.
  const notObject = (name) => `dev-context: topic '${name}' in ${CTX_PATH} is not an object\n`
  const lookupCases = [
    ['read', TOPIC_COMMANDS.read('bad')],
    ['set-field', TOPIC_COMMANDS['set-field']('bad')],
    ['update-state', TOPIC_COMMANDS['update-state']('bad')],
    ['force-state', TOPIC_COMMANDS['force-state']('bad')],
  ]

  for (const [label, args] of lookupCases) {
    test(`${label} on a string entry → exit 1, one-line error, file unchanged`, () => {
      seedTopic('t', { topics: { bad: 'x' } })
      const r = expectExit(EXIT_ERROR, args)
      assert.equal(r.stderr, notObject('bad'))
    })
  }

  test('remove-topic on a string entry → exit 0, key deleted', () => {
    seedTopic('t', { topics: { bad: 'x' } })
    runOk('remove-topic', '--topic=bad')
    assert.equal(Object.hasOwn(readCtx().topics, 'bad'), false)
  })

  test('other topic and global field commands are unaffected by a string entry', () => {
    seedTopic('t', { topics: { bad: 'x' } })
    assert.equal(runOk('read', '--topic=t', '--field=phase').stdout, 'spec\n')
    assert.equal(runOk('read', '--field=current_topic').stdout, 't\n')
    runOk('set-field', '--field=config.a.b', '--value=x')
    runOk('set-field', '--topic=t', '--field=plan', '--value=null')
    runOk('update-state', '--topic=t', '--phase=spec', '--status=reviewing')
    const ctx = readCtx()
    assert.equal(ctx.config.a.b, 'x')
    assert.equal(ctx.topics.t.status, 'reviewing')
    assert.equal(ctx.topics.bad, 'x')
  })

  test('input errors still exit 2 before the entry type is checked', () => {
    seedTopic('t', { topics: { bad: 'x' } })
    expectExit(EXIT_USAGE, ['read', '--topic=bad'])
    expectExit(EXIT_USAGE, ['update-state', '--topic=bad', '--phase=spec'])
  })

  for (const [label, raw] of [['null', null], ['false', false], ['0', 0], ['empty string', ''], ['array', []], ['number', 42]]) {
    test(`${label} entry: register-topic exit 3 (kept), read exit 1 "not an object"`, () => {
      seedTopic('t', { topics: { bad: raw } })
      expectExit(EXIT_RULE, TOPIC_COMMANDS['register-topic']('bad'))
      const ctx = readCtx()
      assert.ok(Object.hasOwn(ctx.topics, 'bad'))
      assert.deepEqual(ctx.topics.bad, raw)
      const r = expectExit(EXIT_ERROR, TOPIC_COMMANDS.read('bad'))
      assert.equal(r.stderr, notObject('bad'))
    })
  }

  test('currentTask migration skips an array entry and migrates the object entry', () => {
    seedTopic('t', { topics: { arr: ['a'], legacy: { phase: 'impl', status: 'in-progress', currentTask: 'S2' } } })
    assert.equal(runOk('read', '--topic=legacy', '--field=currentStory').stdout, 'S2\n')
    runOk('set-field', '--field=config.a.b', '--value=x')
    const ctx = readCtx()
    assert.deepEqual(ctx.topics.arr, ['a'])
    assert.equal(ctx.topics.legacy.currentStory, 'S2')
    assert.equal(Object.hasOwn(ctx.topics.legacy, 'currentTask'), false)
  })
})

describe('topic field table (spec §3.3)', () => {
  const READ_FIELDS = [
    'phase', 'status', 'createdAt', 'updatedAt', 'spec', 'plan', 'specReview',
    'planReview', 'refDoc', 'localDir', 'currentStory', 'reviewBaseline', 'baseBranch',
    'reviewStartSha', 'reviewReport', 'splitTopics', 'splitFrom',
  ]
  // Story 7 값 규칙에서도 통과할 값(spec §1.1 호출자 쓰기 필드 + baseBranch)
  const WRITE_VALUES = {
    spec: 'docs/topics/t/x.md',
    plan: 'docs/topics/t/x.md',
    specReview: 'docs/topics/t/x.md',
    planReview: 'docs/topics/t/x.md',
    refDoc: 'docs/topics/t/x.md',
    localDir: 'docs/_local/topics/t',
    currentStory: 'S2',
    reviewBaseline: 'spec-review-261204101826.md',
    baseBranch: 'develop',
    reviewStartSha: 'a'.repeat(40),
    reviewReport: 'docs/_local/topics/t/review-report-261216120000.md',
    splitTopics: 'foo-bar,baz-qux',
    splitFrom: 'parent-topic',
  }

  describe('fields outside the table exit 2 with a one-line message, file unchanged', () => {
    const cases = [
      [['read', '--topic=t', '--field=constructor'], "read: unknown topic field 'constructor'"],
      [['read', '--topic=t', '--field=foo'], "read: unknown topic field 'foo'"],
      [['read', '--topic=t', '--field=__proto__'], "read: unknown topic field '__proto__'"],
      [['read', '--topic=t', '--field=toString'], "read: unknown topic field 'toString'"],
      [['set-field', '--topic=t', '--field=foo', '--value=x'], "set-field: unknown topic field 'foo'"],
      [['set-field', '--topic=t', '--field=__proto__', '--value=x'], "set-field: unknown topic field '__proto__'"],
      [['set-field', '--topic=t', '--field=constructor', '--value=x'], "set-field: unknown topic field 'constructor'"],
      [['set-field', '--topic=t', '--field=prototype', '--value=x'], "set-field: unknown topic field 'prototype'"],
      [['set-field', '--topic=t', '--field=a\nb', '--value=x'], "set-field: unknown topic field 'a\\nb'"],
    ]
    for (const [args, message] of cases) {
      test(JSON.stringify(args), () => {
        seedTopic()
        const r = expectExit(EXIT_USAGE, args)
        assert.equal(r.stderr, message + '\n')
        assertOneLineError(r.stderr)
      })
    }
  })

  describe('read-only fields', () => {
    for (const field of ['createdAt', 'updatedAt']) {
      test(`set-field --field=${field} → exit 2 "not writable"`, () => {
        seedTopic()
        const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t', `--field=${field}`, '--value=x'])
        assert.equal(r.stderr, `set-field: field '${field}' is not writable\n`)
      })
    }
    for (const field of ['phase', 'status']) {
      test(`set-field --field=${field} keeps the reserved message`, () => {
        seedTopic()
        const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t', `--field=${field}`, '--value=x'])
        assert.equal(r.stderr, `set-field: field '${field}' is reserved for update-state\n`)
      })
    }
  })

  describe('every table field is readable', () => {
    for (const field of READ_FIELDS) {
      test(`read --field=${field} → exit 0`, () => {
        seedTopic()
        const r = runRaw('read', '--topic=t', `--field=${field}`)
        assert.equal(r.status, 0, r.stderr)
      })
    }
    for (const field of ['refDoc', 'baseBranch', 'reviewBaseline', 'reviewStartSha', 'reviewReport', 'splitTopics', 'splitFrom']) {
      test(`unset ${field} → empty line, exit 0`, () => {
        seedTopic()
        assert.equal(runOk('read', '--topic=t', `--field=${field}`).stdout, '\n')
      })
    }
  })

  describe('every writable field accepts a write', () => {
    for (const [field, value] of Object.entries(WRITE_VALUES)) {
      test(`set-field --field=${field} --value=${value} → exit 0, stored`, () => {
        seedTopic()
        runOk('set-field', '--topic=t', `--field=${field}`, `--value=${value}`)
        assert.equal(readCtx().topics.t[field], value)
        assert.equal(runOk('read', '--topic=t', `--field=${field}`).stdout, value + '\n')
      })
    }
  })

  describe('field checks run before reading the state file', () => {
    const cases = [
      [['read', '--topic=t', '--field=foo'], /^read: unknown topic field 'foo'/],
      [['set-field', '--topic=t', '--field=foo', '--value=x'], /^set-field: unknown topic field 'foo'/],
      [['set-field', '--topic=t', '--field=createdAt', '--value=x'], /^set-field: field 'createdAt' is not writable/],
    ]
    for (const [args, stderr] of cases) {
      test(`${args.join(' ')} on a corrupted state file`, () => {
        writeFileSync(CTX_PATH, '{broken', 'utf8')
        expectExit(EXIT_USAGE, args, { stderr })
      })
    }
  })
})

describe('topic field write value rules (spec §3.3, goal 4)', () => {
  const PATH_FIELDS = ['spec', 'plan', 'specReview', 'planReview', 'refDoc', 'localDir']
  const WRITABLE_FIELDS = [
    ...PATH_FIELDS, 'currentStory', 'reviewBaseline', 'baseBranch',
    'reviewStartSha', 'reviewReport', 'splitTopics', 'splitFrom',
  ]

  // 거부 케이스: exit 2, 한 줄 메시지, 파일 불변
  function expectInvalidValue(field, value) {
    test(`set-field --field=${field} --value=${JSON.stringify(value)} → exit 2`, () => {
      seedTopic()
      const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t', `--field=${field}`, `--value=${value}`])
      assertOneLineError(r.stderr, `set-field: invalid value for ${field}: `)
    })
  }

  // 허용 케이스: exit 0, 값 저장
  function expectValidValue(field, value) {
    test(`set-field --field=${field} --value=${JSON.stringify(value)} → exit 0, stored`, () => {
      seedTopic()
      runOk('set-field', '--topic=t', `--field=${field}`, `--value=${value}`)
      assert.equal(readCtx().topics.t[field], value)
    })
  }

  describe('path fields use resolveSafePath', () => {
    expectValidValue('spec', 'docs/topics/t/spec.md')
    // 빈 값은 저장소 루트로 해석되어 통과한다(spec §3.3: 경로 규칙만 적용, 빈 값 별도 거부 없음).
    expectValidValue('refDoc', '')
    // 여섯 필드가 같은 규칙을 쓰므로 전체 거부 값은 spec에서, 나머지 필드는 plan T7.1의 네 유형만 확인한다.
    for (const value of ['../../etc/passwd', '/etc/passwd', '-rf', 'docs/a b.md', 'docs/x\ny.md', '["x"]']) {
      expectInvalidValue('spec', value)
    }
    for (const field of PATH_FIELDS.filter((f) => f !== 'spec')) {
      for (const value of ['../../etc/passwd', '/etc/passwd', '-rf', 'docs/a b.md']) {
        expectInvalidValue(field, value)
      }
    }
    test('the reason is quoted on one line (newline value)', () => {
      seedTopic()
      const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t', '--field=spec', '--value=docs/x\ny.md'])
      assert.ok(r.stderr.includes('docs/x\\ny.md'), r.stderr)
    })
  })

  describe('localDir uses the same path rule', () => {
    expectValidValue('localDir', 'docs/_local/topics/demo')
    // 공통 거부 값은 PATH_FIELDS 반복이 확인하고, 여기서는 상위 경로 탈출 변형만 더 본다.
    for (const value of ['../outside', 'docs/../../x', '/tmp/x']) {
      expectInvalidValue('localDir', value)
    }
  })

  describe('currentStory', () => {
    for (const v of ['S2', 'Story3', '1.2']) expectValidValue('currentStory', v)
    for (const v of ['Story 2', 'a/b', '']) expectInvalidValue('currentStory', v)
  })

  describe('reviewBaseline', () => {
    for (const v of ['', 'spec-review-261204101826.md', 'plan-review-261204101826.md']) {
      expectValidValue('reviewBaseline', v)
    }
    for (const v of ['spec-review-2612041018.md', 'foo.md', 'docs/spec-review-261204101826.md']) {
      expectInvalidValue('reviewBaseline', v)
    }
  })

  describe('baseBranch', () => {
    for (const v of ['develop', 'feature/x-y.1']) expectValidValue('baseBranch', v)
    for (const v of ['-x', '/x', 'a b', '']) expectInvalidValue('baseBranch', v)
    // 브랜치 이름 규칙(spec §3.2): '..'·JSON 타입으로 바뀌는 문자열(true·false·정수) 거부
    for (const v of ['a..b', 'true', 'false', '42', '-1']) {
      test(`set-field --field=baseBranch --value=${JSON.stringify(v)} → exit 2, file unchanged`, () => {
        seedTopic()
        const before = snapshotBytes()
        const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t', '--field=baseBranch', `--value=${v}`])
        assertOneLineError(r.stderr, 'set-field: invalid value for baseBranch: ')
        assertUnchanged(before)
      })
    }
    test('literal null still clears the field to JSON null', () => {
      seedTopic()
      runOk('set-field', '--topic=t', '--field=baseBranch', '--value=develop')
      runOk('set-field', '--topic=t', '--field=baseBranch', '--value=null')
      assert.equal(readCtx().topics.t.baseBranch, null)
    })

    describe('config.git.baseBranch uses the same branch name rule', () => {
      for (const v of ['develop', 'experiment/harness-v2', 'feature/x-y.1']) {
        test(`set-field --field=config.git.baseBranch --value=${JSON.stringify(v)} → exit 0, stored as string`, () => {
          seedTopic()
          runOk('set-field', '--field=config.git.baseBranch', `--value=${v}`)
          assert.equal(readCtx().config.git.baseBranch, v)
        })
      }
      for (const v of ['', 'null', 'true', 'false', '42', 'a..b', '-x', 'a b']) {
        test(`set-field --field=config.git.baseBranch --value=${JSON.stringify(v)} → exit 2, file unchanged`, () => {
          seedTopic()
          const before = snapshotBytes()
          const r = expectExit(EXIT_USAGE, ['set-field', '--field=config.git.baseBranch', `--value=${v}`])
          assertOneLineError(r.stderr, 'set-field: invalid value for config.git.baseBranch: ')
          assertUnchanged(before)
        })
      }
      test('invalid value on a corrupted state file exits 2 (checked before reading)', () => {
        writeFileSync(CTX_PATH, '{broken', 'utf8')
        expectExit(EXIT_USAGE, ['set-field', '--field=config.git.baseBranch', '--value=a..b'],
          { stderr: /^set-field: invalid value for config\.git\.baseBranch: / })
      })
    })

    describe('other config keys keep their coercion', () => {
      const cases = [
        ['config.git.pullRemote', 'origin', 'origin'],
        ['config.spec.auto_review', 'true', true],
        ['config.spec.auto_review', 'false', false],
        ['config.x.count', '42', 42],
        ['config.graphify.targets', '["./src","./docs"]', ['./src', './docs']],
        ['config.x.label', 'a..b', 'a..b'],
      ]
      for (const [field, value, expected] of cases) {
        test(`set-field --field=${field} --value=${value} → ${JSON.stringify(expected)}`, () => {
          seedTopic()
          runOk('set-field', `--field=${field}`, `--value=${value}`)
          const [, ns, key] = field.split('.')
          assert.deepEqual(readCtx().config[ns][key], expected)
        })
      }
    })
  })

  describe('review record and split fields', () => {
    expectValidValue('reviewStartSha', '0123456789abcdef0123456789abcdef01234567')
    for (const v of ['A'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'HEAD']) {
      expectInvalidValue('reviewStartSha', v)
    }
    expectValidValue('reviewReport', 'docs/_local/topics/t/review-report-261216120000.md')
    expectInvalidValue('reviewReport', '../x.md')
    for (const v of ['foo-bar', 'foo-bar,baz-qux', 'a1-b2-c3,x-y']) expectValidValue('splitTopics', v)
    for (const v of ['foo', 'foo-bar,', 'foo-bar,,baz-qux', 'Foo-bar']) expectInvalidValue('splitTopics', v)
    // 항목마다 글자 포함·토픽 이름 규칙·중복 없음·부모 토픽(--topic=t)과 다름을 확인한다.
    for (const v of ['1-2', 'foo-bar,1-2', 'foo-bar,foo-bar', 'a-b,c-d,a-b', 'null-x,null-x']) {
      expectInvalidValue('splitTopics', v)
    }
    expectValidValue('splitTopics', 'v2-a,1-b')
    test('splitTopics entry equal to the topic itself → exit 2', () => {
      seedTopic('t-x')
      const r = expectExit(EXIT_USAGE, ['set-field', '--topic=t-x', '--field=splitTopics', '--value=foo-bar,t-x'])
      assertOneLineError(r.stderr, 'set-field: invalid value for splitTopics: ')
      assert.equal(readCtx().topics['t-x'].splitTopics, undefined)
    })
    test('splitTopics self-reference is rejected before reading the state file', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, ['set-field', '--topic=t-x', '--field=splitTopics', '--value=t-x'],
        { stderr: /^set-field: invalid value for splitTopics: / })
    })
    for (const v of ['parent-topic', 'Parent_1']) expectValidValue('splitFrom', v)
    for (const v of ['-x', '__proto__', 'a b']) expectInvalidValue('splitFrom', v)
    test('splitFrom equal to the topic itself → exit 2 (set-field, before reading the state file)', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, ['set-field', '--topic=t-x', '--field=splitFrom', '--value=t-x'],
        { stderr: /^set-field: invalid value for splitFrom: / })
    })
    test('register-topic --split-from equal to --topic → exit 2 before reading the state file', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, ['register-topic', '--topic=t-x', '--spec=docs/topics/t-x/spec.md', '--split-from=t-x'],
        { stderr: /^register-topic: invalid value for splitFrom: / })
    })

    const corruptedCases = [
      ['reviewStartSha', 'HEAD'],
      ['reviewReport', '../x.md'],
      ['splitTopics', 'foo'],
      ['splitFrom', '-x'],
    ]
    for (const [field, value] of corruptedCases) {
      test(`invalid ${field} value on a corrupted state file exits 2 (checked before reading)`, () => {
        writeFileSync(CTX_PATH, '{broken', 'utf8')
        expectExit(EXIT_USAGE, ['set-field', '--topic=t', `--field=${field}`, `--value=${value}`],
          { stderr: new RegExp(`^set-field: invalid value for ${field}: `) })
      })
    }
  })

  describe('literal null is accepted on every writable field (stored as JSON null)', () => {
    for (const field of WRITABLE_FIELDS) {
      test(`set-field --field=${field} --value=null → exit 0, null`, () => {
        seedTopic()
        runOk('set-field', '--topic=t', `--field=${field}`, '--value=null')
        assert.equal(readCtx().topics.t[field], null)
      })
    }
  })

  describe('value checks run before reading the state file', () => {
    test('invalid spec value on a corrupted state file exits 2', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      expectExit(EXIT_USAGE, ['set-field', '--topic=t', '--field=spec', '--value=/etc/passwd'],
        { stderr: /^set-field: invalid value for spec: / })
    })
  })

  describe('register-topic --spec uses the path rule and rejects empty or null', () => {
    for (const spec of ['../x.md', 'null', '', '/etc/passwd']) {
      for (const seeded of [false, true]) {
        test(`register-topic --spec=${JSON.stringify(spec)} (${seeded ? 'seeded' : 'no state file'}) → exit 2`, () => {
          if (seeded) seedTopic()
          const r = expectExit(EXIT_USAGE, ['register-topic', '--topic=t2', `--spec=${spec}`])
          assertOneLineError(r.stderr, 'register-topic: ')
        })
      }
    }
    test('a valid --spec still registers', () => {
      runOk('register-topic', '--topic=t2', `--spec=${SPEC_PATH}`)
      assert.equal(readCtx().topics.t2.spec, SPEC_PATH)
    })
  })

  describe('stored values violating the write rules are still readable', () => {
    const stored = {
      spec: '/etc/passwd', plan: '../x.md', currentStory: 'Story 2',
      reviewBaseline: 'foo.md', baseBranch: '-x',
    }
    for (const [field, value] of Object.entries(stored)) {
      test(`read --field=${field} prints ${JSON.stringify(value)}, exit 0`, () => {
        seedTopic()
        const ctx = readCtx()
        ctx.topics.t[field] = value
        writeFileSync(CTX_PATH, JSON.stringify(ctx, null, 2) + '\n', 'utf8')
        assert.equal(runOk('read', '--topic=t', `--field=${field}`).stdout, value + '\n')
      })
    }
  })
})
