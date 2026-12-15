// dev-context.migrate.test.js — migrate-layout 통합 테스트 (node:test)
// 임시 루트에 옛 구조(docs/_local/backlog|active|done/<topic>/)를 만들고 실제 프로세스로 실행한다.
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync,
  readdirSync, lstatSync, readlinkSync, symlinkSync, chmodSync,
} from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(__dirname, 'dev-context.js')

const roots = []
afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop(), { recursive: true, force: true })
})

function put(root, rel, content) {
  const p = join(root, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, content)
}

function ctxPath(root) {
  return join(root, 'docs/_local/dev-context.json')
}

function readCtx(root) {
  return JSON.parse(readFileSync(ctxPath(root), 'utf8'))
}

// 상태 파일에서 최상위 updatedAt을 뺀 사본
function ctxWithoutUpdatedAt(root) {
  const { updatedAt, ...rest } = readCtx(root)
  return rest
}

const STAMP = '2026-12-01T00:00:00.000Z'

// 픽스처: a(backlog, spec:reviewing), b(active, impl:in-progress), c(done 아카이브), d(미등록 active), e(localDir 없음, 폴더 없음)
function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'migrate-layout-'))
  roots.push(root)
  put(root, 'docs/_local/backlog/a/spec.md', 'spec a\n')
  put(root, 'docs/_local/backlog/a/spec-decisions.md', 'decisions a\n')
  put(root, 'docs/_local/backlog/a/spec-review-1.md', 'review a\n')
  put(root, 'docs/_local/active/b/spec.md', 'spec b\n')
  put(root, 'docs/_local/active/b/implementation-plan.md', 'plan b\n')
  put(root, 'docs/_local/active/b/plan-review-1.md', 'plan review b\n')
  put(root, 'docs/_local/active/b/review-report-1.md', 'report b\n')
  put(root, 'docs/_local/active/b/story-reports/S1.json', '{"story":"S1"}\n')
  put(root, 'docs/_local/done/c/spec.md', 'spec c\n')
  put(root, 'docs/_local/done/c/implementation-plan.md', 'plan c\n')
  put(root, 'docs/_local/done/c/story-reports/S1.json', '{"c":1}\n')
  put(root, 'docs/_local/active/d/spec.md', 'spec d\n')
  put(root, 'docs/_local/active/d/notes.md', 'notes d\n')
  const ctx = {
    current_topic: 'b',
    topics: {
      a: {
        phase: 'spec', status: 'reviewing',
        spec: 'docs/_local/backlog/a/spec.md',
        specReview: 'docs/_local/backlog/a/spec-review-1.md',
        reviewBaseline: 'spec-review-261201000000.md',
        plan: null, planReview: null, currentStory: null,
        createdAt: STAMP, updatedAt: STAMP,
      },
      b: {
        phase: 'impl', status: 'in-progress',
        spec: 'docs/_local/active/b/spec.md',
        plan: 'docs/_local/active/b/implementation-plan.md',
        specReview: null,
        planReview: 'docs/_local/active/b/plan-review-1.md',
        currentStory: 'S2',
        createdAt: STAMP, updatedAt: STAMP,
      },
      e: {
        phase: 'spec', status: 'drafting',
        spec: 'docs/topics/e/spec.md',
        createdAt: STAMP, updatedAt: STAMP,
      },
      f: {
        phase: 'plan', status: 'confirmed',
        spec: 'docs/topics/f/spec.md',
        plan: 'docs/topics/f/implementation-plan.md',
        specReview: 'docs/_local/topics/f/spec-review-1.md',
        planReview: 'docs/_local/topics/f/plan-review-1.md',
        localDir: 'docs/_local/topics/f',
        createdAt: STAMP, updatedAt: STAMP,
      },
    },
    config: {},
    updatedAt: STAMP,
  }
  put(root, 'docs/_local/dev-context.json', JSON.stringify(ctx, null, 2) + '\n')
  return root
}

