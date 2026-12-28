// spec-anchor-check.js — 결정 기록의 앵커 검사 시험
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkAnchors } from './spec-anchor-check.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'spec-anchor-check.js')
const dir = mkdtempSync(join(tmpdir(), 'spec-anchor-check-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
const write = (name, text) => {
  const path = join(dir, name)
  writeFileSync(path, text)
  return path
}
const ROUND = '## Round 1 — a.md'
const block = (id, ...lines) => [`### Anchor ${id}`, '', '~~~~text', ...lines, '~~~~', '']

describe('checkAnchors', () => {
  test('있는 줄은 present, 없는 줄은 absent이고 줄 끝 공백은 양쪽 모두 무시한다', () => {
    const lines = [ROUND, ...block('R1-1', 'kept  '), ...block('R1-2', 'gone'), ...block('R1-3', 'other')]
    assert.deepEqual(checkAnchors(lines, ['kept', 'other \t']), ['R1-1 present', 'R1-2 absent', 'R1-3 present'])
  })
  test('Round 밖의 앵커는 내지 않는다', () => {
    const lines = [...block('R0-1', 'x'), ROUND, '## Reset — after a.md', ...block('R1-3', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), [])
  })
  test('한 줄이 아닌 앵커는 내지 않고 다음 앵커를 읽는다', () => {
    const lines = [ROUND, ...block('R1-1', 'x', 'y'), ...block('R1-2'), ...block('R1-3', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-3 present'])
  })
  test('울타리 안의 Reset 제목은 읽지 않는다', () => {
    const lines = [ROUND, ...block('R1-1', '## Reset — after a.md'), ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-1 absent', 'R1-2 present'])
  })
  test('울타리 안의 앵커 제목은 새 앵커로 읽지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', '', '~~~~~text', ...block('R9-9', 'x'), '~~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-2 present'])
  })
  test('닫히지 않은 울타리 뒤는 읽지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', '~~~~~text', 'x', '~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), [])
  })
  test('앵커 제목과 울타리 사이의 공백만 있는 줄은 건너뛴다', () => {
    const lines = [ROUND, '### Anchor R1-1', '', '  ', '\t', '~~~~text', 'x', '~~~~']
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-1 present'])
  })
  test('빈 줄 다음이 울타리가 아니면 완전한 앵커로 보지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', ' ', 'note', '~~~~text', 'x', '~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-2 present'])
  })
  test('앵커 제목으로 파일이 끝나면 완전한 앵커로 보지 않는다', () => {
    assert.deepEqual(checkAnchors([ROUND, '### Anchor R1-1', ''], ['x']), [])
  })
  test('여러 Round의 앵커를 파일 순서대로 낸다', () => {
    const lines = [
      '## Round 2 — b.md',
      ...block('R2-1', 'x'),
      ROUND,
      ...block('R1-2', 'gone'),
      ...block('R1-1', 'x'),
    ]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R2-1 present', 'R1-2 absent', 'R1-1 present'])
  })
})

describe('명령', () => {
  test('결정 기록이 없으면 아무것도 내지 않고 0으로 끝난다', () => {
    const { status, stdout, stderr } = run(join(dir, 'none.md'), write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  test('CRLF 파일을 읽고 앵커마다 한 줄씩 낸다', () => {
    const decisions = write('d.md', [ROUND, ...block('R1-1', 'x'), ...block('R1-2', 'gone')].join('\r\n'))
    const { status, stdout } = run(decisions, write('s.md', 'x\r\n'))
    assert.deepEqual([status, stdout], [0, 'R1-1 present\nR1-2 absent\n'])
  })
  test('완전한 앵커가 없으면 아무것도 내지 않고 0으로 끝난다', () => {
    const decisions = write('d.md', '# Spec Decisions\n\n- Spec: s.md\n- Initial spec lines: 1\n')
    const { status, stdout, stderr } = run(decisions, write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  test('결정 기록은 있으나 스펙을 읽지 못하면 표준 오류를 내고 1로 끝난다', () => {
    const decisions = write('d.md', [ROUND, ...block('R1-1', 'x')].join('\n'))
    const { status, stdout, stderr } = run(decisions, join(dir, 'none.md'))
    assert.deepEqual([status, stdout], [1, ''])
    assert.notEqual(stderr, '')
  })
  test('결정 기록 경로가 빈 문자열이어도 개수 오류가 아니며 0으로 끝난다', () => {
    const { status, stdout, stderr } = run('', write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  for (const args of [[], ['one'], ['a', 'b', 'c']]) {
    test(`인자가 ${args.length}개이면 표준 오류에 사용법을 내고 2로 끝난다`, () => {
      const { status, stdout, stderr } = run(...args)
      assert.deepEqual([status, stdout], [2, ''])
      assert.match(stderr, /^Usage: .*spec-anchor-check\.js/)
    })
  }
})
