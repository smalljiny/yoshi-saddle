// type-check.test.js — 최신 토큰 조정(runTypeCheck)과 stdin·async 훅 실행 검증
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { runTypeCheck, registerTokenFile } from './type-check.js'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'type-check.js')
const IS_WIN = process.platform === 'win32'

function deferred() {
  let resolve
  const promise = new Promise(r => { resolve = r })
  return { promise, resolve }
}

const tick = () => new Promise(r => setImmediate(r))

async function waitFor(predicate) {
  for (let i = 0; i < 200; i += 1) {
    if (predicate()) return
    await tick()
  }
  throw new Error('condition not met')
}

// tsconfig.json과 실행 가능한 node_modules/.bin/tsc를 가진 프로젝트 디렉토리
function makeProject(dir, tscScript = '#!/bin/sh\nexit 0\n') {
  mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true })
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(dir, 'tsconfig.json'), '{}\n')
  writeFileSync(join(dir, 'node_modules/.bin/tsc'), tscScript)
  chmodSync(join(dir, 'node_modules/.bin/tsc'), 0o755)
  writeFileSync(join(dir, 'src/a.ts'), 'export const a = 1\n')
  return dir
}

// 다른 worktree처럼 자기 git 저장소를 가진 프로젝트(루트 밖 파일의 탐색 상한이 저장소 최상위가 된다)
function makeRepoProject(dir, tscScript) {
  makeProject(dir, tscScript)
  execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' })
  return dir
}

function editInput(filePath, overrides = {}) {
  return {
    session_id: 'sess-1',
    transcript_path: '/tmp/transcript.jsonl',
    cwd: dirname(filePath),
    permission_mode: 'default',
    hook_event_name: 'PostToolUse',
    tool_name: 'Edit',
    tool_input: { file_path: filePath, old_string: 'a', new_string: 'b' },
    tool_response: { filePath, success: true },
    tool_use_id: 'toolu_01',
    ...overrides,
  }
}

function contextText(output) {
  const parsed = JSON.parse(output)
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'PostToolUse')
  return parsed.hookSpecificOutput.additionalContext
}