// statePath: undefined이면 루트 안 상태 파일, null이면 DEV_CONTEXT_PATH를 넘기지 않는다.
function migrate(root, statePath) {
  const { DEV_CONTEXT_PATH: _ignored, ...baseEnv } = process.env
  const env = statePath === null ? baseEnv : { ...baseEnv, DEV_CONTEXT_PATH: statePath ?? ctxPath(root) }
  return spawnSync('node', [SCRIPT, 'migrate-layout', `--root=${root}`], { encoding: 'utf8', env })
}

// 이전이 실패했을 때 트리·상태 파일이 실행 전과 같은지 확인한다.
function assertNothingMoved(root, run) {
  const treeBefore = docsHashWithoutCtx(root)
  const ctxBefore = read(root, 'docs/_local/dev-context.json')
  const r = run()
  assert.equal(docsHashWithoutCtx(root), treeBefore)
  assert.equal(read(root, 'docs/_local/dev-context.json'), ctxBefore)
  return r
}

// 디렉토리 아래 모든 항목(경로·종류·내용)을 정렬해 해시한다. 링크는 따라가지 않는다.
function listTree(dir, prefix = '') {
  if (!existsSync(dir)) return []
  return readdirSync(dir).sort().flatMap((name) => {
    const abs = join(dir, name)
    const rel = prefix + name
    const st = lstatSync(abs)
    if (st.isSymbolicLink()) return [`L ${rel} -> ${readlinkSync(abs)}`]
    if (st.isDirectory()) return [`D ${rel}`, ...listTree(abs, rel + '/')]
    const h = createHash('sha256').update(readFileSync(abs)).digest('hex')
    return [`F ${rel} ${h}`]
  })
}

function treeHash(dir, keep = () => true) {
  return createHash('sha256').update(listTree(dir).filter(keep).join('\n')).digest('hex')
}

// docs/ 트리(상태 파일 제외) 해시. 상태 파일은 updatedAt을 빼고 따로 비교한다.
function docsHashWithoutCtx(root) {
  return treeHash(join(root, 'docs'), (l) => !l.startsWith('F _local/dev-context.json '))
}

function exists(root, rel) {
  return existsSync(join(root, rel))
}

function read(root, rel) {
  return readFileSync(join(root, rel), 'utf8')
}

test('m1: three docs go to docs/topics/<t>/, the rest (with subdirs) to docs/_local/topics/<t>/, old folders removed', () => {
  const root = makeFixture()
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(read(root, 'docs/topics/a/spec.md'), 'spec a\n')
  assert.equal(read(root, 'docs/topics/a/spec-decisions.md'), 'decisions a\n')
  assert.equal(read(root, 'docs/_local/topics/a/spec-review-1.md'), 'review a\n')
  assert.equal(read(root, 'docs/topics/b/spec.md'), 'spec b\n')
  assert.equal(read(root, 'docs/topics/b/implementation-plan.md'), 'plan b\n')
  assert.equal(read(root, 'docs/_local/topics/b/plan-review-1.md'), 'plan review b\n')
  assert.equal(read(root, 'docs/_local/topics/b/review-report-1.md'), 'report b\n')
  assert.equal(read(root, 'docs/_local/topics/b/story-reports/S1.json'), '{"story":"S1"}\n')
  assert.equal(read(root, 'docs/topics/d/spec.md'), 'spec d\n')
  assert.equal(read(root, 'docs/_local/topics/d/notes.md'), 'notes d\n')
  assert.equal(exists(root, 'docs/topics/a/spec-review-1.md'), false)
  assert.equal(exists(root, 'docs/_local/topics/b/spec.md'), false)
  assert.equal(exists(root, 'docs/_local/backlog/a'), false)
  assert.equal(exists(root, 'docs/_local/active/b'), false)
  assert.equal(exists(root, 'docs/_local/active/d'), false)
  assert.match(r.stdout, /^moved a: tracked=2 local=1$/m)
  assert.match(r.stdout, /^moved b: tracked=2 local=3$/m)
  assert.match(r.stdout, /^moved d: tracked=1 local=1$/m)
  assert.match(r.stdout, /No commit/)
})

