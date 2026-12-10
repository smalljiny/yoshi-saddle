// harness-audit.test.js — settings.json 기준 훅 검사와 파싱 실패 처리 검증
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { getChecks, score } from './harness-audit.js'

const HOOK_SCRIPTS = [
  'session-start.js',
  'session-logger.js',
  'console-log-audit.js',
  'type-check.js',
  'prettier-format.js',
  'git-push-review.js',
]

const cmd = name => `node "\${CLAUDE_PROJECT_DIR}/.claude/scripts/hooks/${name}"`

function validHooks() {
  return {
    SessionStart: [{ hooks: [{ type: 'command', command: cmd('session-start.js') }] }],
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: cmd('git-push-review.js') }] }],
    PostToolUse: [
      { matcher: 'Edit|Write', hooks: [{ type: 'command', command: cmd('type-check.js'), async: true }] },
      { hooks: [{ type: 'command', command: cmd('session-logger.js'), async: true }] },
    ],
    Stop: [{ hooks: [{ type: 'command', command: cmd('console-log-audit.js'), timeout: 30 }] }],
  }
}

describe('harness-audit 훅 검사 (settings.json 기준)', () => {
  let root

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'harness-audit-'))
    mkdirSync(join(root, '.claude/scripts/hooks'), { recursive: true })
    for (const name of HOOK_SCRIPTS) {
      writeFileSync(join(root, '.claude/scripts/hooks', name), '// stub\n')
    }
  })

  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  function writeSettings(value) {
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    writeFileSync(join(root, '.claude/settings.json'), text)
  }

  const check = id => {
    const found = getChecks(root).find(c => c.id === id)
    assert.ok(found, `check ${id} not found`)
    return found
  }

  test('정상 설정이면 hooks 범위 검사가 모두 통과한다', () => {
    writeSettings({ hooks: validHooks() })
    const hooksChecks = getChecks(root).filter(c => c.scopes.includes('hooks'))
    assert.ok(hooksChecks.length >= 10, String(hooksChecks.length))
    for (const c of hooksChecks) assert.equal(c.pass, true, c.id)
  })

  test('tool-hooks-config: settings에 hooks가 없고 hooks.json만 있으면 실패', () => {
    mkdirSync(join(root, '.claude/hooks'), { recursive: true })
    writeFileSync(join(root, '.claude/hooks/hooks.json'), JSON.stringify({ hooks: validHooks() }))
    writeSettings({ permissions: {} })
    assert.equal(check('tool-hooks-config').pass, false)
    writeSettings({ hooks: {} })
    assert.equal(check('tool-hooks-config').pass, false)
  })

  test('security-hook-guard: PreToolUse 또는 SessionStart가 있어야 통과', () => {
    const { SessionStart, PreToolUse, ...rest } = validHooks()
    writeSettings({ hooks: rest })
    assert.equal(check('security-hook-guard').pass, false)
    writeSettings({ hooks: { ...rest, SessionStart } })
    assert.equal(check('security-hook-guard').pass, true)
    writeSettings({ hooks: { ...rest, PreToolUse } })
    assert.equal(check('security-hook-guard').pass, true)
  })

  test('security-hook-guard: 이벤트 키만 있고 훅 항목이 없으면 실패', () => {
    const { SessionStart, PreToolUse, ...rest } = validHooks()
    writeSettings({ hooks: { ...rest, PreToolUse: [] } })
    assert.equal(check('security-hook-guard').pass, false)
    writeSettings({ hooks: { ...rest, SessionStart: [{ hooks: [] }] } })
    assert.equal(check('security-hook-guard').pass, false)
  })

  test('cost-async-hooks: session-logger 훅이 async일 때만 통과', () => {
    const hooks = validHooks()
    const syncLogger = {
      ...hooks,
      PostToolUse: [
        hooks.PostToolUse[0],
        { hooks: [{ type: 'command', command: cmd('session-logger.js') }] },
      ],
    }
    writeSettings({ hooks: syncLogger })
    assert.equal(check('cost-async-hooks').pass, false)
    writeSettings({ hooks })
    assert.equal(check('cost-async-hooks').pass, true)
  })

  test('hooks-no-tool-env: CLAUDE_TOOL_ 변수를 쓰는 command가 있으면 실패', () => {
    const hooks = validHooks()
    hooks.PreToolUse = [{
      matcher: 'Bash',
      hooks: [{ type: 'command', command: `${cmd('git-push-review.js')} "\${CLAUDE_TOOL_INPUT_COMMAND}"` }],
    }]
    writeSettings({ hooks })
    assert.equal(check('hooks-no-tool-env').pass, false)
  })

  for (const bad of [0, 601, 10000, 1.5, '10']) {
    test(`hooks-timeout-range: timeout ${JSON.stringify(bad)}이면 실패`, () => {
      const hooks = validHooks()
      hooks.Stop = [{ hooks: [{ type: 'command', command: cmd('console-log-audit.js'), timeout: bad }] }]
      writeSettings({ hooks })
      assert.equal(check('hooks-timeout-range').pass, false)
    })
  }

  test('hooks-timeout-range: 생략이거나 1~600 정수면 통과', () => {
    for (const ok of [1, 600]) {
      const hooks = validHooks()
      hooks.Stop = [{ hooks: [{ type: 'command', command: cmd('console-log-audit.js'), timeout: ok }] }]
      writeSettings({ hooks })
      assert.equal(check('hooks-timeout-range').pass, true, String(ok))
    }
  })

  test('hooks-scripts-exist: 가리키는 스크립트가 하나라도 없으면 실패', () => {
    const hooks = validHooks()
    hooks.PreToolUse = [
      ...hooks.PreToolUse,
      { matcher: 'Edit', hooks: [{ type: 'command', command: cmd('missing-hook.js') }] },
    ]
    writeSettings({ hooks })
    assert.equal(check('hooks-scripts-exist').pass, false)
  })

  test('hooks-no-tool-env: 중괄호 없는 $CLAUDE_TOOL_ 변수도 실패', () => {
    const hooks = validHooks()
    hooks.PreToolUse = [{
      matcher: 'Bash',
      hooks: [{ type: 'command', command: `${cmd('git-push-review.js')} "$CLAUDE_TOOL_INPUT_COMMAND"` }],
    }]
    writeSettings({ hooks })
    assert.equal(check('hooks-no-tool-env').pass, false)
  })

  test('hooks-scripts-exist: .json·.jsx 경로를 .js 스크립트로 오인하지 않는다', () => {
    const hooks = validHooks()
    hooks.Stop = [{ hooks: [{ type: 'command', command: 'cat "${CLAUDE_PROJECT_DIR}/.claude/scripts/hooks/session-start.json" .claude/scripts/hooks/session-start.jsx' }] }]
    writeSettings({ hooks })
    assert.equal(check('hooks-scripts-exist').pass, true)
  })

  test('cost-async-hooks: session-logger 훅이 하나도 없으면 실패', () => {
    const { PostToolUse, ...rest } = validHooks()
    writeSettings({ hooks: { ...rest, PostToolUse: [PostToolUse[0]] } })
    assert.equal(check('cost-async-hooks').pass, false)
  })

  test('settings.json이 없으면 파싱 실패가 아니라 일반 판정을 받는다', () => {
    const checks = getChecks(root)
    assert.equal(checks.find(c => c.id === 'tool-hooks-config').pass, false)
    assert.equal(checks.find(c => c.id === 'tool-hooks-scripts').pass, true)
    assert.ok(checks.every(c => !/could not be parsed/.test(c.fix)))
  })

  test('hooks 구조가 비정상이어도 예외 없이 판정한다', () => {
    for (const hooks of [[], 'x', { Stop: 'x' }, { Stop: [null, { matcher: 'x' }, { hooks: [null, 1] }] }]) {
      writeSettings({ hooks })
      assert.doesNotThrow(() => getChecks(root), JSON.stringify(hooks))
    }
  })

  test('깨진 settings.json이면 repo 범위 점수에서도 훅 검사가 실패로 집계된다', () => {
    writeSettings('{ "hooks": ')
    const repo = score(getChecks(root), 'repo')
    for (const c of repo.checks.filter(c => getChecks(root).find(x => x.id === c.id).scopes.includes('hooks'))) {
      assert.equal(c.pass, false, c.id)
    }
  })

  test('깨진 settings.json이면 hooks 범위 검사가 모두 실패하고 점수는 0', () => {
    writeSettings('{ "hooks": ')
    const hooksChecks = getChecks(root).filter(c => c.scopes.includes('hooks'))
    assert.ok(hooksChecks.length >= 10, String(hooksChecks.length))
    for (const c of hooksChecks) {
      assert.equal(c.pass, false, c.id)
      assert.match(c.fix, /settings\.json.*(parse|파싱)/i, c.id)
    }
    assert.equal(score(getChecks(root), 'hooks').overall_score, 0)
  })
})

