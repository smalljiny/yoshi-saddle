// deploy-manifest.test.js — node:test + node:assert 기반 통합 테스트
// list-src / read-files / write 서브커맨드를 임시 디렉토리·파일로 검증한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, readdirSync, lstatSync, chmodSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(__dirname, 'deploy-manifest.js')

// 각 테스트가 독립된 임시 작업 디렉토리를 사용한다.
let WORK_DIR = null

function workPath(...segments) {
  return join(WORK_DIR, ...segments)
}

// stderr 캡처가 필요하므로 spawnSync 로 직접 실행한다.
function runRaw(...args) {
  const result = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' })
  // node 자체를 띄우지 못한 경우(ENOENT 등): status 가 null 이라 일반 검증을 통과해버림. 즉시 throw.
  if (result.error) throw result.error
  return result
}

function run(...args) {
  const result = runRaw(...args)
  if (result.status !== 0) {
    throw new Error(
      `프로세스가 실패했으나 성공 예상 (exit=${result.status})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
    )
  }
  return result
}

function runExpectFail(...args) {
  const result = runRaw(...args)
  if (result.status === 0) {
    throw new Error(
      `프로세스가 성공했으나 실패 예상\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
    )
  }
  return result
}

// 링크를 만들지 못해 시험을 건너뛰었으면 false. Windows는 개발자 모드가 꺼져 있으면 심링크 생성이 EPERM이다.
// 이 경우만 skip하고 이유를 남긴다 (Windows 미검증 — POSIX 실행으로 판정). POSIX에서는 명확히 실패한다.
function symlinkOrSkip(t, target, path) {
  try {
    symlinkSync(target, path)
    return true
  } catch (e) {
    if (process.platform !== 'win32' || e.code !== 'EPERM') throw e
    t.skip('Windows symlink EPERM (개발자 모드 꺼짐) — POSIX에서 검증')
    return false
  }
}

