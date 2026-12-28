// check-root-drift.test.mjs — 루트 사본과 src/ 의 비교 시험 (node:test)
//
// Usage: node --test scripts/check-root-drift.test.mjs
//
// 시험마다 임시 저장소를 만들고 검사 스크립트와 매니페스트 헬퍼를 복사해 실행한다.
// 실제 저장소의 루트 사본은 추적되지 않아 CI 에 없으므로 읽지 않는다.
import { afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const HELPER = 'src/.harness/scripts/deploy-manifest.js'
const HELPER_PACKAGE = 'src/.harness/scripts/package.json'
const MANIFEST = '.harness/.deploy-manifest.json'
const SELF_SYNC = 'bash scripts/deploy-harness.sh'
const LEFTOVER_WARNING = /^Files removed from src\/ earlier may remain .*check them yourself\.$/m

// src/ 와 루트에 똑같이 두는 파일
const FILES = {
  'AGENTS.md': 'agents\n',
  'CLAUDE.md': 'claude\n',
  '.claude/agents/a.md': 'a\n',
  '.claude/agents/b.md': 'b\n',
  '.agents/skills/s/SKILL.md': 's\n',
}
const HELPER_FILES = ['.harness/scripts/deploy-manifest.js', '.harness/scripts/package.json']
const DEPLOYED = [...Object.keys(FILES), ...HELPER_FILES]

const permissionSkip = process.getuid?.() === 0 && 'root 는 파일 권한의 영향을 받지 않는다'

let dir

const at = (...parts) => join(dir, ...parts)

function put(rel, content) {
  mkdirSync(dirname(at(rel)), { recursive: true })
  writeFileSync(at(rel), content)
}

function putManifest(files) {
  put(MANIFEST, JSON.stringify({ manifest_version: 1, files }))
}

// 폴더나 파일의 권한을 없앤 채로 fn 을 실행한다. 정리할 수 있게 항상 되돌린다
function locked(rel, fn) {
  chmodSync(at(rel), 0o000)
  try {
    return fn()
  } finally {
    chmodSync(at(rel), 0o755)
  }
}

function run(args = [], options = {}) {
  const result = spawnSync(process.execPath, [at('scripts/check-root-drift.mjs'), ...args], {
    encoding: 'utf8',
    cwd: tmpdir(),
    ...options,
  })
  if (result.error) throw result.error
  return result
}

// --json 결과와 종료 코드. 출력은 JSON 한 줄이어야 한다
function check() {
  const { status, stdout, stderr } = run(['--json'])
  assert.match(stdout, /^[^\n]+\n$/, `stdout: ${stdout}\nstderr: ${stderr}`)
  return { status, ...JSON.parse(stdout) }
}

const NO_DRIFT = { total: 0, changed: 0, missing: 0, leftover: 0, examples: [] }
const NO_UNCHECKED = { total: 0, examples: [] }

// 다른 파일이 하나뿐이고 확인하지 못한 항목이 없다
function assertOnly(kind, path, notRegular = false) {
  assert.deepEqual(check(), {
    status: 1,
    drift: { ...NO_DRIFT, total: 1, [kind]: 1, examples: [{ kind, path, notRegular }] },
    unchecked: NO_UNCHECKED,
  })
}

function assertClean() {
  assert.deepEqual(check(), { status: 0, drift: NO_DRIFT, unchecked: NO_UNCHECKED })
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'root-drift-')))
  for (const rel of ['scripts/check-root-drift.mjs', HELPER, HELPER_PACKAGE]) {
    mkdirSync(dirname(at(rel)), { recursive: true })
    cpSync(join(REPO, rel), at(rel))
  }
  for (const [rel, content] of Object.entries(FILES)) {
    put(`src/${rel}`, content)
    put(rel, content)
  }
  for (const rel of HELPER_FILES) {
    mkdirSync(dirname(at(rel)), { recursive: true })
    cpSync(at('src', rel), at(rel))
  }
  putManifest(DEPLOYED)
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('차이 없음', () => {
  test('종료 코드 0과 한 줄 출력', () => {
    assertClean()
    const { status, stdout, stderr } = run()
    assert.equal(status, 0)
    assert.equal(stdout, 'Root copies match src/.\n')
    assert.equal(stderr, '')
  })

  test('src/ 에도 매니페스트에도 없는 루트 파일은 알리지 않는다', () => {
    put('.claude/agents/mine.md', 'mine\n')
    put('notes.md', 'mine\n')
    assertClean()
  })

  test('배포하지 않는 src/ 파일은 비교하지 않는다', () => {
    put('src/.graphifyinclude', 'x\n')
    put('src/.claude/sessions/a.jsonl', '{}\n')
    assertClean()
  })
})