test('m2: spec/plan point to tracked paths, reviews to local paths, localDir set, other fields unchanged', () => {
  const root = makeFixture()
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  const { topics } = readCtx(root)
  assert.equal(topics.a.spec, 'docs/topics/a/spec.md')
  assert.equal(topics.a.specReview, 'docs/_local/topics/a/spec-review-1.md')
  assert.equal(topics.a.localDir, 'docs/_local/topics/a')
  assert.equal(topics.a.reviewBaseline, 'spec-review-261201000000.md')
  assert.equal(topics.a.phase, 'spec')
  assert.equal(topics.a.status, 'reviewing')
  assert.equal(topics.a.plan, null)
  assert.equal(topics.b.spec, 'docs/topics/b/spec.md')
  assert.equal(topics.b.plan, 'docs/topics/b/implementation-plan.md')
  assert.equal(topics.b.planReview, 'docs/_local/topics/b/plan-review-1.md')
  assert.equal(topics.b.specReview, null)
  assert.equal(topics.b.localDir, 'docs/_local/topics/b')
  assert.equal(topics.b.phase, 'impl')
  assert.equal(topics.b.status, 'in-progress')
  assert.equal(topics.b.currentStory, 'S2')
  // 미등록 폴더 d는 토픽으로 등록하지 않는다
  assert.equal(Object.hasOwn(topics, 'd'), false)
})

test('m3: done/ archive is byte-for-byte unchanged', () => {
  const root = makeFixture()
  const before = treeHash(join(root, 'docs/_local/done'))
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(treeHash(join(root, 'docs/_local/done')), before)
  assert.equal(read(root, 'docs/_local/done/c/spec.md'), 'spec c\n')
  assert.equal(exists(root, 'docs/topics/c'), false)
})

test('m4: second run gives the same file tree and state (minus updatedAt) and reports zero moves', () => {
  const root = makeFixture()
  const first = migrate(root)
  assert.equal(first.status, 0, first.stderr)
  const treeAfterFirst = docsHashWithoutCtx(root)
  const ctxAfterFirst = ctxWithoutUpdatedAt(root)
  const second = migrate(root)
  assert.equal(second.status, 0, second.stderr)
  assert.equal(docsHashWithoutCtx(root), treeAfterFirst)
  assert.deepEqual(ctxWithoutUpdatedAt(root), ctxAfterFirst)
  assert.doesNotMatch(second.stdout, /^moved /m)
  assert.match(second.stdout, /topics=0 tracked=0 local=0/)
})

test('m5a: same-content file already at the target removes only the source', () => {
  const root = makeFixture()
  put(root, 'docs/topics/a/spec.md', 'spec a\n')
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(read(root, 'docs/topics/a/spec.md'), 'spec a\n')
  assert.equal(exists(root, 'docs/_local/backlog/a'), false)
  assert.match(r.stdout, /^moved a: tracked=1 local=1$/m)
  assert.match(r.stdout, /duplicates=1/)
})

test('m5b: different-content file at the target moves nothing and exits 3 with the conflict path', () => {
  const root = makeFixture()
  put(root, 'docs/_local/topics/b/story-reports/S1.json', '{"other":true}\n')
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /docs\/_local\/topics\/b\/story-reports\/S1\.json/)
  assert.equal(exists(root, 'docs/topics/a/spec.md'), false)
})

test('m6: registered topic without localDir and without a folder gets localDir', () => {
  const root = makeFixture()
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  const { topics } = readCtx(root)
  assert.equal(topics.e.localDir, 'docs/_local/topics/e')
  assert.equal(topics.e.spec, 'docs/topics/e/spec.md')
})