describe('deploy-manifest.js', () => {
  beforeEach(() => {
    WORK_DIR = join(tmpdir(), `deploy-manifest-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    mkdirSync(WORK_DIR, { recursive: true })
  })
  afterEach(() => {
    if (WORK_DIR && existsSync(WORK_DIR)) {
      rmSync(WORK_DIR, { recursive: true, force: true })
    }
    WORK_DIR = null
  })

  describe('list-src', () => {
    test('빈 src/ → 빈 출력 + exit 0', () => {
      const srcDir = workPath('src')
      mkdirSync(srcDir, { recursive: true })
      const result = run('list-src', srcDir)
      assert.equal(result.stdout, '')
    })

    test('중첩 파일이 src/ 기준 상대 경로로 정렬되어 줄 단위 출력', () => {
      const srcDir = workPath('src')
      mkdirSync(join(srcDir, '.claude', 'agents'), { recursive: true })
      mkdirSync(join(srcDir, '.harness', 'scripts'), { recursive: true })
      writeFileSync(join(srcDir, 'CLAUDE.md'), 'root\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'agents', 'planner.md'), 'a\n', 'utf8')
      writeFileSync(join(srcDir, '.harness', 'scripts', 'helper.js'), 'h\n', 'utf8')

      const result = run('list-src', srcDir)
      const lines = result.stdout.split('\n').filter(Boolean)
      const expected = [
        '.claude/agents/planner.md',
        '.harness/scripts/helper.js',
        'CLAUDE.md',
      ].sort((a, b) => a.localeCompare(b))
      assert.deepEqual(lines, expected)
    })

    // macOS·Linux에서는 path.relative가 원래 '/'를 돌려주므로 수정 전에도 통과한다.
    // Windows에서는 '\'가 섞여 나와 실패한다 (obsolete 정리·플랫폼 간 manifest 비교 보호).
    test('출력 경로 구분자는 OS와 무관하게 "/"이다', () => {
      const srcDir = workPath('src')
      mkdirSync(join(srcDir, '.claude', 'a', 'b'), { recursive: true })
      writeFileSync(join(srcDir, '.claude', 'a', 'b', 'c.md'), 'c\n', 'utf8')

      const result = run('list-src', srcDir)
      assert.ok(!result.stdout.includes('\\'), `'\\' 구분자가 없어야 함: ${result.stdout}`)
      assert.deepEqual(result.stdout.split('\n').filter(Boolean), ['.claude/a/b/c.md'])
    })

    test('빈 디렉토리는 결과에 포함되지 않음 (파일만)', () => {
      const srcDir = workPath('src')
      mkdirSync(join(srcDir, '.claude', 'empty-skill'), { recursive: true })
      mkdirSync(join(srcDir, '.harness'), { recursive: true })
      writeFileSync(join(srcDir, '.harness', 'note.md'), 'n\n', 'utf8')

      const result = run('list-src', srcDir)
      const lines = result.stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, ['.harness/note.md'])
    })

    test('비존재 src/ → non-zero exit + stderr 메시지', () => {
      const ghost = workPath('does-not-exist')
      const result = runExpectFail('list-src', ghost)
      assert.notEqual(result.status, 0)
      assert.ok(result.stderr.length > 0, 'stderr 비어 있으면 안 됨')
    })

    test('인자 누락 → non-zero exit', () => {
      const result = runExpectFail('list-src')
      assert.notEqual(result.status, 0)
    })

    test('심볼릭 링크는 따라가지 않음 (회귀 보호)', (t) => {
      const srcDir = workPath('src')
      const outsideDir = workPath('outside')
      mkdirSync(join(srcDir, '.claude'), { recursive: true })
      mkdirSync(outsideDir, { recursive: true })
      writeFileSync(join(srcDir, '.claude', 'real.md'), 'r\n', 'utf8')
      writeFileSync(join(outsideDir, 'should-not-appear.md'), 'x\n', 'utf8')
      // src/ 안에 외부 디렉토리/파일을 가리키는 심링크를 만든다.
      if (!symlinkOrSkip(t, outsideDir, join(srcDir, '.claude', 'link-to-outside'))) return
      if (!symlinkOrSkip(t, join(outsideDir, 'should-not-appear.md'), join(srcDir, '.claude', 'link-to-file.md'))) return

      const result = run('list-src', srcDir)
      const lines = result.stdout.split('\n').filter(Boolean)
      // 실제 파일만 포함, 심링크는 isFile()=false 또는 외부 descend 안 됨.
      assert.deepEqual(lines, ['.claude/real.md'])
    })

    for (const [label, name] of [['LF', 'a\nb.md'], ['CR', 'a\rb.md']]) {
      test(`이름에 줄바꿈(${label})이 있으면 목록을 내지 않고 실패한다`, { skip: process.platform === 'win32' && 'Windows는 이 이름을 허용하지 않는다' }, () => {
        const srcDir = workPath('src')
        mkdirSync(join(srcDir, '.claude'), { recursive: true })
        writeFileSync(join(srcDir, '.claude', 'ok.md'), 'x\n', 'utf8')
        writeFileSync(join(srcDir, '.claude', name), 'x\n', 'utf8')
        const result = runExpectFail('list-src', srcDir)
        assert.notEqual(result.status, 0)
        assert.equal(result.stdout, '')
        assert.match(result.stderr, /line break/)
        assert.ok(result.stderr.includes(JSON.stringify(`.claude/${name}`)))
      })
    }

    test('배포하는 다섯 항목 아래의 파일만 출력한다', () => {
      const srcDir = workPath('src')
      const deployed = ['.agents/skills/a/SKILL.md', '.claude/a.md', '.harness/scripts/x.js', 'AGENTS.md', 'CLAUDE.md']
      // 이름이 앞부분만 같은 항목과, 하위에 같은 이름이 있는 항목도 배포하지 않는다
      const others = ['.graphifyinclude', 'extra/a.md', 'extra/.claude/a.md', '.claude-old/a.md', 'CLAUDE.md.bak']
      for (const rel of [...deployed, ...others]) {
        mkdirSync(dirname(join(srcDir, rel)), { recursive: true })
        writeFileSync(join(srcDir, rel), 'x\n', 'utf8')
      }
      const lines = run('list-src', srcDir).stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, deployed)
    })
  })

  describe('read-files', () => {
    test('정상 매니페스트 → files 배열을 줄 단위 출력', () => {
      const manifestPath = workPath('manifest.json')
      writeFileSync(manifestPath, JSON.stringify({
        manifest_version: 1,
        deployed_at: '2026-05-04T00:00:00.000Z',
        source: { commit: null, branch: null },
        files: ['.claude/agents/a.md', '.harness/scripts/x.js', 'CLAUDE.md'],
      }, null, 2) + '\n', 'utf8')

      const result = run('read-files', manifestPath)
      const lines = result.stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, ['.claude/agents/a.md', '.harness/scripts/x.js', 'CLAUDE.md'])
    })

    test('비존재 파일 → 빈 출력 + exit 0 + stderr 경고', () => {
      const ghost = workPath('no-such-manifest.json')
      const result = runRaw('read-files', ghost)
      assert.equal(result.status, 0)
      assert.equal(result.stdout, '')
      assert.ok(result.stderr.length > 0, 'stderr 경고 필요')
    })

    test('손상 JSON → 빈 출력 + exit 0 + stderr 경고', () => {
      const broken = workPath('broken.json')
      writeFileSync(broken, '{ this is not valid json', 'utf8')
      const result = runRaw('read-files', broken)
      assert.equal(result.status, 0)
      assert.equal(result.stdout, '')
      assert.ok(result.stderr.length > 0, 'stderr 경고 필요')
    })

    test('files 키 누락 → 빈 출력 + exit 0 + stderr 경고', () => {
      const noFiles = workPath('no-files.json')
      writeFileSync(noFiles, JSON.stringify({ manifest_version: 1 }), 'utf8')
      const result = runRaw('read-files', noFiles)
      assert.equal(result.status, 0)
      assert.equal(result.stdout, '')
      assert.ok(result.stderr.length > 0, 'stderr 경고 필요')
    })

    test('files 가 배열이 아님 → 빈 출력 + exit 0 + stderr 경고', () => {
      const notArray = workPath('not-array.json')
      writeFileSync(notArray, JSON.stringify({ files: 'oops' }), 'utf8')
      const result = runRaw('read-files', notArray)
      assert.equal(result.status, 0)
      assert.equal(result.stdout, '')
      assert.ok(result.stderr.length > 0, 'stderr 경고 필요')
    })

    test('인자 누락 → non-zero exit', () => {
      const result = runExpectFail('read-files')
      assert.notEqual(result.status, 0)
    })

    test('의심스러운 경로(.. / 절대경로 / 줄바꿈) 는 무시 + stderr 경고', () => {
      const malicious = workPath('malicious.json')
      writeFileSync(malicious, JSON.stringify({
        manifest_version: 1,
        files: [
          '.claude/agents/safe.md',
          '../../../etc/passwd',
          '/etc/passwd',
          'foo/../bar.md',
          'with\nnewline.md',
          '.harness/another-safe.md',
        ],
      }), 'utf8')

      const result = run('read-files', malicious)
      const lines = result.stdout.split('\n').filter(Boolean)
      // 안전한 항목만 출력
      assert.deepEqual(lines, ['.claude/agents/safe.md', '.harness/another-safe.md'])
      // 의심스러운 경로 4건이 stderr 로 보고됨
      assert.ok(result.stderr.includes('suspicious path'), 'stderr 에 경고 필요')
      assert.ok(result.stderr.includes('../../../etc/passwd'), '.. 경고')
      assert.ok(result.stderr.includes('/etc/passwd'), '절대경로 경고')
    })

    // 수정 전 Windows에서 쓰인 매니페스트는 '\' 구분자를 담고 있다. 그대로 두면
    // list-src('/' 출력)와 비교할 때 모든 항목이 OBSOLETE로 분류된다.
    test("레거시 '\\' 구분자 항목은 '/'로 정규화해 출력", () => {
      const legacy = workPath('legacy.json')
      writeFileSync(legacy, JSON.stringify({
        manifest_version: 1,
        files: ['.claude\\agents\\a.md', 'CLAUDE.md'],
      }), 'utf8')

      const result = run('read-files', legacy)
      assert.deepEqual(result.stdout.split('\n').filter(Boolean), ['.claude/agents/a.md', 'CLAUDE.md'])
    })

    test("'\\' 구분자의 .. 경로도 의심스러운 경로로 무시", () => {
      const malicious = workPath('malicious-bs.json')
      writeFileSync(malicious, JSON.stringify({
        manifest_version: 1,
        files: ['..\\..\\etc\\passwd', 'foo\\..\\..\\bar.md', 'ok.md'],
      }), 'utf8')

      const result = run('read-files', malicious)
      assert.deepEqual(result.stdout.split('\n').filter(Boolean), ['ok.md'])
      assert.ok(result.stderr.includes('suspicious path'), 'stderr 에 경고 필요')
    })

    test('files 배열에 string 이 아닌 엔트리는 무시 (조용히)', () => {
      const mixed = workPath('mixed.json')
      writeFileSync(mixed, JSON.stringify({
        manifest_version: 1,
        files: ['ok.md', 42, null, { nested: 'obj' }, 'also-ok.md'],
      }), 'utf8')

      const result = run('read-files', mixed)
      const lines = result.stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, ['ok.md', 'also-ok.md'])
    })
  })

  describe('write', () => {
    test('files-list 의 줄을 정렬·중복제거해 files 에 기록', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, '.harness/x.js\nCLAUDE.md\n.claude/a.md\nCLAUDE.md\n', 'utf8')
      const target = workPath('target', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=abc123', '--branch=main')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      // SUT 로직을 미러링하지 않도록 기대 값을 리터럴로 고정한다 (localeCompare 정렬 + 중복 제거 확정값).
      assert.deepEqual(manifest.files, ['.claude/a.md', '.harness/x.js', 'CLAUDE.md'])
    })

    test('manifest_version=1, deployed_at ISO8601 UTC, source 채워짐', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\nb\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=deadbeef', '--branch=develop')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.equal(manifest.manifest_version, 1)
      // ISO8601 UTC: 끝이 'Z'
      assert.match(manifest.deployed_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
      assert.equal(manifest.source.commit, 'deadbeef')
      assert.equal(manifest.source.branch, 'develop')
    })

    test('--commit= 빈 값 → source.commit = null', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=', '--branch=main')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.equal(manifest.source.commit, null)
      assert.equal(manifest.source.branch, 'main')
    })

    test('--branch= 빈 값 → source.branch = null', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=abc', '--branch=')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.equal(manifest.source.commit, 'abc')
      assert.equal(manifest.source.branch, null)
    })

    test('부모 디렉토리 없을 때 자동 생성', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n', 'utf8')
      const target = workPath('deep', 'nested', 'path', '.harness', '.deploy-manifest.json')
      assert.equal(existsSync(dirname(target)), false)

      run('write', target, filesList, '--commit=abc', '--branch=main')

      assert.equal(existsSync(target), true)
      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.deepEqual(manifest.files, ['a'])
    })

    test('빈 files-list → files: []', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, '', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=abc', '--branch=main')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.deepEqual(manifest.files, [])
    })

    test('files-list 에 빈 줄/공백 줄 섞여도 무시', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n\n  \nb\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=abc', '--branch=main')

      const manifest = JSON.parse(readFileSync(target, 'utf8'))
      assert.deepEqual(manifest.files, ['a', 'b'])
    })

    test('JSON 들여쓰기 2칸 + 끝 개행', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')

      run('write', target, filesList, '--commit=abc', '--branch=main')

      const raw = readFileSync(target, 'utf8')
      assert.ok(raw.endsWith('\n'), '끝에 개행 필요')
      assert.ok(raw.includes('  "manifest_version"'), '2칸 들여쓰기 필요')
    })

    test('files-list 파일 비존재 → non-zero exit', () => {
      const target = workPath('out', '.harness', '.deploy-manifest.json')
      const result = runExpectFail('write', target, workPath('no-such-list.txt'), '--commit=abc', '--branch=main')
      assert.notEqual(result.status, 0)
    })

    test('인자 누락 → non-zero exit', () => {
      const result = runExpectFail('write')
      assert.notEqual(result.status, 0)
    })
  })

  describe('unknown subcommand', () => {
    test('알 수 없는 서브커맨드 → non-zero exit + 사용 가능한 목록 출력', () => {
      const result = runExpectFail('garbage-cmd')
      assert.notEqual(result.status, 0)
      assert.ok(result.stderr.includes('list-src'), 'list-src 안내 필요')
      assert.ok(result.stderr.includes('read-files'), 'read-files 안내 필요')
      assert.ok(result.stderr.includes('write'), 'write 안내 필요')
    })

    test('서브커맨드 누락 → non-zero exit', () => {
      const result = runExpectFail()
      assert.notEqual(result.status, 0)
    })
  })
  describe('복사 제외 규칙', () => {
    test('list-src: 복사하지 않는 경로(세션 로그·로컬 설정·.DS_Store)는 출력하지 않는다', () => {
      const srcDir = workPath('src')
      mkdirSync(join(srcDir, '.claude', 'sessions'), { recursive: true })
      mkdirSync(join(srcDir, '.claude', 'agents'), { recursive: true })
      writeFileSync(join(srcDir, '.claude', 'sessions', '2026-12-01.jsonl'), '{}\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'settings.local.json'), '{}\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'checkpoints.log'), 'x\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'agents', '.DS_Store'), 'x', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'agents', 'planner.md'), 'a\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'sessions-notes.md'), 'kept\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'settings.json'), '{}\n', 'utf8')

      const lines = run('list-src', srcDir).stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, ['.claude/agents/planner.md', '.claude/sessions-notes.md', '.claude/settings.json'])
    })

    test('list-src: "/"가 든 패턴도 rsync 처럼 어느 깊이에서든 맞는다', () => {
      const srcDir = workPath('src')
      mkdirSync(join(srcDir, '.claude', 'pkg', '.claude', 'sessions'), { recursive: true })
      writeFileSync(join(srcDir, '.claude', 'pkg', '.claude', 'sessions', 'a.jsonl'), '{}\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'pkg', '.claude', 'checkpoints.log'), 'x\n', 'utf8')
      writeFileSync(join(srcDir, '.claude', 'pkg', '.claude', 'keep.md'), 'k\n', 'utf8')

      const lines = run('list-src', srcDir).stdout.split('\n').filter(Boolean)
      assert.ok(!lines.some((l) => l.includes('sessions/') || l.endsWith('checkpoints.log')), lines.join(','))
      assert.ok(lines.includes('.claude/pkg/.claude/keep.md'))
    })

    test('read-files: 옛 매니페스트의 제외 경로는 내보내지 않고 stderr 경고', () => {
      const manifestPath = workPath('manifest.json')
      writeFileSync(manifestPath, JSON.stringify({
        manifest_version: 1,
        deployed_at: '2026-05-04T00:00:00.000Z',
        source: { commit: null, branch: null },
        files: ['.claude/sessions/2026-11-13.jsonl', '.claude/checkpoints.log', '.claude/agents/a.md', 'CLAUDE.md'],
      }, null, 2) + '\n', 'utf8')

      const result = run('read-files', manifestPath)
      assert.deepEqual(result.stdout.split('\n').filter(Boolean), ['.claude/agents/a.md', 'CLAUDE.md'])
      assert.ok(result.stderr.includes('ignoring excluded path: .claude/sessions/2026-11-13.jsonl'))
      assert.ok(result.stderr.includes('ignoring excluded path: .claude/checkpoints.log'))
    })

    // 복사하지 않는데도 기록하던 옛 매니페스트의 항목. 대상의 같은 이름 파일은 사용자의 것이다
    test('read-files: 최상위 .graphifyinclude 만 건너뛰고 예전에 배포한 다른 항목은 내보낸다', () => {
      const manifestPath = workPath('manifest.json')
      writeFileSync(manifestPath, JSON.stringify({
        files: ['.codex/skills/spec-review/SKILL.md', '.graphifyinclude', 'docs/.graphifyinclude', 'docs\\.graphifyinclude'],
      }), 'utf8')

      const result = run('read-files', manifestPath)
      assert.deepEqual(result.stdout.split('\n').filter(Boolean), [
        '.codex/skills/spec-review/SKILL.md', 'docs/.graphifyinclude', 'docs/.graphifyinclude',
      ])
      assert.equal(result.stderr, 'read-files: ignoring path that was never deployed: .graphifyinclude\n')
    })

    test('list-src: 하네스 가상환경은 폴더든 링크든 출력하지 않는다', () => {
      const root = mkdtempSync(join(tmpdir(), 'manifest-venv-'))
      try {
        const outside = join(root, 'outside')
        mkdirSync(outside)
        writeFileSync(join(outside, 'x'), 'x', 'utf8')
        for (const kind of ['folder', 'link']) {
          const srcDir = join(root, kind)
          const runtime = join(srcDir, '.harness', 'runtime')
          mkdirSync(runtime, { recursive: true })
          writeFileSync(join(runtime, 'setup.sh'), 'x', 'utf8')
          writeFileSync(join(runtime, '.gitignore'), '.venv\n', 'utf8')
          if (kind === 'folder') {
            mkdirSync(join(runtime, '.venv', 'bin'), { recursive: true })
            writeFileSync(join(runtime, '.venv', 'bin', 'python'), 'x', 'utf8')
          } else {
            symlinkSync(outside, join(runtime, '.venv'))
          }
          const lines = run('list-src', srcDir).stdout.split('\n').filter(Boolean).sort()
          assert.deepEqual(lines, ['.harness/runtime/.gitignore', '.harness/runtime/setup.sh'], kind)
        }
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    })

    test('read-files: 매니페스트에 기록된 가상환경 경로를 내보내지 않는다', () => {
      const root = mkdtempSync(join(tmpdir(), 'manifest-venv-'))
      try {
        const manifest = join(root, 'm.json')
        const list = join(root, 'list')
        writeFileSync(list, '.harness/runtime/setup.sh\n.harness/runtime/.venv\n.harness/runtime/.venv/bin/python\n', 'utf8')
        run('write', manifest, list, '--commit=c', '--branch=b')
        const lines = run('read-files', manifest).stdout.split('\n').filter(Boolean)
        assert.deepEqual(lines, ['.harness/runtime/setup.sh'])
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    })

    test('list-excludes: rsync 패턴 형식의 제외 목록을 줄 단위 출력', () => {
      const lines = run('list-excludes').stdout.split('\n').filter(Boolean)
      assert.deepEqual(lines, ['.DS_Store', '.claude/sessions/', '.claude/settings.local.json', '.claude/checkpoints.log', '.harness/runtime/.venv'])
    })
  })

  // 대상 폴더의 내용은 믿을 수 없다. 예측할 수 있는 임시 파일 이름에 링크가 놓여 있어도 따라가지 않는다
  describe('임시 파일', () => {
    test('write: <대상>.tmp 가 링크여도 바깥 파일을 바꾸지 않는다', (t) => {
      const outside = workPath('outside')
      const target = workPath('out', 'm.json')
      const filesList = workPath('files.txt')
      mkdirSync(workPath('out'))
      writeFileSync(outside, 'mine\n', 'utf8')
      writeFileSync(filesList, 'a\n', 'utf8')
      if (!symlinkOrSkip(t, outside, target + '.tmp')) return
      run('write', target, filesList, '--commit=c', '--branch=b')
      assert.equal(readFileSync(outside, 'utf8'), 'mine\n')
      assert.equal(lstatSync(target).isSymbolicLink(), false)
      assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')).files, ['a'])
      assert.deepEqual(readdirSync(workPath('out')).sort(), ['m.json', 'm.json.tmp'])
    })

    test('strip-gitignore-block: .gitignore.tmp 가 링크여도 바깥 파일을 바꾸지 않는다', (t) => {
      const outside = workPath('outside')
      const gitignore = workPath('out', '.gitignore')
      mkdirSync(workPath('out'))
      writeFileSync(outside, 'mine\n', 'utf8')
      writeFileSync(gitignore, 'kept\n\n# BEGIN harness local ignores\nx\n# END harness local ignores\n', 'utf8')
      if (!symlinkOrSkip(t, outside, gitignore + '.tmp')) return
      run('strip-gitignore-block', gitignore)
      assert.equal(readFileSync(outside, 'utf8'), 'mine\n')
      assert.equal(lstatSync(gitignore).isSymbolicLink(), false)
      assert.equal(readFileSync(gitignore, 'utf8'), 'kept\n')
      assert.deepEqual(readdirSync(workPath('out')).sort(), ['.gitignore', '.gitignore.tmp'])
    })

    test('write: 대상을 바꾸지 못하면 실패하고 임시 파일을 남기지 않는다', () => {
      const target = workPath('out', 'm.json')
      const filesList = workPath('files.txt')
      mkdirSync(join(target, 'x'), { recursive: true })
      writeFileSync(filesList, 'a\n', 'utf8')
      runExpectFail('write', target, filesList, '--commit=c', '--branch=b')
      assert.deepEqual(readdirSync(workPath('out')), ['m.json'])
    })

    const ignoresMode = process.platform === 'win32' || process.getuid() === 0
    test('write: 임시 파일을 정리하지 못해도 원래 오류를 알린다', { skip: ignoresMode && '폴더 권한이 적용되지 않는 환경' }, () => {
      const filesList = workPath('files.txt')
      mkdirSync(workPath('out'))
      writeFileSync(filesList, 'a\n', 'utf8')
      chmodSync(workPath('out'), 0o000)
      try {
        const result = runExpectFail('write', workPath('out', 'm.json'), filesList, '--commit=c', '--branch=b')
        assert.match(result.stderr, /EACCES: permission denied, open /)
      } finally {
        chmodSync(workPath('out'), 0o700)
      }
    })
  })

  // 마커가 손상된 파일에서 사용자 규칙을 지우지 않는다. 결과는 바이트 단위로 비교한다
  const BEGIN = '# BEGIN harness local ignores'
  const END = '# END harness local ignores'
  const NO_END = `mine\n\n${BEGIN}\nx\n.env\n`
  const FIRST_NO_END = `mine\n${BEGIN}\nx\n.env\n${BEGIN}\nx\n${END}\nlast\n`

  // content 를 latin1 바이트로 쓴 .gitignore 의 경로. 폴더에는 이 파일만 있다
  function writeIgnore(content) {
    const path = workPath('out', '.gitignore')
    mkdirSync(workPath('out'), { recursive: true })
    writeFileSync(path, Buffer.from(content, 'latin1'))
    return path
  }

  function assertBytes(path, expected) {
    assert.deepEqual(readFileSync(path), Buffer.from(expected, 'latin1'))
    assert.deepEqual(readdirSync(workPath('out')), ['.gitignore'])
  }

  describe('gitignore-block-state', () => {
    for (const [name, content, expected] of [
      ['빈 파일', '', 'none'],
      ['블록 없음', 'mine\n', 'none'],
      ['END 만 있음', `mine\n${END}\n.env\n`, 'none'],
      ['BEGIN 끝에 탭', `${BEGIN}\t\nx\n${END}\n`, 'none'],
      ['블록 하나', `mine\n\n${BEGIN}\nx\n${END}\n`, 'intact'],
      ['블록 둘', `${BEGIN}\nx\n${END}\nmine\n${BEGIN}\ny\n${END}\n`, 'intact'],
      ['줄바꿈 없이 END 로 끝남', `${BEGIN}\nx\n${END}`, 'intact'],
      ['CRLF', `mine\r\n${BEGIN}\r\nx\r\n${END}\r\n`, 'intact'],
      ['마커 끝 스페이스', `${BEGIN} \nx\n${END}  \n`, 'intact'],
      ['END 없음', NO_END, 'damaged'],
      ['END 전에 BEGIN 이 다시 나옴', FIRST_NO_END, 'damaged'],
      ['END 끝에 탭', `${BEGIN}\nx\n${END}\t\nmine\n`, 'damaged'],
    ]) {
      test(`${name} → ${expected}`, () => {
        const path = writeIgnore(content)
        assert.equal(run('gitignore-block-state', path).stdout, `${expected}\n`)
        assertBytes(path, content)
      })
    }

    test('읽지 못하면 상태를 출력하지 않고 실패한다', () => {
      mkdirSync(workPath('folder'))
      for (const args of [[workPath('absent')], [workPath('folder')], []]) {
        const result = runExpectFail('gitignore-block-state', ...args)
        assert.equal(result.stdout, '')
        assert.match(result.stderr, /^gitignore-block-state: /)
      }
    })
  })

  describe('strip-gitignore-block', () => {
    for (const [name, content] of [['END 없음', NO_END], ['첫 블록의 END 만 없음', FIRST_NO_END]]) {
      test(`손상된 파일을 바꾸지 않고 실패한다: ${name}`, () => {
        const path = writeIgnore(content)
        const result = runExpectFail('strip-gitignore-block', path)
        assert.match(result.stderr, /^strip-gitignore-block: /)
        assertBytes(path, content)
      })
    }

    for (const [name, content, expected] of [
      ['CRLF', `a\r\nb\r\n\r\n${BEGIN}\r\nx\r\n${END}\r\nc\r\n`, 'a\r\nb\r\nc\r\n'],
      ['마커 끝 공백과 CR', `a\n${BEGIN} \r\nx\n${END}  \r\n.env\n`, 'a\n.env\n'],
      ['마지막 규칙이 이스케이프된 공백으로 끝남', `name\\ \n\n${BEGIN}\nx\n${END}\n`, 'name\\ \n'],
      ['블록 뒤의 마지막 규칙이 이스케이프된 공백으로 끝남', `a\n${BEGIN}\nx\n${END}\nname\\ `, 'a\nname\\ \n'],
      ['마지막 사용자 줄만 CRLF', `a\n${BEGIN}\nx\n${END}\nb\r\n`, 'a\nb\r\n'],
      ['UTF-8 이 아닌 바이트', `a\xff\n\n${BEGIN}\nx\xfe\n${END}\n\xffb\n`, 'a\xff\n\xffb\n'],
      ['BEGIN 앞과 파일 끝의 빈 줄', `\na\n\nb\n\n \r\n${BEGIN}\nx\n${END}\n\nc\n\r\n  \n${BEGIN}\ny\n${END}\n\n \r\n`, '\na\n\nb\n\nc\n'],
      ['탭만 있는 줄은 빈 줄이 아님', `a\n\t\n${BEGIN}\nx\n${END}\n`, 'a\n\t\n'],
      ['블록만 있음', `\n${BEGIN}\nx\n${END}\n`, ''],
    ]) {
      test(`블록 밖의 바이트를 남긴다: ${name}`, () => {
        const path = writeIgnore(content)
        run('strip-gitignore-block', path)
        assertBytes(path, expected)
      })
    }

    test('블록이 없으면 파일을 그대로 둔다', () => {
      const content = `mine \n${END}\n.env\n\n`
      const path = writeIgnore(content)
      run('strip-gitignore-block', path)
      assertBytes(path, content)
    })

    test('파일이 없으면 경고하고 성공하며 파일을 만들지 않는다', () => {
      const result = run('strip-gitignore-block', workPath('.gitignore'))
      assert.match(result.stderr, /not found/)
      assert.equal(existsSync(workPath('.gitignore')), false)
    })
  })

  describe('write --dirty', () => {
    for (const [value, expected] of [['true', true], ['false', false], ['', null]]) {
      test(`--dirty=${value} → source.dirty = ${expected}`, () => {
        const filesList = workPath('files.txt')
        writeFileSync(filesList, 'a\n', 'utf8')
        const target = workPath('out', '.harness', '.deploy-manifest.json')
        run('write', target, filesList, '--commit=c', '--branch=b', `--dirty=${value}`)
        assert.equal(JSON.parse(readFileSync(target, 'utf8')).source.dirty, expected)
      })
    }

    test('--dirty 생략 → source.dirty = null', () => {
      const filesList = workPath('files.txt')
      writeFileSync(filesList, 'a\n', 'utf8')
      const target = workPath('out', '.harness', '.deploy-manifest.json')
      run('write', target, filesList, '--commit=c', '--branch=b')
      assert.equal(JSON.parse(readFileSync(target, 'utf8')).source.dirty, null)
    })
  })
})