describe('changed', () => {
  test('내용이 다르다', () => {
    put('.claude/agents/a.md', 'edited\n')
    assertOnly('changed', '.claude/agents/a.md')
  })

  test('루트 CLAUDE.md 만 다르다', () => {
    put('CLAUDE.md', 'edited\n')
    assertOnly('changed', 'CLAUDE.md')
  })

  test('실행 권한이 다르다', () => {
    chmodSync(at('.claude/agents/a.md'), 0o755)
    assertOnly('changed', '.claude/agents/a.md')
  })

  test('소유자가 아닌 사용자의 실행 권한만 다르다', () => {
    chmodSync(at('src/.claude/agents/a.md'), 0o755)
    chmodSync(at('.claude/agents/a.md'), 0o744)
    assertOnly('changed', '.claude/agents/a.md')
  })

  test('실행 권한이 아닌 권한의 차이는 알리지 않는다', () => {
    chmodSync(at('.claude/agents/a.md'), 0o600)
    assertClean()
  })

  test('루트 경로가 폴더다', () => {
    rmSync(at('.claude/agents/a.md'))
    mkdirSync(at('.claude/agents/a.md'))
    assertOnly('changed', '.claude/agents/a.md', true)
  })

  test('같은 내용의 파일을 가리키는 링크다', () => {
    rmSync(at('.claude/agents/a.md'))
    symlinkSync(at('src/.claude/agents/a.md'), at('.claude/agents/a.md'))
    assertOnly('changed', '.claude/agents/a.md', true)
  })

  test('상위 폴더가 같은 내용의 폴더를 가리키는 링크다', () => {
    renameSync(at('.agents/skills'), at('elsewhere'))
    symlinkSync(at('elsewhere'), at('.agents/skills'))
    assertOnly('changed', '.agents/skills/s/SKILL.md', true)
  })

  test('상위 폴더 자리에 일반 파일이 있다', () => {
    rmSync(at('.agents/skills'), { recursive: true })
    put('.agents/skills', 'file\n')
    assertOnly('changed', '.agents/skills/s/SKILL.md', true)
  })

  test('매니페스트에 없어도 src/ 에 있으면 비교한다', () => {
    putManifest(DEPLOYED.filter((rel) => rel !== 'CLAUDE.md'))
    put('CLAUDE.md', 'edited\n')
    assertOnly('changed', 'CLAUDE.md')
  })
})

test('헬퍼는 루트 사본이 아니라 src/ 의 것을 쓴다', () => {
  put('.harness/scripts/deploy-manifest.js', 'process.exit(9)\n')
  assertOnly('changed', '.harness/scripts/deploy-manifest.js')
})

describe('missing', () => {
  test('루트의 파일이 없다', () => {
    rmSync(at('.claude/agents/a.md'))
    assertOnly('missing', '.claude/agents/a.md')
  })

  test('상위 폴더부터 없다', () => {
    rmSync(at('.agents'), { recursive: true })
    assertOnly('missing', '.agents/skills/s/SKILL.md')
  })
})

