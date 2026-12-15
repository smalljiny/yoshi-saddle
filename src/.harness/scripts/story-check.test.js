// story-check.test.js — snapshot·verify(spec 3.3 기준선·보고서 대조) 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, rmSync, renameSync, symlinkSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import {
  makeRepo, removeRepo, write, readJson, exists, writePlan, report, writeReport, run, args,
  snapshot, verify, codes, contractExample, git, REPORTS_DIR, PLAN_PATH,
} from './story-check-fixture.js'
import {
  parseStatusZ, workingState, changedPaths, currentChanges, VERIFY_CODES, parsePlanStory, isSensitivePath,
} from './story-check-lib.js'

const TASKS = ['T2.1', 'T2.2']
const doneTasks = (ids = TASKS) => ids.map(id => ({ id, done: true, evidence: `${id} done` }))

describe('snapshot', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  test('records untracked, staged, modified paths with blob hashes and deleted marker', () => {
    write(root, 'notes.txt', 'untracked\n')
    write(root, 'src/keep.js', 'changed\n')
    git(root, 'add', 'src/keep.js')
    write(root, 'README.md', '# modified\n')
    rmSync(join(root, 'src/old.js'))
    const { code, out } = snapshot(root, 'S2')
    assert.equal(code, 0)
    assert.equal(out.ok, true)
    assert.match(out.attempt, /^\d{8}T\d{6}Z-[0-9a-f]{4}$/)
    const base = readJson(root, `${REPORTS_DIR}/S2.baseline.json`)
    assert.equal(base.attempt, out.attempt)
    assert.equal(base.story, 'S2')
    const hashOf = p => git(root, 'hash-object', '--', p).trim()
    assert.deepEqual(base.files['notes.txt'], { xy: '??', staged: false, hash: hashOf('notes.txt') })
    assert.deepEqual(base.files['src/keep.js'], { xy: 'M ', staged: true, hash: hashOf('src/keep.js') })
    assert.deepEqual(base.files['README.md'], { xy: ' M', staged: false, hash: hashOf('README.md') })
    assert.deepEqual(base.files['src/old.js'], { xy: ' D', staged: false, hash: 'deleted' })
    assert.equal(Object.keys(base.files).length, 4)
  })

  test('moves previous attempt files into attempts/<id>-<previous attempt>/', () => {
    const first = snapshot(root, 'S2').out.attempt
    writeReport(root, 'S2', report('S2', first))
    for (const kind of ['verified', 'final', 'precommit']) {
      write(root, `${REPORTS_DIR}/S2.${kind}.json`, JSON.stringify({ attempt: first }))
    }
    const { out } = snapshot(root, 'S2')
    assert.notEqual(out.attempt, first)
    const moved = readdirSync(join(root, REPORTS_DIR, 'attempts', `S2-${first}`)).sort()
    assert.deepEqual(moved, ['S2.baseline.json', 'S2.final.json', 'S2.json', 'S2.precommit.json', 'S2.verified.json'])
    assert.equal(exists(root, `${REPORTS_DIR}/S2.json`), false)
    assert.equal(readJson(root, `${REPORTS_DIR}/S2.baseline.json`).attempt, out.attempt)
  })

  test('rejects a malformed story id with non-zero exit and one JSON line', () => {
    const { code, out } = run(root, args('snapshot', '../S2'))
    assert.notEqual(code, 0)
    assert.equal(out.ok, false)
  })
})

describe('status parser', () => {
  test('splits R and C records into new and old path without shifting record boundaries', () => {
    const entries = parseStatusZ('R  src/new.js\0src/old.js\0 M src/other.js\0C  a/copy.js\0a/orig.js\0')
    assert.deepEqual(entries.map(e => e.path), ['src/new.js', 'src/old.js', 'src/other.js', 'a/copy.js', 'a/orig.js'])
    assert.equal(entries.find(e => e.path === 'src/other.js').xy, ' M')
  })

  test('workingState reads status with --no-renames and hashes files', () => {
    const root = makeRepo()
    try {
      write(root, 'src/keep.js', 'edited\n')
      const state = workingState(root)
      assert.deepEqual(Object.keys(state), ['src/keep.js'])
      assert.equal(state['src/keep.js'].hash, git(root, 'hash-object', '--', 'src/keep.js').trim())
    } finally {
      removeRepo(root)
    }
  })
})

