// topic-lifecycle.e2e.test.js — 토픽 문서 생애주기 통합 테스트 (node:test)
// 임시 hub 저장소와 bare 원격에서 dev-context.js·topic-docs.js·story-check.js를 실제 프로세스로 실행해
// 스펙·계획 확정 커밋 → 토픽 브랜치 Story 진행 → 참조 문서 반영·토픽 문서 삭제 → 병합 → 로컬 정리까지 한 흐름으로 잇는다.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  makeHub, removeHub, write, writeContext, readContext, git, cleanEnv, changedPaths,
  TOPIC, SPEC, DECISIONS, PLAN, TRACKED_DIR, CONTEXT_REL,
} from './topic-docs-fixture.js'
import { writePlan, report } from './story-check-fixture.js'

const SCRIPTS = dirname(fileURLToPath(import.meta.url))
const DEV_CONTEXT = join(SCRIPTS, 'dev-context.js')
const TOPIC_DOCS = join(SCRIPTS, 'topic-docs.js')
const STORY_CHECK = join(SCRIPTS, 'story-check.js')

const LOCAL_DIR = `docs/_local/topics/${TOPIC}`
const REPORTS_DIR = `${LOCAL_DIR}/story-reports`
const BRANCH = `feature/${TOPIC}`
const REF_DOC = `docs/specs/${TOPIC}.md`
const FEATURE = 'src/feature.js'
const SPEC_SUBJECT = 'docs(topic): demo 스펙 확정'
const PLAN_SUBJECT = 'docs(topic): demo 계획 확정'
const PROGRESS_A = '- progress mark after story 1'
const LAST_MARK = '- last story mark (uncommitted)'

// 스크립트를 hub에서 실제 프로세스로 실행한다. 상태 파일은 DEV_CONTEXT_PATH로 hub 안에 고정한다
function runNode(hub, script, argv, input = '') {
  const r = spawnSync(process.execPath, [script, ...argv], {
    cwd: hub, encoding: 'utf8', input, env: cleanEnv({ DEV_CONTEXT_PATH: join(hub, CONTEXT_REL) }),
  })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}

// 성공(종료 0)을 단언하는 dev-context.js 호출
function devContext(hub, argv) {
  const r = runNode(hub, DEV_CONTEXT, argv)
  assert.equal(r.status, 0, `dev-context ${argv.join(' ')}: ${r.stderr}`)
  return r.stdout
}

// 한 줄 JSON을 내는 CLI 호출. 반환: { status, json }
function jsonCli(hub, script, argv, input = '') {
  const r = runNode(hub, script, argv, input)
  const out = r.stdout.split('\n')
  assert.ok(out.length === 2 && out[1] === '', `stdout must be one JSON line: ${r.stdout} ${r.stderr}`)
  return { status: r.status, json: JSON.parse(out[0]) }
}

const topicDocs = (hub, argv, input) => jsonCli(hub, TOPIC_DOCS, argv, input)

// story-check 서브커맨드. 모든 호출에 --tracked-dir를 붙인다(snapshot이 기록한 값과 같아야 한다)
function storyCheck(hub, sub, story, { plan = false, stdin = '' } = {}) {
  const argv = [
    sub, `--story=${story}`, `--topic-dir=${LOCAL_DIR}`, `--tracked-dir=${TRACKED_DIR}`,
    ...(plan ? [`--plan=${PLAN}`] : []),
  ]
  return jsonCli(hub, STORY_CHECK, argv, stdin)
}

// 종료 0 + ok:true를 단언하는 story-check 호출
function storyOk(hub, sub, story, opts) {
  const { status, json } = storyCheck(hub, sub, story, opts)
  assert.equal(status, 0, `${sub} exit: ${JSON.stringify(json)}`)
  assert.equal(json.ok, true, `${sub}: ${JSON.stringify(json.problems ?? json.error)}`)
  return json
}

const writeReport = (hub, story, value) => write(hub, `${REPORTS_DIR}/${story}.json`, JSON.stringify(value, null, 2))
const appendLine = (hub, rel, line) => write(hub, rel, `${readFileSync(join(hub, rel), 'utf8')}${line}\n`)
const lines = text => text.split('\n').filter(Boolean)

