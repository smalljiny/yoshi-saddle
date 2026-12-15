// story-check-fixture.js — story-check 테스트 공용 fixture (운영 코드가 import하지 않는다)
// 임시 git 저장소를 만들고, 추적 토픽 폴더(docs/topics/)에 계획 문서를, 로컬 토픽 폴더(docs/_local/, gitignore 대상)에
// 보고서를 둔다.
import { mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main } from './story-check.js'

export const TOPIC_DIR = 'docs/_local/topics/demo'
export const TRACKED_DIR = 'docs/topics/demo'
export const PLAN_PATH = `${TRACKED_DIR}/implementation-plan.md`
export const REPORTS_DIR = `${TOPIC_DIR}/story-reports`
export const CONTRACT_PATH = join(dirname(fileURLToPath(import.meta.url)), '../contracts/completion-report.md')
export const NOW = new Date(Date.UTC(2026, 11, 5, 13, 41, 43))

export function git(root, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: root, encoding: 'utf8',
  })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout
}

// 커밋된 README·src/old.js·src/keep.js·추적 계획 문서와 docs/_local/ 무시 규칙을 가진 임시 저장소. 반환: 절대 경로
export function makeRepo() {
  const id = `story-check-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const root = join(realpathSync(tmpdir()), id)
  mkdirSync(join(root, 'src'), { recursive: true })
  mkdirSync(join(root, TOPIC_DIR), { recursive: true })
  writeFileSync(join(root, '.gitignore'), 'docs/_local/\n', 'utf8')
  writeFileSync(join(root, 'README.md'), '# fixture\n', 'utf8')
  writeFileSync(join(root, 'src/old.js'), 'export const old = 1\n', 'utf8')
  writeFileSync(join(root, 'src/keep.js'), 'export const keep = 1\n', 'utf8')
  mkdirSync(join(root, TRACKED_DIR), { recursive: true })
  writeFileSync(join(root, PLAN_PATH), '# Implementation Plan: demo\n', 'utf8')
  git(root, 'init', '-q')
  git(root, 'add', '.gitignore', 'README.md', 'src', PLAN_PATH)
  git(root, 'commit', '-qm', 'init')
  return root
}

export function removeRepo(root) {
  rmSync(root, { recursive: true, force: true })
}

export function write(root, relPath, content = 'x\n') {
  mkdirSync(dirname(join(root, relPath)), { recursive: true })
  writeFileSync(join(root, relPath), content, 'utf8')
}

export function readJson(root, relPath) {
  return JSON.parse(readFileSync(join(root, relPath), 'utf8'))
}

export function exists(root, relPath) {
  return existsSync(join(root, relPath))
}

// Story 정의 배열로 계획 문서를 쓴다. story: { n, type, tasks: [id], criteria: [text], commit, done, checked }
export function writePlan(root, stories) {
  const blocks = stories.map(s => [
    `### [${s.checked ? 'x' : ' '}] Story ${s.n}: story ${s.n}`,
    `- **Type**: ${s.type}`,
    `- **Goal**: goal ${s.n}`,
    '- **Tasks**:',
    ...s.tasks.flatMap(id => [`  - [ ] ${id} — do ${id}`, `    - detail of ${id}`]),
    '- **Completion Criteria**:',
    ...(s.criteria ?? ['criterion one']).map(c => `  - [ ] ${c}`),
    ...(s.done ? [`- **Done**: ${s.done}`] : []),
    `- **Commit**: \`${s.commit ?? `feat(demo): story ${s.n}`}\``,
    '  ```',
    `  body of story ${s.n}`,
    '  ```',
    '',
  ].join('\n'))
  write(root, PLAN_PATH, ['# Implementation Plan: demo', '', '## Story List', '', ...blocks, '## Notes', ''].join('\n'))
}

// 계약 형식의 보고서 객체. overrides로 필드를 바꾼다
export function report(story, attempt, overrides = {}) {
  return {
    schema: 1,
    story,
    attempt,
    result: 'complete',
    tasks: [],
    changedFiles: [],
    testRuns: [{ command: 'node --test', exitCode: 0, summary: 'pass 1 fail 0' }],
    failureReason: null,
    ...overrides,
  }
}

export function writeReport(root, story, value) {
  const body = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  write(root, `${REPORTS_DIR}/${story}.json`, body)
}

// main을 같은 프로세스에서 호출한다. 반환: { code, out(파싱한 JSON) }
export function run(root, argv, { stdin = '', stage } = {}) {
  let raw = ''
  const code = main(argv, {
    cwd: root, now: () => NOW, write: s => { raw += s }, writeErr: () => {}, readStdin: () => stdin, stage,
  })
  const lines = raw.split('\n')
  if (lines.length !== 2 || lines[1] !== '') throw new Error(`stdout must be one JSON line: ${raw}`)
  return { code, out: JSON.parse(lines[0]) }
}

export const args = (sub, story, extra = []) => [sub, `--story=${story}`, `--topic-dir=${TOPIC_DIR}`, ...extra]
export const snapshot = (root, story) => run(root, args('snapshot', story))
export const verify = (root, story) => run(root, args('verify', story, [`--plan=${PLAN_PATH}`]))
export const codes = out => (out.problems ?? []).map(p => p.code)

// 계약 문서의 첫 json 코드 블록(예시 보고서)을 읽는다
export function contractExample() {
  const text = readFileSync(CONTRACT_PATH, 'utf8')
  const m = text.match(/```json\n([\s\S]*?)```/)
  if (!m) throw new Error('no json example in contract')
  return JSON.parse(m[1])
}
