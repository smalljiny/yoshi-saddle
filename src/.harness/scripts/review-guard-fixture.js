// review-guard-fixture.js — review-guard 테스트 공용 fixture (운영 코드가 import하지 않는다)
// 임시 디렉토리를 저장소 루트로 삼아 dev-context.json·토픽 디렉토리·보고서를 만든다.
import { mkdirSync, writeFileSync, rmSync, realpathSync, copyFileSync, readFileSync, chmodSync, cpSync, appendFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

export const TOPIC = 'demo'
// 로컬 폴더(리뷰 보고서 디렉토리, 토픽의 localDir). git이 무시한다
export const TOPIC_DIR = `docs/_local/topics/${TOPIC}`
// 추적 폴더: spec·plan이 있고 git에 커밋된다
export const TRACKED_DIR = `docs/topics/${TOPIC}`
export const SPEC_PATH = `${TRACKED_DIR}/spec.md`
export const PLAN_PATH = `${TRACKED_DIR}/implementation-plan.md`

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
  mkdirSync(join(root, TRACKED_DIR), { recursive: true })
  writeFileSync(join(root, SPEC_PATH), '# spec\n', 'utf8')
  writeFileSync(join(root, PLAN_PATH), '# plan\n', 'utf8')
  return root
}

export function removeRepo(root) {
  rmSync(root, { recursive: true, force: true })
}

// 토픽 기본값(spec·plan 추적 경로, localDir)에 extra 필드를 더한 토픽 객체
export function topicData(extra = {}) {
  return { phase: 'plan', status: 'reviewing', spec: SPEC_PATH, plan: PLAN_PATH, localDir: TOPIC_DIR, ...extra }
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

// maintenance.auto=false: 커밋 뒤 백그라운드 maintenance가 .git/objects/maintenance.lock을 만들었다 지워 .git 복사가 실패하는 것을 막는다
export function git(root, ...args) {
  const r = spawnSync('git', ['-c', 'maintenance.auto=false', '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: root, encoding: 'utf8',
  })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout
}

export const headOf = root => git(root, 'rev-parse', 'HEAD').trim()

export const currentBranch = root => git(root, 'symbolic-ref', '--short', 'HEAD').trim()

// git 설정의 branch 섹션 텍스트
export const branchConfig = (branch, ...lines) => `[branch "${branch}"]\n${lines.map(l => `\t${l}\n`).join('')}`

// verify가 알리는 커밋 범위
export const rangeOf = (from, to) => `HEAD: ${from.slice(0, 7)}..${to.slice(0, 7)}`

export const looseObjectPath = (root, sha) => join(root, '.git/objects', sha.slice(0, 2), sha.slice(2))

// sha의 loose object 파일을 다른 내용으로 덮어쓴다(이름과 내용의 해시가 어긋난 객체)
export function forgeObject(root, sha, type, body) {
  const file = looseObjectPath(root, sha)
  rmSync(file, { force: true })
  writeFileSync(file, deflateSync(Buffer.concat([Buffer.from(`${type} ${body.length}\0`), body])))
}

// fn을 실행하는 동안 PATH의 git을 대역 셸 스크립트로 바꾼다. scriptOf(실제 git 경로) → 스크립트 본문
export function withGitStandIn(home, scriptOf, fn) {
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
  const bin = join(home, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'git'), `#!/bin/sh\n${scriptOf(realGit)}\n`)
  chmodSync(join(bin, 'git'), 0o755)
  const saved = process.env.PATH
  process.env.PATH = `${bin}:${saved}`
  try {
    return fn()
  } finally {
    process.env.PATH = saved
  }
}

// 테스트 동안만 process.env의 값을 바꾼다
export function withEnv(name, value, fn) {
  const saved = process.env[name]
  process.env[name] = value
  try {
    return fn()
  } finally {
    if (saved === undefined) delete process.env[name]
    else process.env[name] = saved
  }
}

