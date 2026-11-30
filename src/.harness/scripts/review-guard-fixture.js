// review-guard-fixture.js — review-guard 테스트 공용 fixture (운영 코드가 import하지 않는다)
// 임시 디렉토리를 저장소 루트로 삼아 dev-context.json·토픽 디렉토리·보고서를 만든다.
import { mkdirSync, writeFileSync, rmSync, realpathSync, copyFileSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const TOPIC = 'demo'
export const TOPIC_DIR = `docs/_local/active/${TOPIC}`
export const SPEC_PATH = `${TOPIC_DIR}/spec.md`
export const PLAN_PATH = `${TOPIC_DIR}/implementation-plan.md`

const SPEC_ITEMS = [
  'Clarity of Intent', 'Non-goals Defined', 'Architecture Sufficient for Planning',
  'Decision Rationale Documented', 'Open Questions Documented', 'Internal Consistency',
  'Implementation Readiness', 'Scope Appropriate',
]
const PLAN_ITEMS = [
  'Goal Coverage', 'Non-goals Respected', 'Story Independence', 'Completion Criteria Verifiable',
  'Story Type Accuracy', 'Story Size Appropriate', 'Implementation Order Valid', 'No Scope Creep',
]

// 임시 저장소 루트를 만든다. 반환: 절대 경로
export function makeRepo() {
  const id = `review-guard-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const root = join(realpathSync(tmpdir()), id)
  mkdirSync(join(root, TOPIC_DIR), { recursive: true })
  writeFileSync(join(root, SPEC_PATH), '# spec\n', 'utf8')
  writeFileSync(join(root, PLAN_PATH), '# plan\n', 'utf8')
  return root
}

export function removeRepo(root) {
  rmSync(root, { recursive: true, force: true })
}

// 토픽 기본값(spec·plan 경로)에 extra 필드를 더한 토픽 객체
export function topicData(extra = {}) {
  return { phase: 'plan', status: 'reviewing', spec: SPEC_PATH, plan: PLAN_PATH, ...extra }
}

export function writeContext(root, topics) {
  const ctx = { current_topic: TOPIC, topics, config: {} }
  writeFileSync(join(root, 'docs/_local/dev-context.json'), JSON.stringify(ctx, null, 2), 'utf8')
}

export function touch(root, relPath, content = 'x\n') {
  writeFileSync(join(root, relPath), content, 'utf8')
}

// 계약 형식의 보고서 본문을 만든다. opts로 각 부분을 바꿔 실패 케이스를 만든다.
export function buildReport(kind, opts = {}) {
  const items = kind === 'spec' ? SPEC_ITEMS : PLAN_ITEMS
  const marks = opts.marks ?? items.map(() => 'PASS')
  const title = opts.title ?? (kind === 'spec' ? '# Spec Review Result' : '# Plan Review Result')
  const header = opts.header ?? defaultHeader(kind)
  const decisionLines = opts.decisionLines ?? [`- Decision: ${opts.decision ?? 'READY'}`]
  const checklist = items
    .map((name, i) => ({ name, i, mark: marks[i] }))
    .filter(({ i }) => !(opts.dropItems ?? []).includes(i + 1))
    .map(({ name, i, mark }) => `- [${mark}] ${i + 1}. ${opts.renameItem?.[i + 1] ?? name} - evidence`)
  return [
    title, '', ...header, ...decisionLines, '',
    '## Checklist', ...checklist, '',
    '## Notes', ...(opts.notes ?? []), '',
    '## Required Fixes', ...(opts.fixes ?? []), '',
  ].join('\n')
}

function defaultHeader(kind) {
  return kind === 'spec'
    ? [`- Spec: ${SPEC_PATH}`]
    : [`- Plan: ${PLAN_PATH}`, `- Spec: ${SPEC_PATH}`]
}

// ---------- git 저장소 fixture (snapshot·verify 테스트) ----------

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url))
export const CONTEXT_PATH = 'docs/_local/dev-context.json'

export function git(root, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: root, encoding: 'utf8',
  })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout
}

// 임시 git 저장소: dev-context.js 사본과 커밋된 README·.gitignore, 미추적 notes.txt.
// ignoreLocal=false면 docs/_local/을 무시하지 않는 배포(--skip-gitignore)를 흉내 낸다.
export function makeGitRepo({ ignoreLocal = true } = {}) {
  const root = makeRepo()
  const scripts = join(root, '.harness/scripts')
  mkdirSync(scripts, { recursive: true })
  copyFileSync(join(SCRIPTS_DIR, 'package.json'), join(scripts, 'package.json'))
  copyFileSync(join(SCRIPTS_DIR, 'dev-context.js'), join(scripts, 'dev-context.js'))
  writeFileSync(join(root, '.gitignore'), ignoreLocal ? 'docs/_local/\n' : '', 'utf8')
  writeFileSync(join(root, 'README.md'), '# fixture\n', 'utf8')
  git(root, 'init', '-q')
  git(root, 'add', '.gitignore', 'README.md', '.harness')
  git(root, 'commit', '-qm', 'init')
  writeFileSync(join(root, 'notes.txt'), 'untracked\n', 'utf8')
  return root
}

// 기록 디렉토리를 둘 HOME 대역
export function makeHome() {
  const home = join(realpathSync(tmpdir()), `review-guard-home-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(home, { recursive: true })
  return home
}

export function readJson(root, relPath) {
  return JSON.parse(readFileSync(join(root, relPath), 'utf8'))
}
