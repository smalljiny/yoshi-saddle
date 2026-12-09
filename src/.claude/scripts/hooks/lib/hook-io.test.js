// hook-io.test.js — 훅 공통 입력·출력 모듈 단위 테스트
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { mkdirSync, writeFileSync, rmSync, realpathSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import {
  readHookInput,
  resolveProjectRoot,
  findUp,
  contextOutput,
  systemMessageOutput,
  MAX_OUTPUT_CHARS,
  TRUNCATION_MARK,
} from './hook-io.js'

function streamOf(chunks) {
  return Readable.from(chunks.map(c => Buffer.from(c)))
}

describe('readHookInput', () => {
  test('정상 객체를 돌려준다', async () => {
    const input = { session_id: 's1', hook_event_name: 'PostToolUse', tool_name: 'Write' }
    const result = await readHookInput({ stdin: streamOf([JSON.stringify(input)]) })
    assert.deepEqual(result, input)
  })

  test('여러 조각으로 나뉜 입력을 합쳐 읽는다', async () => {
    const result = await readHookInput({ stdin: streamOf(['{"cwd":', '"/tmp/x"}']) })
    assert.deepEqual(result, { cwd: '/tmp/x' })
  })

  test('빈 입력이면 null', async () => {
    assert.equal(await readHookInput({ stdin: streamOf([]) }), null)
    assert.equal(await readHookInput({ stdin: streamOf(['   \n']) }), null)
  })

  test('객체가 아니면(배열·숫자·null 리터럴) null', async () => {
    assert.equal(await readHookInput({ stdin: streamOf(['[1,2]']) }), null)
    assert.equal(await readHookInput({ stdin: streamOf(['42']) }), null)
    assert.equal(await readHookInput({ stdin: streamOf(['null']) }), null)
  })

  test('파싱 실패면 null', async () => {
    assert.equal(await readHookInput({ stdin: streamOf(['{"a":']) }), null)
  })

  test('timeoutMs 안에 끝나지 않는 스트림이면 null', async () => {
    const stdin = new Readable({ read() {} })
    stdin.push('{"a":1}')
    const started = Date.now()
    const result = await readHookInput({ stdin, timeoutMs: 50 })
    assert.equal(result, null)
    assert.ok(Date.now() - started < 1000)
    stdin.destroy()
  })

  test('스트림 error 이벤트면 예외 없이 null', async () => {
    const stdin = new Readable({
      read() {
        this.destroy(new Error('boom'))
      },
    })
    assert.equal(await readHookInput({ stdin, timeoutMs: 1000 }), null)
  })

  test('판독이 끝난 뒤의 스트림 오류는 예외를 내지 않는다', async () => {
    const stdin = new Readable({ read() {} })
    assert.equal(await readHookInput({ stdin, timeoutMs: 20 }), null)
    assert.doesNotThrow(() => stdin.destroy(new Error('late')))
    await new Promise(r => setImmediate(r))
  })
})

describe('resolveProjectRoot', () => {
  test('CLAUDE_PROJECT_DIR가 최우선', () => {
    assert.equal(
      resolveProjectRoot({ cwd: '/b' }, { CLAUDE_PROJECT_DIR: '/a' }, '/c'),
      '/a',
    )
  })

  test('CLAUDE_PROJECT_DIR가 빈 문자열이면 input.cwd', () => {
    assert.equal(resolveProjectRoot({ cwd: '/b' }, { CLAUDE_PROJECT_DIR: '' }, '/c'), '/b')
    assert.equal(resolveProjectRoot({ cwd: '/b' }, {}, '/c'), '/b')
  })

  test('input이 null이거나 cwd가 빈 값이면 processCwd', () => {
    assert.equal(resolveProjectRoot(null, {}, '/c'), '/c')
    assert.equal(resolveProjectRoot({ cwd: '' }, {}, '/c'), '/c')
    assert.equal(resolveProjectRoot({}, { CLAUDE_PROJECT_DIR: '' }, '/c'), '/c')
  })
})

describe('findUp', () => {
  let root

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = undefined
  })

  function makeTree() {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-findup-')))
    mkdirSync(join(root, 'a/b/c'), { recursive: true })
    return root
  }

  test('가장 가까운 상위 디렉토리를 돌려준다', () => {
    makeTree()
    writeFileSync(join(root, 'tsconfig.json'), '{}')
    writeFileSync(join(root, 'a/b/tsconfig.json'), '{}')
    assert.equal(findUp(join(root, 'a/b/c'), ['tsconfig.json'], root), join(root, 'a/b'))
  })

  test('names 중 하나라도 있으면 그 디렉토리', () => {
    makeTree()
    writeFileSync(join(root, 'a/.prettierrc'), '{}')
    assert.equal(
      findUp(join(root, 'a/b/c'), ['prettier.config.js', '.prettierrc'], root),
      join(root, 'a'),
    )
  })

  test('stopDir 자신은 검사하고 그 위로는 올라가지 않는다', () => {
    makeTree()
    writeFileSync(join(root, 'marker'), '')
    assert.equal(findUp(join(root, 'a/b/c'), ['marker'], root), root)
    assert.equal(findUp(join(root, 'a/b/c'), ['marker'], join(root, 'a')), null)
  })

  test('stopDir이 null이면 파일 시스템 루트까지 올라간다', () => {
    makeTree()
    writeFileSync(join(root, 'only-here.marker'), '')
    assert.equal(findUp(join(root, 'a/b/c'), ['only-here.marker'], null), root)
    assert.equal(findUp(join(root, 'a/b/c'), ['no-such-file-xyz-123'], null), null)
  })

  test('없으면 null', () => {
    makeTree()
    assert.equal(findUp(join(root, 'a/b/c'), ['nothing.json'], root), null)
  })
})

describe('contextOutput / systemMessageOutput', () => {
  test('contextOutput의 키 구조', () => {
    const parsed = JSON.parse(contextOutput('Stop', 'hello'))
    assert.deepEqual(parsed, {
      hookSpecificOutput: { hookEventName: 'Stop', additionalContext: 'hello' },
    })
  })

  test('systemMessageOutput의 키 구조', () => {
    const parsed = JSON.parse(systemMessageOutput('checklist'))
    assert.deepEqual(parsed, { systemMessage: 'checklist' })
  })

  test('2,000자 이하는 그대로 둔다', () => {
    const text = 'x'.repeat(MAX_OUTPUT_CHARS)
    assert.equal(JSON.parse(systemMessageOutput(text)).systemMessage, text)
  })

  test('2,000자를 넘는 text는 2,000자로 자르고 잘림 표시를 붙인다', () => {
    assert.equal(MAX_OUTPUT_CHARS, 2000)
    const text = 'y'.repeat(2500)
    const expected = 'y'.repeat(2000) + TRUNCATION_MARK
    assert.equal(JSON.parse(contextOutput('PostToolUse', text)).hookSpecificOutput.additionalContext, expected)
    assert.equal(JSON.parse(systemMessageOutput(text)).systemMessage, expected)
  })

  test('자를 때 서로게이트 쌍을 반쪽으로 남기지 않는다', () => {
    const text = 'a'.repeat(1999) + '😀' + 'b'.repeat(10)
    const out = JSON.parse(systemMessageOutput(text)).systemMessage
    assert.equal(out, 'a'.repeat(1999) + TRUNCATION_MARK)
  })
})