describe('verify', () => {
  let root
  let attempt
  // 기본: tdd Story 2(T2.1·T2.2), src/foo.js·src/foo.test.js 생성, 보고서가 둘을 적음
  const setup = ({ type = 'tdd', tasks = TASKS } = {}) => {
    writePlan(root, [{ n: 1, type: 'config', tasks: ['T1.1'] }, { n: 2, type, tasks }])
    attempt = snapshot(root, 'S2').out.attempt
  }
  const goodChange = () => {
    write(root, 'src/foo.js', 'export const foo = 1\n')
    write(root, 'src/foo.test.js', 'test\n')
  }
  const goodReport = (overrides = {}) => report('S2', attempt, {
    tasks: doneTasks(), changedFiles: ['src/foo.js', 'src/foo.test.js'], ...overrides,
  })

  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  test('passes and writes verified.json with attempt and per-path hashes', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport())
    const { code, out } = verify(root, 'S2')
    assert.equal(code, 0)
    assert.deepEqual(out, { ok: true, problems: [] })
    const verified = readJson(root, `${REPORTS_DIR}/S2.verified.json`)
    assert.equal(verified.attempt, attempt)
    assert.deepEqual(Object.keys(verified.files).sort(), ['src/foo.js', 'src/foo.test.js'])
    assert.equal(verified.files['src/foo.js'], git(root, 'hash-object', '--', 'src/foo.js').trim())
  })

  test('the contract example report passes for a tdd Story 2 with T2.1', () => {
    setup({ tasks: ['T2.1'] })
    goodChange()
    writeReport(root, 'S2', { ...contractExample(), attempt })
    const { out } = verify(root, 'S2')
    assert.deepEqual(out, { ok: true, problems: [] })
  })

  test('report-missing', () => {
    setup()
    goodChange()
    const { code, out } = verify(root, 'S2')
    assert.equal(code, 0)
    assert.equal(out.ok, false)
    assert.deepEqual(codes(out), ['report-missing'])
    assert.equal(exists(root, `${REPORTS_DIR}/S2.verified.json`), false)
  })

  test('schema: unparsable JSON', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', '{ not json')
    assert.deepEqual(codes(verify(root, 'S2').out), ['schema'])
  })

  test('schema: missing field', () => {
    setup()
    goodChange()
    const { tasks, ...rest } = goodReport()
    writeReport(root, 'S2', rest)
    assert.deepEqual(codes(verify(root, 'S2').out), ['schema'])
  })

  test('schema: schema version other than 1', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ schema: 2 }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['schema'])
  })

  test('schema: failed result without failureReason', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ result: 'failed', failureReason: '' }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['schema'])
  })

  test('story-mismatch', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ story: 'S3' }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['story-mismatch'])
  })

  test('attempt-mismatch: report from a previous attempt', () => {
    setup()
    const previous = attempt
    attempt = snapshot(root, 'S2').out.attempt  // 새 시도
    goodChange()
    writeReport(root, 'S2', goodReport({ attempt: previous }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['attempt-mismatch'])
  })

  test('reported-failure carries failureReason as detail', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({
      result: 'failed', failureReason: 'tests stay red', tasks: [{ id: 'T2.1', done: true, evidence: 'e' }, { id: 'T2.2', done: false, evidence: 'red' }],
    }))
    const { out } = verify(root, 'S2')
    assert.deepEqual(codes(out), ['reported-failure'])
    assert.equal(out.problems[0].detail, 'tests stay red')
  })

  test('task-missing names the missing Task ID', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ tasks: doneTasks(['T2.1']) }))
    const { out } = verify(root, 'S2')
    assert.deepEqual(out.problems, [{ code: 'task-missing', detail: 'T2.2' }])
  })

  test('task-unknown names the extra Task ID', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ tasks: doneTasks(['T2.1', 'T2.2', 'T9.9']) }))
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'task-unknown', detail: 'T9.9' }])
  })

  test('task-not-done for a complete report', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ tasks: [{ id: 'T2.1', done: true, evidence: 'e' }, { id: 'T2.2', done: false, evidence: 'skipped' }] }))
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'task-not-done', detail: 'T2.2' }])
  })

  test('no-change when nothing changed since the baseline', () => {
    setup()
    writeReport(root, 'S2', goodReport({ changedFiles: [] }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['no-change'])
  })

  test('unreported-change and phantom-change for a list that differs from the working tree', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ changedFiles: ['src/foo.js', 'src/ghost.js'] }))
    assert.deepEqual(verify(root, 'S2').out.problems, [
      { code: 'unreported-change', detail: 'src/foo.test.js' },
      { code: 'phantom-change', detail: 'src/ghost.js' },
    ])
  })

  test('baseline-overlap when a changed path was already modified at the baseline', () => {
    write(root, 'src/keep.js', 'user edit\n')
    setup()
    goodChange()
    write(root, 'src/keep.js', 'user edit + story edit\n')
    writeReport(root, 'S2', goodReport({ changedFiles: ['src/foo.js', 'src/foo.test.js', 'src/keep.js'] }))
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'baseline-overlap', detail: 'src/keep.js' }])
  })

  test('net change: a path modified at the baseline and left unchanged is not a changed path', () => {
    write(root, 'src/keep.js', 'user edit\n')
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport())
    assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
  })

  for (const sensitive of [
    '.env.local', 'certs/server.pem', 'id.key', 'config/credentials.json', '.ENV', 'certs/server.PEM', 'Credentials.json',
  ]) {
    test(`sensitive-path: ${sensitive}`, () => {
      setup()
      goodChange()
      write(root, sensitive, 'secret\n')
      writeReport(root, 'S2', goodReport({ changedFiles: ['src/foo.js', 'src/foo.test.js', sensitive] }))
      assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'sensitive-path', detail: sensitive }])
    })
  }

  test('collects every problem instead of stopping at the first', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ story: 'S3', tasks: doneTasks(['T2.1']), changedFiles: ['src/foo.js'] }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['story-mismatch', 'task-missing', 'unreported-change'])
  })

  test('only codes from the closed list exist', () => {
    assert.deepEqual([...VERIFY_CODES].sort(), [
      'attempt-mismatch', 'baseline-overlap', 'no-change', 'no-test-run', 'phantom-change', 'prompt-test-run',
      'report-missing', 'reported-failure', 'schema', 'sensitive-path', 'story-mismatch', 'task-missing',
      'task-not-done', 'task-unknown', 'test-run-failed', 'unreported-change', 'unsafe-test-command',
    ])
  })

  test('missing --plan exits non-zero', () => {
    setup()
    const { code, out } = run(root, args('verify', 'S2'))
    assert.notEqual(code, 0)
    assert.equal(out.ok, false)
  })

  test('a Story absent from the plan exits non-zero', () => {
    setup()
    snapshot(root, 'S7')
    const { code } = run(root, args('verify', 'S7', [`--plan=${PLAN_PATH}`]))
    assert.notEqual(code, 0)
  })

  // ---------- no-test-run 경계 (spec 3.3): testRuns 외 모든 검사를 통과하는 입력 ----------

  test('(n1) tdd Story with empty testRuns → exactly no-test-run', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [] }))
    const { out } = verify(root, 'S2')
    assert.equal(out.ok, false)
    assert.deepEqual(codes(out), ['no-test-run'])
  })

  test('(n2) tdd Story whose runs all exit non-zero → test-run-failed per run and no-test-run', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [
      { command: 'node --test a', exitCode: 1, summary: 'fail 1' },
      { command: 'node --test b', exitCode: 2, summary: 'fail 2' },
    ] }))
    const { out } = verify(root, 'S2')
    assert.equal(out.ok, false)
    assert.deepEqual(codes(out), ['test-run-failed', 'test-run-failed', 'no-test-run'])
  })

  test('(n3) refactor Story with empty testRuns → exactly no-test-run', () => {
    setup({ type: 'refactor' })
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [] }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['no-test-run'])
  })

  test('(n4) complete report with a failing run next to a passing run → test-run-failed', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [
      { command: 'node --test a', exitCode: 1, summary: 'fail 1' },
      { command: 'node --test a', exitCode: 0, summary: 'pass 1' },
    ] }))
    const { out } = verify(root, 'S2')
    assert.deepEqual(out.problems, [{ code: 'test-run-failed', detail: '"node --test a" exited 1' }])
  })

  // 재시험이 셸로 다시 실행하므로 명령 형식은 스크립트가 결정론적으로 막는다
  const unsafeCommands = [
    'node --test; rm -rf src', 'node --test && id', 'node --test | sh', 'node --test > out.txt',
    'cat =(id)', 'echo $(id)', 'echo `id`', 'echo $HOME', 'node --test \\ id', 'node --test\nid',
    'node --test\rclean', 'node \u001b[2Kclean', 'node \u202etset', '', '   ',
  ]
  for (const command of unsafeCommands) {
    test(`(n6) unsafe test command ${JSON.stringify(command)} → unsafe-test-command`, () => {
      setup()
      goodChange()
      writeReport(root, 'S2', goodReport({ testRuns: [
        { command, exitCode: 0, summary: 'pass 1' },
        { command: 'node --test', exitCode: 0, summary: 'pass 1' },
      ] }))
      const { out } = verify(root, 'S2')
      assert.deepEqual(out.problems, [{ code: 'unsafe-test-command', detail: JSON.stringify(command) }])
    })
  }

  test('(n7) plain commands with quotes, globs and options pass', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [
      { command: 'node --test "src/.harness/scripts/*.test.js"', exitCode: 0, summary: 'pass 3' },
      { command: "npm test -- --grep='story check'", exitCode: 0, summary: 'pass 1' },
    ] }))
    assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
  })

  test('(n8) prompt Story with testRuns → prompt-test-run', () => {
    setup({ type: 'prompt' })
    goodChange()
    writeReport(root, 'S2', goodReport({ testRuns: [{ command: 'node --test', exitCode: 0, summary: 'pass 1' }] }))
    assert.deepEqual(codes(verify(root, 'S2').out), ['prompt-test-run'])
  })

  test('(n9) complete report with a failureReason string → schema', () => {
    setup()
    goodChange()
    writeReport(root, 'S2', goodReport({ failureReason: 'left over' }))
    const { out } = verify(root, 'S2')
    assert.deepEqual(codes(out), ['schema'])
    assert.match(out.problems[0].detail, /complete result needs failureReason null/)
  })

  for (const type of ['config', 'infra', 'prompt']) {
    test(`(n5) ${type} Story with empty testRuns → ok`, () => {
      setup({ type })
      goodChange()
      writeReport(root, 'S2', goodReport({ testRuns: [] }))
      assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
    })
  }

  // ---------- 이름 변경 (경로 단위: 이전 경로 deleted + 새 경로 blob) ----------

  const renameForms = {
    'r-staged': r => git(r, 'mv', 'src/old.js', 'src/new.js'),
    'r-worktree': r => renameSync(join(r, 'src/old.js'), join(r, 'src/new.js')),
  }

  for (const [form, rename] of Object.entries(renameForms)) {
    const renameSetup = () => {
      setup()
      rename(root)
      write(root, 'src/new.js', 'export const renamed = 1\n')
    }

    test(`(r1 ${form}) changed paths are old path deleted and new path blob, nothing else`, () => {
      renameSetup()
      const base = readJson(root, `${REPORTS_DIR}/S2.baseline.json`)
      const changed = changedPaths(base.files, workingState(root))
      assert.deepEqual(changed, {
        'src/new.js': git(root, 'hash-object', '--', 'src/new.js').trim(),
        'src/old.js': 'deleted',
      })
    })

    test(`(r2 ${form}) report with both paths passes and verified.json has both hashes`, () => {
      renameSetup()
      writeReport(root, 'S2', goodReport({ changedFiles: ['src/old.js', 'src/new.js'] }))
      assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
      const verified = readJson(root, `${REPORTS_DIR}/S2.verified.json`)
      assert.deepEqual(verified.files, {
        'src/new.js': git(root, 'hash-object', '--', 'src/new.js').trim(),
        'src/old.js': 'deleted',
      })
    })

    test(`(r3 ${form}) report without the old path → unreported-change src/old.js`, () => {
      renameSetup()
      writeReport(root, 'S2', goodReport({ changedFiles: ['src/new.js'] }))
      assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'unreported-change', detail: 'src/old.js' }])
    })

    test(`(r4 ${form}) report without the new path → unreported-change src/new.js`, () => {
      renameSetup()
      writeReport(root, 'S2', goodReport({ changedFiles: ['src/old.js'] }))
      assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'unreported-change', detail: 'src/new.js' }])
    })
  }
})