// 임시 git 저장소: dev-context.js·validate-path.js 사본과 커밋된 README·.gitignore, 미추적 notes.txt.
// 추적 폴더의 spec·plan은 커밋한다(commitTracked=false면 미추적으로 둔다 — 첫 확정 커밋 전 상태).
// ignoreLocal=false면 docs/_local/을 무시하지 않는 배포(--skip-gitignore)를 흉내 낸다.
export function makeGitRepo({ ignoreLocal = true, commitTracked = true } = {}) {
  const root = makeRepo()
  const scripts = join(root, '.harness/scripts')
  mkdirSync(scripts, { recursive: true })
  copyFileSync(join(SCRIPTS_DIR, 'package.json'), join(scripts, 'package.json'))
  copyFileSync(join(SCRIPTS_DIR, 'dev-context.js'), join(scripts, 'dev-context.js'))
  copyFileSync(join(SCRIPTS_DIR, 'validate-path.js'), join(scripts, 'validate-path.js'))  // dev-context.js가 import한다
  writeFileSync(join(root, '.gitignore'), ignoreLocal ? 'docs/_local/\n' : '', 'utf8')
  writeFileSync(join(root, 'README.md'), '# fixture\n', 'utf8')
  git(root, 'init', '-q')
  git(root, 'add', '.gitignore', 'README.md', '.harness', ...(commitTracked ? [TRACKED_DIR] : []))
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

// ---------- git 설정 공격 fixture (H2) ----------

// 실행되면 marker를 만들고 stdin을 그대로 내보내는 스크립트(clean 필터로도 쓴다). 반환: { script, marker }
export function markerScript(dir, name) {
  const marker = join(dir, `${name}-ran`)
  const script = join(dir, `${name}.sh`)
  writeFileSync(script, `#!/bin/sh\ntouch '${marker}'\ncat\n`)
  chmodSync(script, 0o755)
  return { script, marker }
}

// 실제 git 디렉토리를 dest로 복사하고 clean 필터 x를 심는다(공격자 git 디렉토리)
export function evilGitDir(srcGitDir, dest, filterScript) {
  cpSync(srcGitDir, dest, { recursive: true })
  appendFileSync(join(dest, 'config'), `[filter "x"]\n\tclean = ${filterScript}\n`)
  return dest
}

// 워크스페이스에 필터를 거는 속성 파일과, 필터가 돌 수밖에 없는 추적 파일 변경
export function armFilter(root) {
  writeFileSync(join(root, '.gitattributes'), '* filter=x\n', 'utf8')
  writeFileSync(join(root, 'README.md'), '# changed\n', 'utf8')
}

// root의 linked worktree(<root>-wt)를 만들고 로컬·추적 토픽 디렉토리와 spec·plan을 둔다. 반환: 절대 경로
export function makeWorktree(root) {
  const wt = `${root}-wt`
  git(root, 'worktree', 'add', '-q', wt)
  mkdirSync(join(wt, TOPIC_DIR), { recursive: true })
  mkdirSync(join(wt, TRACKED_DIR), { recursive: true })
  writeFileSync(join(wt, SPEC_PATH), '# spec\n', 'utf8')
  writeFileSync(join(wt, PLAN_PATH), '# plan\n', 'utf8')
  return wt
}

// 리뷰어가 심는 submodule: 인덱스의 gitlink(160000)와, 자기 config에 clean 필터를 둔 중첩 저장소 sub/.
// 상위 git status·diff가 sub/에서 자식 git을 띄우면 그 필터가 돈다
export function plantSubmodule(root, filterScript) {
  const sub = join(root, 'sub')
  mkdirSync(sub)
  writeFileSync(join(sub, 'g'), 'g\n', 'utf8')
  git(sub, 'init', '-q')
  git(sub, 'add', 'g')
  git(sub, 'commit', '-qm', 'sub')
  const sha = git(sub, 'rev-parse', 'HEAD').trim()
  appendFileSync(join(sub, '.git/config'), `[filter "pwn"]\n\tclean = ${filterScript}\n`)
  writeFileSync(join(sub, '.gitattributes'), 'g filter=pwn\n', 'utf8')
  // 크기가 같아야 git이 크기만으로 판정하지 못하고 clean 필터로 내용을 다시 해시한다
  writeFileSync(join(sub, 'g'), 'h\n', 'utf8')
  writeFileSync(join(root, '.gitmodules'), '[submodule "sub"]\n\tpath = sub\n\turl = ./sub\n', 'utf8')
  git(root, 'update-index', '--add', '--cacheinfo', `160000,${sha},sub`)
  return sha
}