test('m7: new tracked files stay untracked; no commit is made', () => {
  const root = makeFixture()
  const git = (...a) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' })
  git('init', '-q')
  writeFileSync(join(root, '.gitignore'), 'docs/_local/\n')
  git('add', '.gitignore')
  git('commit', '-q', '-m', 'init')
  const countBefore = git('rev-list', '--count', 'HEAD').trim()
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), countBefore)
  const status = git('status', '--porcelain', '--untracked-files=all')
  assert.match(status, /^\?\? docs\/topics\/a\/spec\.md$/m)
  assert.match(status, /^\?\? docs\/topics\/b\/implementation-plan\.md$/m)
  assert.doesNotMatch(status, /^A /m)
  assert.doesNotMatch(status, /docs\/_local\//)
})

test('m8b: topic with localDir and new-path fields is byte-identical after the first run', () => {
  const root = makeFixture()
  const before = readCtx(root).topics.f
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(readCtx(root).topics.f, before)
  assert.equal(readCtx(root).topics.f.updatedAt, STAMP)
})

test('m8: topic whose fields already point to new paths is left unchanged', () => {
  const root = makeFixture()
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  const { topics } = readCtx(root)
  assert.deepEqual(topics.e, {
    phase: 'spec', status: 'drafting',
    spec: 'docs/topics/e/spec.md',
    localDir: 'docs/_local/topics/e',
    createdAt: STAMP,
    updatedAt: topics.e.updatedAt,
  })
  // 이미 새 경로인 필드는 이전 대상이 아니다: 두 번째 실행에서 e 항목이 그대로다
  const before = topics.e
  assert.equal(migrate(root).status, 0)
  assert.deepEqual(readCtx(root).topics.e, before)
})

test('m9a: symlinked topic folder is not moved and exits 3', () => {
  const root = makeFixture()
  put(root, 'elsewhere/s/spec.md', 'spec s\n')
  symlinkSync(join(root, 'elsewhere/s'), join(root, 'docs/_local/active/s'))
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /docs\/_local\/active\/s/)
  assert.equal(read(root, 'elsewhere/s/spec.md'), 'spec s\n')
})

test('m9b: symlinked file inside a topic folder is not moved and exits 3', () => {
  const root = makeFixture()
  put(root, 'elsewhere/secret.md', 'secret\n')
  symlinkSync(join(root, 'elsewhere/secret.md'), join(root, 'docs/_local/active/b/link.md'))
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /docs\/_local\/active\/b\/link\.md/)
})

test('m9c: symlinked docs/_local ancestor is not followed and exits 3', () => {
  const root = mkdtempSync(join(tmpdir(), 'migrate-layout-'))
  roots.push(root)
  put(root, 'elsewhere/_local/backlog/x/spec.md', 'spec x\n')
  put(root, 'elsewhere/_local/dev-context.json', JSON.stringify({ current_topic: null, topics: {}, config: {} }) + '\n')
  mkdirSync(join(root, 'docs'))
  symlinkSync(join(root, 'elsewhere/_local'), join(root, 'docs/_local'))
  const r = migrate(root)
  assert.equal(r.status, 3)
  assert.match(r.stderr, /symlink or non-directory: docs\/_local/)
  assert.equal(read(root, 'elsewhere/_local/backlog/x/spec.md'), 'spec x\n')
  assert.equal(exists(root, 'docs/topics'), false)
})

test('m9d: symlinked docs/topics ancestor exits 3 and moves nothing', () => {
  const root = makeFixture()
  mkdirSync(join(root, 'elsewhere/topics'), { recursive: true })
  symlinkSync(join(root, 'elsewhere/topics'), join(root, 'docs/topics'))
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /docs\/topics/)
  assert.deepEqual(readdirSync(join(root, 'elsewhere/topics')), [])
})

test('m10a: state file outside --root exits 2 and moves nothing', () => {
  const root = makeFixture()
  const other = mkdtempSync(join(tmpdir(), 'migrate-other-'))
  roots.push(other)
  const otherCtx = join(other, 'dev-context.json')
  writeFileSync(otherCtx, '{"current_topic":null,"topics":{},"config":{}}\n')
  const r = assertNothingMoved(root, () => migrate(root, otherCtx))
  assert.equal(r.status, 2)
  assert.match(r.stderr, /state file .* is not inside --root/)
  assert.equal(readFileSync(otherCtx, 'utf8'), '{"current_topic":null,"topics":{},"config":{}}\n')
})

