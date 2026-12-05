// story-check.commit.test.js — precommit·postcommit(spec 3.3 커밋 직전·직후 대조) 테스트. 실제 git 저장소에서 실행한다
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  makeRepo, removeRepo, write, readJson, exists, writePlan, report, writeReport, run, args,
  snapshot, verify, codes, git, REPORTS_DIR, PLAN_PATH,
} from './story-check-fixture.js'
import { defaultStage } from './story-check.js'

const rec = kind => `${REPORTS_DIR}/S2.${kind}.json`
const finalize = root => run(root, args('finalize', 'S2'))
const precommit = (root, stage) => run(root, args('precommit', 'S2'), { stage })
const postcommit = root => run(root, args('postcommit', 'S2'))
const recordCriteria = root => assert.equal(run(root, args('record-criteria', 'S2', [`--plan=${PLAN_PATH}`]), {
  stdin: JSON.stringify([{ text: 'criterion one', pass: true, evidence: 'e' }]),
}).out.ok, true)
const hashOf = (root, p) => git(root, 'hash-object', '--', p).trim()
const lsFiles = (root, ...paths) => git(root, '--literal-pathspecs', 'ls-files', '-s', '-z', '--', ...paths)
const cachedNames = root => git(root, 'diff', '--cached', '--name-only', '-z')
const commitPaths = (root, paths, msg = 'feat(demo): story 2') =>
  git(root, '--literal-pathspecs', 'commit', '-qm', msg, '--', ...paths)
const headTreeNames = root => git(root, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean).sort()

// 다른 내용의 blob을 저장소에 쓰고 해시를 돌려준다
const otherBlob = root => {
  const r = spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: root, input: 'tampered\n', encoding: 'utf8' })
  return r.stdout.trim()
}

// 실제 git add를 그대로 호출하며 받은 경로 인자를 기록하는 spy
const spyStage = () => {
  const calls = []
  const stage = (root, paths) => {
    calls.push([...paths])
    defaultStage(root, paths)
  }
  return { calls, stage }
}

// 실제 스테이징 뒤 path의 인덱스 blob을 다른 내용으로 바꿔 ③ 불일치를 주입한다
const tamperStage = path => (root, paths) => {
  defaultStage(root, paths)
  git(root, 'update-index', '--cacheinfo', `100644,${otherBlob(root)},${path}`)
}

// finalFiles 밖 인덱스 항목(ls-files -s -z 레코드)
const outsideEntries = (root, finalFiles) => lsFiles(root).split('\0').filter(Boolean)
  .filter(rec => !finalFiles.includes(rec.slice(rec.indexOf('\t') + 1)))

