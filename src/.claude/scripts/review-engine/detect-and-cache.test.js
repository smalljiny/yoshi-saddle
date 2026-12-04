// detect-and-cache.test.js — 리뷰 엔진별 가용성 감지 스크립트 통합 테스트
// 임시 저장소 루트에 실제 dev-context.js를 두고, PATH 앞의 stub agy·HOME 아래 stub companion으로
// 외부 CLI를 대신해 config.<engine>.* 기록을 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync, copyFileSync, chmodSync, existsSync, symlinkSync,
} from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(HERE, 'detect-and-cache.js')
const DEV_CONTEXT_SRC = join(HERE, '../../../.harness/scripts/dev-context.js')
const VALIDATE_PATH_SRC = join(HERE, '../../../.harness/scripts/validate-path.js')

// stub agy: 하위 명령별 stdout·종료 코드를 환경 변수로 받고, 호출 인자를 로그 파일에 남긴다.
const AGY_STUB = `#!/bin/sh
echo "$*" >> "$AGY_LOG"
case "$1" in
  --version) printf '%s' "$AGY_VERSION_OUT"; exit "\${AGY_VERSION_EXIT:-0}" ;;
  models) printf '%s' "$AGY_MODELS_OUT"; exit "\${AGY_MODELS_EXIT:-0}" ;;
esac
exit 2
`

