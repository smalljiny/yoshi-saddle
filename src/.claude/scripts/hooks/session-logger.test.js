// session-logger.test.js — PostToolUse stdin fixture로 세션 로그 기록을 검사한다
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, realpathSync, mkdtempSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'session-logger.js')

function baseEnv() {
  const { CLAUDE_PROJECT_DIR: _omit, ...rest } = process.env
  return rest
}

function makeRoot() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'session-logger-test-')))
}

function fixture(cwd, overrides = {}) {
  return {
    session_id: 'sess-123',
    transcript_path: '/tmp/transcript.jsonl',
    cwd,
    permission_mode: 'default',
    hook_event_name: 'PostToolUse',
    tool_name: 'Write',
    tool_input: { file_path: join(cwd, 'a.ts'), content: 'x' },
    tool_response: { filePath: join(cwd, 'a.ts'), success: true },
    tool_use_id: 'toolu_01',
    ...overrides,
  }
}

function runHook({ cwd, input, env = {} }) {
  const result = spawnSync(process.execPath, [HOOK], {
    cwd,
    input,
    env: { ...baseEnv(), ...env },
    encoding: 'utf8',
    timeout: 10000,
  })
  if (result.error) throw result.error
  return result
}

function readLog(root) {
  const dir = join(root, '.claude/sessions')
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(f =>
    readFileSync(join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)),
  )
}

describe('session-logger stdin 입력', () => {
  let root
  afterEach(() => { if (root) rmSync(root, { recursive: true, force: true }) })

  test('Write fixture의 tool·file·session을 기록하고 stdout은 비어 있다', () => {
    root = makeRoot()
    const input = fixture(root)
    const r = runHook({ cwd: root, input: JSON.stringify(input) })
    assert.equal(r.status, 0)
    assert.equal(r.stdout, '')
    const entries = readLog(root)
    assert.equal(entries.length, 1)
    assert.equal(entries[0].tool, 'Write')
    assert.equal(entries[0].file, input.tool_input.file_path)
    assert.equal(entries[0].session, 'sess-123')
    assert.equal(typeof entries[0].ts, 'string')
  })

  test('CLAUDE_PROJECT_DIR 루트에 기록하고 하위 디렉토리에는 .claude/를 만들지 않는다', () => {
    root = makeRoot()
    const sub = join(root, 'pkg/sub')
    mkdirSync(sub, { recursive: true })
    const r = runHook({
      cwd: sub,
      input: JSON.stringify(fixture(sub)),
      env: { CLAUDE_PROJECT_DIR: root, PWD: sub },
    })
    assert.equal(r.status, 0)
    assert.equal(readLog(root).length, 1)
    assert.equal(existsSync(join(sub, '.claude')), false)
  })

  test('dev-context.json의 current_topic을 topic으로 기록한다', () => {
    root = makeRoot()
    mkdirSync(join(root, 'docs/_local'), { recursive: true })
    writeFileSync(join(root, 'docs/_local/dev-context.json'), JSON.stringify({ current_topic: 'tp' }))
    runHook({ cwd: root, input: JSON.stringify(fixture(root)) })
    assert.equal(readLog(root)[0].topic, 'tp')
  })

  test('file_path가 없는 도구는 file 없이 기록한다', () => {
    root = makeRoot()
    runHook({ cwd: root, input: JSON.stringify(fixture(root, { tool_name: 'Bash', tool_input: { command: 'ls' } })) })
    const [entry] = readLog(root)
    assert.equal(entry.tool, 'Bash')
    assert.equal(Object.hasOwn(entry, 'file'), false)
  })

  for (const [label, input] of [['빈 stdin', ''], ['깨진 JSON', '{"tool_name":']]) {
    test(`${label}이면 로그를 만들지 않고 stdout은 비어 있다`, () => {
      root = makeRoot()
      const r = runHook({ cwd: root, input })
      assert.equal(r.status, 0)
      assert.equal(r.stdout, '')
      assert.equal(existsSync(join(root, '.claude')), false)
    })
  }

  for (const [label, toolName] of [['숫자', 7], ['빈 문자열', '']]) {
    test(`tool_name이 ${label}이면 기록하지 않는다(unknown 추측 금지)`, () => {
      root = makeRoot()
      const r = runHook({ cwd: root, input: JSON.stringify(fixture(root, { tool_name: toolName })) })
      assert.equal(r.status, 0)
      assert.equal(existsSync(join(root, '.claude')), false)
    })
  }

  test('session_id가 없으면 session 키 없이 기록한다', () => {
    root = makeRoot()
    const { session_id: _omit, ...input } = fixture(root)
    runHook({ cwd: root, input: JSON.stringify(input) })
    const [entry] = readLog(root)
    assert.equal(entry.tool, 'Write')
    assert.equal(Object.hasOwn(entry, 'session'), false)
  })

  test('CLAUDE_PROJECT_DIR가 없으면 stdin cwd를 루트로 쓴다', () => {
    root = makeRoot()
    const other = join(root, 'proc-cwd')
    mkdirSync(other, { recursive: true })
    runHook({ cwd: other, input: JSON.stringify(fixture(root)) })
    assert.equal(readLog(root).length, 1)
    assert.equal(existsSync(join(other, '.claude')), false)
  })
})
