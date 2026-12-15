// git-push-review.test.js — push 판정(isGitPush)과 stdin 입력·systemMessage 출력 검증
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { isGitPush } from './git-push-review.js'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'git-push-review.js')

const CHECKLIST_LINES = [
  '[Pre-push checklist]',
  '  □ Have you completed /flow-review?',
  '  □ Have all /flow-verify gates passed?',
  '  □ No console.log left behind?',
  '  □ No secrets included in the commit?',
]

function baseEnv() {
  const { CLAUDE_PROJECT_DIR: _omit, ...rest } = process.env
  return rest
}

function preToolUse(command) {
  return JSON.stringify({
    session_id: 'sess-1',
    transcript_path: '/tmp/transcript.jsonl',
    cwd: tmpdir(),
    permission_mode: 'default',
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command, description: 'run' },
    tool_use_id: 'toolu_01',
  })
}

function runHook(input) {
  const result = spawnSync(process.execPath, [HOOK], {
    cwd: tmpdir(), input, env: baseEnv(), encoding: 'utf8', timeout: 10000,
  })
  if (result.error) throw result.error
  return result
}

describe('isGitPush', () => {
  const truthy = [
    'git push',
    'cd x && git push origin main',
    'a || git push',
    'a; git push',
    'echo | git push',
    'git status\ngit push',
    'FOO=1 BAR=2 git push',
    'git -C ../repo push',
    'git -c core.x=y push',
    'git --git-dir=.git push',
  ]
  for (const cmd of truthy) {
    test(`참: ${JSON.stringify(cmd)}`, () => {
      assert.equal(isGitPush(cmd), true)
    })
  }

  const falsy = ['git status', 'git pushx', 'git log --grep push', 'echo git push', '']
  for (const cmd of falsy) {
    test(`거짓: ${JSON.stringify(cmd)}`, () => {
      assert.equal(isGitPush(cmd), false)
    })
  }

  test('따옴표 안 구분자는 참으로 판정한다(허용 오탐)', () => {
    assert.equal(isGitPush('echo "a; git push"'), true)
  })

  test('문자열이 아니면 거짓', () => {
    assert.equal(isGitPush(undefined), false)
    assert.equal(isGitPush(42), false)
  })
})

describe('git-push-review 출력 채널', () => {
  test('push 명령이면 systemMessage 하나만 있는 JSON 객체를 낸다', () => {
    const r = runHook(preToolUse('cd repo && git push origin main'))
    assert.equal(r.status, 0)
    const parsed = JSON.parse(r.stdout)
    assert.deepEqual(Object.keys(parsed), ['systemMessage'])
    for (const line of CHECKLIST_LINES) {
      assert.ok(parsed.systemMessage.includes(line), `체크리스트 줄 누락: ${line}`)
    }
  })

  for (const [label, input] of [
    ['push가 아닌 명령', preToolUse('git status')],
    ['빈 stdin', ''],
    ['깨진 JSON', '{"tool_input":'],
  ]) {
    test(`${label}이면 출력 없이 exit 0`, () => {
      const r = runHook(input)
      assert.equal(r.status, 0)
      assert.equal(r.stdout, '')
    })
  }
})