describe('leftover', () => {
  const OLD = '.claude/old/x.md'

  beforeEach(() => {
    putManifest([...DEPLOYED, OLD])
    mkdirSync(at('.claude/old'))
  })

  test('파일이 남아 있다', () => {
    put(OLD, 'old\n')
    assertOnly('leftover', OLD)
  })

  test('링크가 남아 있다', () => {
    symlinkSync(at('CLAUDE.md'), at(OLD))
    assertOnly('leftover', OLD, true)
  })

  test('끊어진 링크가 남아 있다', () => {
    symlinkSync(at('nowhere'), at(OLD))
    assertOnly('leftover', OLD, true)
  })

  test('매니페스트에 같은 경로가 두 번 있어도 한 번만 센다', () => {
    put(OLD, 'old\n')
    putManifest([...DEPLOYED, OLD, OLD, OLD.replaceAll('/', '\\')])
    assertOnly('leftover', OLD)
  })

  test('그 경로가 폴더이면 알리지 않는다', () => {
    mkdirSync(at(OLD))
    assertClean()
  })

  test('아무것도 없으면 알리지 않는다', () => {
    assertClean()
    rmSync(at('.claude/old'), { recursive: true })
    assertClean()
  })

  test('상위 폴더가 링크이면 링크 너머의 파일을 알리지 않는다', () => {
    rmSync(at('.claude/old'), { recursive: true })
    put('elsewhere/x.md', 'mine\n')
    symlinkSync(at('elsewhere'), at('.claude/old'))
    assertClean()
  })
})

