// hook-io.test.js — 훅 공통 입력·출력 모듈 단위 테스트
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  realpathSync,
  mkdtempSync,
  statSync,
  symlinkSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

import {
  readHookInput,
  resolveProjectRoot,
  resolveSearchScope,
  findUp,
  isInside,
  isEntryPoint,
  ensureStateDir,
  writeFileAtomic,
  readRegularFile,
  contextOutput,
  systemMessageOutput,
  contextWithMessageOutput,
  MAX_OUTPUT_CHARS,
  TRUNCATION_MARK,
} from './hook-io.js'

const IS_WIN = process.platform === 'win32'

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

  test('startDir이 stopDir 밖이면 탐색하지 않고 null', () => {
    makeTree()
    // root 자체에 marker가 있어도 stopDir(a/b) 밖에서 시작했으므로 찾지 않는다
    writeFileSync(join(root, 'outside.marker'), '')
    assert.equal(findUp(root, ['outside.marker'], join(root, 'a/b')), null)
  })

  test('win32: 드라이브 문자 대소문자가 달라도 stopDir에서 멈춘다', { skip: !IS_WIN && 'win32 전용' }, () => {
    makeTree()
    writeFileSync(join(root, 'marker'), '')
    const stop = join(root, 'a')
    const flipped = stop[0] === stop[0].toUpperCase() ? stop[0].toLowerCase() + stop.slice(1) : stop[0].toUpperCase() + stop.slice(1)
    assert.equal(findUp(join(root, 'a/b/c'), ['marker'], flipped), null)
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

  test('contextWithMessageOutput의 키 구조와 길이 제한', () => {
    assert.deepEqual(JSON.parse(contextWithMessageOutput('SessionStart', 'notice', 'context')), {
      systemMessage: 'notice',
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'context' },
    })
    const long = JSON.parse(contextWithMessageOutput('SessionStart', 'm'.repeat(2500), 'c'.repeat(2500)))
    assert.equal(long.systemMessage, 'm'.repeat(2000) + TRUNCATION_MARK)
    assert.equal(long.hookSpecificOutput.additionalContext, 'c'.repeat(2000) + TRUNCATION_MARK)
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

describe('isInside', { skip: IS_WIN && 'POSIX 경로 리터럴' }, () => {
  test('자기 자신과 하위는 true, 형제·상위·이름이 겹치는 형제는 false', () => {
    assert.equal(isInside('/a/b', '/a/b'), true)
    assert.equal(isInside('/a/b/c', '/a/b'), true)
    assert.equal(isInside('/a', '/a/b'), false)
    assert.equal(isInside('/a/bc', '/a/b'), false)
    assert.equal(isInside('/a/..b', '/a'), true)
  })
})

describe('resolveSearchScope', () => {
  // 기대값은 플랫폼 경로로 만든다(win32의 path.resolve는 드라이브 문자와 \\를 쓴다)
  const p = posixPath => resolve(posixPath)
  const edit = (filePath, extra = {}) => ({ cwd: p('/work/root'), tool_input: { file_path: filePath }, ...extra })
  const env = { CLAUDE_PROJECT_DIR: p('/work/root') }
  const noGit = { gitToplevel: () => null }

  test('루트 아래 파일은 파일 디렉토리부터 루트까지', () => {
    const scope = resolveSearchScope(edit(p('/work/root/src/a.ts')), env, p('/'), noGit)
    assert.deepEqual(scope, { filePath: p('/work/root/src/a.ts'), startDir: p('/work/root/src'), stopDir: p('/work/root') })
  })

  test('상대 file_path는 stdin cwd 기준으로 절대화한다', () => {
    const scope = resolveSearchScope(edit('src/a.ts'), env, p('/'), noGit)
    assert.equal(scope.filePath, p('/work/root/src/a.ts'))
  })

  test('루트 밖 파일은 그 파일의 git 저장소 최상위까지', () => {
    const gitToplevel = dir => (isInside(dir, p('/work/wt')) ? p('/work/wt') : null)
    const scope = resolveSearchScope(edit(p('/work/wt/src/a.ts')), env, p('/'), { gitToplevel })
    assert.deepEqual(scope, { filePath: p('/work/wt/src/a.ts'), startDir: p('/work/wt/src'), stopDir: p('/work/wt') })
  })

  test('루트 밖 파일이 git 저장소에 없으면 null(공유 디렉토리 상위로 올라가지 않음)', () => {
    assert.equal(resolveSearchScope(edit(p('/tmp/x/a.ts')), env, p('/'), noGit), null)
  })

  test('file_path가 없으면 null', () => {
    assert.equal(resolveSearchScope({ cwd: p('/work/root') }, {}, p('/'), noGit), null)
    assert.equal(resolveSearchScope(null, {}, p('/'), noGit), null)
  })

  test('실제 git 저장소: 루트 밖 파일의 최상위를 git으로 정한다', () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-scope-')))
    try {
      const wt = join(base, 'wt')
      mkdirSync(join(wt, 'src'), { recursive: true })
      const git = spawnSyncGit(wt)
      if (!git) return
      const scope = resolveSearchScope(edit(join(wt, 'src/a.ts')), { CLAUDE_PROJECT_DIR: join(base, 'main') }, '/')
      assert.equal(scope.stopDir, wt)
      const outside = join(base, 'plain')
      mkdirSync(outside)
      assert.equal(resolveSearchScope(edit(join(outside, 'a.ts')), { CLAUDE_PROJECT_DIR: join(base, 'main') }, '/'), null)
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})

function spawnSyncGit(dir) {
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

describe('ensureStateDir · writeFileAtomic · readRegularFile', { skip: IS_WIN && 'POSIX 권한·symlink 전제' }, () => {
  let base
  afterEach(() => { if (base) rmSync(base, { recursive: true, force: true }) })

  test('사용자 전용(0700) 디렉토리를 만들고 다시 부르면 같은 경로', () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-state-')))
    const dir = ensureStateDir(base)
    assert.equal(dir, join(base, `harness-hooks-${process.getuid()}`))
    assert.equal(statSync(dir).mode & 0o777, 0o700)
    assert.equal(ensureStateDir(base), dir)
  })

  test('권한이 넓은 기존 디렉토리는 0700으로 좁힌다', () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-state-')))
    const dir = join(base, `harness-hooks-${process.getuid()}`)
    mkdirSync(dir)
    chmodSync(dir, 0o777)
    assert.equal(ensureStateDir(base), dir)
    assert.equal(statSync(dir).mode & 0o777, 0o700)
  })

  test('상태 디렉토리 자리에 symlink가 있으면 null', () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-state-')))
    mkdirSync(join(base, 'elsewhere'))
    symlinkSync(join(base, 'elsewhere'), join(base, `harness-hooks-${process.getuid()}`))
    assert.equal(ensureStateDir(base), null)
  })

  test('writeFileAtomic은 0600으로 쓰고, 대상 자리의 symlink를 따라가지 않고 교체한다', () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-state-')))
    const victim = join(base, 'victim')
    writeFileSync(victim, 'keep')
    const target = join(base, 'state')
    symlinkSync(victim, target)
    writeFileAtomic(target, 'hash')
    assert.equal(readFileSync(victim, 'utf-8'), 'keep')
    assert.equal(lstatSync(target).isFile(), true)
    assert.equal(statSync(target).mode & 0o777, 0o600)
    assert.equal(readRegularFile(target), 'hash')
  })

  test('readRegularFile은 symlink·없는 파일이면 null', () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'hook-io-state-')))
    writeFileSync(join(base, 'real'), 'x')
    symlinkSync(join(base, 'real'), join(base, 'link'))
    assert.equal(readRegularFile(join(base, 'link')), null)
    assert.equal(readRegularFile(join(base, 'missing')), null)
    assert.equal(readRegularFile(join(base, 'real')), 'x')
  })
})

describe('isEntryPoint', () => {
  test('argv[1]이 이 모듈이면 true, 다른 파일이거나 없으면 false', () => {
    const self = new URL('./hook-io.js', import.meta.url)
    assert.equal(isEntryPoint(self.href, realpathSync(new URL(self))), true)
    assert.equal(isEntryPoint(self.href, realpathSync(new URL(import.meta.url))), false)
    assert.equal(isEntryPoint(self.href, undefined), false)
    assert.equal(isEntryPoint(pathToFileURL('/nonexistent/x.js').href, '/nonexistent/x.js'), true)
  })
})
