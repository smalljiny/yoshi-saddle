// topic-docs-lib.js — topic-docs.js 공용 헬퍼 (git 호출·dev-context 조회·이름 규칙)
// 모든 외부 실행은 spawnSync 인자 배열이다(셸 보간 없음). git 호출은 항상 --literal-pathspecs를 붙인다.
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEV_CONTEXT_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'dev-context.js')

// 인자·실행 오류(exit 1 + {ok:false,error}). fast-forward한 뒤 난 오류는 당겨 온 커밋 수를 함께 갖는다
export class TopicDocsError extends Error {
  constructor(message, { fastForwarded = 0, cause } = {}) {
    super(message, { cause })
    this.fastForwarded = fastForwarded
  }
}

export const TRACKED_ROOT = 'docs/topics/'

// dev-context.js의 토픽 이름 규칙과 같다(spec §3.2)
const RESERVED_TOPIC_NAMES = new Set(['__proto__', 'constructor', 'prototype', 'null'])
export function validateTopic(name) {
  const ok = typeof name === 'string' && /^[A-Za-z0-9_-]+$/.test(name) && !name.startsWith('-')
    && !RESERVED_TOPIC_NAMES.has(name)
  if (!ok) throw new TopicDocsError(`invalid topic name: ${JSON.stringify(String(name))}`)
  return name
}

// dev-context.js branchNameRule과 같은 규칙. 원격 이름에도 쓴다. 통과하면 true
export function isValidRefName(value) {
  return typeof value === 'string'
    && /^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$/.test(value)
    && !value.includes('..')
    && !/^(null|true|false|-?\d+)$/.test(value)
}

export function parseArgs(argv) {
  const entries = new Map()
  for (const arg of argv.filter(a => a.startsWith('--'))) {
    const eq = arg.indexOf('=')
    entries.set(eq < 0 ? arg.slice(2) : arg.slice(2, eq), eq < 0 ? true : arg.slice(eq + 1))
  }
  return Object.fromEntries(entries)
}

export function optionalString(args, key) {
  if (!Object.hasOwn(args, key)) return undefined
  const value = args[key]
  if (typeof value !== 'string' || value === '') throw new TopicDocsError(`--${key} requires a value`)
  return value
}

export function requireString(args, key) {
  const value = optionalString(args, key)
  if (value === undefined) throw new TopicDocsError(`missing --${key}=<value>`)
  return value
}

// git 호출. 반환: { status, stdout, stderr }. input은 stdin으로 넘긴다
export function git(root, args, { input } = {}) {
  const r = spawnSync('git', ['--literal-pathspecs', ...args], {
    cwd: root, encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024,
  })
  if (r.error) throw new TopicDocsError(`git ${args[0]} failed to start: ${r.error.message}`)
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
}

// 성공해야 하는 git 호출. 실패하면 실행 오류다. 반환: stdout
export function gitOk(root, args, opts) {
  const r = git(root, args, opts)
  if (r.status !== 0) throw new TopicDocsError(`git ${args[0]} failed: ${failureText(r)}`)
  return r.stdout
}

export const firstLine = text => String(text).trim().split('\n')[0] ?? ''

// 실패한 git 호출의 설명. -q로 stderr가 비어도 빈 문자열이 되지 않게 stdout과 종료 코드를 함께 쓴다
export function failureText(r) {
  const text = firstLine(r.stderr) || firstLine(r.stdout)
  return `${text ? `${text} ` : ''}(exit code ${r.status})`
}

// 실패한 git 호출의 출력 전체를 한 줄로 만든다. 여러 줄에 걸친 파일 목록까지 보여야 할 때 쓴다
export function fullFailureText(r) {
  const text = (r.stderr.trim() || r.stdout.trim()).split(/\s*\n\s*/).join(' ')
  return `${text ? `${text} ` : ''}(exit code ${r.status})`
}

export const splitZ = text => text.split('\0').filter(Boolean)

// cwd가 저장소 최상위인지 확인한다
export function assertRepoRoot(root) {
  const r = git(root, ['rev-parse', '--show-prefix'])
  if (r.status !== 0) throw new TopicDocsError('not inside a git repository')
  if (r.stdout.trim() !== '') throw new TopicDocsError('run from the repository root')
}

// dev-context.js를 호출한다(DEV_CONTEXT_PATH는 환경 그대로 전달). 반환: { status, stdout, stderr }
function devContext(root, args) {
  const r = spawnSync(process.execPath, [DEV_CONTEXT_SCRIPT, ...args], { cwd: root, encoding: 'utf8' })
  if (r.error) throw new TopicDocsError(`dev-context.js failed to start: ${r.error.message}`)
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
}

function devContextOk(root, args) {
  const r = devContext(root, args)
  if (r.status !== 0) throw new TopicDocsError(`dev-context.js ${args[0]} failed: ${failureText(r)}`)
  return r.stdout.replace(/\n$/, '')
}

export function readTopicField(root, topic, field) {
  return devContextOk(root, ['read', `--topic=${topic}`, `--field=${field}`])
}

// 기준 브랜치. 반환: 브랜치 이름 또는 null(미설정). pin=true이면 토픽에 고정한다
export function resolveBase(root, topic, { pin }) {
  const r = devContext(root, ['resolve-base', `--topic=${topic}`, ...(pin ? ['--pin'] : [])])
  if (r.status === 3 && r.stderr.includes('base branch not configured')) return null
  if (r.status !== 0) throw new TopicDocsError(`dev-context.js resolve-base failed: ${failureText(r)}`)
  const base = r.stdout.trim()
  if (!isValidRefName(base)) throw new TopicDocsError(`invalid base branch: ${JSON.stringify(base)}`)
  return base
}

// push 원격(config.git.pushRemote, 빈 값이면 origin)
export function resolveRemote(root) {
  const remote = devContextOk(root, ['read', '--field=config.git.pushRemote']).trim() || 'origin'
  if (!isValidRefName(remote)) throw new TopicDocsError(`invalid push remote: ${JSON.stringify(remote)}`)
  return remote
}

// 경로가 docs/topics/<topic>/ 아래의 정규화된 상대 경로인지
export function isInTopicDir(path, topic) {
  const prefix = `${TRACKED_ROOT}${topic}/`
  if (typeof path !== 'string' || !path.startsWith(prefix) || path.length === prefix.length) return false
  return path.split('/').every(seg => seg !== '' && seg !== '.' && seg !== '..') && !path.includes('\\')
}

export function currentBranch(root) {
  const r = git(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'])
  return r.status === 0 ? r.stdout.trim() : ''
}

export function existsInTree(root, rev, path) {
  return git(root, ['cat-file', '-e', `${rev}:${path}`]).status === 0
}

// 대상 경로의 작업 트리·인덱스 변경(미추적 포함)이 있는지
export function hasChanges(root, paths) {
  return gitOk(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', ...paths]) !== ''
}

// 커밋 하나가 바꾼 경로(병합 커밋은 각 부모 기준)
export function commitPaths(root, sha) {
  return splitZ(gitOk(root, ['diff-tree', '-m', '-r', '--root', '--no-commit-id', '--name-only', '-z', sha]))
}