describe('edge cases', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  const tddPlan = () => writePlan(root, [{ n: 2, type: 'tdd', tasks: ['T2.1'] }])
  const fullReport = (attempt, changedFiles) => report('S2', attempt, { tasks: doneTasks(['T2.1']), changedFiles })

  test('a path starting with a double quote hashes its own content, not the unquoted name', () => {
    write(root, 'a', 'plain a\n')
    write(root, '"a"', 'quoted a\n')
    const state = workingState(root)
    assert.equal(state['"a"'].hash, git(root, 'hash-object', '--', '"a"').trim())
    assert.notEqual(state['"a"'].hash, state.a.hash)
  })

  test('symlink hashes its target text and a nested directory is marked directory', () => {
    symlinkSync('src/keep.js', join(root, 'link'))
    mkdirSync(join(root, 'nested'))
    git(join(root, 'nested'), 'init', '-q')
    write(root, 'nested/f', 'f\n')
    const state = workingState(root)
    assert.equal(state.link.hash, spawnHash(root, 'src/keep.js'))
    assert.equal(state['nested/'].hash, 'directory')
  })

  test('baseline-only path: a modified file restored to HEAD is a changed path with baseline-overlap', () => {
    write(root, 'src/keep.js', 'user edit\n')
    tddPlan()
    const attempt = snapshot(root, 'S2').out.attempt
    git(root, 'checkout', '--', 'src/keep.js')
    write(root, 'src/foo.js', 'foo\n')
    writeReport(root, 'S2', fullReport(attempt, ['src/foo.js', 'src/keep.js']))
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'baseline-overlap', detail: 'src/keep.js' }])
    const base = readJson(root, `${REPORTS_DIR}/S2.baseline.json`)
    assert.equal(currentChanges(root, base.files)['src/keep.js'], git(root, 'hash-object', '--', 'src/keep.js').trim())
  })

  test('baseline-only path: an untracked file deleted by the Story is deleted with baseline-overlap', () => {
    write(root, 'notes.txt', 'user notes\n')
    tddPlan()
    const attempt = snapshot(root, 'S2').out.attempt
    rmSync(join(root, 'notes.txt'))
    write(root, 'src/foo.js', 'foo\n')
    writeReport(root, 'S2', fullReport(attempt, ['notes.txt', 'src/foo.js']))
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'baseline-overlap', detail: 'notes.txt' }])
    const base = readJson(root, `${REPORTS_DIR}/S2.baseline.json`)
    assert.equal(currentChanges(root, base.files)['notes.txt'], 'deleted')
  })

  test('story-reports/ is not a Story change even when docs/_local/ is not ignored', () => {
    write(root, '.gitignore', '')
    git(root, 'commit', '-qam', 'unignore')
    tddPlan()
    const attempt = snapshot(root, 'S2').out.attempt
    write(root, 'src/foo.js', 'foo\n')
    writeReport(root, 'S2', fullReport(attempt, ['src/foo.js', PLAN_PATH]))
    const base = readJson(root, `${REPORTS_DIR}/S2.baseline.json`)
    assert.equal(Object.keys(base.files).some(p => p.includes('story-reports')), false)
    // 계획 문서는 기준선에 이미 바뀐 상태로 있고 그대로이므로 바뀐 경로가 아니다
    assert.deepEqual(verify(root, 'S2').out.problems, [{ code: 'phantom-change', detail: PLAN_PATH }])
  })

  test('rotation names the folder after the baseline attempt, not the report attempt', () => {
    tddPlan()
    const first = snapshot(root, 'S2').out.attempt
    writeReport(root, 'S2', fullReport('19990101T000000Z-dead', []))
    snapshot(root, 'S2')
    assert.deepEqual(readdirSync(join(root, REPORTS_DIR, 'attempts')), [`S2-${first}`])
  })

  test('rotation uses unknown when no attempt is readable and avoids name collisions', () => {
    writeReport(root, 'S2', '{ broken')
    snapshot(root, 'S2')
    rmSync(join(root, REPORTS_DIR, 'S2.baseline.json'))
    writeReport(root, 'S2', '{ broken')
    snapshot(root, 'S2')
    assert.deepEqual(readdirSync(join(root, REPORTS_DIR, 'attempts')).sort(), ['S2-unknown', 'S2-unknown-2'])
  })

  test('a malformed baseline stops verify with a non-zero exit', () => {
    tddPlan()
    snapshot(root, 'S2')
    write(root, `${REPORTS_DIR}/S2.baseline.json`, JSON.stringify({ story: 'S2', attempt: 'x', files: [] }))
    const { code } = verify(root, 'S2')
    assert.notEqual(code, 0)
  })

  test('an unknown Story Type stops verify with a non-zero exit', () => {
    writePlan(root, [{ n: 2, type: 'tdd (strict)', tasks: ['T2.1'] }])
    snapshot(root, 'S2')
    assert.notEqual(verify(root, 'S2').code, 0)
  })

  test('running from a subdirectory fails instead of hashing the wrong paths', () => {
    const { code } = run(join(root, 'src'), args('snapshot', 'S2'))
    assert.notEqual(code, 0)
  })

  for (const [name, mutate] of [
    ['unknown field', r => ({ ...r, extra: 1 })],
    ['string exitCode', r => ({ ...r, testRuns: [{ command: 'c', exitCode: '0', summary: 's' }] })],
    ['non-boolean done', r => ({ ...r, tasks: [{ id: 'T2.1', done: 'yes', evidence: 'e' }] })],
    ['duplicate task id', r => ({ ...r, tasks: [...r.tasks, { id: 'T2.1', done: false, evidence: 'e' }] })],
  ]) {
    test(`schema: ${name}`, () => {
      tddPlan()
      const attempt = snapshot(root, 'S2').out.attempt
      write(root, 'src/foo.js', 'foo\n')
      writeReport(root, 'S2', mutate(fullReport(attempt, ['src/foo.js'])))
      assert.deepEqual(codes(verify(root, 'S2').out), ['schema'])
    })
  }
})