describe('매니페스트 문제', () => {
  // leftover 만 확인하지 못하고 changed 와 missing 은 계속 비교한다
  function assertManifestUnchecked(reason) {
    put('CLAUDE.md', 'edited\n')
    rmSync(at('.claude/agents/a.md'))
    const result = check()
    assert.equal(result.status, 1)
    assert.deepEqual([result.drift.changed, result.drift.missing, result.drift.leftover], [1, 1, 0])
    assert.equal(result.unchecked.total, 1)
    assert.equal(result.unchecked.examples[0].path, MANIFEST)
    assert.match(result.unchecked.examples[0].reason, reason)
  }

  test('파일이 없다', () => {
    rmSync(at(MANIFEST))
    assertManifestUnchecked(/not found/)
  })

  for (const [name, content, reason] of [
    ['JSON 손상', '{ broken', /not valid JSON/],
    ['최상위가 null', 'null', /not an array/],
    ['files 가 없음', '{}', /not an array/],
    ['files 가 배열이 아님', '{"files":"CLAUDE.md"}', /not an array/],
  ]) {
    test(name, () => {
      put(MANIFEST, content)
      assertManifestUnchecked(reason)
    })
  }

  for (const [name, entry] of [
    ['문자열이 아닌 항목', 42],
    ['절대 경로', '/etc/passwd'],
    ['..', '.claude/../../x'],
    ['줄바꿈', '.claude/a\nb'],
  ]) {
    test(name, () => {
      putManifest([...DEPLOYED, entry])
      assertManifestUnchecked(/invalid entry/)
    })
  }

  test('다른 파일을 가리키는 링크이면 그 내용을 읽지 않는다', () => {
    renameSync(at(MANIFEST), at('elsewhere.json'))
    symlinkSync(at('elsewhere.json'), at(MANIFEST))
    assertManifestUnchecked(/not a regular file/)
  })

  test('상위 폴더가 링크이면 링크 너머의 매니페스트를 읽지 않는다', () => {
    put('old.md', 'old\n')
    putManifest([...DEPLOYED, 'old.md'])
    renameSync(at('.harness'), at('elsewhere'))
    symlinkSync(at('elsewhere'), at('.harness'))
    const { drift, unchecked } = check()
    assert.equal(drift.leftover, 0)
    assert.deepEqual(unchecked, { total: 1, examples: [{ path: MANIFEST, reason: 'not a regular file' }] })
  })

  test('손상된 항목이 있으면 다른 항목의 leftover 도 판정하지 않는다', () => {
    put('.claude/old.md', 'old\n')
    putManifest([...DEPLOYED, '.claude/old.md', '/etc/passwd'])
    const result = check()
    assert.equal(result.status, 2)
    assert.deepEqual(result.drift, NO_DRIFT)
  })

  test('제외 규칙에 걸리는 항목만 있으면 정상이다', () => {
    put('.claude/sessions/a.jsonl', '{}\n')
    put('.graphifyinclude', 'mine\n')
    putManifest(['.claude/sessions/a.jsonl', '.graphifyinclude'])
    assertClean()
  })

  test('read-files 가 실패하면 leftover 를 확인하지 못한 항목으로 남긴다', () => {
    // list-src 는 그대로 두고 read-files 만 실패하는 헬퍼
    renameSync(at(HELPER), at('src/.harness/scripts/real.js'))
    put(HELPER, "if (process.argv[2] === 'read-files') { console.error('boom'); process.exit(3) }\nawait import('./real.js')\n")
    cpSync(at(HELPER), at('.harness/scripts/deploy-manifest.js'))
    cpSync(at('src/.harness/scripts/real.js'), at('.harness/scripts/real.js'))
    const result = check()
    assert.equal(result.status, 2)
    assert.deepEqual(result.unchecked.examples, [{ path: MANIFEST, reason: 'read-files failed: boom' }])
  })

  // 같은 조건이 두 파일에 있으므로 같은 입력으로 판정을 비교한다
  test('의심 경로 판정이 read-files 와 같다', () => {
    const entries = [
      'ok.md', '.claude/a b.md', '.claude\\a.md', 'a..b/c', '..a/b', 'a/b..', '.', './a', 'a//b', 'a\tb', 'a\u001bb',
      '/abs', '\\abs', '..', '../a', 'a/..', 'a/../b', 'a\\..\\b', '..\\a', 'a\0b', 'a\nb', 'a\rb',
    ]
    const verdicts = entries.map((entry) => {
      putManifest([entry])
      const helper = spawnSync(process.execPath, [at(HELPER), 'read-files', at(MANIFEST)], { encoding: 'utf8' })
      const suspicious = helper.stderr.includes('suspicious path')
      assert.equal(check().unchecked.total === 1, suspicious, JSON.stringify(entry))
      return suspicious
    })
    assert.ok(verdicts.includes(true) && verdicts.includes(false))
  })
})

describe('읽지 못하는 경로', { skip: permissionSkip }, () => {
  test('src/ 의 하위 폴더: 비교하지 않고 src/ 목록 하나만 남긴다', () => {
    put('CLAUDE.md', 'edited\n')
    rmSync(at(MANIFEST))
    const result = locked('src/.claude/agents', check)
    assert.equal(result.status, 2)
    assert.deepEqual(result.drift, NO_DRIFT)
    assert.equal(result.unchecked.total, 1)
    assert.equal(result.unchecked.examples[0].path, 'src/')
    assert.match(result.unchecked.examples[0].reason, /^list-src failed: .*EACCES/)
  })

  for (const [name, target, paths] of [
    ['src/ 의 파일', 'src/.claude/agents/a.md', ['src/.claude/agents/a.md']],
    ['루트의 파일', '.claude/agents/a.md', ['.claude/agents/a.md']],
    ['루트의 상위 폴더', '.claude/agents', ['.claude/agents/a.md', '.claude/agents/b.md']],
  ]) {
    test(`${name}: 그 경로만 남기고 나머지를 비교한다`, () => {
      assert.equal(locked(target, check).status, 2)
      put('CLAUDE.md', 'edited\n')
      const result = locked(target, check)
      assert.equal(result.status, 1)
      assert.deepEqual(result.drift.examples, [{ kind: 'changed', path: 'CLAUDE.md', notRegular: false }])
      assert.deepEqual(result.unchecked.examples.map((item) => item.path), paths)
      for (const item of result.unchecked.examples) assert.match(item.reason, /EACCES/)
    })
  }

  test('이전 매니페스트에만 있는 경로의 상위 폴더: 그 경로를 남긴다', () => {
    put('.claude/old/x.md', 'old\n')
    putManifest([...DEPLOYED, '.claude/old/x.md'])
    const result = locked('.claude/old', check)
    assert.equal(result.status, 2)
    assert.deepEqual(result.unchecked.examples, [{ path: '.claude/old/x.md', reason: 'cannot be read (EACCES)' }])
  })

  test('매니페스트', () => {
    const result = locked(MANIFEST, check)
    assert.equal(result.status, 2)
    assert.equal(result.unchecked.examples[0].path, MANIFEST)
    assert.match(result.unchecked.examples[0].reason, /EACCES/)
  })

  test('매니페스트를 확인하지 못한 항목의 맨 앞에 둔다', () => {
    rmSync(at(MANIFEST))
    const result = locked('.claude/agents', check)
    assert.deepEqual(result.unchecked.examples.map((item) => item.path), [
      MANIFEST, '.claude/agents/a.md', '.claude/agents/b.md',
    ])
  })
})

