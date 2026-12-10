// prettier-format.test.js — prettier 훅 실행 방식(셸 미사용·win32 npx-cli 직접 실행) 검증
import { test, describe, before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, realpathSync, mkdtempSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { buildPrettierInvocation, findPrettierBin, findPrettierConfigDir } from './prettier-format.js'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'prettier-format.js')
const META_NAME = 'a b&c;d$e.ts'

// 부모 세션에서 상속된 CLAUDE_PROJECT_DIR을 지운 환경
function baseEnv() {
  const { CLAUDE_PROJECT_DIR: _omit, ...rest } = process.env
  return rest
}

function postToolUse(cwd, filePath, toolName = 'Edit') {
  return JSON.stringify({
    session_id: 'sess-1',
    transcript_path: '/tmp/transcript.jsonl',
    cwd,
    permission_mode: 'default',
    hook_event_name: 'PostToolUse',
    tool_name: toolName,
    tool_input: { file_path: filePath },
    tool_response: { filePath, success: true },
    tool_use_id: 'toolu_01',
  })
}

function runHook(cwd, input, env = {}) {
  const result = spawnSync(process.execPath, [HOOK], {
    cwd, input, env: { ...baseEnv(), ...env }, encoding: 'utf8', timeout: 60000,
  })
  if (result.error) throw result.error
  return result
}

describe('buildPrettierInvocation', () => {
  test('node로 prettier bin JS 파일을 직접 실행한다(npx·셸 없음)', () => {
    const inv = buildPrettierInvocation({ execPath: '/usr/local/bin/node', binPath: '/p/node_modules/prettier/bin.cjs', filePath: 'src/x.ts' })
    assert.deepEqual(inv, { command: '/usr/local/bin/node', args: ['/p/node_modules/prettier/bin.cjs', '--write', 'src/x.ts'] })
  })

  test('셸 메타문자 파일명은 이어 붙지 않고 args 원소 하나로 전달', () => {
    const inv = buildPrettierInvocation({ execPath: process.execPath, binPath: '/b.cjs', filePath: META_NAME })
    assert.equal(inv.args.at(-1), META_NAME)
    assert.equal(inv.args.filter(a => a.includes(META_NAME)).length, 1)
  })
})

describe('findPrettierBin', () => {
  let root
  afterEach(() => { if (root) rmSync(root, { recursive: true, force: true }) })

  function fakePrettier(dir, bin = { prettier: 'bin/prettier.cjs' }) {
    mkdirSync(join(dir, 'node_modules/prettier/bin'), { recursive: true })
    writeFileSync(join(dir, 'node_modules/prettier/package.json'), JSON.stringify({ name: 'prettier', bin }))
    writeFileSync(join(dir, 'node_modules/prettier/bin/prettier.cjs'), '')
  }

  test('설정 디렉토리부터 stopDir까지 node_modules/prettier의 bin 파일을 찾는다', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-bin-')))
    mkdirSync(join(root, 'pkg'), { recursive: true })
    fakePrettier(root)
    assert.equal(findPrettierBin(join(root, 'pkg'), root), join(root, 'node_modules/prettier/bin/prettier.cjs'))
  })

  test('bin이 문자열이어도 찾는다', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-bin-')))
    fakePrettier(root, 'bin/prettier.cjs')
    assert.equal(findPrettierBin(root, root), join(root, 'node_modules/prettier/bin/prettier.cjs'))
  })

  test('stopDir 위의 node_modules/prettier는 쓰지 않는다', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-bin-')))
    mkdirSync(join(root, 'repo'), { recursive: true })
    fakePrettier(root)
    assert.equal(findPrettierBin(join(root, 'repo'), join(root, 'repo')), null)
  })

  test('bin이 node_modules 밖을 가리키면 null', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-bin-')))
    fakePrettier(root, { prettier: '../../../evil.cjs' })
    writeFileSync(join(root, 'evil.cjs'), '')
    assert.equal(findPrettierBin(root, root), null)
  })
})

