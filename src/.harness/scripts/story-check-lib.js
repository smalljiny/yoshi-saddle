// story-check-lib.js — story-check.js 공용 도우미: 인자·경로 검증, git 호출, 작업 트리 상태·해시, 계획 문서 파싱, 기록 파일 입출력
import { readFileSync, writeFileSync, renameSync, mkdirSync, lstatSync, readlinkSync, existsSync, realpathSync } from 'node:fs'
import { join, posix, basename } from 'node:path'
import { spawnSync } from 'node:child_process'

export class CheckError extends Error {}

export const DELETED = 'deleted'
// 바뀐 경로가 작업 트리에서 디렉토리(중첩 저장소 등)일 때의 해시 표기
export const DIRECTORY = 'directory'

// verify가 내는 문제 코드(spec 3.3 닫힌 목록)
export const VERIFY_CODES = Object.freeze(new Set([
  'report-missing', 'schema', 'story-mismatch', 'attempt-mismatch', 'reported-failure',
  'task-missing', 'task-unknown', 'task-not-done', 'no-change', 'unreported-change',
  'phantom-change', 'baseline-overlap', 'sensitive-path', 'no-test-run', 'test-run-failed',
  'unsafe-test-command', 'prompt-test-run',
]))

// 재시험이 저장소 루트에서 셸로 다시 실행하는 명령에 쓸 수 없는 문자: 제어 문자(줄바꿈·CR·ESC 포함),
// 셸 메타문자(; & | < > ` $ ( ) \ — $(·=(·<(·변수 확장·이스케이프를 모두 막는다),
// 표시를 속일 수 있는 C1 제어·폭 없는 문자·양방향 제어 문자
const UNSAFE_COMMAND_CHARS =
  /[\u0000-\u001f\u007f-\u009f;&|<>`$()\\\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/

// 재시험 명령으로 받아들일 수 있는가: 공백이 아닌 글자가 있고 위 문자가 없다
export const isSafeCommand = command =>
  typeof command === 'string' && command.trim() !== '' && !UNSAFE_COMMAND_CHARS.test(command)

// 스크립트가 쓰는 기록 종류(<id>.<kind>.json). 보고서는 <id>.json
export const RECORD_KINDS = Object.freeze(['baseline', 'verified', 'final', 'precommit'])

// ---------- 인자 ----------

export function parseArgs(argv) {
  const entries = new Map()
  for (const arg of argv.filter(a => a.startsWith('--'))) {
    const eq = arg.indexOf('=')
    entries.set(eq < 0 ? arg.slice(2) : arg.slice(2, eq), eq < 0 ? true : arg.slice(eq + 1))
  }
  return Object.fromEntries(entries)
}

export function requireString(args, key) {
  const value = Object.hasOwn(args, key) ? args[key] : undefined
  if (typeof value !== 'string' || value === '') throw new CheckError(`missing --${key}=<value>`)
  return value
}

export function validateStoryId(value) {
  if (!/^S[1-9][0-9]*$/.test(value)) throw new CheckError(`invalid story id: ${value} (expected S<N>)`)
  return value
}

// 저장소 루트 기준 상대 경로만 받는다(절대 경로·.. 구간 거부). 반환: posix 정규화 경로
export function validateRelPath(value, key) {
  const normalized = posix.normalize(value.replaceAll('\\', '/'))
  const bad = posix.isAbsolute(normalized) || normalized === '.' || normalized.split('/').includes('..')
  if (bad) throw new CheckError(`--${key} must be a path inside the repository: ${value}`)
  return normalized
}

// ---------- git ----------

// git을 인자 배열로 실행한다(셸 보간 없음). 실패하면 CheckError
export function runGit(root, args, { input } = {}) {
  const r = spawnSync('git', args, {
    cwd: root, encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  })
  if (r.error) throw new CheckError(`git ${args[0]} could not run: ${r.error.message}`)
  if (r.status !== 0) throw new CheckError(`git ${args.join(' ')} failed: ${r.stderr.trim()}`)
  return r.stdout
}

export const splitZ = text => text.split('\0').filter(s => s !== '')

// `git status --porcelain=v1 -z` 출력 → [{ path, xy }]. R·C 레코드는 다음 필드(이전 경로)까지 소비해
// 새 경로·이전 경로 두 항목으로 나눈다(레코드 경계 유지).
export function parseStatusZ(text) {
  const fields = text.split('\0')
  const entries = []
  for (let i = 0; i < fields.length; i += 1) {
    const record = fields[i]
    if (record === '') continue
    const xy = record.slice(0, 2)
    entries.push({ path: record.slice(3), xy })
    if (xy[0] === 'R' || xy[0] === 'C' || xy[1] === 'R' || xy[1] === 'C') {
      i += 1
      if (fields[i]) entries.push({ path: fields[i], xy })
    }
  }
  return entries
}

const isStaged = xy => xy[0] !== ' ' && xy[0] !== '?' && xy[0] !== '!'

// 작업 트리의 각 경로 내용 해시. 파일·심볼릭 링크는 blob 해시, 없으면 deleted, 디렉토리는 directory.
// 한계: 디렉토리(중첩 저장소·서브모듈)는 내용과 무관하게 같은 표기이고, 인덱스 쪽 blob(부분 스테이징)은
// 기록하지 않는다. 상태(xy)가 같은 채 서브모듈 커밋만 바뀌면 순변경으로 잡히지 않는다
export function hashPaths(root, paths) {
  const kinds = paths.map(p => ({ p, kind: pathKind(join(root, p)) }))
  const files = kinds.filter(k => k.kind === 'file' && batchSafe(k.p)).map(k => k.p)
  const batch = files.length > 0
    ? runGit(root, ['hash-object', '--stdin-paths'], { input: `${files.join('\n')}\n` }).trim().split('\n')
    : []
  const fileHash = new Map(files.map((p, i) => [p, batch[i]]))
  return Object.fromEntries(kinds.map(({ p, kind }) => [p, hashOne(root, p, kind, fileHash)]))
}

// --stdin-paths는 줄 단위로 읽고 `"`로 시작하는 줄을 C 인용으로 풀며 줄 끝 \r을 지운다.
// 그런 경로는 배치에서 빼고 `hash-object -- <path>`로 하나씩 해시한다
const batchSafe = p => !p.includes('\n') && !p.startsWith('"') && !p.endsWith('\r')

function hashOne(root, p, kind, fileHash) {
  if (kind === 'missing') return DELETED
  if (kind === 'directory') return DIRECTORY
  if (kind === 'symlink') return runGit(root, ['hash-object', '--stdin'], { input: readlinkSync(join(root, p)) }).trim()
  return fileHash.get(p) ?? runGit(root, ['hash-object', '--', p]).trim()
}

function pathKind(abs) {
  try {
    const st = lstatSync(abs)
    if (st.isSymbolicLink()) return 'symlink'
    return st.isDirectory() ? 'directory' : 'file'
  } catch {
    return 'missing'
  }
}

// path가 dirs 중 하나 자체이거나 그 아래 경로인가
export const isUnderAny = (path, dirs) => dirs.some(d => path === d || path.startsWith(`${d}/`))

// 현재 작업 트리 상태 맵: 경로 → { xy, staged, hash }. extraPaths(기준선에만 있는 경로 등)는
// status에 없으면 깨끗한 상태(xy '  ')로 함께 해시한다. excludeDirs 아래 경로는 뺀다 — story-reports/ 등
// 스크립트 기록(docs/_local/이 무시되지 않는 저장소 대비)과, 진행 표시가 바뀌는 추적 토픽 폴더
export function workingState(root, extraPaths = [], excludeDirs = []) {
  const raw = runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'])
  const entries = parseStatusZ(raw).filter(e => !isUnderAny(e.path, excludeDirs))
  const listed = new Map(entries.map(e => [e.path, e.xy]))
  const clean = extraPaths.filter(p => !listed.has(p) && !isUnderAny(p, excludeDirs))
  const all = [...listed.keys(), ...clean]
  const hashes = hashPaths(root, all)
  return Object.fromEntries(all.map(p => {
    const xy = listed.get(p) ?? '  '
    return [p, { xy, staged: isStaged(xy), hash: hashes[p] }]
  }))
}

// 기준선 대비 순변경: 상태 또는 해시가 다른 경로 → 현재 해시. 키는 정렬한다
export function changedPaths(baseFiles, state) {
  const paths = [...new Set([...Object.keys(baseFiles), ...Object.keys(state)])].sort()
  const changed = paths.filter(p => {
    const before = Object.hasOwn(baseFiles, p) ? baseFiles[p] : null
    const now = Object.hasOwn(state, p) ? state[p] : null
    if (!before) return now !== null && now.xy !== '  '
    if (!now) return true
    return before.xy !== now.xy || before.hash !== now.hash
  })
  return Object.fromEntries(changed.map(p => [p, Object.hasOwn(state, p) ? state[p].hash : DELETED]))
}

// 기준선 기록 뒤 현재 순변경을 계산한다. excludeDirs는 workingState와 같다. 반환: { path → hash }
export function currentChanges(root, baseFiles, excludeDirs = []) {
  return changedPaths(baseFiles, workingState(root, Object.keys(baseFiles), excludeDirs))
}

// cwd가 저장소 최상위인지 확인한다(status 경로는 최상위 기준이고 해시는 cwd 기준이다)
export function assertRepoRoot(root) {
  const top = runGit(root, ['rev-parse', '--show-toplevel']).trim()
  if (realpathSync(top) !== realpathSync(root)) throw new CheckError(`run from the repository root: ${top}`)
}

// 민감 파일 패턴: .env*, *.pem, *.key, credentials.json (경로의 마지막 구간 기준, 대소문자 무시 —
// 대소문자를 구분하지 않는 파일 시스템에서 .ENV·server.PEM이 같은 파일이다)
export function isSensitivePath(p) {
  const name = basename(p).toLowerCase()
  return name.startsWith('.env') || name.endsWith('.pem') || name.endsWith('.key') || name === 'credentials.json'
}

// 바뀐 경로에 대한 공통 문제: baseline-overlap, sensitive-path
export function changeProblems(changed, baseFiles) {
  const paths = Object.keys(changed)
  return [
    ...paths.filter(p => Object.hasOwn(baseFiles, p)).map(p => ({ code: 'baseline-overlap', detail: p })),
    ...paths.filter(isSensitivePath).map(p => ({ code: 'sensitive-path', detail: p })),
  ]
}

// ---------- 계획 문서 ----------

// fenced code block(``` 또는 ~~~로 열고 같은 문자·같거나 긴 길이로 닫는 블록) 안의 줄과 펜스 줄을 빈 줄로 바꾼다
// (줄 번호 유지). Task·기준 설명 안의 예시 코드가 Story 헤더·필드·체크박스로 읽히지 않게 한다.
// 계획 문서의 펜스는 목록 항목 아래에 들여쓰여 오므로 들여쓰기 깊이는 제한하지 않는다(lang-core의 0~3칸 규칙과 다름).
// 백틱 펜스의 info 문자열에 백틱이 있으면 펜스가 아니다. 닫히지 않은 펜스는 가리지 않는다(뒤 Story를 숨기지 않는다)
const FENCE_OPEN = /^\s*(`{3,}|~{3,})(.*)$/
export function maskFences(lines) {
  const masked = [...lines]
  let open = null
  lines.forEach((line, i) => {
    const m = line.match(FENCE_OPEN)
    if (open === null) {
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) open = { char: m[1][0], length: m[1].length, start: i }
      return
    }
    if (m && m[1][0] === open.char && m[1].length >= open.length && m[2].trim() === '') {
      for (let j = open.start; j <= i; j += 1) masked[j] = ''
      open = null
    }
  })
  return masked
}

// 계획 문서에서 Story N 블록을 찾는다. 반환: { checked, type, taskIds, criteria, commitSubject, done } | null
export function parsePlanStory(text, storyId) {
  const n = storyId.slice(1)
  const lines = maskFences(text.split('\n'))
  const head = new RegExp(`^### \\[([ x])\\] Story ${n}(?=[:\\s]|$)`)
  const start = lines.findIndex(l => head.test(l))
  if (start < 0) return null
  const endRel = lines.slice(start + 1).findIndex(l => l.startsWith('### ') || l.startsWith('## '))
  const block = lines.slice(start + 1, endRel < 0 ? lines.length : start + 1 + endRel)
  const field = name => block.find(l => l.startsWith(`- **${name}**:`))
  const typeLine = field('Type')
  const commitLine = field('Commit')
  const doneLine = field('Done')
  return {
    checked: lines[start].match(head)[1] === 'x',
    type: typeLine ? typeLine.slice(`- **Type**:`.length).trim() : null,
    taskIds: sectionItems(block, 'Tasks').map(l => l.match(/^\s*- \[[ x]\] (T\d+\.\d+)\b/)?.[1]).filter(Boolean),
    criteria: sectionItems(block, 'Completion Criteria').map(l => l.replace(/^\s*- \[[ x]\] /, '')),
    commitSubject: commitLine?.match(/`([^`]+)`/)?.[1] ?? null,
    done: doneLine ? doneLine.slice(`- **Done**:`.length).trim() : null,
  }
}

// `- **<name>**:` 다음부터 다음 `- **` 필드 전까지의 최상위 체크박스 줄(가장 얕은 들여쓰기)
function sectionItems(block, name) {
  const start = block.findIndex(l => l.startsWith(`- **${name}**:`))
  if (start < 0) return []
  const endRel = block.slice(start + 1).findIndex(l => l.startsWith('- **'))
  const section = block.slice(start + 1, endRel < 0 ? block.length : start + 1 + endRel)
  const boxes = section.filter(l => /^\s*- \[[ x]\] /.test(l))
  if (boxes.length === 0) return []
  const indent = l => l.length - l.trimStart().length
  const top = Math.min(...boxes.map(indent))
  return boxes.filter(l => indent(l) === top)
}

export const STORY_TYPES = Object.freeze(new Set(['tdd', 'config', 'infra', 'refactor', 'prompt']))

// 계획 문서의 Story 블록을 읽는다. Story가 없거나 Type이 다섯 값 밖이면 CheckError
export function loadPlanStory(root, planPath, storyId) {
  const text = readFileSync(join(root, planPath), 'utf8')
  const story = parsePlanStory(text, storyId)
  if (!story) throw new CheckError(`Story ${storyId.slice(1)} not found in ${planPath}`)
  if (!STORY_TYPES.has(story.type)) throw new CheckError(`Story ${storyId.slice(1)} has an unknown Type: ${story.type}`)
  return story
}

// ---------- 기록 파일 ----------

export const reportsDir = topicDir => posix.join(topicDir, 'story-reports')
export const recordPath = (topicDir, storyId, kind) =>
  posix.join(reportsDir(topicDir), kind ? `${storyId}.${kind}.json` : `${storyId}.json`)

// 반환: { status: 'ok', value } | { status: 'missing' } | { status: 'invalid', error }
export function readJsonFile(abs) {
  if (!existsSync(abs)) return { status: 'missing' }
  try {
    return { status: 'ok', value: JSON.parse(readFileSync(abs, 'utf8')) }
  } catch (err) {
    return { status: 'invalid', error: err.message }
  }
}

// 기록을 읽는다. 없거나 깨졌으면 CheckError
export function readRecord(root, topicDir, storyId, kind) {
  const rel = recordPath(topicDir, storyId, kind)
  const r = readJsonFile(join(root, rel))
  if (r.status !== 'ok' || !isPlainObject(r.value)) throw new CheckError(`${rel} is ${r.status === 'ok' ? 'not an object' : r.status}`)
  return r.value
}

// 임시 파일에 쓴 뒤 이름을 바꿔 원자적으로 쓴다
export function writeJsonFile(abs, value) {
  mkdirSync(posix.dirname(abs.replaceAll('\\', '/')), { recursive: true })
  const tmp = `${abs}.tmp-${process.pid}`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  renameSync(tmp, abs)
}

export function writeRecord(root, topicDir, storyId, kind, value) {
  writeJsonFile(join(root, recordPath(topicDir, storyId, kind)), value)
}

export const isPlainObject = v => typeof v === 'object' && v !== null && !Array.isArray(v)
export const own = (obj, key) => (isPlainObject(obj) && Object.hasOwn(obj, key) ? obj[key] : undefined)

// 시도 ID: <UTC yyyymmddThhmmssZ>-<16진 4자리>
export function newAttemptId(now, random = Math.random) {
  const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const suffix = Math.floor(random() * 0x10000).toString(16).padStart(4, '0')
  return `${iso}-${suffix}`
}