// 확정 커밋을 만들고 원격 main으로 push됐는지 단언한다. 반환: 커밋 SHA
function commitTopicDoc(hub, kind, subject) {
  const { status, json } = topicDocs(hub, ['commit', `--topic=${TOPIC}`, `--kind=${kind}`], `${subject}\n`)
  assert.equal(status, 0, JSON.stringify(json))
  assert.deepEqual(json.problems, [])
  assert.equal(json.pushed, true)
  assert.match(json.committed, /^[0-9a-f]{40}$/)
  return json.committed
}

describe('topic document lifecycle end to end', () => {
  let fx
  let hub
  const shas = {}

  before(() => {
    fx = makeHub()
    hub = fx.hub
    shas.init = git(hub, 'rev-parse', 'HEAD').trim()
    // fixture의 등록 상태 대신 빈 상태에서 시작해 register-topic부터 실제 CLI로 진행한다
    writeContext(hub, { current_topic: null, topics: {}, config: {} })
    devContext(hub, ['set-field', '--field=config.git.baseBranch', '--value=main'])
  })
  after(() => removeHub(fx))

  test('spec and plan confirmation commits land on the remote base branch', () => {
    devContext(hub, ['register-topic', `--topic=${TOPIC}`, `--spec=${SPEC}`])
    assert.equal(readContext(hub).topics[TOPIC].localDir, LOCAL_DIR)
    write(hub, SPEC, '# Spec: demo\n')
    write(hub, DECISIONS, '# Decisions: demo\n')
    shas.spec = commitTopicDoc(hub, 'spec', SPEC_SUBJECT)

    writePlan(hub, [
      { n: 1, type: 'tdd', tasks: ['T1.1'] },
      { n: 2, type: 'tdd', tasks: ['T2.1'] },
    ])
    devContext(hub, ['set-field', `--topic=${TOPIC}`, '--field=plan', `--value=${PLAN}`])
    shas.plan = commitTopicDoc(hub, 'plan', PLAN_SUBJECT)

    // L1: 원격 기준 브랜치에 확정 커밋 2개가 순서대로 있고, 각 커밋은 토픽 문서만 바꾼다
    const remoteLog = lines(git(fx.remote, 'log', '--format=%H %s', 'main'))
    assert.deepEqual(remoteLog.slice(0, 2), [`${shas.plan} ${PLAN_SUBJECT}`, `${shas.spec} ${SPEC_SUBJECT}`])
    assert.deepEqual(changedPaths(fx.remote, shas.spec), [DECISIONS, SPEC].sort())
    assert.deepEqual(changedPaths(fx.remote, shas.plan), [PLAN])
  })

  test('the topic branch sees the committed documents', () => {
    git(hub, 'checkout', '-q', '-b', BRANCH)
    const { status, json } = topicDocs(hub, ['check', `--topic=${TOPIC}`])
    assert.equal(status, 0)
    assert.deepEqual(json, { ok: true, ref: 'main', problems: [] })
  })

  test('a Story that only edits the plan progress marks is no-change', () => {
    const { attempt } = storyOk(hub, 'snapshot', 'S1')
    appendLine(hub, PLAN, PROGRESS_A)
    writeReport(hub, 'S1', report('S1', attempt, { tasks: [{ id: 'T1.1', done: true, evidence: 'e' }] }))
    const { status, json } = storyCheck(hub, 'verify', 'S1', { plan: true })
    assert.equal(status, 0)
    // L2: 추적 폴더의 진행 표시 수정만 있으면 문제는 정확히 ["no-change"]다
    assert.deepEqual(json.problems.map(p => p.code), ['no-change'])
  })

  test('a Story with code and plan edits commits the tracked folder and passes postcommit', () => {
    const { attempt } = storyOk(hub, 'snapshot', 'S2')
    write(hub, FEATURE, 'export const feature = 1\n')
    appendLine(hub, PLAN, '- progress mark after story 2')
    writeReport(hub, 'S2', report('S2', attempt, {
      tasks: [{ id: 'T2.1', done: true, evidence: 'e' }],
      changedFiles: [FEATURE],
      testRuns: [{ command: 'git --version', exitCode: 0, summary: 'git version' }],
    }))
    storyOk(hub, 'verify', 'S2', { plan: true })
    const final = storyOk(hub, 'finalize', 'S2')
    assert.equal(final.retestNeeded, false)
    storyOk(hub, 'record-criteria', 'S2', {
      plan: true, stdin: JSON.stringify([{ text: 'criterion one', pass: true, evidence: 'checked' }]),
    })
    const pre = storyOk(hub, 'precommit', 'S2')
    assert.deepEqual(pre.finalFiles, [FEATURE])
    git(hub, 'add', '--', TRACKED_DIR)
    git(hub, '--literal-pathspecs', 'commit', '-qm', 'feat(demo): story 2', '--', ...pre.finalFiles, TRACKED_DIR)
    storyOk(hub, 'postcommit', 'S2')
    assert.deepEqual(changedPaths(hub, 'HEAD'), [PLAN, FEATURE].sort())
  })

  test('the reference document commit deletes the tracked folder and the PR diff shows only deletions', () => {
    // 마지막 Story의 진행 표시는 커밋되지 않은 채 남아 있고, 삭제 커밋이 함께 지운다(git rm -f)
    appendLine(hub, PLAN, LAST_MARK)
    write(hub, REF_DOC, '# demo reference\n')
    git(hub, 'add', '--', REF_DOC)
    git(hub, 'rm', '-r', '-q', '-f', '--ignore-unmatch', '--', TRACKED_DIR)
    git(hub, 'commit', '-qm', 'docs(specs): demo 참조 문서 반영')
    shas.retire = git(hub, 'rev-parse', 'HEAD').trim()
    assert.equal(existsSync(join(hub, TRACKED_DIR)), false)

    // L3: 확정 커밋 이전 기준점(init) 대비 토픽 전체 diff에 docs/topics/ 경로가 없다(기준 브랜치의 추가와
    // 토픽 브랜치의 삭제가 상쇄)
    const topicDiff = lines(git(hub, 'diff', '--name-only', `${shas.init}...${BRANCH}`))
    assert.deepEqual(topicDiff.filter(p => p.startsWith('docs/topics/')), [])
    assert.deepEqual(topicDiff.sort(), [REF_DOC, FEATURE].sort())
    // 실제 PR diff(merge-base = 계획 확정 커밋)는 확정 문서가 이미 기준 브랜치에 있으므로 세 문서의 삭제(D)만
    // 보인다. 추가·수정(진행 표시 포함)은 나타나지 않는다
    const prDiff = lines(git(hub, 'diff', '--name-status', `main...${BRANCH}`))
    assert.deepEqual(prDiff.filter(l => l.includes('docs/topics/')).sort(), [DECISIONS, PLAN, SPEC].sort().map(p => `D\t${p}`))

    // L4: PR 단계와 같은 조회(계획을 지운 마지막 커밋)로 삭제 커밋을 찾고, 그 직전 커밋에서 계획을 읽는다.
    // 커밋된 진행 표시는 있고, 마지막 Story의 표시는 이력에 없다
    const deletion = git(hub, 'log', '-1', '--format=%H', '--diff-filter=D', '--', PLAN).trim()
    assert.equal(deletion, shas.retire)
    const plan = git(hub, 'show', `${deletion}^:${PLAN}`)
    assert.match(plan, /^### \[ \] Story 2: story 2$/m)
    assert.ok(plan.includes(PROGRESS_A))
    assert.equal(plan.includes(LAST_MARK), false)
  })

  test('after the merge the base branch has no tracked topic folder', () => {
    git(hub, 'checkout', '-q', 'main')
    git(hub, 'merge', '-q', '--no-ff', '-m', `Merge ${BRANCH}`, BRANCH)
    git(hub, 'push', '-q', 'origin', 'main')
    // L5: 병합된 기준 브랜치(로컬·원격) 트리에 docs/topics/<t>/가 없다
    assert.equal(git(hub, 'ls-tree', '-r', '--name-only', 'main', '--', TRACKED_DIR), '')
    assert.equal(git(fx.remote, 'ls-tree', '-r', '--name-only', 'main', '--', TRACKED_DIR), '')
    assert.equal(existsSync(join(hub, TRACKED_DIR)), false)
    assert.ok(lines(git(fx.remote, 'ls-tree', '-r', '--name-only', 'main')).includes(REF_DOC))
  })

  test('done removes the local topic folder and the topic registration', () => {
    assert.equal(existsSync(join(hub, REPORTS_DIR, 'S2.json')), true)
    // 로컬 폴더는 무시 대상이라 보고서가 있어도 작업 트리가 깨끗하다
    assert.equal(git(hub, 'status', '--porcelain'), '')
    // 로컬 폴더 삭제는 완료 단계 스킬 동작의 재현이다. 스크립트 검증 대상은 remove-topic과 무시 상태다
    rmSync(join(hub, LOCAL_DIR), { recursive: true, force: true })
    devContext(hub, ['remove-topic', `--topic=${TOPIC}`])
    // L6: 로컬 폴더가 없고 토픽이 등록돼 있지 않다
    assert.equal(existsSync(join(hub, LOCAL_DIR)), false)
    assert.equal(Object.hasOwn(readContext(hub).topics, TOPIC), false)
    assert.equal(git(hub, 'status', '--porcelain'), '')
  })
})

describe('migrate-layout on an old layout hub', () => {
  let fx

  before(() => { fx = makeHub() })
  after(() => removeHub(fx))

  // 옛 구조: backlog/old-spec(spec:reviewing), active/old-impl(impl:in-progress)
  function writeOldLayout(hub) {
    write(hub, 'docs/_local/backlog/old-spec/spec.md', 'spec old-spec\n')
    write(hub, 'docs/_local/backlog/old-spec/spec-review-1.md', 'review old-spec\n')
    write(hub, 'docs/_local/active/old-impl/spec.md', 'spec old-impl\n')
    write(hub, 'docs/_local/active/old-impl/implementation-plan.md', 'plan old-impl\n')
    write(hub, 'docs/_local/active/old-impl/story-reports/S1.json', '{"story":"S1"}\n')
    const stamp = '2026-12-01T00:00:00.000Z'
    writeContext(hub, {
      current_topic: 'old-impl',
      topics: {
        'old-spec': {
          phase: 'spec', status: 'reviewing', spec: 'docs/_local/backlog/old-spec/spec.md',
          specReview: 'docs/_local/backlog/old-spec/spec-review-1.md', plan: null, planReview: null,
          currentStory: null, createdAt: stamp, updatedAt: stamp,
        },
        'old-impl': {
          phase: 'impl', status: 'in-progress', spec: 'docs/_local/active/old-impl/spec.md',
          plan: 'docs/_local/active/old-impl/implementation-plan.md', specReview: null, planReview: null,
          currentStory: 'S2', createdAt: stamp, updatedAt: stamp,
        },
      },
      config: { git: { baseBranch: 'main' } },
    })
  }

  // docs/ 트리 내용(상태 파일 제외)과 updatedAt을 뺀 상태
  function capture(hub) {
    const files = lines(spawnSync('find', ['docs', '-type', 'f'], { cwd: hub, encoding: 'utf8' }).stdout)
      .filter(p => p !== CONTEXT_REL).sort()
    const tree = files.map(p => `${p}\n${readFileSync(join(hub, p), 'utf8')}`)
    const stripStamps = ({ updatedAt, ...rest }) => rest
    const ctx = readContext(hub)
    const topics = Object.fromEntries(Object.entries(ctx.topics).map(([k, v]) => [k, stripStamps(v)]))
    return { tree, ctx: { ...stripStamps(ctx), topics } }
  }

  test('two runs give the same result', () => {
    const hub = fx.hub
    writeOldLayout(hub)
    const first = runNode(hub, DEV_CONTEXT, ['migrate-layout', `--root=${hub}`])
    assert.equal(first.status, 0, first.stderr)
    assert.match(first.stdout, /^moved old-spec: tracked=1 local=1$/m)
    assert.match(first.stdout, /^moved old-impl: tracked=2 local=1$/m)
    const afterFirst = capture(hub)
    assert.equal(readContext(hub).topics['old-impl'].plan, 'docs/topics/old-impl/implementation-plan.md')
    assert.equal(readContext(hub).topics['old-impl'].localDir, 'docs/_local/topics/old-impl')

    const second = runNode(hub, DEV_CONTEXT, ['migrate-layout', `--root=${hub}`])
    assert.equal(second.status, 0, second.stderr)
    // L7: 두 번째 실행은 아무것도 옮기지 않고 트리·상태(updatedAt 제외)가 첫 실행 뒤와 같다
    assert.doesNotMatch(second.stdout, /^moved /m)
    assert.match(second.stdout, /topics=0 tracked=0 local=0/)
    assert.deepEqual(capture(hub), afterFirst)
  })
})