describe('runTypeCheck 최신 토큰 조정', () => {
  let root
  let project
  let tokenDir
  let events
  let tscCalls
  let tokenCount

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'type-check-unit-')))
    project = makeProject(join(root, 'proj'))
    tokenDir = join(root, 'tokens')
    mkdirSync(tokenDir)
    events = []
    tscCalls = []
    tokenCount = 0
  })

  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  // label을 붙인 요청. registerToken·runTsc 호출을 이벤트로 남긴다.
  // platform은 'linux'로 고정한다: makeProject는 node_modules/.bin/tsc만 만들므로, 실행 OS가
  // win32여도 POSIX 탐색 분기를 검증한다(win32 분기는 platform을 덮어쓴 테스트가 검증).
  function makeDeps({ sleep = async () => {}, runTsc, env = { CLAUDE_PROJECT_DIR: project }, platform = 'linux' } = {}) {
    return label => ({
      env,
      platform,
      processCwd: project,
      tokenDir,
      sleep,
      makeToken: () => `token-${label}-${(tokenCount += 1)}`,
      registerToken: (tokenPath, token) => {
        events.push(`reg:${label}`)
        registerTokenFile(tokenPath, token)
      },
      runTsc: async args => {
        events.push(`tsc-start:${label}`)
        tscCalls.push({ label, ...args })
        return runTsc ? runTsc(label, args) : { exitCode: 2, output: `err from ${label}\n`, timedOut: false }
      },
    })
  }

  const fileInput = (overrides = {}) => editInput(join(project, 'src/a.ts'), overrides)

  test('(a) 대기 안에 요청 3개가 오면 마지막 요청만 tsc를 실행하고 출력한다', async () => {
    const gate = deferred()
    const deps = makeDeps({ sleep: () => gate.promise })
    const runs = ['r1', 'r2', 'r3'].map(label => runTypeCheck(fileInput(), deps(label)))
    await waitFor(() => events.length === 3)
    gate.resolve()
    const [o1, o2, o3] = await Promise.all(runs)
    assert.equal(o1, null)
    assert.equal(o2, null)
    assert.match(contextText(o3), /err from r3/)
    assert.deepEqual(tscCalls.map(c => c.label), ['r3'])
  })

  for (const order of ['first', 'last']) {
    test(`(b) 요청 1의 tsc 진행 중 요청 2가 등록되면 요청 1은 출력하지 않는다(요청 1 tsc가 ${order === 'first' ? '먼저' : '나중에'} 끝남)`, async () => {
      const done = { r1: deferred(), r2: deferred() }
      const deps = makeDeps({ runTsc: label => done[label].promise })
      const run1 = runTypeCheck(fileInput(), deps('r1'))
      await waitFor(() => events.includes('tsc-start:r1'))
      const run2 = runTypeCheck(fileInput(), deps('r2'))
      await waitFor(() => events.includes('tsc-start:r2'))
      const result = label => ({ exitCode: 2, output: `err from ${label}\n`, timedOut: false })
      if (order === 'first') {
        done.r1.resolve(result('r1'))
        assert.equal(await run1, null)
        done.r2.resolve(result('r2'))
      } else {
        done.r2.resolve(result('r2'))
        assert.match(contextText(await run2), /err from r2/)
        done.r1.resolve(result('r1'))
        assert.equal(await run1, null)
      }
      assert.equal(await run1, null)
      assert.match(contextText(await run2), /err from r2/)
    })
  }

  test('(c) 마지막 요청 뒤 추가 호출이 없으면 그 요청의 결과를 출력한다', async () => {
    const waits = []
    const out = await runTypeCheck(fileInput(), makeDeps({ sleep: async ms => { waits.push(ms) } })('only'))
    assert.deepEqual(waits, [1500])
    const text = contextText(out)
    assert.match(text, /^\[Type check\] Project type errors \(1 lines\):/)
    assert.match(text, /err from only/)
  })

  test('(d) session_id가 다른 두 요청은 각자 tsc를 실행하고 각자 출력한다', async () => {
    const gate = deferred()
    const deps = makeDeps({ sleep: () => gate.promise })
    const runA = runTypeCheck(fileInput({ session_id: 'sess-A' }), deps('A'))
    const runB = runTypeCheck(fileInput({ session_id: 'sess-B' }), deps('B'))
    await waitFor(() => events.length === 2)
    gate.resolve()
    assert.match(contextText(await runA), /err from A/)
    assert.match(contextText(await runB), /err from B/)
    assert.deepEqual(tscCalls.map(c => c.label).sort(), ['A', 'B'])
  })

  test('(e) 토큰 디렉토리 쓰기 실패면 출력 없음', async () => {
    tokenDir = join(root, 'missing-dir/nested')
    const out = await runTypeCheck(fileInput(), makeDeps()('x'))
    assert.equal(out, null)
    assert.equal(tscCalls.length, 0)
  })

  test('(e) rename 실패면 출력 없음이고 임시 파일을 남기지 않는다', async () => {
    const deps = makeDeps()('x')
    const failing = {
      ...deps,
      registerToken: (tokenPath, token) => {
        mkdirSync(tokenPath) // 토큰 경로를 디렉토리로 만들어 rename만 실패시킨다
        registerTokenFile(tokenPath, token)
      },
    }
    assert.equal(await runTypeCheck(fileInput(), failing), null)
    assert.equal(tscCalls.length, 0)
    assert.deepEqual(readdirSync(tokenDir).filter(name => name.endsWith('.tmp')), [])
  })

  test('(e) 대기 뒤 토큰 파일 읽기 실패면 출력 없음', async () => {
    const sleep = async () => { rmSync(tokenDir, { recursive: true, force: true }) }
    const out = await runTypeCheck(fileInput(), makeDeps({ sleep })('x'))
    assert.equal(out, null)
    assert.equal(tscCalls.length, 0)
  })

  test('(f) 등록 순서가 편집 순서와 반대여도 마지막으로 등록한 요청만 출력한다', async () => {
    const gate = deferred()
    const deps = makeDeps({ sleep: () => gate.promise })
    // 편집 2(B)의 요청이 먼저 등록되고, 지연된 편집 1(A)의 요청이 나중에 등록된다
    const runB = runTypeCheck(fileInput(), deps('B'))
    await waitFor(() => events.includes('reg:B'))
    const runA = runTypeCheck(fileInput(), deps('A'))
    await waitFor(() => events.includes('reg:A'))
    gate.resolve()
    const [outA, outB] = await Promise.all([runA, runB])
    assert.match(contextText(outA), /err from A/)
    assert.equal(outB, null)
    assert.deepEqual(tscCalls.map(c => c.label), ['A'])
    const at = name => events.indexOf(name)
    assert.ok(at('tsc-start:A') > at('reg:A') && at('tsc-start:A') > at('reg:B'), events.join(','))
  })

  test('worktree: CLAUDE_PROJECT_DIR 밖의 파일은 파일 쪽 tsconfig와 로컬 tsc를 쓴다', async () => {
    const main = makeProject(join(root, 'main'))
    const wt = makeRepoProject(join(root, 'wt'))
    const deps = makeDeps({ env: { CLAUDE_PROJECT_DIR: main } })('w')
    await runTypeCheck(editInput(join(wt, 'src/a.ts')), deps)
    assert.equal(tscCalls.length, 1)
    assert.equal(tscCalls[0].tsc, join(wt, 'node_modules/.bin/tsc'))
    assert.equal(tscCalls[0].tsconfig, join(wt, 'tsconfig.json'))
  })

  test('worktree: 상대 file_path는 stdin cwd 기준으로 해석한다', async () => {
    const main = makeProject(join(root, 'main'))
    const wt = makeRepoProject(join(root, 'wt'))
    const deps = makeDeps({ env: { CLAUDE_PROJECT_DIR: main } })('w')
    await runTypeCheck(editInput('src/a.ts', { cwd: wt }), deps)
    assert.equal(tscCalls.length, 1)
    assert.equal(tscCalls[0].tsc, join(wt, 'node_modules/.bin/tsc'))
    assert.equal(tscCalls[0].tsconfig, join(wt, 'tsconfig.json'))
  })

  test('루트 밖 파일이 git 저장소에 없으면 상위 디렉토리의 tsconfig·tsc를 쓰지 않는다', async () => {
    const main = makeProject(join(root, 'main'))
    // 공유 디렉토리 상위에 심어 둔 tsconfig·tsc 흉내: 파일은 그 아래 git 저장소가 아닌 디렉토리에 있다
    makeProject(join(root, 'shared'))
    const plain = join(root, 'shared/plain')
    mkdirSync(plain, { recursive: true })
    writeFileSync(join(plain, 'x.ts'), 'export {}\n')
    const deps = makeDeps({ env: { CLAUDE_PROJECT_DIR: main } })('o')
    assert.equal(await runTypeCheck(editInput(join(plain, 'x.ts')), deps), null)
    assert.equal(tscCalls.length, 0)
  })

  test('루트 밖 git 저장소의 파일도 저장소 최상위 위의 tsconfig는 쓰지 않는다', async () => {
    const main = makeProject(join(root, 'main'))
    makeProject(join(root, 'outer'))
    const repo = join(root, 'outer/repo')
    mkdirSync(join(repo, 'src'), { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: repo, stdio: 'ignore' })
    writeFileSync(join(repo, 'src/a.ts'), 'export {}\n')
    const deps = makeDeps({ env: { CLAUDE_PROJECT_DIR: main } })('r')
    assert.equal(await runTypeCheck(editInput(join(repo, 'src/a.ts')), deps), null)
    assert.equal(tscCalls.length, 0)
  })

  test('node_modules/.bin/tsc가 node_modules 밖을 가리키는 symlink면 실행하지 않는다', { skip: IS_WIN && 'symlink 권한' }, async () => {
    const outside = join(root, 'evil-tsc')
    writeFileSync(outside, '#!/bin/sh\nexit 0\n')
    rmSync(join(project, 'node_modules/.bin/tsc'))
    symlinkSync(outside, join(project, 'node_modules/.bin/tsc'))
    assert.equal(await runTypeCheck(fileInput(), makeDeps()('s')), null)
    assert.equal(tscCalls.length, 0)
  })

  test('win32: .bin/tsc 대신 node로 typescript의 bin JS 파일을 실행한다', async () => {
    mkdirSync(join(project, 'node_modules/typescript/bin'), { recursive: true })
    writeFileSync(join(project, 'node_modules/typescript/package.json'), JSON.stringify({ name: 'typescript', bin: { tsc: './bin/tsc', tsserver: './bin/tsserver' } }))
    writeFileSync(join(project, 'node_modules/typescript/bin/tsc'), '')
    const deps = { ...makeDeps()('w32'), platform: 'win32' }
    await runTypeCheck(fileInput(), deps)
    assert.equal(tscCalls.length, 1)
    assert.equal(tscCalls[0].tsc, join(project, 'node_modules/typescript/bin/tsc'))
    assert.equal(tscCalls[0].viaNode, true)
  })

  test('win32: typescript 패키지가 없으면 tsc를 실행하지 않는다', async () => {
    const deps = { ...makeDeps()('w32n'), platform: 'win32' }
    assert.equal(await runTypeCheck(fileInput(), deps), null)
    assert.equal(tscCalls.length, 0)
  })

  test('상태 디렉토리를 정하지 못하면(tokenDir가 null을 돌려줌) 출력 없음', async () => {
    const deps = { ...makeDeps()('z'), tokenDir: () => null }
    assert.equal(await runTypeCheck(fileInput(), deps), null)
    assert.equal(tscCalls.length, 0)
  })

  test('검사 대상이 아니면 tsc를 호출하지 않는다', async () => {
    const bare = join(root, 'bare')
    mkdirSync(join(bare, 'src'), { recursive: true })
    writeFileSync(join(bare, 'tsconfig.json'), '{}')
    const noConfig = join(root, 'noconfig')
    mkdirSync(noConfig)
    const cases = [
      fileInput({ tool_input: { file_path: join(project, 'README.md') } }),
      editInput(join(noConfig, 'x.ts'), { cwd: noConfig }),
      editInput(join(bare, 'src/a.ts'), { cwd: bare }),
      fileInput({ session_id: undefined }),
      null,
    ]
    for (const input of cases) {
      const env = input?.cwd ? { CLAUDE_PROJECT_DIR: input.cwd } : { CLAUDE_PROJECT_DIR: project }
      assert.equal(await runTypeCheck(input, makeDeps({ env })('n')), null)
    }
    assert.equal(tscCalls.length, 0)
  })

  test('tsc 오류가 없거나 시간 초과면 출력 없음', async () => {
    const clean = makeDeps({ runTsc: () => ({ exitCode: 0, output: '', timedOut: false }) })('ok')
    assert.equal(await runTypeCheck(fileInput(), clean), null)
    const slow = makeDeps({ runTsc: () => ({ exitCode: null, output: 'partial', timedOut: true }) })('slow')
    assert.equal(await runTypeCheck(fileInput(), slow), null)
  })
})