describe('findPrettierConfigDir', () => {
  let root
  afterEach(() => { if (root) rmSync(root, { recursive: true, force: true }) })

  test('파일 디렉토리부터 위로 가장 가까운 설정 디렉토리를 찾는다', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-cfg-')))
    mkdirSync(join(root, 'pkg/src'), { recursive: true })
    writeFileSync(join(root, '.prettierrc'), '{}')
    writeFileSync(join(root, 'pkg/prettier.config.js'), '')
    assert.equal(findPrettierConfigDir(join(root, 'pkg/src'), root), join(root, 'pkg'))
  })

  test('stopDir 위로는 찾지 않는다', () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-cfg-')))
    mkdirSync(join(root, 'pkg/src'), { recursive: true })
    writeFileSync(join(root, '.prettierrc'), '{}')
    assert.equal(findPrettierConfigDir(join(root, 'pkg/src'), join(root, 'pkg')), null)
  })
})

// 통합: 인자를 파일로 기록하는 가짜 prettier 를 로컬 설치하고 훅을 실제로 실행한다.
describe('hook integration (fake prettier)', () => {
  let base
  let project
  let skipReason = ''

  before(() => {
    base = join(realpathSync(tmpdir()), `prettier-hook-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    const fake = join(base, 'fake-prettier')
    project = join(base, 'project')
    mkdirSync(fake, { recursive: true })
    mkdirSync(project, { recursive: true })
    writeFileSync(join(fake, 'package.json'), JSON.stringify({
      name: 'prettier', version: '0.0.0-fake', bin: { prettier: 'bin.js' },
    }))
    writeFileSync(join(fake, 'bin.js'), [
      '#!/usr/bin/env node',
      "const fs = require('fs')",
      "fs.writeFileSync(require('path').join(process.cwd(), 'prettier-args.json'), JSON.stringify(process.argv.slice(2)))",
      "if (process.env.FAKE_PRETTIER_NOISE) { process.stdout.write('FAKE-PRETTIER-OUT'); process.stderr.write('FAKE-PRETTIER-ERR') }",
    ].join('\n'))
    writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'proj', version: '1.0.0', private: true }))
    writeFileSync(join(project, '.prettierrc'), '{}\n')
    // npm 을 셸 없이 실행한다 (임시 경로에 공백이 있어도 인자가 깨지지 않도록 npm-cli.js 직접 실행).
    const npmCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
    const npmCmd = existsSync(npmCli) ? [process.execPath, [npmCli]] : ['npm', []]
    const npm = spawnSync(npmCmd[0], [...npmCmd[1], 'install', '--offline', '--no-save', '--no-audit', '--no-fund', '--install-links', fake], {
      cwd: project, encoding: 'utf8', timeout: 120000,
    })
    if (npm.error || npm.status !== 0) {
      skipReason = `npm install 불가: ${npm.error?.message || npm.stderr}`
    }
    // 루트 밖 파일은 그 파일의 git 저장소 안에서만 설정을 찾으므로 project를 저장소로 만든다(worktree 흉내)
    execFileSync('git', ['init', '-q'], { cwd: project, stdio: 'ignore' })
  })

  after(() => {
    if (base) rmSync(base, { recursive: true, force: true })
  })

  test('메타문자 파일명이 그대로 전달되고 부수 명령이 실행되지 않는다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const target = join(project, META_NAME)
    writeFileSync(target, 'const x=1\n')
    const before = new Set(readdirSync(project))
    const run = runHook(project, postToolUse(project, target))
    assert.equal(run.status, 0, 'hook 은 항상 exit 0')
    assert.equal(run.stdout, '')
    const argsFile = join(project, 'prettier-args.json')
    assert.ok(existsSync(argsFile), 'prettier 가 실행되지 않음')
    assert.deepEqual(JSON.parse(readFileSync(argsFile, 'utf8')), ['--write', target])
    const added = readdirSync(project).filter(n => !before.has(n))
    assert.deepEqual(added, ['prettier-args.json'], `예상 밖 파일 생성: ${added}`)
  })

  // win32 에서는 npm exec 가 prettier.cmd 를 cmd.exe 로 실행하므로 cmd 메타문자(%VAR% ^ ! 괄호)도 확인한다.
  test('cmd 메타문자 파일명(%PATH% ^ ! 괄호)도 그대로 전달', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    const name = 'x%PATH%^!(y).ts'
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const target = join(project, name)
    writeFileSync(target, 'const x=1\n')
    const before = new Set(readdirSync(project))
    const run = runHook(project, postToolUse(project, target, 'Write'))
    assert.equal(run.status, 0)
    assert.equal(run.stdout, '')
    assert.deepEqual(JSON.parse(readFileSync(join(project, 'prettier-args.json'), 'utf8')), ['--write', target])
    const added = readdirSync(project).filter(n => !before.has(n))
    assert.deepEqual(added, ['prettier-args.json'], `예상 밖 파일 생성: ${added}`)
  })

  // '-' 로 시작하는 경로는 prettier 옵션(--plugin 등)으로 해석되어 임의 JS 로드가 가능하므로 거부한다.
  test("'-' 로 시작하는 파일 경로(옵션 주입)는 prettier 를 실행하지 않고 exit 0", (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const run = runHook(project, postToolUse(project, '--plugin=./evil.js'))
    assert.equal(run.status, 0)
    assert.equal(existsSync(join(project, 'prettier-args.json')), false, 'prettier 가 옵션 주입 값으로 실행됨')
  })

  test('지원하지 않는 확장자는 prettier 를 실행하지 않고 exit 0', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    writeFileSync(join(project, 'notes.md'), '# x\n')
    const run = runHook(project, postToolUse(project, join(project, 'notes.md')))
    assert.equal(run.status, 0)
    assert.equal(existsSync(join(project, 'prettier-args.json')), false)
  })

  test('정상 파일(ok.ts)은 절대 경로로 포맷하고 stdout은 비어 있다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const target = join(project, 'ok.ts')
    writeFileSync(target, 'const x=1\n')
    const run = runHook(project, postToolUse(project, target))
    assert.equal(run.status, 0)
    assert.equal(run.stdout, '')
    assert.deepEqual(JSON.parse(readFileSync(join(project, 'prettier-args.json'), 'utf8')), ['--write', target])
  })

  test('설정이 상위 디렉토리에만 있으면 그 디렉토리에서 prettier를 실행한다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const sub = join(project, 'sub/deep')
    mkdirSync(sub, { recursive: true })
    const target = join(sub, 'x.ts')
    writeFileSync(target, 'const x=1\n')
    // 상대 file_path + 하위 cwd: cwd 기준으로 절대화하고, 설정 디렉토리(project)가 실행 디렉토리가 된다
    const run = runHook(sub, postToolUse(sub, 'x.ts'), { CLAUDE_PROJECT_DIR: project })
    assert.equal(run.status, 0)
    assert.ok(existsSync(join(project, 'prettier-args.json')), 'prettier 실행 디렉토리가 설정 디렉토리가 아님')
    assert.equal(existsSync(join(sub, 'prettier-args.json')), false)
    assert.deepEqual(JSON.parse(readFileSync(join(project, 'prettier-args.json'), 'utf8')), ['--write', target])
  })

  test('편집 파일이 CLAUDE_PROJECT_DIR 밖(worktree)이면 파일 쪽 설정 디렉토리에서 실행한다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const mainRoot = join(base, 'main-root')
    mkdirSync(mainRoot, { recursive: true })
    const target = join(project, 'wt.ts')
    writeFileSync(target, 'const x=1\n')
    const run = runHook(mainRoot, postToolUse(mainRoot, target), { CLAUDE_PROJECT_DIR: mainRoot })
    assert.equal(run.status, 0)
    assert.deepEqual(JSON.parse(readFileSync(join(project, 'prettier-args.json'), 'utf8')), ['--write', target])
    assert.equal(existsSync(join(mainRoot, 'prettier-args.json')), false)
  })

  test('편집 파일이 CLAUDE_PROJECT_DIR 밖이고 git 저장소가 아니면 상위 설정이 있어도 실행하지 않는다', (t) => {
    if (process.platform === 'win32') {
      t.skip('symlink 권한')
      return
    }
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    const mainRoot = join(base, 'main-root')
    mkdirSync(mainRoot, { recursive: true })
    // git 저장소가 아닌 shared에 설정과 실행 가능한 (가짜) prettier를 두고, 그 아래 디렉토리의 파일을 편집한다.
    // 예전처럼 파일 시스템 루트까지 찾았다면 shared에서 prettier가 실행되어 인자 파일이 남는다.
    const shared = join(base, 'shared')
    mkdirSync(join(shared, 'plain'), { recursive: true })
    writeFileSync(join(shared, '.prettierrc'), '{}\n')
    writeFileSync(join(shared, 'package.json'), JSON.stringify({ name: 'shared', version: '1.0.0', private: true }))
    symlinkSync(join(project, 'node_modules'), join(shared, 'node_modules'))
    const target = join(shared, 'plain/x.ts')
    writeFileSync(target, 'const x=1\n')
    const run = runHook(mainRoot, postToolUse(mainRoot, target), { CLAUDE_PROJECT_DIR: mainRoot })
    assert.equal(run.status, 0)
    assert.equal(run.stdout, '')
    assert.equal(existsSync(join(shared, 'prettier-args.json')), false)
  })

  test('탐색 범위(git 저장소 최상위) 위의 node_modules/prettier는 실행하지 않는다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    // outer에 가짜 prettier가 설치돼 있고, 그 아래 git 저장소 repo에는 설정만 있다.
    // npx처럼 위로 올라가 실행 파일을 고르면 repo에 인자 파일이 남는다.
    const outer = join(base, 'outer')
    const repo = join(outer, 'repo')
    mkdirSync(repo, { recursive: true })
    symlinkSync(join(project, 'node_modules'), join(outer, 'node_modules'), 'junction')
    writeFileSync(join(repo, '.prettierrc'), '{}\n')
    execFileSync('git', ['init', '-q'], { cwd: repo, stdio: 'ignore' })
    const target = join(repo, 'x.ts')
    writeFileSync(target, 'const x=1\n')
    const mainRoot = join(base, 'main-root-2')
    mkdirSync(mainRoot, { recursive: true })
    const run = runHook(mainRoot, postToolUse(mainRoot, target), { CLAUDE_PROJECT_DIR: mainRoot })
    assert.equal(run.status, 0)
    assert.equal(existsSync(join(repo, 'prettier-args.json')), false)
  })

  test('프로젝트 루트 아래 파일도 루트 위의 node_modules/prettier는 실행하지 않는다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    const outer = join(base, 'outer-root')
    const proj = join(outer, 'proj')
    mkdirSync(proj, { recursive: true })
    symlinkSync(join(project, 'node_modules'), join(outer, 'node_modules'), 'junction')
    writeFileSync(join(proj, '.prettierrc'), '{}\n')
    const target = join(proj, 'x.ts')
    writeFileSync(target, 'const x=1\n')
    const run = runHook(proj, postToolUse(proj, target), { CLAUDE_PROJECT_DIR: proj })
    assert.equal(run.status, 0)
    assert.equal(existsSync(join(proj, 'prettier-args.json')), false)
  })

  test('prettier의 stdout·stderr는 훅 출력에 나오지 않는다', (t) => {
    if (skipReason) {
      t.skip(skipReason)
      return
    }
    rmSync(join(project, 'prettier-args.json'), { force: true })
    const target = join(project, 'noisy.ts')
    writeFileSync(target, 'const x=1\n')
    const run = runHook(project, postToolUse(project, target), { FAKE_PRETTIER_NOISE: '1' })
    assert.equal(run.status, 0)
    assert.ok(existsSync(join(project, 'prettier-args.json')), 'prettier 가 실행되지 않음')
    assert.equal(run.stdout.includes('FAKE-PRETTIER'), false)
    assert.equal(run.stderr.includes('FAKE-PRETTIER'), false)
  })
})

// fake prettier 설치 결과(skipReason)와 무관하게 실행되는 입력 가드
describe('input guard', () => {
  let dir
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }) })

  for (const [label, input] of [['빈 stdin', ''], ['깨진 JSON', '{"tool_input":']]) {
    test(`${label}이면 출력 없이 exit 0`, () => {
      dir = realpathSync(mkdtempSync(join(tmpdir(), 'prettier-guard-')))
      const run = runHook(dir, input)
      assert.equal(run.status, 0)
      assert.equal(run.stdout, '')
    })
  }
})