// 픽스처가 아니라 저장소에 커밋된 설정(src/.claude/settings.json)과 훅 스크립트를 그대로 검사한다.
describe('커밋된 src/.claude/settings.json', () => {
  const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const settings = JSON.parse(readFileSync(join(srcRoot, '.claude/settings.json'), 'utf-8'))

  test('hooks 범위 검사가 모두 통과한다', () => {
    const failing = getChecks(srcRoot).filter(c => c.scopes.includes('hooks') && !c.pass).map(c => c.id)
    assert.deepEqual(failing, [])
  })

  test('등록된 훅 스크립트 집합이 scripts/hooks/*.js(테스트 제외)와 같다', () => {
    const registered = new Set()
    for (const groups of Object.values(settings.hooks)) {
      for (const group of groups) {
        for (const hook of group.hooks) {
          const m = /\.claude\/scripts\/hooks\/([\w.-]+\.js)/.exec(hook.command)
          if (m) registered.add(m[1])
        }
      }
    }
    const onDisk = readdirSync(join(srcRoot, '.claude/scripts/hooks'))
      .filter(name => name.endsWith('.js') && !name.endsWith('.test.js'))
    assert.deepEqual([...registered].sort(), onDisk.sort())
  })

  test('훅 command에 인자가 없고 session-logger·type-check는 async다', () => {
    for (const groups of Object.values(settings.hooks)) {
      for (const group of groups) {
        for (const hook of group.hooks) {
          assert.match(hook.command, /^node "\$\{CLAUDE_PROJECT_DIR\}\/\.claude\/scripts\/hooks\/[\w.-]+\.js"$/, hook.command)
          if (/session-logger|type-check/.test(hook.command)) assert.equal(hook.async, true, hook.command)
        }
      }
    }
  })
})