function makeFixture() {
  const root = join(realpathSync(tmpdir()), `detect-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(join(root, '.harness/scripts'), { recursive: true })
  mkdirSync(join(root, 'docs/_local'), { recursive: true })
  mkdirSync(join(root, 'bin'), { recursive: true })
  mkdirSync(join(root, 'home'), { recursive: true })
  copyFileSync(DEV_CONTEXT_SRC, join(root, '.harness/scripts/dev-context.js'))
  copyFileSync(VALIDATE_PATH_SRC, join(root, '.harness/scripts/validate-path.js'))  // dev-context.js가 import한다
  // PATH는 fixture bin만 둔다. 스크립트가 PATH의 node로 자식 프로세스를 띄우므로 현재 node를 링크한다.
  symlinkSync(process.execPath, join(root, 'bin/node'))
  writeFileSync(join(root, 'docs/_local/dev-context.json'),
    JSON.stringify({ current_topic: null, topics: {}, config: {} }, null, 2), 'utf8')
  return root
}

function installAgy(root) {
  const p = join(root, 'bin/agy')
  writeFileSync(p, AGY_STUB, 'utf8')
  chmodSync(p, 0o755)
}

// HOME 아래 codex companion stub. setup --json 호출 시 주어진 JSON을 출력한다.
function installCompanion(root, json, exitCode = 0) {
  const dir = join(root, 'home/.claude/plugins/cache/openai-codex/codex/1.0.0/scripts')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'codex-companion.mjs'),
    `process.stdout.write(${JSON.stringify(json)}); process.exit(${exitCode})\n`, 'utf8')
}

function run(root, args = [], env = {}) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    env: {
      PATH: join(root, 'bin'),
      HOME: join(root, 'home'),
      PWD: root,
      DEV_CONTEXT_PATH: join(root, 'docs/_local/dev-context.json'),
      AGY_LOG: join(root, 'agy.log'),
      ...env,
    },
    encoding: 'utf8',
    timeout: 30000,
  })
  if (result.error) throw result.error
  return result
}

function config(root) {
  return JSON.parse(readFileSync(join(root, 'docs/_local/dev-context.json'), 'utf8')).config
}

function agyCalls(root) {
  const p = join(root, 'agy.log')
  return existsSync(p) ? readFileSync(p, 'utf8').trim().split('\n').filter(Boolean) : []
}

function setChecked(root, ns, iso) {
  const p = join(root, 'docs/_local/dev-context.json')
  const ctx = JSON.parse(readFileSync(p, 'utf8'))
  ctx.config[ns] = { available: true, authenticated: true, version: 'cached', checked_at: iso }
  writeFileSync(p, JSON.stringify(ctx, null, 2), 'utf8')
}

const READY_AGY = { AGY_VERSION_OUT: 'agy 1.5.18\n', AGY_MODELS_OUT: 'gemini-3-pro\n' }

describe('detect-and-cache --engine=antigravity', () => {
  let root
  beforeEach(() => { root = makeFixture(); installAgy(root) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  test('1.5.18 이상 + models 성공이면 available·authenticated true와 버전·시각을 기록한다', () => {
    const before = Date.now()
    const r = run(root, ['--engine=antigravity'], READY_AGY)
    assert.equal(r.status, 0)
    const ag = config(root).antigravity
    assert.equal(ag.available, true)
    assert.equal(ag.authenticated, true)
    assert.equal(ag.version, '1.5.18')
    assert.ok(Date.parse(ag.checked_at) >= before - 1000)
    assert.equal(config(root).codex, undefined, 'codex 캐시는 건드리지 않는다')
  })

  test('더 높은 버전(1.6.0)도 available true다', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: '1.6.0' })
    assert.equal(config(root).antigravity.available, true)
    assert.equal(config(root).antigravity.version, '1.6.0')
  })

  test('1.5.17이면 available false', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: 'agy 1.5.17' })
    const ag = config(root).antigravity
    assert.equal(ag.available, false)
    assert.equal(ag.authenticated, false)
    assert.equal(ag.version, '1.5.17')
  })

  test('exit 0이지만 버전 문자열이 없으면 available false, version 빈 값', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: 'agy dev build\n' })
    const ag = config(root).antigravity
    assert.equal(ag.available, false)
    assert.equal(ag.authenticated, false)
    assert.equal(ag.version, '')
  })

  test('최소 버전과 같은 pre-release(1.5.18-rc.1)는 available false, 전체 문자열을 기록한다', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: 'agy 1.5.18-rc.1\n' })
    const ag = config(root).antigravity
    assert.equal(ag.available, false)
    assert.equal(ag.version, '1.5.18-rc.1')
  })

  test('최소 버전보다 높은 pre-release(1.5.19-beta)는 available true', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: '1.5.19-beta' })
    const ag = config(root).antigravity
    assert.equal(ag.available, true)
    assert.equal(ag.version, '1.5.19-beta')
  })

  test('minor 두 자리(1.10.0)는 숫자 비교로 available true', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_OUT: '1.10.0' })
    assert.equal(config(root).antigravity.available, true)
  })

  test('--version 비-0 종료면 available false', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_VERSION_EXIT: '1' })
    assert.equal(config(root).antigravity.available, false)
  })

  test('models exit 1이면 authenticated false', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_MODELS_EXIT: '1', AGY_MODELS_OUT: '' })
    const ag = config(root).antigravity
    assert.equal(ag.available, true)
    assert.equal(ag.authenticated, false)
  })

  test('models stdout이 비어 있으면 authenticated false', () => {
    run(root, ['--engine=antigravity'], { ...READY_AGY, AGY_MODELS_OUT: '  \n' })
    assert.equal(config(root).antigravity.authenticated, false)
  })

  test('agy가 없으면 available·authenticated 둘 다 false', () => {
    rmSync(join(root, 'bin/agy'))
    const r = run(root, ['--engine=antigravity'])
    assert.equal(r.status, 0)
    const ag = config(root).antigravity
    assert.equal(ag.available, false)
    assert.equal(ag.authenticated, false)
    assert.equal(ag.version, '')
    assert.ok(ag.checked_at)
  })

  test('TTL 이내면 재감지하지 않는다', () => {
    const recent = new Date(Date.now() - 60 * 1000).toISOString()
    setChecked(root, 'antigravity', recent)
    run(root, ['--engine=antigravity'], READY_AGY)
    assert.deepEqual(agyCalls(root), [])
    assert.equal(config(root).antigravity.version, 'cached')
  })

  test('TTL이 지났으면 재감지한다', () => {
    setChecked(root, 'antigravity', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
    run(root, ['--engine=antigravity'], READY_AGY)
    assert.equal(config(root).antigravity.version, '1.5.18')
  })

  test('--force면 TTL 이내여도 갱신한다', () => {
    setChecked(root, 'antigravity', new Date().toISOString())
    run(root, ['--engine=antigravity', '--force'], READY_AGY)
    assert.equal(config(root).antigravity.version, '1.5.18')
    assert.deepEqual(agyCalls(root), ['--version', 'models'])
  })

  test('codex의 TTL 캐시는 antigravity 감지를 막지 않는다', () => {
    setChecked(root, 'codex', new Date().toISOString())
    run(root, ['--engine=antigravity'], READY_AGY)
    assert.equal(config(root).antigravity.version, '1.5.18')
  })
})

describe('detect-and-cache 인자 처리', () => {
  let root
  beforeEach(() => { root = makeFixture(); installAgy(root) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  test('허용 밖 엔진 값은 stderr와 비-0 종료, 상태를 쓰지 않는다', () => {
    const r = run(root, ['--engine=claude'], READY_AGY)
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /--engine=codex/)
    assert.match(r.stderr, /--engine=antigravity/)
    assert.match(r.stderr, /claude/, '받은 값을 보여 준다')
    assert.deepEqual(config(root), {})
  })

  test('빈 엔진 값도 거부한다', () => {
    const r = run(root, ['--engine='])
    assert.notEqual(r.status, 0)
  })
})

describe('detect-and-cache codex (회귀)', () => {
  let root
  beforeEach(() => { root = makeFixture(); installAgy(root) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  const READY_CODEX = {
    ready: true,
    codex: { available: true, detail: 'codex-cli 0.162.0' },
    auth: { loggedIn: true, verified: true },
  }

  test('인자가 없으면 codex를 감지해 config.codex 4필드를 쓴다', () => {
    installCompanion(root, JSON.stringify(READY_CODEX))
    const r = run(root, [], READY_AGY)
    assert.equal(r.status, 0)
    const cx = config(root).codex
    assert.equal(cx.available, true)
    assert.equal(cx.authenticated, true)
    assert.equal(cx.version, 'codex-cli 0.162.0')
    assert.ok(Date.parse(cx.checked_at))
    assert.equal(config(root).antigravity, undefined)
    assert.deepEqual(agyCalls(root), [])
  })

  test('--engine=codex도 같은 동작이다', () => {
    installCompanion(root, JSON.stringify(READY_CODEX))
    run(root, ['--engine=codex'])
    assert.equal(config(root).codex.available, true)
  })

  test('미인증 결과는 authenticated false', () => {
    installCompanion(root, JSON.stringify({ ...READY_CODEX, auth: { loggedIn: true, verified: false } }))
    run(root, [])
    assert.equal(config(root).codex.available, true)
    assert.equal(config(root).codex.authenticated, false)
  })

  test('companion이 없으면 unavailable로 초기화한다', () => {
    run(root, [])
    const cx = config(root).codex
    assert.equal(cx.available, false)
    assert.equal(cx.authenticated, false)
    assert.equal(cx.version, '')
    assert.ok(cx.checked_at)
  })

  test('companion 비-0 종료·JSON 오류는 unavailable', () => {
    installCompanion(root, 'not json')
    run(root, [])
    assert.equal(config(root).codex.available, false)
  })

  test('TTL 이내면 스킵하고 --force면 갱신한다', () => {
    installCompanion(root, JSON.stringify(READY_CODEX))
    setChecked(root, 'codex', new Date().toISOString())
    run(root, [])
    assert.equal(config(root).codex.version, 'cached')
    run(root, ['--force'])
    assert.equal(config(root).codex.version, 'codex-cli 0.162.0')
  })

  test('dev-context.js가 없으면 아무것도 하지 않고 0으로 끝난다', () => {
    rmSync(join(root, '.harness'), { recursive: true })
    const r = run(root, [])
    assert.equal(r.status, 0)
  })
})