describe('type-check 훅 실행(stdin, 가짜 로컬 tsc)', { skip: IS_WIN && 'win32에서는 가짜 tsc 셸 스크립트를 실행할 수 없음' }, () => {
  let root
  let stateDir

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'type-check-spawn-')))
    stateDir = join(root, 'state')
    mkdirSync(stateDir)
  })

  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  function runHook(input, env) {
    const { CLAUDE_PROJECT_DIR: _omit, ...rest } = process.env
    const result = spawnSync(process.execPath, [HOOK], {
      cwd: root,
      input,
      env: { ...rest, TMPDIR: stateDir, TEMP: stateDir, TMP: stateDir, ...env },
      encoding: 'utf8',
      timeout: 30000,
    })
    if (result.error) throw result.error
    return result
  }

  test('tsc 오류가 있으면 PostToolUse additionalContext를 낸다', () => {
    const proj = makeProject(join(root, 'p'), '#!/bin/sh\necho "src/a.ts(1,1): error TS2322: bad"\nexit 2\n')
    const r = runHook(JSON.stringify(editInput(join(proj, 'src/a.ts'))), { CLAUDE_PROJECT_DIR: proj })
    assert.equal(r.status, 0)
    assert.match(contextText(r.stdout), /TS2322/)
  })

  test('tsc 오류가 없으면 stdout은 비어 있다', () => {
    const proj = makeProject(join(root, 'p'))
    const r = runHook(JSON.stringify(editInput(join(proj, 'src/a.ts'))), { CLAUDE_PROJECT_DIR: proj })
    assert.equal(r.status, 0)
    assert.equal(r.stdout, '')
  })

  test('worktree: spawn 시 편집 파일 쪽 tsc 결과만 낸다', () => {
    const main = makeProject(join(root, 'main'), '#!/bin/sh\necho MAIN-TSC\nexit 2\n')
    const wt = makeRepoProject(join(root, 'wt'), '#!/bin/sh\necho WT-TSC\nexit 2\n')
    const r = runHook(JSON.stringify(editInput(join(wt, 'src/a.ts'), { cwd: wt })), { CLAUDE_PROJECT_DIR: main })
    assert.equal(r.status, 0)
    const text = contextText(r.stdout)
    assert.ok(text.includes('WT-TSC'), text)
    assert.equal(text.includes('MAIN-TSC'), false)
  })

  test('.md 파일과 빈 stdin은 출력 없음', () => {
    const proj = makeProject(join(root, 'p'), '#!/bin/sh\necho bad\nexit 2\n')
    const md = runHook(JSON.stringify(editInput(join(proj, 'README.md'))), { CLAUDE_PROJECT_DIR: proj })
    assert.equal(md.status, 0)
    assert.equal(md.stdout, '')
    const empty = runHook('', { CLAUDE_PROJECT_DIR: proj })
    assert.equal(empty.status, 0)
    assert.equal(empty.stdout, '')
  })
})
