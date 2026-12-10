// console-log-audit.test.js — Stop 훅의 console.log 감사 통합 테스트
// 임시 git 저장소와 Stop stdin fixture로 훅을 실제로 spawn 하고 stdout JSON·exit code 를 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, rmSync, realpathSync, mkdtempSync, existsSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'console-log-audit.js')
const IS_WIN = process.platform === 'win32'
const USER_DIR = `harness-hooks-${typeof process.getuid === 'function' ? process.getuid() : 'user'}`

// 바깥 저장소·전역 설정 격리: GIT_* 환경 변수(훅 안에서 실행될 때의 GIT_DIR 등)를 지우고
// 시스템 설정을 끈다. 부모 세션의 CLAUDE_PROJECT_DIR도 지운다. 전역 서명·훅 설정은 커밋 시 -c 로 무력화한다.
const ISOLATED_ENV = Object.fromEntries(
  Object.entries({ ...process.env, GIT_CONFIG_NOSYSTEM: '1' }).filter(
    ([k]) => (!k.startsWith('GIT_') || k === 'GIT_CONFIG_NOSYSTEM') && k !== 'CLAUDE_PROJECT_DIR',
  ),
)

const LOG_CALL = 'console' + '.log('

function git(cwd, ...args) {
  execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...args], { cwd, stdio: 'ignore', env: ISOLATED_ENV })
}

function stopInput(cwd, overrides = {}) {
  return JSON.stringify({
    session_id: 'sess-audit',
    transcript_path: '/tmp/transcript.jsonl',
    cwd,
    permission_mode: 'default',
    hook_event_name: 'Stop',
    stop_hook_active: false,
    ...overrides,
  })
}

function stateFile(stateDir, sessionId = 'sess-audit') {
  const key = createHash('sha256').update(sessionId).digest('hex')
  return join(stateDir, USER_DIR, `harness-console-audit-${key}`)
}