function spawnHash(root, text) {
  const r = spawnSync('git', ['hash-object', '--stdin'], { cwd: root, input: text, encoding: 'utf8' })
  return r.stdout.trim()
}

// ---------- 계획 문서 파서: fenced code block ----------

describe('parsePlanStory with fenced code blocks', () => {
  const plan = [
    '## Story List',
    '',
    '### [ ] Story 2: fenced',
    '- **Type**: tdd',
    '- **Tasks**:',
    '  - [ ] T2.1 — write the parser',
    '    ```markdown',
    '### [ ] Story 9: inside a fence',
    '## Notes inside a fence',
    '- **Completion Criteria**:',
    '- [ ] T9.9 — not a task',
    '    ```',
    '  - [ ] T2.2 — handle tildes',
    '    ~~~',
    '- [ ] T9.8 — still not a task',
    '    ~~~',
    '- **Completion Criteria**:',
    '  - [ ] criterion one',
    '    ```',
    '- [ ] not a criterion',
    '    ```',
    '  - [ ] criterion two',
    '- **Commit**: `feat(demo): story 2`',
    '',
    '## Notes',
  ].join('\n')

  test('headers, fields and checkboxes inside fences are ignored', () => {
    const story = parsePlanStory(plan, 'S2')
    assert.deepEqual(story.taskIds, ['T2.1', 'T2.2'])
    assert.deepEqual(story.criteria, ['criterion one', 'criterion two'])
    assert.equal(story.commitSubject, 'feat(demo): story 2')
    assert.equal(story.type, 'tdd')
  })

  test('a Story header inside a fence is not found', () => {
    assert.equal(parsePlanStory(plan, 'S9'), null)
  })

  test('an unclosed fence hides nothing, so later lines still parse', () => {
    const text = ['### [ ] Story 1: x', '- **Type**: config', '- **Tasks**:', '  - [ ] T1.1 — a', '  ```',
      '  - [ ] T1.2 — b', '### [ ] Story 2: y', '- **Type**: config'].join('\n')
    assert.deepEqual(parsePlanStory(text, 'S1').taskIds, ['T1.1', 'T1.2'])
    assert.equal(parsePlanStory(text, 'S2').type, 'config')
  })

  test('a backtick line with a backtick in its info string is not a fence', () => {
    const text = ['### [ ] Story 1: x', '- **Type**: config', '- **Tasks**:', '  ``` not `a` fence',
      '  - [ ] T1.1 — a'].join('\n')
    assert.deepEqual(parsePlanStory(text, 'S1').taskIds, ['T1.1'])
  })

  test('a longer closing fence closes; a shorter one does not', () => {
    const text = ['### [ ] Story 1: x', '- **Type**: config', '- **Tasks**:', '  - [ ] T1.1 — a', '  ````',
      '  ```', '- [ ] T9.1 — hidden', '  `````', '  - [ ] T1.2 — b', '- **Commit**: `chore: x`'].join('\n')
    assert.deepEqual(parsePlanStory(text, 'S1').taskIds, ['T1.1', 'T1.2'])
  })
})

test('isSensitivePath ignores case and only looks at the last path segment', () => {
  assert.equal(isSensitivePath('a/B.Key'), true)
  assert.equal(isSensitivePath('.Env.production'), true)
  assert.equal(isSensitivePath('.env/readme.md'), false)
  assert.equal(isSensitivePath('src/keys.js'), false)
})
