// pr-merge-guard.test.js — PR 병합 명령 분류(classifyCommand)·base 판정(isAllowedBase)·stdin 거부 출력 검증
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyCommand, isAllowedBase, splitShell } from './pr-merge-guard.js'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'pr-merge-guard.js')

function runHook(command) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  })
  return { status: r.status, stdout: r.stdout }
}

describe('classifyCommand', () => {
  test('병합과 무관한 명령은 none', () => {
    assert.deepEqual(classifyCommand('git status'), { kind: 'none' })
    assert.deepEqual(classifyCommand('gh pr view 12'), { kind: 'none' })
    assert.deepEqual(classifyCommand('git merge --squash feature/x'), { kind: 'none' })
    assert.deepEqual(classifyCommand(''), { kind: 'none' })
  })

  test('단독 gh pr merge는 PR과 repo를 뽑아 check', () => {
    assert.deepEqual(classifyCommand('gh pr merge 17 --squash --subject "feat: x (#17)" --body ""'), {
      kind: 'check',
      selector: '17',
      repo: null,
    })
    assert.deepEqual(classifyCommand('gh pr merge --squash -R o/r 5'), { kind: 'check', selector: '5', repo: 'o/r' })
    assert.deepEqual(classifyCommand('gh pr merge 5 --repo=o/r'), { kind: 'check', selector: '5', repo: 'o/r' })
  })

  test('따옴표 안의 연산자는 허용', () => {
    assert.equal(classifyCommand('gh pr merge 3 --subject "a; b && c"').kind, 'check')
  })

  test('연결·리다이렉션·치환·PR 미지정·복수 PR은 deny', () => {
    for (const cmd of [
      'gh pr merge 3 && echo ok',
      'gh pr merge 3; true',
      'gh pr merge 3 2>/dev/null',
      'gh pr merge $(gh pr list -q .[0].number)',
      'gh pr merge "$(cat n)"',
      'gh pr merge --squash',
      'gh pr merge 3 4',
      'cd x && gh pr merge 3',
      'GH_TOKEN=x gh pr merge 3',
      'gh pr merge 3 --subject "unterminated',
      'bash -c "gh pr merge 3"',
      'echo 3 | xargs gh pr merge',
      'eval gh pr merge 3',
      '(gh pr merge 3)',
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })

  test('실행하지 않고 언급만 하면 none', () => {
    for (const cmd of [
      "echo '- gh pr merge deny 대신 훅' >> MEMORY.md",
      'grep -rn "gh pr merge" scripts',
      'git log --grep "gh pr merge"',
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('gh api 병합 엔드포인트는 항상 deny', () => {
    assert.equal(classifyCommand('gh api -X PUT repos/o/r/pulls/3/merge').kind, 'deny')
  })
})

describe('isAllowedBase', () => {
  test('feature/* 만 허용', () => {
    assert.equal(isAllowedBase('feature/teach-command'), true)
    assert.equal(isAllowedBase('feature/teach-command\n'), true)
    assert.equal(isAllowedBase('develop'), false)
    assert.equal(isAllowedBase('main'), false)
    assert.equal(isAllowedBase('fix/x'), false)
    assert.equal(isAllowedBase(''), false)
  })
})

describe('splitShell', () => {
  test('따옴표를 벗기고 세그먼트·토큰으로 나눈다', () => {
    assert.deepEqual(splitShell(`gh pr merge 1 -t 'a b' --body "" && ls`), {
      segments: [['gh', 'pr', 'merge', '1', '-t', 'a b', '--body', ''], ['ls']],
      hasSubst: false,
      hasRedir: false,
    })
  })
})

describe('hook process', () => {
  test('무관한 명령은 출력 없이 exit 0', () => {
    assert.deepEqual(runHook('ls'), { status: 0, stdout: '' })
  })

  test('금지 형태는 deny JSON', () => {
    const { status, stdout } = runHook('gh pr merge 3 && true')
    assert.equal(status, 0)
    const out = JSON.parse(stdout)
    assert.equal(out.hookSpecificOutput.permissionDecision, 'deny')
    assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse')
  })
})