describe('precommit and postcommit', () => {
  let root

  // infra Story 2(T2.1): snapshot → mutate → 보고서(changedFiles) → verify → finalize
  const prepare = (mutate, changedFiles) => {
    writePlan(root, [{ n: 2, type: 'infra', tasks: ['T2.1'] }])
    const { attempt } = snapshot(root, 'S2').out
    mutate()
    writeReport(root, 'S2', report('S2', attempt, {
      tasks: [{ id: 'T2.1', done: true, evidence: 'e' }], changedFiles, testRuns: [],
    }))
    assert.deepEqual(verify(root, 'S2').out, { ok: true, problems: [] })
    assert.equal(finalize(root).out.ok, true)
    recordCriteria(root)
    return attempt
  }
  const addFoo = () => prepare(() => write(root, 'src/foo.js', 'export const foo = 1\n'), ['src/foo.js'])
  const preStageA = () => {
    write(root, 'src/a.js', 'staged before the Story\n')
    git(root, 'add', 'src/a.js')
  }

  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  // ---------- ① 시도 ID ----------

  for (const kind of ['baseline', 'verified', 'final']) {
    test(`① attempt mismatch in ${kind} → attempt-mismatch, index unchanged, no precommit.json`, () => {
      addFoo()
      const record = readJson(root, rec(kind))
      write(root, rec(kind), JSON.stringify({ ...record, attempt: 'other' }))
      const indexBefore = lsFiles(root)
      const { stage, calls } = spyStage()
      const { code, out } = precommit(root, stage)
      assert.equal(code, 0)
      assert.deepEqual(codes(out), ['attempt-mismatch'])
      assert.equal(calls.length, 0)
      assert.equal(lsFiles(root), indexBefore)
      assert.equal(exists(root, rec('precommit')), false)
    })
  }

  test('① missing report → attempt-mismatch', () => {
    addFoo()
    rmSync(join(root, REPORTS_DIR, 'S2.json'))
    assert.deepEqual(codes(precommit(root).out), ['attempt-mismatch'])
    assert.equal(exists(root, rec('precommit')), false)
  })

  // ---------- ② 스테이징 전 불일치 ----------

  test('② file edited after final.json → changed-after-check without staging', () => {
    preStageA()
    addFoo()
    write(root, 'src/foo.js', 'export const foo = 2\n')
    const indexBefore = lsFiles(root)
    const cachedBefore = cachedNames(root)
    const { stage, calls } = spyStage()
    const { out } = precommit(root, stage)
    assert.deepEqual(out.problems, [{ code: 'changed-after-check', detail: 'src/foo.js' }])
    assert.equal(calls.length, 0)
    assert.equal(lsFiles(root), indexBefore)
    assert.equal(cachedNames(root), cachedBefore)
    assert.equal(exists(root, rec('precommit')), false)
  })

  // ---------- ③ 스테이징 후 인덱스 불일치 ----------

  test('③ index blob differs after staging → changed-after-check, path-scoped rollback', () => {
    preStageA()
    addFoo()
    const final = readJson(root, rec('final'))
    const outsideBefore = outsideEntries(root, final.finalFiles)
    const { out } = precommit(root, tamperStage('src/foo.js'))
    assert.deepEqual(codes(out), ['changed-after-check'])
    assert.equal(exists(root, rec('precommit')), false)
    // (a) Story 경로: 인덱스가 HEAD와 같고 작업 트리 내용은 final.json 그대로
    assert.equal(git(root, '--literal-pathspecs', 'diff', '--cached', '--name-only', '-z', 'HEAD', '--', ...final.finalFiles), '')
    for (const p of final.finalFiles) assert.equal(hashOf(root, p), final.hashes[p])
    // (b) Story 밖: 미리 스테이징한 src/a.js를 포함해 finalFiles 밖 인덱스 항목이 실행 전과 같다
    assert.deepEqual(outsideEntries(root, final.finalFiles), outsideBefore)
  })

  test('③ rollback of a Story path staged by git mv returns it to HEAD; outside staging stays', () => {
    preStageA()
    prepare(() => {
      git(root, 'mv', 'src/old.js', 'src/new.js')
      write(root, 'src/new.js', 'export const renamed = 1\n')
    }, ['src/old.js', 'src/new.js'])
    const final = readJson(root, rec('final'))
    const aBefore = lsFiles(root, 'src/a.js')
    const { out } = precommit(root, tamperStage('src/new.js'))
    assert.deepEqual(codes(out), ['changed-after-check'])
    // (a) Story 경로: src/old.js는 HEAD blob으로 인덱스에 돌아오고 src/new.js는 인덱스에 없다
    const oldEntry = lsFiles(root, 'src/old.js')
    assert.match(oldEntry, new RegExp(git(root, 'rev-parse', 'HEAD:src/old.js').trim()))
    assert.equal(lsFiles(root, 'src/new.js'), '')
    // 작업 트리는 그대로
    assert.equal(exists(root, 'src/old.js'), false)
    assert.equal(hashOf(root, 'src/new.js'), final.hashes['src/new.js'])
    // (b) Story 밖 스테이징 유지
    assert.equal(lsFiles(root, 'src/a.js'), aBefore)
    assert.equal(exists(root, rec('precommit')), false)
  })

  // ---------- 통과 ----------

  test('pass → precommit.json with headBefore, attempt, finalFiles, hashes', () => {
    const attempt = addFoo()
    const { code, out } = precommit(root)
    assert.equal(code, 0)
    assert.deepEqual(out, { ok: true, finalFiles: ['src/foo.js'], problems: [] })
    const pre = readJson(root, rec('precommit'))
    assert.equal(pre.attempt, attempt)
    assert.equal(pre.headBefore, git(root, 'rev-parse', 'HEAD').trim())
    assert.deepEqual(pre.finalFiles, ['src/foo.js'])
    assert.deepEqual(pre.hashes, { 'src/foo.js': hashOf(root, 'src/foo.js') })
  })

  test('a file staged before the Story stays out of the Story commit and stays staged', () => {
    preStageA()
    addFoo()
    assert.equal(precommit(root).out.ok, true)
    commitPaths(root, ['src/foo.js'])
    assert.deepEqual(headTreeNames(root), ['src/foo.js'])
    assert.match(cachedNames(root), /src\/a\.js/)
    assert.equal(postcommit(root).out.ok, true)
  })

  const SPECIAL = ['dir with space/b c.js', 'src/[ab].js', ':colon.js']

  test('special paths commit exactly finalFiles; a pattern-matching staged file stays staged', () => {
    preStageA()
    prepare(() => SPECIAL.forEach(p => write(root, p, `${p}\n`)), SPECIAL)
    const { out } = precommit(root)
    assert.equal(out.ok, true)
    commitPaths(root, out.finalFiles)
    assert.deepEqual(headTreeNames(root), [...SPECIAL].sort())
    assert.match(cachedNames(root), /src\/a\.js/)
    assert.deepEqual(postcommit(root).out.problems, [])
  })

  test('special paths: a failed precommit rollback leaves the staged src/a.js alone', () => {
    preStageA()
    prepare(() => SPECIAL.forEach(p => write(root, p, `${p}\n`)), SPECIAL)
    const aBefore = lsFiles(root, 'src/a.js')
    assert.deepEqual(codes(precommit(root, tamperStage('src/[ab].js')).out), ['changed-after-check'])
    assert.equal(lsFiles(root, 'src/a.js'), aBefore)
  })

  // ---------- 스테이징 분류 ----------

  test('(s1) a deletion already in the index is not passed to git add and passes by absence', () => {
    prepare(() => {
      git(root, 'rm', '-q', 'src/keep.js')
      write(root, 'src/foo.js', 'foo\n')
    }, ['src/keep.js', 'src/foo.js'])
    const { stage, calls } = spyStage()
    assert.equal(precommit(root, stage).out.ok, true)
    assert.deepEqual(calls, [['src/foo.js']])
    assert.equal(lsFiles(root, 'src/keep.js'), '')
  })

  test('(s2) a working-tree deletion still in the index is passed to git add -A', () => {
    prepare(() => {
      rmSync(join(root, 'src/keep.js'))
      write(root, 'src/foo.js', 'foo\n')
    }, ['src/keep.js', 'src/foo.js'])
    const { stage, calls } = spyStage()
    assert.equal(precommit(root, stage).out.ok, true)
    assert.deepEqual(calls, [['src/foo.js', 'src/keep.js']])
    assert.equal(lsFiles(root, 'src/keep.js'), '')
  })

  test('(s3) only already-applied deletions → staging is not called and precommit passes', () => {
    prepare(() => git(root, 'rm', '-q', 'src/keep.js'), ['src/keep.js'])
    const { stage, calls } = spyStage()
    assert.deepEqual(precommit(root, stage).out, { ok: true, finalFiles: ['src/keep.js'], problems: [] })
    assert.equal(calls.length, 0)
  })

  // ---------- 이름 변경 ----------

  const renameForms = {
    'git mv': { rename: r => git(r, 'mv', 'src/old.js', 'src/new.js'), staged: [['src/new.js']] },
    mv: { rename: r => renameSync(join(r, 'src/old.js'), join(r, 'src/new.js')), staged: [['src/new.js', 'src/old.js']] },
  }

  for (const [form, { rename, staged }] of Object.entries(renameForms)) {
    const renamed = () => prepare(() => {
      rename(root)
      write(root, 'src/new.js', 'export const renamed = 1\n')
    }, ['src/old.js', 'src/new.js'])

    test(`rename (${form}): precommit, literal-path commit and postcommit pass`, () => {
      renamed()
      const final = readJson(root, rec('final'))
      assert.deepEqual(final.finalFiles, ['src/new.js', 'src/old.js'])
      assert.deepEqual(final.hashes, { 'src/new.js': hashOf(root, 'src/new.js'), 'src/old.js': 'deleted' })
      const { stage, calls } = spyStage()
      assert.equal(precommit(root, stage).out.ok, true)
      assert.deepEqual(calls, staged)
      assert.equal(lsFiles(root, 'src/old.js'), '')
      assert.match(lsFiles(root, 'src/new.js'), new RegExp(final.hashes['src/new.js']))
      assert.deepEqual(readJson(root, rec('precommit')).finalFiles, ['src/new.js', 'src/old.js'])
      commitPaths(root, ['src/old.js', 'src/new.js'])
      const status = git(root, 'diff-tree', '-r', '--no-commit-id', '--no-renames', '--name-status', 'HEAD^', 'HEAD')
      assert.deepEqual(status.trim().split('\n').sort(), ['A\tsrc/new.js', 'D\tsrc/old.js'])
      assert.deepEqual(postcommit(root).out, { ok: true, sha: git(root, 'rev-parse', 'HEAD').trim(), problems: [] })
    })
  }

  test('rename commit without the old-path deletion → commit-mismatch src/old.js', () => {
    prepare(() => {
      git(root, 'mv', 'src/old.js', 'src/new.js')
      write(root, 'src/new.js', 'export const renamed = 1\n')
    }, ['src/old.js', 'src/new.js'])
    assert.equal(precommit(root).out.ok, true)
    commitPaths(root, ['src/new.js'])
    const { out } = postcommit(root)
    assert.equal(out.ok, false)
    assert.ok(out.problems.some(p => p.code === 'commit-mismatch' && p.detail.includes('src/old.js')))
  })

  // ---------- postcommit ----------

  test('postcommit: first parent is not headBefore → commit-mismatch', () => {
    addFoo()
    assert.equal(precommit(root).out.ok, true)
    write(root, 'README.md', '# other\n')
    git(root, 'commit', '-qm', 'other', '--', 'README.md')
    commitPaths(root, ['src/foo.js'])
    assert.deepEqual(codes(postcommit(root).out), ['commit-mismatch', 'commit-mismatch'])
  })

  test('postcommit: tree blob differs (file edited right before the commit) → commit-mismatch', () => {
    addFoo()
    assert.equal(precommit(root).out.ok, true)
    write(root, 'src/foo.js', 'export const foo = 9\n')
    commitPaths(root, ['src/foo.js'])
    assert.deepEqual(postcommit(root).out.problems, [{ code: 'commit-mismatch', detail: 'hash: src/foo.js' }])
  })

  test('postcommit is read-only: status and HEAD are unchanged', () => {
    preStageA()
    addFoo()
    precommit(root)
    commitPaths(root, ['src/foo.js'])
    const statusBefore = git(root, 'status', '--porcelain')
    const headBefore = git(root, 'rev-parse', 'HEAD')
    postcommit(root)
    postcommit(root)
    assert.equal(git(root, 'status', '--porcelain'), statusBefore)
    assert.equal(git(root, 'rev-parse', 'HEAD'), headBefore)
  })

  test('postcommit ignores attempt IDs and emits only commit-mismatch', () => {
    addFoo()
    precommit(root)
    commitPaths(root, ['src/foo.js'])
    for (const kind of ['baseline', 'verified', 'final', 'precommit']) {
      write(root, rec(kind), JSON.stringify({ ...readJson(root, rec(kind)), attempt: `changed-${kind}` }))
    }
    writeReport(root, 'S2', { ...readJson(root, `${REPORTS_DIR}/S2.json`), attempt: 'changed-report' })
    assert.equal(postcommit(root).out.ok, true)
    write(root, 'src/foo.js', 'later\n')
    commitPaths(root, ['src/foo.js'], 'later')
    const { out } = postcommit(root)
    assert.equal(out.ok, false)
    assert.ok(out.problems.every(p => p.code === 'commit-mismatch'))
  })

  test('postcommit without precommit.json exits non-zero', () => {
    addFoo()
    assert.notEqual(postcommit(root).code, 0)
  })

  test('empty finalFiles in final.json exits non-zero without writing precommit.json', () => {
    addFoo()
    write(root, rec('final'), JSON.stringify({ ...readJson(root, rec('final')), finalFiles: [], hashes: {} }))
    rmSync(join(root, 'src/foo.js'))
    assert.notEqual(precommit(root).code, 0)
    assert.equal(exists(root, rec('precommit')), false)
  })

  test('duplicate finalFiles entries exit non-zero', () => {
    addFoo()
    const final = readJson(root, rec('final'))
    write(root, rec('final'), JSON.stringify({ ...final, finalFiles: ['src/foo.js', 'src/foo.js'] }))
    assert.notEqual(precommit(root).code, 0)
  })

  test('a throwing staging step rolls back Story paths, keeps outside staging, exits non-zero', () => {
    preStageA()
    addFoo()
    const aBefore = lsFiles(root, 'src/a.js')
    const failing = (r, paths) => {
      defaultStage(r, paths)
      throw new Error('disk full')
    }
    const { code, out } = precommit(root, failing)
    assert.notEqual(code, 0)
    assert.match(out.error, /staging failed: disk full/)
    assert.equal(lsFiles(root, 'src/foo.js'), '')
    assert.equal(lsFiles(root, 'src/a.js'), aBefore)
    assert.equal(exists(root, rec('precommit')), false)
  })

  test('postcommit before any commit (HEAD is headBefore) → commit-mismatch', () => {
    addFoo()
    precommit(root)
    const { out } = postcommit(root)
    assert.equal(out.ok, false)
    assert.ok(out.problems.length > 0 && out.problems.every(p => p.code === 'commit-mismatch'))
  })

  // ---------- 재시험·기준 기록 확인 ----------

  // final.json 필드를 덮어써 앞 단계가 남긴 상태를 흉내 낸다
  const patchFinal = fields => write(root, rec('final'), JSON.stringify({ ...readJson(root, rec('final')), ...fields }))
  const REPORT_RUN = { command: 'node --test', exitCode: 0, summary: 'pass 1' }
  const withReportRun = () => {
    const path = `${REPORTS_DIR}/S2.json`
    write(root, path, JSON.stringify({ ...readJson(root, path), testRuns: [REPORT_RUN] }))
  }

  test('criteria not recorded → criteria-missing, nothing staged', () => {
    addFoo()
    patchFinal({ criteria: null })
    const { out } = precommit(root)
    assert.deepEqual(out.problems, [{ code: 'criteria-missing', detail: 'criteria not recorded' }])
    assert.equal(lsFiles(root, 'src/foo.js'), '')
    assert.equal(exists(root, rec('precommit')), false)
  })

  const retestCases = {
    'no retest run recorded': [],
    'a retest run failed': [{ command: 'node --test', exitCode: 1, summary: 'fail 1' }],
    'a different command ran': [{ command: 'git --version', exitCode: 0, summary: 'ok' }],
  }
  for (const [name, retestRuns] of Object.entries(retestCases)) {
    test(`retest needed but ${name} → retest-incomplete`, () => {
      addFoo()
      withReportRun()
      patchFinal({ retestNeeded: true, retestRuns })
      assert.deepEqual(codes(precommit(root).out), ['retest-incomplete'])
      assert.equal(exists(root, rec('precommit')), false)
    })
  }

  test('report and retest runs both without command → retest-incomplete', () => {
    addFoo()
    const path = `${REPORTS_DIR}/S2.json`
    write(root, path, JSON.stringify({ ...readJson(root, path), testRuns: [{ exitCode: 0, summary: 'x' }] }))
    patchFinal({ retestNeeded: true, retestRuns: [{ exitCode: 0, summary: 'x' }] })
    assert.deepEqual(codes(precommit(root).out), ['retest-incomplete'])
  })

  for (const retestNeeded of [undefined, 'true', 1]) {
    test(`final.json retestNeeded ${JSON.stringify(retestNeeded)} → malformed, exits non-zero`, () => {
      addFoo()
      patchFinal({ retestNeeded })
      const { code, out } = precommit(root)
      assert.notEqual(code, 0)
      assert.match(out.error, /final\.json is malformed/)
      assert.equal(exists(root, rec('precommit')), false)
    })
  }

  test('retest needed and every report command passed → precommit passes', () => {
    addFoo()
    withReportRun()
    patchFinal({ retestNeeded: true, retestRuns: [REPORT_RUN] })
    assert.deepEqual(precommit(root).out, { ok: true, finalFiles: ['src/foo.js'], problems: [] })
  })

  // ---------- precommit.json 형식 ----------

  const badPrecommit = {
    'headBefore is an option': { headBefore: '--output=/tmp/x' },
    'headBefore is a short SHA': { headBefore: 'abc1234' },
    'finalFiles is empty': { finalFiles: [], hashes: {} },
    'hashes miss a path': { hashes: {} },
  }
  for (const [name, fields] of Object.entries(badPrecommit)) {
    test(`postcommit: ${name} → malformed precommit.json, exits non-zero`, () => {
      addFoo()
      assert.equal(precommit(root).out.ok, true)
      commitPaths(root, ['src/foo.js'])
      write(root, rec('precommit'), JSON.stringify({ ...readJson(root, rec('precommit')), ...fields }))
      const { code, out } = postcommit(root)
      assert.notEqual(code, 0)
      assert.match(out.error, /precommit\.json (is malformed|has empty or inconsistent finalFiles)/)
    })
  }

  test('postcommit: HEAD is a merge commit → commit-mismatch on parents', () => {
    addFoo()
    assert.equal(precommit(root).out.ok, true)
    const headBefore = git(root, 'rev-parse', 'HEAD').trim()
    commitPaths(root, ['src/foo.js'])
    // 같은 트리에 headBefore를 둘째 부모로 더한 merge 커밋으로 HEAD를 바꾼다
    const tree = git(root, 'rev-parse', 'HEAD^{tree}').trim()
    const merge = git(root, 'commit-tree', tree, '-p', 'HEAD~1', '-p', 'HEAD', '-m', 'merge').trim()
    git(root, 'reset', '-q', '--soft', merge)
    assert.equal(git(root, 'rev-parse', 'HEAD^1').trim(), headBefore)
    const { out } = postcommit(root)
    assert.deepEqual(out.problems, [{ code: 'commit-mismatch', detail: 'parents: HEAD is a merge commit with 2 parents' }])
  })
})