describe('오류', () => {
  test('예상하지 못한 오류는 종료 코드 2이고 stdout 에 결과를 내지 않는다', () => {
    const preload = `import cp from 'node:child_process'
      import { syncBuiltinESMExports } from 'node:module'
      cp.spawnSync = () => { throw new Error('boom') }
      syncBuiltinESMExports()`
    const env = { ...process.env, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(preload)}` }
    const { status, stdout, stderr } = run(['--json'], { env })
    assert.equal(status, 2)
    assert.equal(stdout, '')
    assert.equal(stderr, 'check-root-drift: boom\n')
  })

  test('알 수 없는 인자는 종료 코드 2', () => {
    const { status, stderr } = run(['--jsn'])
    assert.equal(status, 2)
    assert.match(stderr, /Usage: node scripts\/check-root-drift\.mjs \[--json\]/)
  })
})

describe('출력', () => {
  test('종류별 개수와 이름, 맞추는 명령을 적는다', () => {
    put('CLAUDE.md', 'edited\n')
    rmSync(at('.claude/agents/a.md'))
    put('.claude/old.md', 'old\n')
    putManifest([...DEPLOYED, '.claude/old.md'])
    const { status, stdout } = run()
    assert.equal(status, 1)
    assert.match(stdout, /^3 root path\(s\) differ from src\/ \(changed: 1, missing: 1, leftover: 1\)\n/)
    for (const line of ['  changed: CLAUDE.md', '  missing: .claude/agents/a.md', '  leftover: .claude/old.md']) {
      assert.ok(stdout.split('\n').includes(line), stdout)
    }
    assert.ok(stdout.includes(SELF_SYNC))
    assert.ok(!stdout.includes('not a regular file'))
    assert.ok(!stdout.includes('could not be checked'))
    assert.doesNotMatch(stdout, LEFTOVER_WARNING)
  })

  test('일반 파일이 아닌 경로를 먼저 적고 직접 확인하라고 안내한다', () => {
    put('.agents/skills/s/SKILL.md', 'edited\n')
    rmSync(at('CLAUDE.md'))
    symlinkSync(at('src/CLAUDE.md'), at('CLAUDE.md'))
    const lines = run().stdout.split('\n')
    assert.equal(lines[1], '  changed: CLAUDE.md (not a regular file)')
    assert.ok(lines.some((line) => /check .* yourself/i.test(line)), lines.join('\n'))
  })

  test('확인하지 못한 항목만 있으면 같다고 적지 않는다', () => {
    rmSync(at(MANIFEST))
    const { status, stdout } = run()
    assert.equal(status, 2)
    assert.match(stdout, /^1 item\(s\) could not be checked\n {2}\.harness\/\.deploy-manifest\.json: .+\n/)
    assert.ok(!stdout.includes('match'))
    assert.ok(stdout.includes(`To recreate the manifest, run: ${SELF_SYNC}`))
    assert.match(stdout, LEFTOVER_WARNING)
  })

  test('다른 파일과 매니페스트 문제가 함께 있으면 명령은 한 번만 적고 옛 파일을 안내한다', () => {
    put('CLAUDE.md', 'edited\n')
    rmSync(at(MANIFEST))
    const { status, stdout } = run()
    assert.equal(status, 1)
    assert.equal(stdout.split(SELF_SYNC).length, 2)
    assert.match(stdout, LEFTOVER_WARNING)
  })

  test('다른 파일은 5개까지만 적고 전체 개수는 그대로다', () => {
    for (let i = 0; i < 6; i++) put(`src/.claude/many/${i}.md`, 'x\n')
    const { drift } = check()
    assert.equal(drift.total, 6)
    assert.equal(drift.missing, 6)
    assert.equal(drift.examples.length, 5)
    const { stdout } = run()
    assert.equal(stdout.match(/^ {2}missing: /gm).length, 5)
    assert.ok(stdout.includes('  ... and 1 more\n'))
  })

  test('5개 제한에 걸려도 일반 파일이 아닌 경로를 보여 준다', () => {
    for (let i = 0; i < 6; i++) put(`src/.agents/many/${i}.md`, 'x\n')
    putManifest([...DEPLOYED, 'old-link'])
    symlinkSync(at('nowhere'), at('old-link'))
    assert.deepEqual(check().drift.examples[0], { kind: 'leftover', path: 'old-link', notRegular: true })
  })

  test('확인하지 못한 항목은 3개까지만 적고 전체 개수는 그대로다', { skip: permissionSkip }, () => {
    for (let i = 0; i < 2; i++) put(`src/.claude/agents/c${i}.md`, 'x\n')
    const { json, text } = locked('.claude/agents', () => ({ json: check(), text: run().stdout }))
    assert.equal(json.unchecked.total, 4)
    assert.equal(json.unchecked.examples.length, 3)
    assert.match(text, /^4 item\(s\) could not be checked\n( {2}\S+: .+\n){3} {2}\.\.\. and 1 more\n/)
  })

  // 매니페스트는 편집할 수 있는 파일이다. 이름에 든 제어 문자를 터미널에 그대로 내지 않는다
  test('이름의 제어 문자를 그대로 출력하지 않는다', () => {
    put('.claude/old\u001b[31m.md', 'old\n')
    putManifest([...DEPLOYED, '.claude/old\u001b[31m.md'])
    assert.equal(check().drift.examples[0].path, '.claude/old?[31m.md')
    assert.ok(!run().stdout.includes('\u001b'))
  })

  test('보이지 않는 글자와 방향을 바꾸는 글자도 그대로 출력하지 않는다', () => {
    const name = '.claude/\u202ea\u200bb\u2028c\u{e0041}d\ufe0fe\u3164한글.md'
    put(name, 'old\n')
    putManifest([...DEPLOYED, name])
    assert.equal(check().drift.examples[0].path, '.claude/?a?b?c?d?e?한글.md')
  })

  test('src/ 의 이름에 줄바꿈이 있으면 저장소 밖을 비교하지 않고 src/ 목록을 확인하지 못했다고 남긴다', () => {
    put('src/.claude/a\n../outside', 'x\n')
    const { status, drift, unchecked } = check()
    assert.equal(status, 2)
    assert.equal(drift.total, 0)
    assert.equal(unchecked.total, 1)
    assert.equal(unchecked.examples[0].path, 'src/')
    assert.match(unchecked.examples[0].reason, /line break/)
  })
})
