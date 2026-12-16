// dev-context.test.js — node:test + node:assert 기반 통합 테스트
// 실제 dev-context.json을 건드리지 않도록 임시 파일을 사용한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, execFile, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, unlinkSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'

const execFileAsync = promisify(execFile)
const __dirname = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(__dirname, 'dev-context.js')

// 각 테스트가 독립된 임시 파일을 사용한다.
let CTX_PATH = null

function run(...args) {
  return execFileSync('node', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
  }).trim()
}

async function runExpectFail(...args) {
  try {
    await execFileAsync('node', [SCRIPT, ...args], {
      encoding: 'utf8',
      env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
    })
    throw new Error('프로세스가 성공했으나 실패 예상')
  } catch (err) {
    if (err.message === '프로세스가 성공했으나 실패 예상') throw err
    return err
  }
}

function readCtx() {
  return JSON.parse(readFileSync(CTX_PATH, 'utf8'))
}

function removeCtx() {
  if (existsSync(CTX_PATH)) unlinkSync(CTX_PATH)
}

// --- 테스트 ---

describe('dev-context.js', () => {
  beforeEach(() => {
    // 각 테스트 전 독립된 임시 파일 경로 생성 (파일은 생성 안 함)
    CTX_PATH = join(tmpdir(), `dev-context-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
  })
  afterEach(() => {
    // 임시 파일 정리
    if (CTX_PATH && existsSync(CTX_PATH)) unlinkSync(CTX_PATH)
    CTX_PATH = null
  })

  describe('register-topic', () => {
    test('정상 등록: spec:drafting 상태로 생성됨', () => {
      run('register-topic', '--topic=test-topic', '--spec=docs/topics/test-topic/spec.md')
      const ctx = readCtx()
      assert.equal(ctx.current_topic, 'test-topic')
      assert.equal(ctx.topics['test-topic'].phase, 'spec')
      assert.equal(ctx.topics['test-topic'].status, 'drafting')
      assert.equal(ctx.topics['test-topic'].spec, 'docs/topics/test-topic/spec.md')
    })

    test('register-topic이 로컬 폴더 경로 localDir을 기록', () => {
      run('register-topic', '--topic=demo', '--spec=docs/topics/demo/spec.md')
      const ctx = readCtx()
      assert.equal(ctx.topics.demo.localDir, 'docs/_local/topics/demo')
    })

    test('레거시 필드(current_spec, specConfirmed, planConfirmed) 자동 제거', () => {
      // 레거시 필드가 있는 구조 세팅
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: null,
        current_spec: 'old/path',
        specConfirmed: true,
        planConfirmed: false,
        topics: {},
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      run('register-topic', '--topic=legacy-test', '--spec=some/spec.md')
      const ctx = readCtx()
      assert.equal(ctx.current_spec, undefined)
      assert.equal(ctx.specConfirmed, undefined)
      assert.equal(ctx.planConfirmed, undefined)
    })

    test('topics 없는 legacy current_spec 파일에서도 등록 성공', () => {
      writeFileSync(CTX_PATH, JSON.stringify({
        current_spec: 'docs/topics/legacy/spec.md',
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      run('register-topic', '--topic=legacy-only', '--spec=docs/topics/legacy-only/spec.md')
      const ctx = readCtx()
      assert.equal(ctx.current_spec, undefined)
      assert.equal(ctx.current_topic, 'legacy-only')
      assert.equal(ctx.topics['legacy-only'].phase, 'spec')
      assert.equal(ctx.topics['legacy-only'].status, 'drafting')
    })

    test('파일 없을 때 자동 생성', () => {
      removeCtx()
      assert.equal(existsSync(CTX_PATH), false)
      run('register-topic', '--topic=new-topic', '--spec=some/spec.md')
      assert.equal(existsSync(CTX_PATH), true)
      const ctx = readCtx()
      assert.equal(ctx.topics['new-topic'].phase, 'spec')
    })

    test('이미 존재하는 토픽에 재등록 시도 → non-zero exit', async () => {
      run('register-topic', '--topic=dup-topic', '--spec=some/spec.md')
      const err = await runExpectFail('register-topic', '--topic=dup-topic', '--spec=other/spec.md')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('already exists'))
    })

    test('부모 디렉토리 없는 중첩 경로에서도 파일 생성', () => {
      const topDir = join(tmpdir(), `nested-dc-${Date.now()}`)
      const nestedPath = join(topDir, 'deep', 'path', 'dev-context.json')
      try {
        execFileSync('node', [SCRIPT, 'register-topic', '--topic=nested-test', '--spec=spec.md'], {
          encoding: 'utf8',
          env: { ...process.env, DEV_CONTEXT_PATH: nestedPath },
        })
        assert.ok(existsSync(nestedPath), '중첩 경로에 파일이 생성되어야 함')
        const ctx = JSON.parse(readFileSync(nestedPath, 'utf8'))
        assert.equal(ctx.topics['nested-test'].phase, 'spec')
      } finally {
        rmSync(topDir, { recursive: true, force: true })
      }
    })
  })

  describe('register-topic --split-from', () => {
    test('--split-from이 등록과 같은 쓰기로 splitFrom을 기록', () => {
      run('register-topic', '--topic=child-topic', '--spec=docs/topics/child-topic/spec.md', '--split-from=parent-topic')
      const t = readCtx().topics['child-topic']
      assert.equal(t.splitFrom, 'parent-topic')
      assert.equal(t.phase, 'spec')
      assert.equal(t.status, 'drafting')
      assert.equal(run('read', '--topic=child-topic', '--field=splitFrom'), 'parent-topic')
    })

    test('옵션 없이 등록하면 splitFrom 키가 생기지 않음', () => {
      run('register-topic', '--topic=plain', '--spec=docs/topics/plain/spec.md')
      const t = readCtx().topics.plain
      assert.equal(Object.hasOwn(t, 'splitFrom'), false)
      const { createdAt, updatedAt, ...rest } = t
      assert.deepEqual(rest, {
        phase: 'spec', status: 'drafting', spec: 'docs/topics/plain/spec.md',
        specReview: null, plan: null, planReview: null, currentStory: null,
        localDir: 'docs/_local/topics/plain',
      })
    })

    test('값 없는 --split-from → exit 2', () => {
      const r = spawnSync(process.execPath, [SCRIPT, 'register-topic', '--topic=c2', '--spec=docs/topics/c2/spec.md', '--split-from'], {
        encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
      })
      assert.equal(r.status, 2)
      assert.equal(existsSync(CTX_PATH), false)
    })

    for (const value of ['null', '']) {
      test(`--split-from=${JSON.stringify(value)} → exit 2, 등록하지 않음`, () => {
        const r = spawnSync(process.execPath, [SCRIPT, 'register-topic', '--topic=c4', '--spec=docs/topics/c4/spec.md', `--split-from=${value}`], {
          encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
        })
        assert.equal(r.status, 2, r.stderr)
        assert.equal(existsSync(CTX_PATH), false)
      })
    }

    test('이름 규칙 위반 --split-from=-x → 상태 파일을 읽기 전 exit 2, 파일 불변', () => {
      writeFileSync(CTX_PATH, '{broken', 'utf8')
      const r = spawnSync(process.execPath, [SCRIPT, 'register-topic', '--topic=c3', '--spec=docs/topics/c3/spec.md', '--split-from=-x'], {
        encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
      })
      assert.equal(r.status, 2, r.stderr)
      assert.equal(readFileSync(CTX_PATH, 'utf8'), '{broken')
    })
  })

  describe('update-state', () => {
    beforeEach(() => {
      run('register-topic', '--topic=t1', '--spec=some/spec.md')
    })

    test('유효 전환: spec:drafting → spec:reviewing 성공', () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=reviewing')
      const ctx = readCtx()
      assert.equal(ctx.topics['t1'].phase, 'spec')
      assert.equal(ctx.topics['t1'].status, 'reviewing')
    })

    test('유효 전환 체인: 전체 라이프사이클 순서 통과', () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=spec', '--status=confirmed')
      run('update-state', '--topic=t1', '--phase=plan', '--status=ready')
      run('update-state', '--topic=t1', '--phase=plan', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=plan', '--status=confirmed')
      run('update-state', '--topic=t1', '--phase=impl', '--status=in-progress')
      run('update-state', '--topic=t1', '--phase=review', '--status=in-progress')
      const ctx = readCtx()
      assert.equal(ctx.topics['t1'].phase, 'review')
      assert.equal(ctx.topics['t1'].status, 'in-progress')
    })

    test('무효 전환: spec:drafting → plan:ready는 non-zero exit', async () => {
      const err = await runExpectFail('update-state', '--topic=t1', '--phase=plan', '--status=ready')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('invalid transition'))
    })

    test('무효 전환: spec:drafting → review:in-progress는 non-zero exit', async () => {
      const err = await runExpectFail('update-state', '--topic=t1', '--phase=review', '--status=in-progress')
      assert.notEqual(err.code, 0)
    })

    test('역방향 전환: spec:confirmed → spec:drafting은 허용 안 됨', async () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=spec', '--status=confirmed')
      const err = await runExpectFail('update-state', '--topic=t1', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('plan:reviewing → plan:ready 롤백 허용', () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=spec', '--status=confirmed')
      run('update-state', '--topic=t1', '--phase=plan', '--status=ready')
      run('update-state', '--topic=t1', '--phase=plan', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=plan', '--status=ready') // 롤백
      const ctx = readCtx()
      assert.equal(ctx.topics['t1'].phase, 'plan')
      assert.equal(ctx.topics['t1'].status, 'ready')
    })

    test('review:in-progress → impl:in-progress 롤백 허용 (리뷰 실패)', () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=spec', '--status=confirmed')
      run('update-state', '--topic=t1', '--phase=plan', '--status=ready')
      run('update-state', '--topic=t1', '--phase=plan', '--status=reviewing')
      run('update-state', '--topic=t1', '--phase=plan', '--status=confirmed')
      run('update-state', '--topic=t1', '--phase=impl', '--status=in-progress')
      run('update-state', '--topic=t1', '--phase=review', '--status=in-progress')
      run('update-state', '--topic=t1', '--phase=impl', '--status=in-progress') // 롤백
      const ctx = readCtx()
      assert.equal(ctx.topics['t1'].phase, 'impl')
      assert.equal(ctx.topics['t1'].status, 'in-progress')
    })

    test('동일 상태 전환은 no-op (idempotent)', () => {
      run('update-state', '--topic=t1', '--phase=spec', '--status=drafting') // 동일 상태
      const ctx = readCtx()
      assert.equal(ctx.topics['t1'].phase, 'spec')
      assert.equal(ctx.topics['t1'].status, 'drafting')
    })
  })

  describe('set-field', () => {
    beforeEach(() => {
      run('register-topic', '--topic=sf-test', '--spec=some/spec.md')
    })

    test('일반 필드 업데이트 성공', () => {
      run('set-field', '--topic=sf-test', '--field=specReview', '--value=docs/topics/sf-test/spec-review-001.md')
      const ctx = readCtx()
      assert.equal(ctx.topics['sf-test'].specReview, 'docs/topics/sf-test/spec-review-001.md')
    })

    test('currentStory null 설정', () => {
      run('set-field', '--topic=sf-test', '--field=currentStory', '--value=Story3')
      run('set-field', '--topic=sf-test', '--field=currentStory', '--value=null')
      const ctx = readCtx()
      assert.equal(ctx.topics['sf-test'].currentStory, null)
    })

    test('phase 변경 시도 → 에러 (PROTECTED)', async () => {
      const err = await runExpectFail('set-field', '--topic=sf-test', '--field=phase', '--value=plan')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('reserved for update-state'))
    })

    test('status 변경 시도 → 에러 (PROTECTED)', async () => {
      const err = await runExpectFail('set-field', '--topic=sf-test', '--field=status', '--value=confirmed')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('reserved for update-state'))
    })

    test('current_topic 글로벌 필드 업데이트 (--topic 없이)', () => {
      run('register-topic', '--topic=other-topic', '--spec=other/spec.md')
      run('set-field', '--field=current_topic', '--value=sf-test')
      const ctx = readCtx()
      assert.equal(ctx.current_topic, 'sf-test')
    })

    test('current_topic null 설정', () => {
      run('set-field', '--field=current_topic', '--value=null')
      const ctx = readCtx()
      assert.equal(ctx.current_topic, null)
    })

    test('set-field --topic=X --field=current_topic → 에러', async () => {
      const err = await runExpectFail('set-field', '--topic=sf-test', '--field=current_topic', '--value=sf-test')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('cannot be used with --topic'))
    })
  })

  describe('currentTask → currentStory 마이그레이션', () => {
    test('기존 currentTask 필드만 있으면 currentStory로 자동 마이그레이션 + currentTask 제거', () => {
      // 레거시 파일: currentTask만 존재
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: 'legacy',
        topics: {
          legacy: {
            phase: 'impl',
            status: 'in-progress',
            spec: 'docs/topics/legacy/spec.md',
            specReview: null,
            plan: 'docs/topics/legacy/implementation-plan.md',
            planReview: null,
            currentTask: 'Task5',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date().toISOString(),
      }), 'utf8')

      // 어떤 쓰기 작업이든 readContext → writeContext 경로를 통과시키면 마이그레이션이 영속화된다
      run('set-field', '--topic=legacy', '--field=planReview', '--value=docs/topics/legacy/plan-review-001.md')
      const ctx = readCtx()
      assert.equal(ctx.topics.legacy.currentStory, 'Task5')
      assert.equal(Object.hasOwn(ctx.topics.legacy, 'currentTask'), false)
    })

    test('currentStory 이미 존재하면 마이그레이션 no-op (currentTask 보존)', () => {
      // 두 필드 모두 존재 — 마이그레이션 불가 케이스
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: 'both',
        topics: {
          both: {
            phase: 'impl',
            status: 'in-progress',
            spec: 'docs/topics/both/spec.md',
            specReview: null,
            plan: 'docs/topics/both/implementation-plan.md',
            planReview: null,
            currentTask: 'OldT',
            currentStory: 'NewS',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date().toISOString(),
      }), 'utf8')

      run('set-field', '--topic=both', '--field=planReview', '--value=docs/topics/both/plan-review-001.md')
      const ctx = readCtx()
      // currentStory는 그대로, currentTask는 보존 (덮어쓰지 않음)
      assert.equal(ctx.topics.both.currentStory, 'NewS')
      assert.equal(ctx.topics.both.currentTask, 'OldT')
    })

    test('register-topic 초기화 시 currentStory: null 필드 생성, currentTask 키 부재', () => {
      run('register-topic', '--topic=fresh', '--spec=docs/topics/fresh/spec.md')
      const ctx = readCtx()
      assert.equal(ctx.topics.fresh.currentStory, null)
      assert.equal(Object.hasOwn(ctx.topics.fresh, 'currentTask'), false)
    })
  })

  describe('read', () => {
    beforeEach(() => {
      run('register-topic', '--topic=read-test', '--spec=docs/topics/read-test/spec.md')
    })

    test('read --topic=read-test --field=phase → "spec" 출력', () => {
      const out = run('read', '--topic=read-test', '--field=phase')
      assert.equal(out, 'spec')
    })

    test('read --topic=read-test --field=status → "drafting" 출력', () => {
      const out = run('read', '--topic=read-test', '--field=status')
      assert.equal(out, 'drafting')
    })

    test('read --field=current_topic → topic 이름 출력', () => {
      const out = run('read', '--field=current_topic')
      assert.equal(out, 'read-test')
    })

    test('read --topic=read-test --field=spec → spec 경로 출력', () => {
      const out = run('read', '--topic=read-test', '--field=spec')
      assert.equal(out, 'docs/topics/read-test/spec.md')
    })

    test('read --topic=demo --field=localDir → 로컬 폴더 경로 출력', () => {
      run('register-topic', '--topic=demo', '--spec=docs/topics/demo/spec.md')
      const out = run('read', '--topic=demo', '--field=localDir')
      assert.equal(out, 'docs/_local/topics/demo')
    })

    test('존재하지 않는 토픽 읽기 → non-zero exit', async () => {
      const err = await runExpectFail('read', '--topic=nonexistent', '--field=phase')
      assert.notEqual(err.code, 0)
    })

    test('read --topic=X --field=current_topic → --topic과 함께 사용 불가 에러', async () => {
      const err = await runExpectFail('read', '--topic=read-test', '--field=current_topic')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('cannot be used with --topic'))
    })

    test('read --field 미지정 → 사용법 안내를 stderr에 출력하고 non-zero exit', async () => {
      const err = await runExpectFail('read')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('--field'), 'stderr는 --field 키워드를 포함해야 한다')
      assert.ok(err.stderr.includes('Available invocation forms'), 'stderr는 사용법 안내 헤더를 포함해야 한다')
    })

    test('read --field 미지정 사용법의 토픽 필드 목록에 localDir이 있음', async () => {
      const err = await runExpectFail('read')
      const line = err.stderr.split('\n').find((l) => l.includes('read --topic=<topic> --field=<'))
      assert.ok(line, 'stderr는 토픽 필드 사용법 줄을 포함해야 한다')
      assert.ok(line.includes('localDir'), `토픽 필드 목록에 localDir이 있어야 한다: ${line}`)
    })
  })

  describe('config path (dot notation)', () => {
    // 1. read --field=config.dev_impl.auto_start (no --topic) — returns stored value on a line; empty line when unset.
    test('read config 점 경로: 설정된 값이 한 줄로 출력', () => {
      run('set-field', '--field=config.dev_impl.auto_start', '--value=true')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, 'true')
    })

    test('read config 점 경로: 미설정 시 빈 출력 (exit 0)', () => {
      // 파일도 없는 상태에서 read → 빈 줄 출력 (exit 0)
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, '')
    })

    // 2. read --topic=<X> --field=config.dev_impl.auto_start — non-zero exit (config.* is global).
    test('read config 점 경로 + --topic → non-zero exit', async () => {
      run('register-topic', '--topic=cp-test', '--spec=some/spec.md')
      const err = await runExpectFail('read', '--topic=cp-test', '--field=config.dev_impl.auto_start')
      assert.notEqual(err.code, 0)
    })

    // 3. read with missing segment (config, config.dev_impl, or leaf) — empty output, exit 0.
    test('read config: config 키 자체 없으면 빈 줄 (exit 0)', () => {
      // 파일에 config 키가 없는 상태
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: null,
        topics: {},
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, '')
    })

    test('read config: 네임스페이스 없으면 빈 줄', () => {
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: null,
        topics: {},
        config: {},
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, '')
    })

    test('read config: leaf 키 없으면 빈 줄', () => {
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: null,
        topics: {},
        config: { dev_impl: {} },
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, '')
    })

    // 4. set-field config.dev_impl.auto_start = true → JSON boolean true
    test('set-field config: --value=true → JSON boolean true 저장', () => {
      run('set-field', '--field=config.dev_impl.auto_start', '--value=true')
      const ctx = readCtx()
      assert.equal(ctx.config.dev_impl.auto_start, true)
      assert.equal(typeof ctx.config.dev_impl.auto_start, 'boolean')
    })

    // 5. set-field config.dev_impl.auto_start = false → JSON boolean false
    test('set-field config: --value=false → JSON boolean false 저장', () => {
      run('set-field', '--field=config.dev_impl.auto_start', '--value=false')
      const ctx = readCtx()
      assert.equal(ctx.config.dev_impl.auto_start, false)
      assert.equal(typeof ctx.config.dev_impl.auto_start, 'boolean')
    })

    // 6. set-field config.some.count = 42 → JSON number 42
    test('set-field config: 정수 리터럴 → JSON number 저장', () => {
      run('set-field', '--field=config.some.count', '--value=42')
      const ctx = readCtx()
      assert.equal(ctx.config.some.count, 42)
      assert.equal(typeof ctx.config.some.count, 'number')
    })

    test('set-field config: 음의 정수 리터럴 → JSON number 저장', () => {
      run('set-field', '--field=config.some.count', '--value=-7')
      const ctx = readCtx()
      assert.equal(ctx.config.some.count, -7)
      assert.equal(typeof ctx.config.some.count, 'number')
    })

    // 7. set-field config.some.label = foo → JSON string "foo"
    test('set-field config: 일반 문자열 → JSON string 저장', () => {
      run('set-field', '--field=config.some.label', '--value=foo')
      const ctx = readCtx()
      assert.equal(ctx.config.some.label, 'foo')
      assert.equal(typeof ctx.config.some.label, 'string')
    })

    // 8. set-field auto-creates missing intermediate objects
    test('set-field config: 누락된 중간 객체 auto-create', () => {
      // 파일 없음 상태에서 바로 set-field
      removeCtx()
      run('set-field', '--field=config.dev_impl.auto_start', '--value=true')
      const ctx = readCtx()
      assert.equal(typeof ctx.config, 'object')
      assert.equal(typeof ctx.config.dev_impl, 'object')
      assert.equal(ctx.config.dev_impl.auto_start, true)
    })

    // 9. Schema initialization: after any set-field on config-less file, top-level `config` key persists as at least {}
    test('set-field: config 없는 기존 파일에 대해 임의 set-field 실행 후 최상위 config 키가 영속화됨', () => {
      // config 없는 토픽을 만들고 토픽 필드 set-field → config 키가 파일에 생겨야 함
      run('register-topic', '--topic=sch-test', '--spec=some/spec.md')
      run('set-field', '--topic=sch-test', '--field=plan', '--value=docs/topics/sch-test/plan.md')
      const ctx = readCtx()
      assert.ok(Object.hasOwn(ctx, 'config'), 'top-level config 키가 존재해야 함')
      assert.equal(typeof ctx.config, 'object')
      assert.ok(ctx.config !== null)
    })

    test('read config: config 없는 파일에서 read --field=config.X.Y → 빈 줄 (예외 아님)', () => {
      writeFileSync(CTX_PATH, JSON.stringify({
        current_topic: null,
        topics: {},
        updatedAt: new Date().toISOString(),
      }), 'utf8')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, '')
    })

    // 10. read depth > 2 rejected (non-zero exit)
    test('read config: 깊이 3 이상 → non-zero exit', async () => {
      const err = await runExpectFail('read', '--field=config.dev_impl.auto_start.extra')
      assert.notEqual(err.code, 0)
    })

    // 11. set-field depth 1 and depth 3+ rejected (with explicit --value=true)
    test('set-field config: 깊이 1 (config.X만) → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.dev_impl', '--value=true')
      assert.notEqual(err.code, 0)
    })

    test('set-field config: 깊이 3 이상 (config.a.b.c) → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.a.b.c', '--value=true')
      assert.notEqual(err.code, 0)
    })

    test('set-field config: 최상위 config 단독 → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config', '--value=true')
      assert.notEqual(err.code, 0)
    })

    // 12. set-field --topic=X --field=config.* → non-zero exit
    test('set-field config 점 경로 + --topic → non-zero exit', async () => {
      run('register-topic', '--topic=cp-topic-test', '--spec=some/spec.md')
      const err = await runExpectFail('set-field', '--topic=cp-topic-test', '--field=config.dev_impl.auto_start', '--value=true')
      assert.notEqual(err.code, 0)
    })

    // 13. Regression: set-field --topic=X --field=plan --value=true stores literal string "true"
    test('회귀: 토픽 필드 set-field는 문자열 보존 (타입 추론 config-only)', () => {
      run('register-topic', '--topic=reg-test', '--spec=some/spec.md')
      run('set-field', '--topic=reg-test', '--field=plan', '--value=true')
      const ctx = readCtx()
      assert.equal(ctx.topics['reg-test'].plan, 'true')
      assert.equal(typeof ctx.topics['reg-test'].plan, 'string')
    })

    // 보안: 프로토타입 오염 방지 — __proto__, constructor, prototype 세그먼트 거부
    test('set-field config.__proto__.polluted → non-zero exit (프로토타입 오염 방어)', async () => {
      const err = await runExpectFail('set-field', '--field=config.__proto__.polluted', '--value=yes')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('reserved key'))
      // Object.prototype이 오염되지 않았는지 간접 확인: 새 객체에 polluted 속성 부재
      assert.equal(({}).polluted, undefined)
    })

    test('set-field config.constructor.X → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.constructor.x', '--value=y')
      assert.notEqual(err.code, 0)
    })

    test('set-field config.ns.prototype → non-zero exit (key 자리의 예약어도 거부)', async () => {
      const err = await runExpectFail('set-field', '--field=config.dev_impl.prototype', '--value=y')
      assert.notEqual(err.code, 0)
    })

    test('read config.__proto__.toString → non-zero exit (정보 노출 방어)', async () => {
      const err = await runExpectFail('read', '--field=config.__proto__.toString')
      assert.notEqual(err.code, 0)
    })

    // 보안: Object.prototype 상속 속성이 own property로 읽히지 않음 (hasOwn 가드)
    test('read config.toString.name → 빈 줄 (상속 속성 반환 방지)', () => {
      // 파일이 없거나 config가 비었을 때 Object.prototype.toString이 상속 경로로 보이면 안 됨
      writeFileSync(CTX_PATH, JSON.stringify({ current_topic: null, topics: {}, updatedAt: new Date().toISOString() }), 'utf8')
      const out = run('read', '--field=config.toString.name')
      assert.equal(out, '')
    })

    test('read config.hasOwnProperty.name → 빈 줄 (상속 속성 반환 방지)', () => {
      writeFileSync(CTX_PATH, JSON.stringify({ current_topic: null, topics: {}, updatedAt: new Date().toISOString() }), 'utf8')
      const out = run('read', '--field=config.hasOwnProperty.name')
      assert.equal(out, '')
    })

    test('read config.valueOf.name → 빈 줄 (상속 속성 반환 방지)', () => {
      writeFileSync(CTX_PATH, JSON.stringify({ current_topic: null, topics: {}, updatedAt: new Date().toISOString() }), 'utf8')
      const out = run('read', '--field=config.valueOf.name')
      assert.equal(out, '')
    })

    test('set-field 로 저장된 own property는 정상적으로 읽힘 (hasOwn 가드 회귀 방어)', () => {
      run('set-field', '--field=config.dev_impl.auto_start', '--value=true')
      const out = run('read', '--field=config.dev_impl.auto_start')
      assert.equal(out, 'true')
    })

    // 14. JSON 배열 리터럴 지원
    test('set-field config: JSON 문자열 배열 → 네이티브 배열 저장', () => {
      run('set-field', '--field=config.docs.sourceFilter', '--value=[".claude/",".harness/"]')
      const ctx = readCtx()
      assert.deepEqual(ctx.config.docs.sourceFilter, ['.claude/', '.harness/'])
      assert.ok(Array.isArray(ctx.config.docs.sourceFilter))
    })

    test('read config: 배열 값 → 줄바꿈 구분 출력 (각 원소 한 줄)', () => {
      run('set-field', '--field=config.docs.sourceFilter', '--value=[".claude/",".harness/","CLAUDE.md"]')
      const out = run('read', '--field=config.docs.sourceFilter')
      assert.equal(out, '.claude/\n.harness/\nCLAUDE.md')
    })

    test('set-field config: 빈 배열 [] 저장 → 네이티브 빈 배열', () => {
      run('set-field', '--field=config.docs.sourceFilter', '--value=[]')
      const ctx = readCtx()
      assert.deepEqual(ctx.config.docs.sourceFilter, [])
      assert.ok(Array.isArray(ctx.config.docs.sourceFilter))
    })

    test('read config: 빈 배열 → 빈 출력 (미설정과 동일 동작)', () => {
      run('set-field', '--field=config.docs.sourceFilter', '--value=[]')
      const out = run('read', '--field=config.docs.sourceFilter')
      assert.equal(out, '')
    })

    test('set-field config: 비문자열 원소(숫자) → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.docs.sourceFilter', '--value=[1,2]')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('only string elements'))
    })

    test('set-field config: 비문자열 원소(null 포함) → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.docs.sourceFilter', '--value=[null]')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('only string elements'))
    })

    test('set-field config: [invalid (닫는 ] 없음) → 스칼라 문자열로 저장 (정규식 패턴 보호)', () => {
      // [A-Z].* 같은 정규식 스칼라를 보호하기 위해 '[...]' 패턴만 배열로 추론.
      // '[invalid'은 패턴 미매치 → 문자열 그대로 저장 (에러 아님).
      run('set-field', '--field=config.docs.sourceFilter', '--value=[invalid')
      const ctx = readCtx()
      assert.equal(ctx.config.docs.sourceFilter, '[invalid')
      assert.equal(typeof ctx.config.docs.sourceFilter, 'string')
    })

    test('set-field config: [A-Z].* 정규식 스칼라 → 문자열 저장 (배열 오탐 없음)', () => {
      run('set-field', '--field=config.git.branchPattern', '--value=[A-Z].*')
      const ctx = readCtx()
      assert.equal(ctx.config.git.branchPattern, '[A-Z].*')
      assert.equal(typeof ctx.config.git.branchPattern, 'string')
    })

    test('set-field config: 줄바꿈 포함 배열 원소 → non-zero exit', async () => {
      const err = await runExpectFail('set-field', '--field=config.docs.sourceFilter', '--value=["src/\\nlib/"]')
      assert.notEqual(err.code, 0)
      assert.ok(err.stderr.includes('newline'))
    })

    test('round-trip: 빈 배열은 split-and-filter 시 0 prefix로 해석', () => {
      run('set-field', '--field=config.docs.sourceFilter', '--value=[]')
      const out = run('read', '--field=config.docs.sourceFilter')
      const prefixes = out.split('\n').filter(Boolean)
      assert.equal(prefixes.length, 0)
    })

    test('회귀: 토픽 필드 set-field에는 배열을 저장하지 않는다 (경로 규칙 위반으로 exit 2, 값 불변)', async () => {
      run('register-topic', '--topic=arr-reg', '--spec=some/spec.md')
      const err = await runExpectFail('set-field', '--topic=arr-reg', '--field=plan', '--value=["x"]')
      assert.equal(err.code, 2)
      assert.match(err.stderr, /^set-field: invalid value for plan: /)
      const ctx = readCtx()
      assert.equal(ctx.topics['arr-reg'].plan, null)
    })
  })

  describe('remove-topic', () => {
    test('토픽 제거 후 topics에서 삭제됨', () => {
      run('register-topic', '--topic=rm-test', '--spec=some/spec.md')
      run('remove-topic', '--topic=rm-test')
      const ctx = readCtx()
      assert.equal(ctx.topics['rm-test'], undefined)
    })

    test('current_topic이 제거된 토픽이면 다른 토픽으로 전환', () => {
      run('register-topic', '--topic=a', '--spec=spec-a.md')
      run('register-topic', '--topic=b', '--spec=spec-b.md')
      // b가 current_topic
      assert.equal(run('read', '--field=current_topic'), 'b')
      run('remove-topic', '--topic=b')
      const ctx = readCtx()
      // a로 전환
      assert.equal(ctx.current_topic, 'a')
    })

    test('마지막 토픽 제거 시 current_topic = null', () => {
      run('register-topic', '--topic=only', '--spec=spec.md')
      run('remove-topic', '--topic=only')
      const ctx = readCtx()
      assert.equal(ctx.current_topic, null)
    })

    test('존재하지 않는 토픽 제거 → non-zero exit', async () => {
      const err = await runExpectFail('remove-topic', '--topic=ghost')
      assert.notEqual(err.code, 0)
    })
  })

  describe('scope-topic', () => {
    const OLD_TIME = '2026-01-01T00:00:00.000Z'

    // 종료 코드·stdout·stderr를 그대로 돌려준다(실패해도 throw하지 않음).
    function scope(...args) {
      return spawnSync(process.execPath, [SCRIPT, 'scope-topic', ...args], {
        encoding: 'utf8',
        env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
      })
    }

    function topicEntry(phase) {
      return { phase, status: 'in-progress', spec: null, currentStory: null, createdAt: OLD_TIME, updatedAt: OLD_TIME }
    }

    function writeRaw(ctx) {
      writeFileSync(CTX_PATH, JSON.stringify(ctx, null, 2) + '\n', 'utf8')
    }

    function seedTwo() {
      const ctx = {
        current_topic: 'b',
        topics: { a: topicEntry('impl'), b: topicEntry('plan') },
        config: { git: { baseBranch: 'integ' } },
        extra: 1,
        updatedAt: OLD_TIME,
      }
      writeRaw(ctx)
      return ctx
    }

    // topics·current_topic·updatedAt을 뺀 최상위 키
    function restKeys(ctx) {
      const { topics: _t, current_topic: _c, updatedAt: _u, ...rest } = ctx
      return rest
    }

    test('대상 토픽만 남기고 current_topic을 대상으로, config·기타 키 유지', () => {
      const before = seedTwo()
      const r = scope('--topic=a')
      assert.equal(r.status, 0, r.stderr)
      assert.equal(r.stdout, '')
      const ctx = readCtx()
      assert.deepEqual(Object.keys(ctx.topics), ['a'])
      assert.deepEqual(ctx.topics.a, before.topics.a)
      assert.equal(ctx.current_topic, 'a')
      assert.deepEqual(ctx.config, before.config)
      assert.equal(ctx.extra, 1)
      assert.notEqual(ctx.updatedAt, OLD_TIME)
      assert.equal(new Date(ctx.updatedAt).toISOString(), ctx.updatedAt)
    })

    describe('원본 보존(정규화하지 않음)', () => {
      const legacyEntry = { phase: 'impl', status: 'in-progress', currentTask: 'S2', createdAt: OLD_TIME, updatedAt: OLD_TIME }
      const fixtures = [
        ['currentTask만 있는 토픽', { current_topic: 'b', topics: { a: legacyEntry, b: topicEntry('plan') }, config: { x: { y: 1 } }, updatedAt: OLD_TIME }],
        ['config 없음', { current_topic: 'b', topics: { a: topicEntry('impl'), b: topicEntry('plan') }, updatedAt: OLD_TIME }],
        ['객체가 아닌 config', { current_topic: 'b', topics: { a: topicEntry('impl'), b: topicEntry('plan') }, config: 'x', updatedAt: OLD_TIME }],
      ]
      for (const [label, fixture] of fixtures) {
        test(label, () => {
          writeRaw(fixture)
          const r = scope('--topic=a')
          assert.equal(r.status, 0, r.stderr)
          const ctx = readCtx()
          assert.deepEqual(ctx.topics, { a: fixture.topics.a })
          assert.equal(ctx.current_topic, 'a')
          assert.deepEqual(restKeys(ctx), restKeys(fixture))
        })
      }

      test('currentTask가 currentStory로 바뀌지 않음', () => {
        writeRaw(fixtures[0][1])
        assert.equal(scope('--topic=a').status, 0)
        const ctx = readCtx()
        assert.equal(ctx.topics.a.currentTask, 'S2')
        assert.equal(Object.hasOwn(ctx.topics.a, 'currentStory'), false)
      })

      test('config가 없으면 실행 뒤에도 없음', () => {
        writeRaw(fixtures[1][1])
        assert.equal(scope('--topic=a').status, 0)
        assert.equal(Object.hasOwn(readCtx(), 'config'), false)
      })

      test('객체가 아닌 config는 값이 그대로', () => {
        writeRaw(fixtures[2][1])
        assert.equal(scope('--topic=a').status, 0)
        assert.equal(readCtx().config, 'x')
      })
    })

    test('멱등: 두 번 실행해도 결과가 같음', () => {
      seedTwo()
      assert.equal(scope('--topic=a').status, 0)
      const first = readCtx()
      assert.equal(scope('--topic=a').status, 0)
      const second = readCtx()
      assert.deepEqual(second.topics, first.topics)
      assert.equal(second.current_topic, first.current_topic)
      assert.deepEqual(second.config, first.config)
      assert.deepEqual(restKeys(second), restKeys(first))
    })

    test('유일한 토픽이고 current_topic이 null이어도 대상으로 설정', () => {
      writeRaw({ current_topic: null, topics: { a: topicEntry('impl') }, config: {}, updatedAt: OLD_TIME })
      assert.equal(scope('--topic=a').status, 0)
      assert.equal(readCtx().current_topic, 'a')
    })

    test('없는 토픽 → exit 3, stderr 메시지, 파일 바이트 불변', () => {
      seedTwo()
      const before = readFileSync(CTX_PATH)
      const r = scope('--topic=ghost')
      assert.equal(r.status, 3)
      assert.equal(r.stderr, "scope-topic: topic 'ghost' not found\n")
      assert.ok(readFileSync(CTX_PATH).equals(before))
    })

    describe('topics가 객체가 아님 → exit 3, 파일 바이트 불변', () => {
      for (const [label, ctx] of [
        ['배열', { current_topic: 'a', topics: ['a'], updatedAt: OLD_TIME }],
        ['문자열', { current_topic: 'a', topics: 'a', updatedAt: OLD_TIME }],
        ['topics 키 없음', { current_topic: 'a', updatedAt: OLD_TIME }],
      ]) {
        test(label, () => {
          writeRaw(ctx)
          const before = readFileSync(CTX_PATH)
          const r = scope('--topic=a')
          assert.equal(r.status, 3)
          assert.equal(r.stderr, "scope-topic: topic 'a' not found\n")
          assert.ok(readFileSync(CTX_PATH).equals(before))
        })
      }
    })

    test('상태 파일 없음 → exit 3, 파일을 만들지 않음', () => {
      const r = scope('--topic=a')
      assert.equal(r.status, 3)
      assert.equal(r.stderr, "scope-topic: topic 'a' not found\n")
      assert.equal(existsSync(CTX_PATH), false)
    })

    test('--topic 누락 → exit 2', () => {
      const r = scope()
      assert.equal(r.status, 2)
      assert.equal(r.stderr, 'scope-topic: --topic required\n')
    })
  })

  describe('force-state', () => {
    test('역방향 복구: VALID_TRANSITIONS 없는 경로도 플래그 없이 성공', () => {
      run('register-topic', '--topic=ft', '--spec=spec.md')
      run('update-state', '--topic=ft', '--phase=spec', '--status=reviewing')
      // spec:reviewing → spec:drafting (역방향, E03/E04 사용 사례)
      run('force-state', '--topic=ft', '--phase=spec', '--status=drafting')
      const ctx = readCtx()
      assert.equal(ctx.topics.ft.phase, 'spec')
      assert.equal(ctx.topics.ft.status, 'drafting')
    })

    test('역방향 복구 시 stderr에 경고 출력', async () => {
      run('register-topic', '--topic=ft2', '--spec=spec.md')
      run('update-state', '--topic=ft2', '--phase=spec', '--status=reviewing')
      const result = await execFileAsync('node', [SCRIPT, 'force-state', '--topic=ft2', '--phase=spec', '--status=drafting'], {
        encoding: 'utf8',
        env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
      })
      assert.match(result.stderr, /bypassed VALID_TRANSITIONS/)
      assert.match(result.stderr, /admin use/)
    })

    test('순방향 점프는 --allow-unsafe-force 없으면 non-zero exit', async () => {
      run('register-topic', '--topic=ft2b', '--spec=spec.md')
      const err = await runExpectFail('force-state', '--topic=ft2b', '--phase=plan', '--status=ready')
      assert.notEqual(err.code, 0)
      assert.match(err.stderr, /forward jump/)
      assert.match(err.stderr, /allow-unsafe-force/)
    })

    test('순방향 점프는 --allow-unsafe-force 있으면 성공', () => {
      run('register-topic', '--topic=ft2c', '--spec=spec.md')
      run('force-state', '--topic=ft2c', '--phase=plan', '--status=ready', '--allow-unsafe-force')
      const ctx = readCtx()
      assert.equal(ctx.topics.ft2c.phase, 'plan')
      assert.equal(ctx.topics.ft2c.status, 'ready')
    })

    test('동일 상태는 no-op (idempotent)', () => {
      run('register-topic', '--topic=ft3', '--spec=spec.md')
      run('force-state', '--topic=ft3', '--phase=spec', '--status=drafting')
      const before = readCtx().topics.ft3.updatedAt
      run('force-state', '--topic=ft3', '--phase=spec', '--status=drafting')
      const after = readCtx().topics.ft3.updatedAt
      assert.equal(before, after)
    })

    test('updatedAt이 갱신됨', async () => {
      run('register-topic', '--topic=ft4', '--spec=spec.md')
      run('update-state', '--topic=ft4', '--phase=spec', '--status=reviewing')
      const before = readCtx().topics.ft4.updatedAt
      await new Promise(r => setTimeout(r, 5))
      // 역방향: reviewing → drafting
      run('force-state', '--topic=ft4', '--phase=spec', '--status=drafting')
      const after = readCtx().topics.ft4.updatedAt
      assert.notEqual(before, after)
    })

    test('--topic 누락 → non-zero exit', async () => {
      const err = await runExpectFail('force-state', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('--phase 누락 → non-zero exit', async () => {
      run('register-topic', '--topic=ft5', '--spec=spec.md')
      const err = await runExpectFail('force-state', '--topic=ft5', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('존재하지 않는 토픽 → non-zero exit', async () => {
      const err = await runExpectFail('force-state', '--topic=ghost', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('알 수 없는 상태 값 → non-zero exit', async () => {
      run('register-topic', '--topic=ft6', '--spec=spec.md')
      const err = await runExpectFail('force-state', '--topic=ft6', '--phase=garbage', '--status=junk')
      assert.notEqual(err.code, 0)
      assert.match(err.stderr, /unknown state/)
    })

    test('--status 누락 → non-zero exit', async () => {
      run('register-topic', '--topic=ft8', '--spec=spec.md')
      const err = await runExpectFail('force-state', '--topic=ft8', '--phase=spec')
      assert.notEqual(err.code, 0)
    })

    test('__proto__ 토픽 이름 → non-zero exit', async () => {
      const err = await runExpectFail('force-state', '--topic=__proto__', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('constructor 토픽 이름 → non-zero exit', async () => {
      const err = await runExpectFail('force-state', '--topic=constructor', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('prototype 토픽 이름 → non-zero exit', async () => {
      const err = await runExpectFail('force-state', '--topic=prototype', '--phase=spec', '--status=drafting')
      assert.notEqual(err.code, 0)
    })

    test('update-state는 여전히 VALID_TRANSITIONS 강제 (force-state와 독립)', async () => {
      run('register-topic', '--topic=ft7', '--spec=spec.md')
      const err = await runExpectFail('update-state', '--topic=ft7', '--phase=plan', '--status=ready')
      assert.notEqual(err.code, 0)
      assert.match(err.stderr, /invalid transition/)
    })
  })
})

// --- 전이 시 리뷰 기록 정리 (reviewStartSha·reviewReport) ---

describe('리뷰 기록 정리: spec·plan·impl로 전이하면 reviewStartSha·reviewReport를 비움', () => {
  const SHA = 'b'.repeat(40)
  const REPORT = 'docs/_local/topics/rv/review-report-261216120000.md'

  beforeEach(() => {
    CTX_PATH = join(tmpdir(), `dev-context-clear-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
  })
  afterEach(() => {
    if (CTX_PATH) rmSync(CTX_PATH, { force: true })
    CTX_PATH = null
  })

  // 토픽을 주어진 상태로 직접 쓴다. withRecord면 두 필드를 채운다.
  function seed(phase, status, { withRecord = true } = {}) {
    const now = '2026-12-16T00:00:00.000Z'
    const topic = {
      phase, status, spec: 'docs/topics/rv/spec.md', specReview: null, plan: null,
      planReview: null, currentStory: null, localDir: 'docs/_local/topics/rv',
      baseBranch: 'develop', splitTopics: 'rv-a,rv-b', createdAt: now, updatedAt: now,
    }
    if (withRecord) {
      topic.reviewStartSha = SHA
      topic.reviewReport = REPORT
    }
    writeFileSync(CTX_PATH, JSON.stringify({ current_topic: 'rv', topics: { rv: topic }, config: {}, updatedAt: now }, null, 2) + '\n', 'utf8')
  }

  function topicOf() {
    return readCtx().topics.rv
  }

  function assertCleared(t) {
    assert.equal(t.reviewStartSha, null)
    assert.equal(t.reviewReport, null)
    assert.equal(t.localDir, 'docs/_local/topics/rv')
    assert.equal(t.baseBranch, 'develop')
    assert.equal(t.splitTopics, 'rv-a,rv-b')
  }

  function assertKept(t) {
    assert.equal(t.reviewStartSha, SHA)
    assert.equal(t.reviewReport, REPORT)
  }

  const clearCases = [
    ['update-state', 'review', 'in-progress', 'impl', 'in-progress'],
    ['update-state', 'spec', 'reviewing', 'spec', 'drafting'],
    ['update-state', 'plan', 'reviewing', 'plan', 'ready'],
    ['force-state', 'review', 'in-progress', 'impl', 'in-progress'],
    ['force-state', 'review', 'in-progress', 'plan', 'ready'],
    ['force-state', 'docs', 'generated', 'spec', 'drafting'],
  ]
  for (const [cmd, fp, fs, tp, ts] of clearCases) {
    test(`${cmd} ${fp}:${fs} → ${tp}:${ts}: 두 필드 null, 다른 필드 불변`, () => {
      seed(fp, fs)
      run(cmd, '--topic=rv', `--phase=${tp}`, `--status=${ts}`)
      const t = topicOf()
      assert.equal(`${t.phase}:${t.status}`, `${tp}:${ts}`)
      assertCleared(t)
    })
  }

  const keepCases = [
    ['update-state', 'impl', 'in-progress', 'review', 'in-progress', []],
    ['update-state', 'docs', 'generated', 'review', 'in-progress', []],
    ['update-state', 'review', 'in-progress', 'docs', 'generated', []],
    ['force-state', 'impl', 'in-progress', 'review', 'in-progress', ['--allow-unsafe-force']],
    ['force-state', 'impl', 'in-progress', 'docs', 'generated', ['--allow-unsafe-force']],
  ]
  for (const [cmd, fp, fs, tp, ts, extra] of keepCases) {
    test(`${cmd} ${fp}:${fs} → ${tp}:${ts}: 두 필드 불변`, () => {
      seed(fp, fs)
      run(cmd, '--topic=rv', `--phase=${tp}`, `--status=${ts}`, ...extra)
      const t = topicOf()
      assert.equal(`${t.phase}:${t.status}`, `${tp}:${ts}`)
      assertKept(t)
    })
  }

  for (const cmd of ['update-state', 'force-state']) {
    test(`${cmd} 같은 상태(no-op)는 파일 내용을 바꾸지 않음`, () => {
      seed('impl', 'in-progress')
      const before = readFileSync(CTX_PATH, 'utf8')
      run(cmd, '--topic=rv', '--phase=impl', '--status=in-progress')
      assert.equal(readFileSync(CTX_PATH, 'utf8'), before)
    })
  }

  const noKeyCases = [
    ['update-state', 'spec', 'reviewing', 'spec', 'drafting'],
    ['update-state', 'plan', 'reviewing', 'plan', 'confirmed'],
    ['update-state', 'plan', 'confirmed', 'impl', 'in-progress'],
    ['force-state', 'review', 'in-progress', 'impl', 'in-progress'],
  ]
  for (const [cmd, fp, fs, tp, ts] of noKeyCases) {
    test(`${cmd} 키 없는 토픽 ${fp}:${fs} → ${tp}:${ts}: 키를 새로 만들지 않음`, () => {
      seed(fp, fs, { withRecord: false })
      run(cmd, '--topic=rv', `--phase=${tp}`, `--status=${ts}`)
      const t = topicOf()
      assert.equal(Object.hasOwn(t, 'reviewStartSha'), false)
      assert.equal(Object.hasOwn(t, 'reviewReport'), false)
    })
  }
})

// --- resolve-base (spec §3.2) ---

describe('resolve-base', () => {
  // 종료 코드·stdout·stderr를 모두 확인하려고 spawnSync를 쓴다.
  function rb(...args) {
    const r = spawnSync('node', [SCRIPT, 'resolve-base', ...args], {
      encoding: 'utf8',
      env: { ...process.env, DEV_CONTEXT_PATH: CTX_PATH },
    })
    return { code: r.status, stdout: r.stdout, stderr: r.stderr }
  }

  function writeState(state) {
    writeFileSync(CTX_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8')
  }

  // 토픽 t(기록 없음)와 config 기준 브랜치를 가진 상태
  function seed({ recorded, config } = {}) {
    const topic = { phase: 'impl', status: 'in-progress', updatedAt: '2026-01-01T00:00:00.000Z' }
    if (recorded !== undefined) topic.baseBranch = recorded
    const state = { current_topic: 't', topics: { t: topic }, config: {} }
    if (config !== undefined) state.config.git = { baseBranch: config }
    writeState(state)
  }

  function expectOk(r, branch) {
    assert.equal(r.code, 0, `stderr: ${r.stderr}`)
    assert.equal(r.stdout, `${branch}\n`)
    assert.equal(r.stderr, '')
  }

  function expectFail(r, code, stderr) {
    assert.equal(r.code, code, `stderr: ${r.stderr}`)
    assert.equal(r.stdout, '')
    if (stderr !== undefined) assert.equal(r.stderr, `${stderr}\n`)
  }

  beforeEach(() => {
    CTX_PATH = join(tmpdir(), `dev-context-rb-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
  })
  afterEach(() => {
    rmSync(CTX_PATH, { force: true })
    rmSync(CTX_PATH + '.tmp', { recursive: true, force: true })
    CTX_PATH = null
  })

  describe('행 1: 인자 오류 → exit 2 (상태 파일을 읽기 전)', () => {
    const cases = [
      ['--pin만(토픽 없음)', ['--pin']],
      ['--explicit만(토픽 없음)', ['--explicit=x']],
      ['--explicit 값 없음', ['--topic=t', '--explicit']],
      ['--explicit 빈 값', ['--topic=t', '--explicit=']],
      ['--pin=foo', ['--topic=t', '--pin=foo']],
      ['토픽 이름 규칙 위반(공백)', ['--topic=bad name']],
      ['토픽 이름 규칙 위반(예약어)', ['--topic=__proto__']],
      ['토픽 빈 값', ['--topic=']],
      ['--explicit 규칙 위반 a..b', ['--topic=t', '--explicit=a..b']],
      ['--explicit 규칙 위반 true', ['--topic=t', '--explicit=true']],
      ['--explicit 규칙 위반 -x', ['--topic=t', '--explicit=-x']],
    ]
    for (const [name, args] of cases) {
      test(`${name} → exit 2, stderr 한 줄`, () => {
        seed({ config: 'develop' })
        const r = rb(...args)
        expectFail(r, 2)
        assert.match(r.stderr, /^resolve-base: [^\n]+\n$/)
      })
      test(`${name} → 상태 파일이 손상돼도 exit 2`, () => {
        writeFileSync(CTX_PATH, '{ not json', 'utf8')
        const r = rb(...args)
        expectFail(r, 2)
        assert.match(r.stderr, /^resolve-base: /)
      })
    }
  })

  describe('행 2: 토픽 없음 → exit 3', () => {
    test('등록되지 않은 토픽', () => {
      seed({ config: 'develop' })
      expectFail(rb('--topic=ghost'), 3, 'resolve-base: topic not found: ghost')
    })
    test('--topic이 있는데 상태 파일이 없음', () => {
      expectFail(rb('--topic=t'), 3, 'resolve-base: topic not found: t')
    })
    test('상속 속성 이름(toString)도 토픽 없음', () => {
      seed({ config: 'develop' })
      expectFail(rb('--topic=toString'), 3, 'resolve-base: topic not found: toString')
    })
  })

  describe('행 3: 기록과 --explicit 충돌 → exit 3', () => {
    test('기록 r ≠ explicit b', () => {
      seed({ recorded: 'release-1', config: 'develop' })
      expectFail(rb('--topic=t', '--explicit=feature-b'), 3,
        'resolve-base: explicit base feature-b conflicts with recorded release-1')
    })
    test('기록과 explicit이 같으면 exit 0', () => {
      seed({ recorded: 'release-1', config: 'develop' })
      expectOk(rb('--topic=t', '--explicit=release-1'), 'release-1')
    })
  })

  describe('행 4: 미설정 → exit 3', () => {
    const UNSET = 'resolve-base: base branch not configured'
    test('기록·explicit·config 모두 없음', () => {
      seed()
      expectFail(rb('--topic=t'), 3, UNSET)
    })
    test('config 빈 문자열', () => {
      seed({ config: '' })
      expectFail(rb('--topic=t'), 3, UNSET)
    })
    test('config null', () => {
      seed({ config: null })
      expectFail(rb('--topic=t'), 3, UNSET)
    })
    test('토픽 baseBranch null이고 config 없음', () => {
      seed({ recorded: null })
      expectFail(rb('--topic=t'), 3, UNSET)
    })
    test('토픽 baseBranch 빈 문자열이면 config로 넘어감', () => {
      seed({ recorded: '', config: 'develop' })
      expectOk(rb('--topic=t'), 'develop')
    })
    test('--topic 없이 상태 파일 없음', () => {
      expectFail(rb(), 3, UNSET)
    })
    test('--topic 없이 config 없음', () => {
      seed()
      expectFail(rb(), 3, UNSET)
    })
    test('--pin이어도 미설정이면 기록하지 않음', () => {
      seed()
      const before = readFileSync(CTX_PATH)
      expectFail(rb('--topic=t', '--pin'), 3, UNSET)
      assert.deepEqual(readFileSync(CTX_PATH), before)
    })
  })

  describe('행 5: 결정한 값이 규칙 위반 → exit 2', () => {
    test('토픽 기록 "a b"', () => {
      seed({ recorded: 'a b', config: 'develop' })
      expectFail(rb('--topic=t'), 2, 'resolve-base: invalid baseBranch in topic: a b')
    })
    test('규칙 위반 기록은 --explicit과 달라도 충돌보다 먼저 exit 2', () => {
      seed({ recorded: 'a b', config: 'develop' })
      expectFail(rb('--topic=t', '--explicit=main'), 2, 'resolve-base: invalid baseBranch in topic: a b')
    })
    test('config 숫자 42(JSON 직접 기록)', () => {
      seed({ config: 42 })
      expectFail(rb('--topic=t'), 2, 'resolve-base: invalid baseBranch in config: 42')
    })
    test('config boolean true', () => {
      seed({ config: true })
      expectFail(rb(), 2, 'resolve-base: invalid baseBranch in config: true')
    })
    test('--pin이어도 규칙 위반 값은 기록하지 않음', () => {
      seed({ config: 'a..b' })
      const before = readFileSync(CTX_PATH)
      expectFail(rb('--topic=t', '--pin'), 2, 'resolve-base: invalid baseBranch in config: a..b')
      assert.deepEqual(readFileSync(CTX_PATH), before)
    })
  })

  describe('행 6: 읽기·파싱·쓰기 실패 → exit 1', () => {
    test('상태 파일 파싱 실패', () => {
      writeFileSync(CTX_PATH, '{ not json', 'utf8')
      const r = rb('--topic=t')
      expectFail(r, 1)
      assert.match(r.stderr, /^dev-context: cannot parse /)
    })
    test('--topic 없이도 파싱 실패는 exit 1', () => {
      writeFileSync(CTX_PATH, '[]', 'utf8')
      expectFail(rb(), 1)
    })
    test('--pin 쓰기 실패(.tmp가 디렉토리)', () => {
      seed({ config: 'develop' })
      const before = readFileSync(CTX_PATH)
      mkdirSync(CTX_PATH + '.tmp')
      const r = rb('--topic=t', '--pin')
      expectFail(r, 1)
      assert.match(r.stderr, /^dev-context: cannot write /)
      assert.deepEqual(readFileSync(CTX_PATH), before)
    })
  })

  describe('행 7: 성공 → exit 0, stdout 브랜치 한 줄', () => {
    test('config만', () => {
      seed({ config: 'develop' })
      expectOk(rb('--topic=t'), 'develop')
    })
    test('--explicit만(config 없음)', () => {
      seed()
      expectOk(rb('--topic=t', '--explicit=experiment/harness-v2'), 'experiment/harness-v2')
    })
    test('--explicit이 config보다 우선', () => {
      seed({ config: 'develop' })
      expectOk(rb('--topic=t', '--explicit=main'), 'main')
    })
    test('기록이 config보다 우선', () => {
      seed({ recorded: 'release-1', config: 'develop' })
      expectOk(rb('--topic=t'), 'release-1')
    })
    test('--topic 없이 config', () => {
      seed({ config: 'feature/x-y.1' })
      expectOk(rb(), 'feature/x-y.1')
    })
  })

  describe('고정(--pin)', () => {
    test('기록이 없으면 결정 값을 토픽 baseBranch에 기록', () => {
      seed({ config: 'develop' })
      expectOk(rb('--topic=t', '--pin'), 'develop')
      const t = readCtx().topics.t
      assert.equal(t.baseBranch, 'develop')
      assert.notEqual(t.updatedAt, '2026-01-01T00:00:00.000Z')
    })
    test('고정 뒤 config를 바꿔도 기록 값을 출력(G3)', () => {
      seed({ config: 'develop' })
      expectOk(rb('--topic=t', '--pin'), 'develop')
      run('set-field', '--field=config.git.baseBranch', '--value=main')
      expectOk(rb('--topic=t'), 'develop')
      expectOk(rb('--topic=t', '--pin'), 'develop')
    })
    test('--pin --explicit=V → V 기록', () => {
      seed({ config: 'develop' })
      expectOk(rb('--topic=t', '--pin', '--explicit=integ'), 'integ')
      assert.equal(readCtx().topics.t.baseBranch, 'integ')
    })
    test('기록이 있으면 --pin이 파일을 바꾸지 않음', () => {
      seed({ recorded: 'release-1', config: 'develop' })
      const before = readFileSync(CTX_PATH)
      expectOk(rb('--topic=t', '--pin'), 'release-1')
      assert.deepEqual(readFileSync(CTX_PATH), before)
    })
    test('--pin이 없으면 상태 파일 바이트 불변', () => {
      seed({ config: 'develop' })
      const before = readFileSync(CTX_PATH)
      expectOk(rb('--topic=t'), 'develop')
      expectOk(rb('--topic=t', '--explicit=integ'), 'integ')
      expectOk(rb(), 'develop')
      assert.deepEqual(readFileSync(CTX_PATH), before)
    })
    test('--pin 없이 상태 파일이 없으면 파일을 만들지 않음', () => {
      rb('--topic=t')
      rb()
      assert.equal(existsSync(CTX_PATH), false)
    })
  })

  describe('사용법 안내', () => {
    test('unknown subcommand의 Available 목록에 resolve-base 포함', async () => {
      const err = await runExpectFail('nope')
      assert.match(err.stderr, /Available: .*\bresolve-base\b/)
      assert.match(err.stderr, /Available: .*\bscope-topic\b/)
    })
    test('read 사용법 안내에 resolve-base 포함', async () => {
      const err = await runExpectFail('read')
      assert.match(err.stderr, /resolve-base/)
    })
  })
})