test('m10b: --root without DEV_CONTEXT_PATH exits 2 (default state file is outside root)', () => {
  const root = mkdtempSync(join(tmpdir(), 'migrate-layout-'))
  roots.push(root)
  put(root, 'docs/_local/active/x/spec.md', 'spec x\n')
  const r = migrate(root, null)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /not inside --root/)
  assert.equal(read(root, 'docs/_local/active/x/spec.md'), 'spec x\n')
  assert.equal(exists(root, 'docs/topics'), false)
})

test('m11: same topic in backlog and active exits 3 and moves nothing', () => {
  const root = makeFixture()
  put(root, 'docs/_local/backlog/b/other.md', 'other b\n')
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /docs\/_local\/backlog\/b/)
  assert.match(r.stderr, /docs\/_local\/active\/b/)
})

test('m12: invalid topic folder name exits 3 and moves nothing', () => {
  const root = makeFixture()
  put(root, 'docs/_local/active/bad.name/spec.md', 'bad\n')
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /invalid topic folder name: docs\/_local\/active\/bad\.name/)
})

test('m13: field value rejected by the path rule exits 3 and moves nothing', () => {
  const root = makeFixture()
  const ctx = readCtx(root)
  const next = { ...ctx, topics: { ...ctx.topics, a: { ...ctx.topics.a, specReview: 'docs/_local/backlog/a/../x.md' } } }
  writeFileSync(ctxPath(root), JSON.stringify(next, null, 2) + '\n')
  const r = assertNothingMoved(root, () => migrate(root))
  assert.equal(r.status, 3)
  assert.match(r.stderr, /a\.specReview/)
})

test('m14: field rewrite follows file classification (spec pointing to spec-v2.md goes local)', () => {
  const root = makeFixture()
  put(root, 'docs/_local/backlog/a/spec-v2.md', 'spec v2\n')
  const ctx = readCtx(root)
  const next = { ...ctx, topics: { ...ctx.topics, a: { ...ctx.topics.a, spec: 'docs/_local/backlog/a/spec-v2.md' } } }
  writeFileSync(ctxPath(root), JSON.stringify(next, null, 2) + '\n')
  const r = migrate(root)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(read(root, 'docs/_local/topics/a/spec-v2.md'), 'spec v2\n')
  assert.equal(readCtx(root).topics.a.spec, 'docs/_local/topics/a/spec-v2.md')
})

const isRoot = typeof process.getuid === 'function' && process.getuid() === 0
test('m15: a mid-way move failure exits 1 with source, target and moved count; rerun completes', { skip: isRoot }, () => {
  const root = makeFixture()
  mkdirSync(join(root, 'docs/_local/topics/b'), { recursive: true })
  chmodSync(join(root, 'docs/_local/topics/b'), 0o555)
  let r
  try {
    r = migrate(root)
  } finally {
    chmodSync(join(root, 'docs/_local/topics/b'), 0o755)
  }
  assert.equal(r.status, 1)
  assert.match(r.stderr, /docs\/_local\/active\/b\/plan-review-1\.md/)
  assert.match(r.stderr, /docs\/_local\/topics\/b\/plan-review-1\.md/)
  assert.match(r.stderr, /already moved 4 file/)
  const again = migrate(root)
  assert.equal(again.status, 0, again.stderr)
  assert.equal(read(root, 'docs/topics/b/implementation-plan.md'), 'plan b\n')
  assert.equal(read(root, 'docs/_local/topics/b/story-reports/S1.json'), '{"story":"S1"}\n')
  assert.equal(exists(root, 'docs/_local/active/b'), false)
  assert.equal(readCtx(root).topics.b.plan, 'docs/topics/b/implementation-plan.md')
})