describe('console-log-audit hook', () => {
  let repo
  let stateDir

  function runHook(input, cwd = repo) {
    const result = spawnSync(process.execPath, [HOOK], {
      cwd,
      input,
      env: { ...ISOLATED_ENV, TMPDIR: stateDir, TEMP: stateDir, TMP: stateDir },
      encoding: 'utf8',
      timeout: 30000,
    })
    if (result.error) throw result.error
    return result
  }

  function contextOf(result) {
    const parsed = JSON.parse(result.stdout)
    assert.equal(parsed.hookSpecificOutput.hookEventName, 'Stop')
    return parsed.hookSpecificOutput.additionalContext
  }

  beforeEach(() => {
    repo = join(realpathSync(tmpdir()), `console-audit-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    stateDir = realpathSync(mkdtempSync(join(tmpdir(), 'console-audit-state-')))
    mkdirSync(repo, { recursive: true })
    git(repo, 'init', '-q')
    git(repo, 'config', 'user.email', 'test@example.invalid')
    git(repo, 'config', 'user.name', 'test')
    git(repo, 'config', 'core.autocrlf', 'false')
  })

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true })
    rmSync(stateDir, { recursive: true, force: true })
  })

  function commitFile(name, content) {
    writeFileSync(join(repo, name), content)
    git(repo, 'add', name)
    git(repo, 'commit', '-q', '-m', `add ${name}`)
  }

  test('수정된 추적 파일의 위반을 Stop additionalContext로 알린다', () => {
    commitFile('a.js', 'const a = 1\n')
    writeFileSync(join(repo, 'a.js'), `const a = 1\n${LOG_CALL}'x')\n`)

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    const text = contextOf(result)
    assert.match(text, /a\.js/)
    assert.match(text, /\b2\b/)
  })

  test('추적 안 된 새 .ts 파일은 잡고 .gitignore된 파일은 잡지 않는다', () => {
    commitFile('.gitignore', 'ignored.ts\n')
    writeFileSync(join(repo, 'fresh.ts'), `${LOG_CALL}'x')\n`)
    writeFileSync(join(repo, 'ignored.ts'), `${LOG_CALL}'x')\n`)

    const text = contextOf(runHook(stopInput(repo)))
    assert.match(text, /fresh\.ts/)
    assert.equal(text.includes('ignored.ts'), false)
  })

  test('한글 파일명을 인용·이스케이프 없이 원래 이름으로 알린다', () => {
    commitFile('한글.js', 'const a = 1\n')
    writeFileSync(join(repo, '한글.js'), `const a = 1\n${LOG_CALL}'x')\n`)
    writeFileSync(join(repo, '새파일.ts'), `${LOG_CALL}'y')\n`)

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    const text = contextOf(result)
    assert.ok(text.includes('한글.js:2'), text)
    assert.ok(text.includes('새파일.ts:1'), text)
    assert.equal(text.includes('\\3'), false, '8진 이스케이프가 없어야 함')
  })

  test('.test.·.spec. 파일의 console.log는 무시한다', () => {
    commitFile('base.js', 'const a = 1\n')
    writeFileSync(join(repo, 'x.test.js'), `${LOG_CALL}'x')\n`)
    writeFileSync(join(repo, 'x.spec.ts'), `${LOG_CALL}'x')\n`)

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })

  test('같은 위반이면 다시 알리지 않고, 바뀌면 다시 알리고, 0개가 되면 상태 파일을 지운다', () => {
    commitFile('a.js', 'const a = 1\n')
    writeFileSync(join(repo, 'a.js'), `${LOG_CALL}'x')\n`)

    assert.notEqual(runHook(stopInput(repo)).stdout, '')
    assert.ok(existsSync(stateFile(stateDir)))
    assert.equal(runHook(stopInput(repo)).stdout, '')

    writeFileSync(join(repo, 'a.js'), `const b = 2\n${LOG_CALL}'x')\n`)
    assert.match(contextOf(runHook(stopInput(repo))), /a\.js:2/)

    writeFileSync(join(repo, 'a.js'), 'const a = 1\n')
    const cleared = runHook(stopInput(repo))
    assert.equal(cleared.stdout, '')
    assert.equal(existsSync(stateFile(stateDir)), false)
  })

  test('stdin cwd가 저장소 하위 디렉토리여도 최상위 기준 경로로 알린다', () => {
    mkdirSync(join(repo, 'pkg/src'), { recursive: true })
    commitFile('pkg/src/a.js', 'const a = 1\n')
    writeFileSync(join(repo, 'pkg/src/a.js'), `${LOG_CALL}'x')\n`)
    writeFileSync(join(repo, 'top.ts'), `${LOG_CALL}'y')\n`)

    const text = contextOf(runHook(stopInput(join(repo, 'pkg')), join(repo, 'pkg')))
    assert.ok(text.includes('pkg/src/a.js:1'), text)
    assert.ok(text.includes('top.ts:1'), text)
  })

  test('삭제된 추적 파일은 건너뛰고 출력 없음 + exit 0', () => {
    commitFile('gone.js', `${LOG_CALL}'x')\n`)
    rmSync(join(repo, 'gone.js'))

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })

  test('변경이 없으면 출력 없음 + exit 0', () => {
    commitFile('a.js', 'const a = 1\n')

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })

  test('HEAD 없는 저장소에서도 추적 안 된 위반 파일을 알린다', () => {
    writeFileSync(join(repo, 'a.js'), `const a = 1\n${LOG_CALL}'x')\n`)

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    const text = contextOf(result)
    assert.ok(text.includes('a.js:2'), text)
  })

  test('HEAD 없는 저장소에 위반 파일이 없으면 출력 없음', () => {
    writeFileSync(join(repo, 'a.js'), 'const a = 1\n')

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })

  test('1MB를 넘는 파일은 읽지 않는다', () => {
    writeFileSync(join(repo, 'small.js'), `${LOG_CALL}'x')\n`)
    writeFileSync(join(repo, 'big.js'), `${LOG_CALL}'x')\n` + '//'.padEnd(1024 * 1024 + 10, 'x') + '\n')

    const text = contextOf(runHook(stopInput(repo)))
    assert.match(text, /small\.js:1/)
    assert.equal(text.includes('big.js'), false)
  })

  test('대상 파일이 200개를 넘으면 정렬 순서로 200개만 감사하고 건너뛴 수를 알린다', () => {
    // 위반은 경계의 두 파일(정렬 순서 200번째·201번째)에만 둔다
    for (let i = 0; i < 205; i += 1) {
      const violating = i === 199 || i === 200
      writeFileSync(join(repo, `f${String(i).padStart(3, '0')}.js`), violating ? `${LOG_CALL}'x')\n` : 'const a = 1\n')
    }

    const text = contextOf(runHook(stopInput(repo)))
    assert.match(text, /f199\.js:1/)
    assert.equal(text.includes('f200.js'), false)
    assert.match(text, /5 more files were not audited/)
  })

  test('symlink는 따라가 읽지 않는다', { skip: IS_WIN && 'symlink 권한' }, () => {
    const outside = join(stateDir, 'outside.js')
    writeFileSync(outside, `${LOG_CALL}'x')\n`)
    symlinkSync(outside, join(repo, 'link.js'))

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })

  test('상태 디렉토리 자리에 symlink가 있으면 상태를 쓰지 않고 알리지 않는다', { skip: IS_WIN && 'symlink 권한' }, () => {
    const elsewhere = join(stateDir, 'elsewhere')
    mkdirSync(elsewhere)
    symlinkSync(elsewhere, join(stateDir, USER_DIR))
    writeFileSync(join(repo, 'a.js'), `${LOG_CALL}'x')\n`)

    const result = runHook(stopInput(repo))
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
    assert.equal(existsSync(join(elsewhere, `harness-console-audit-${createHash('sha256').update('sess-audit').digest('hex')}`)), false)
  })

  for (const [label, makeInput] of [
    ['stop_hook_active가 true', () => stopInput(repo, { stop_hook_active: true })],
    ['session_id 없음', () => stopInput(repo, { session_id: undefined })],
    ['cwd가 저장소 밖', () => stopInput(stateDir)],
    ['빈 stdin', () => ''],
  ]) {
    test(`${label}이면 출력 없음 + exit 0`, () => {
      commitFile('a.js', 'const a = 1\n')
      writeFileSync(join(repo, 'a.js'), `${LOG_CALL}'x')\n`)

      const result = runHook(makeInput())
      assert.equal(result.status, 0)
      assert.equal(result.stdout, '')
    })
  }
})
