// review-guard-lib.js — review-guard.js의 공용 도우미(이름 규칙·수락 검사·상태 읽기·해시·지문)
// review-guard.js와 함께 검증·발행 코드 해시 대상이다. 하위 명령 처리와 CLI는 review-guard.js에 둔다.

import { readFileSync, readdirSync, existsSync, statSync, lstatSync, renameSync, rmSync, linkSync, unlinkSync } from 'node:fs'
import { join, dirname, isAbsolute, resolve, relative, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))
// 계약 문서 위치: 스크립트와 같은 .harness 아래 contracts/
const CONTRACTS_DIR = join(__dirname, '../contracts')
const DEFAULT_DEV_CONTEXT = 'docs/_local/dev-context.json'

const REPORT_KINDS = new Set(['spec', 'plan'])
const DECISIONS = ['READY', 'READY WITH NOTE', 'NOT READY']
const CHECK_MARKS = new Set(['PASS', 'FAIL', 'NOTE'])
// 프로토타입 오염 방지: 토픽 이름으로 쓸 수 없는 키
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const TOPIC_NAME_RE = /^[a-zA-Z0-9_-]+$/
// 예약 대상 이름: 두 종류 보고서의 .md·.md.pending·.md.rejected* 전부
const RESERVED_NAME_RE = /^(?:spec|plan)-review-(\d{12})\.md(?:\.pending|\.rejected.*)?$/
// 발행 형태의 보고서 이름(두 종류): 종류와 타임스탬프
const PUBLISHED_NAME_RE = /^(spec|plan)-review-(\d{12})\.md$/
const TIMESTAMP_RE = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/
// 실행 종류별 포인터 필드. 리뷰 대상(등록 경로) 필드 이름은 종류 이름과 같다(spec·plan)
export const POINTER_FIELDS = Object.freeze({ spec: 'specReview', plan: 'planReview' })
// 실행 종류별 읽기 전용 입력(토픽 필드): plan-review는 plan과 짝 spec
const INPUT_FIELDS = { spec: ['spec'], plan: ['plan', 'spec'] }
// 수락 검사의 대상 줄: 종류별 [줄 접두어, 토픽 필드]
const TARGET_LINES = {
  spec: [['- Spec:', 'spec']],
  plan: [['- Plan:', 'plan'], ['- Spec:', 'spec']],
}

// 호출자에게 그대로 보여 줄 수 있는 오류
export class GuardError extends Error {}

// ---------- 공통 도우미 ----------

// 객체의 own 문자열 필드만 읽는다(상속 속성·비문자열은 undefined)
export function ownString(obj, key) {
  if (obj === null || typeof obj !== 'object' || !Object.hasOwn(obj, key)) return undefined
  return typeof obj[key] === 'string' ? obj[key] : undefined
}

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

// fn의 결과. 예외면 fallback
export function tryOr(fn, fallback) {
  try {
    return fn()
  } catch {
    return fallback
  }
}

export function toPosix(p) {
  return String(p).replaceAll('\\', '/')
}

export function assertKind(kind) {
  if (!REPORT_KINDS.has(kind)) throw new GuardError(`--kind must be spec or plan (got: ${kind})`)
}

// 저장소 상대 경로인지 확인한다(절대 경로·'..' 세그먼트 거부)
export function isSafeRelPath(p) {
  if (typeof p !== 'string' || p === '' || isAbsolute(p)) return false
  return !p.split(/[\\/]/).includes('..')
}

export function isFile(absPath) {
  return tryOr(() => statSync(absPath).isFile(), false)
}

// ---------- 타임스탬프·보고서 이름 ----------

// Date → 로컬 시각 yymmddhhmmss
export function formatTimestamp(date) {
  const two = n => String(n).padStart(2, '0')
  return two(date.getFullYear() % 100) + two(date.getMonth() + 1) + two(date.getDate())
    + two(date.getHours()) + two(date.getMinutes()) + two(date.getSeconds())
}

// yymmddhhmmss(로컬 시각) → Date. 형식이 아니거나 존재하지 않는 날짜면 null
export function parseTimestamp(ts) {
  const m = TIMESTAMP_RE.exec(ts ?? '')
  if (!m) return null
  const [yy, mo, dd, hh, mi, ss] = m.slice(1).map(Number)
  const date = new Date(2000 + yy, mo - 1, dd, hh, mi, ss)
  // 왕복 변환이 같아야 유효한 날짜다(예: 13월·99일 거부)
  return formatTimestamp(date) === ts ? date : null
}

// 파일명(또는 경로)의 보고서 타임스탬프. 예약 대상 이름이 아니면 null
export function reportTimestampOf(nameOrPath) {
  const m = RESERVED_NAME_RE.exec(posix.basename(toPosix(nameOrPath)))
  return m ? m[1] : null
}

// 발행 형태 보고서 이름(또는 경로)의 { kind, ts }. 발행 형태가 아니면 null
export function parsePublishedName(nameOrPath) {
  const m = PUBLISHED_NAME_RE.exec(posix.basename(toPosix(nameOrPath ?? '')))
  return m ? { kind: m[1], ts: m[2] } : null
}

// reviewBaseline의 타임스탬프. 없거나 보고서 이름이 아니면 '' (모든 보고서가 baseline 뒤)
export function baselineTimestamp(topicData) {
  return reportTimestampOf(ownString(topicData, 'reviewBaseline') ?? '') ?? ''
}

// 발행 형태 이름 중 타임스탬프가 가장 늦은 것(같으면 이름 순 마지막). 없으면 ''
function latestPublished(fileNames, accept) {
  return fileNames
    .map(name => ({ name, parsed: parsePublishedName(name) }))
    .filter(({ parsed }) => parsed !== null && accept(parsed))
    .sort((a, b) => a.parsed.ts.localeCompare(b.parsed.ts) || a.name.localeCompare(b.name))
    .at(-1)?.name ?? ''
}

// 이 종류의 최신 발행 형태 보고서 파일명(레거시 선택 규칙). 없으면 ''
export function latestReportName(fileNames, kind) {
  return latestPublished(fileNames, parsed => parsed.kind === kind)
}

// reviewBaseline으로 기록할 이름: 두 종류 중 최신 발행 형태 보고서 파일명. 없으면 ''
export function latestBaselineName(fileNames) {
  return latestPublished(fileNames, () => true)
}

// ---------- 리뷰 디렉토리 ----------

// 실행 종류의 리뷰 디렉토리(저장소 상대): 등록된 spec/plan 파일의 디렉토리
export function reviewDirFor(topicData, kind) {
  assertKind(kind)
  const target = ownString(topicData, kind)
  if (!isSafeRelPath(target)) throw new GuardError(`topic has no valid registered ${kind} path`)
  return posix.dirname(toPosix(target))
}

// 리뷰 디렉토리 파일 이름(정렬). 없으면 missingOk일 때 [], 아니면 예외
export function listReviewDir(repoRoot, reviewDir, { missingOk = false } = {}) {
  const abs = join(repoRoot, reviewDir)
  if (existsSync(abs)) return readdirSync(abs).sort()
  if (missingOk) return []
  throw new GuardError(`review directory not found: ${reviewDir}`)
}

// 예약된 타임스탬프: 리뷰 디렉토리의 두 종류 보고서 전부 + reviewBaseline + 두 포인터
export function collectReservedTimestamps(fileNames, topicData) {
  const fieldValues = ['reviewBaseline', ...Object.values(POINTER_FIELDS)]
    .map(field => ownString(topicData, field))
    .filter(Boolean)
  return [...fileNames, ...fieldValues]
    .map(reportTimestampOf)
    .filter(ts => ts !== null && parseTimestamp(ts) !== null)
}

// 새 보고서 경로(저장소 상대): max(현재 시각, 예약 최신 + 1초)
export function nextReportName({ repoRoot, topicData, kind, now = new Date() }) {
  const reviewDir = reviewDirFor(topicData, kind)
  const reserved = collectReservedTimestamps(listReviewDir(repoRoot, reviewDir), topicData)
  const nowSecond = Math.floor(now.getTime() / 1000) * 1000
  const latest = Math.max(-Infinity, ...reserved.map(ts => parseTimestamp(ts).getTime()))
  const chosen = new Date(Math.max(nowSecond, latest + 1000))
  return posix.join(reviewDir, `${kind}-review-${formatTimestamp(chosen)}.md`)
}

// ---------- 계약 읽기·공통 수락 검사 (§3.4 0번) ----------

// 계약의 "## Required Format" 첫 코드 블록에서 제목과 체크리스트 항목을 읽는다
export function loadContract(kind, contractsDir = CONTRACTS_DIR) {
  assertKind(kind)
  const path = join(contractsDir, `${kind}-review.md`)
  const block = requiredFormatBlock(readFileSync(path, 'utf8').split(/\r?\n/))
  const title = block.find(line => /^# /.test(line))
  const items = block
    .map(line => /^- \[PASS\|FAIL\|NOTE\] (\d+)\. (.+?) - /.exec(line))
    .filter(Boolean)
    .map(m => ({ num: Number(m[1]), name: m[2] }))
  if (!title || items.length === 0) throw new GuardError(`contract format unreadable: ${path}`)
  return { title, items }
}

function requiredFormatBlock(lines) {
  const start = lines.findIndex(line => line.trim() === '## Required Format')
  const open = lines.findIndex((line, i) => i > start && line.startsWith('```'))
  const close = lines.findIndex((line, i) => i > open && line.startsWith('```'))
  if (start < 0 || open < 0 || close < 0) return []
  return lines.slice(open + 1, close)
}

// 결과: { ok, reasons[] }
export function acceptReport({ kind, content, topicData, contractsDir = CONTRACTS_DIR }) {
  assertKind(kind)
  const contract = loadContract(kind, contractsDir)
  const lines = String(content).split(/\r?\n/)
  const reasons = [
    ...checkTitle(lines, contract.title),
    ...checkTargetLines(lines, kind, topicData),
    ...checkDecisionConsistency(lines, contract.items),
  ]
  return { ok: reasons.length === 0, reasons }
}

function checkTitle(lines, title) {
  return lines[0] === title ? [] : [`title line mismatch: expected "${title}"`]
}

function checkTargetLines(lines, kind, topicData) {
  return TARGET_LINES[kind].flatMap(([prefix, field]) => {
    const expected = ownString(topicData, field)
    if (!expected) return [`${prefix} cannot be checked: topic has no registered ${field} path`]
    const values = linesWithPrefix(lines, prefix)
    if (values.length !== 1) return [`${prefix} line must appear exactly once (found ${values.length})`]
    return values[0] === expected ? [] : [`${prefix} does not match registered ${field} path`]
  })
}

// "<prefix> <값>" 줄들의 값(앞뒤 공백 제거)
function linesWithPrefix(lines, prefix) {
  return lines
    .filter(line => line === prefix || line.startsWith(`${prefix} `))
    .map(line => line.slice(prefix.length).trim())
}

// 판정 줄 검사. 반환: { decision|null, reasons }
function checkDecisionLine(lines) {
  const values = linesWithPrefix(lines, '- Decision:')
  if (values.length !== 1) {
    return { decision: null, reasons: [`- Decision: line must appear exactly once (found ${values.length})`] }
  }
  if (!DECISIONS.includes(values[0])) {
    return { decision: null, reasons: [`- Decision: value not allowed: "${values[0]}"`] }
  }
  return { decision: values[0], reasons: [] }
}

// 체크리스트 검사. 반환: { marks[], reasons }
function checkChecklist(lines, items) {
  const entries = sectionBody(lines, '## Checklist')
    .map(line => /^- \[([^\]]*)\] (\d+)\. (.*)$/.exec(line))
    .filter(Boolean)
    .map(m => ({ mark: m[1], num: Number(m[2]), rest: m[3] }))
  const known = new Set(items.map(item => item.num))
  const reasons = [
    ...items.flatMap(item => checkChecklistItem(entries, item)),
    ...entries
      .filter(entry => !known.has(entry.num))
      .map(entry => `checklist item ${entry.num} is not in the contract`),
  ]
  return { marks: entries.map(entry => entry.mark), reasons }
}

function checkChecklistItem(entries, { num, name }) {
  const found = entries.filter(entry => entry.num === num)
  if (found.length === 0) return [`checklist item ${num} (${name}) is missing`]
  if (found.length > 1) return [`checklist item ${num} appears more than once`]
  const [{ mark, rest }] = found
  const nameOk = rest === name || rest.startsWith(`${name} - `)
  return [
    ...(nameOk ? [] : [`checklist item ${num} name mismatch: expected "${name}"`]),
    ...(CHECK_MARKS.has(mark) ? [] : [`checklist item ${num} mark not allowed: "${mark}"`]),
  ]
}

// 판정·체크리스트·섹션의 일관성
function checkDecisionConsistency(lines, items) {
  const decisionCheck = checkDecisionLine(lines)
  const checklistCheck = checkChecklist(lines, items)
  const base = [...decisionCheck.reasons, ...checklistCheck.reasons]
  const { decision } = decisionCheck
  if (decision === null) return base
  const expected = checklistCheck.reasons.length === 0 ? expectedDecision(checklistCheck.marks) : decision
  const mismatch = decision === expected ? [] : [`decision mismatch: expected ${expected}, got ${decision}`]
  return [...base, ...mismatch, ...requiredSectionReasons(lines, decision)]
}

// 판정이 요구하는 섹션(NOT READY → Required Fixes, READY WITH NOTE → Notes)이 비었는지
function requiredSectionReasons(lines, decision) {
  const required = { 'NOT READY': '## Required Fixes', 'READY WITH NOTE': '## Notes' }
  const heading = Object.hasOwn(required, decision) ? required[decision] : null
  if (heading === null || !isSectionEmpty(lines, heading)) return []
  return [`${heading} section is empty for ${decision}`]
}

function expectedDecision(marks) {
  if (marks.includes('FAIL')) return 'NOT READY'
  if (marks.includes('NOTE')) return 'READY WITH NOTE'
  return 'READY'
}

// heading 다음 줄부터 다음 "## " 제목 전까지
function sectionBody(lines, heading) {
  const start = lines.findIndex(line => line.trim() === heading)
  if (start < 0) return []
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(line => line.startsWith('## '))
  return end < 0 ? rest : rest.slice(0, end)
}

function isSectionEmpty(lines, heading) {
  return sectionBody(lines, heading).every(line => line.trim() === '')
}

// 보고서의 판정 값. "- Decision:" 줄이 정확히 하나이고 허용 값일 때만, 아니면 null
export function readDecision(absPath) {
  return decisionOf(readFileSync(absPath, 'utf8'))
}

// 본문의 판정 값(readDecision과 같은 규칙). 없거나 허용 값이 아니면 null
export function decisionOf(content) {
  return checkDecisionLine(String(content).split(/\r?\n/)).decision
}

// ---------- dev-context.json 읽기 ----------

export function validateTopicName(name) {
  if (typeof name !== 'string' || name === '') throw new GuardError('--topic is required')
  if (RESERVED_KEYS.has(name)) throw new GuardError(`topic name is reserved: ${name}`)
  if (!TOPIC_NAME_RE.test(name)) throw new GuardError(`invalid topic name: ${name}`)
  return name
}

// DEV_CONTEXT_PATH(비어 있지 않을 때) 또는 <cwd>/docs/_local/dev-context.json의 절대 경로
export function devContextPath(cwd, env) {
  return resolve(cwd, ownString(env, 'DEV_CONTEXT_PATH') || DEFAULT_DEV_CONTEXT)
}

export function readDevContext(cwd, env) {
  const path = devContextPath(cwd, env)
  let ctx
  try {
    ctx = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    throw new GuardError(`cannot read dev-context.json: ${path} (${err.message})`)
  }
  if (!isPlainObject(ctx)) throw new GuardError(`dev-context.json is not an object: ${path}`)
  return ctx
}

// 토픽 객체를 own 속성으로만 읽는다
export function getTopic(ctx, name) {
  const topics = Object.hasOwn(ctx, 'topics') ? ctx.topics : undefined
  const topic = isPlainObject(topics) && Object.hasOwn(topics, name) ? topics[name] : undefined
  if (!isPlainObject(topic)) throw new GuardError(`topic '${name}' not found`)
  return topic
}

export function loadTopic(cwd, env, topic) {
  return getTopic(readDevContext(cwd, env), topic)
}

// 반복할 수 있는 인자: 값을 나온 순서대로 배열로 모은다
const REPEATABLE_ARGS = new Set(['review-field', 'review-value'])

// "--key=value" / "--flag" → { key: value | true } (own 속성만). 반복 인자는 배열, 그 밖은 마지막 값
export function parseArgs(argv) {
  const entries = new Map()
  for (const arg of argv.filter(a => a.startsWith('--'))) {
    const eq = arg.indexOf('=')
    const [key, value] = eq < 0 ? [arg.slice(2), true] : [arg.slice(2, eq), arg.slice(eq + 1)]
    entries.set(key, REPEATABLE_ARGS.has(key) ? [...(entries.get(key) ?? []), value] : value)
  }
  return Object.fromEntries(entries)
}

// --review-field/--review-value 쌍(1–2개, 순서대로 짝)을 { specReview?, planReview? }로.
// 필드는 두 포인터만, 같은 필드 두 번·짝 불일치·값 없는 플래그는 거부한다
export function parseReviewPairs(args) {
  const fields = Object.hasOwn(args, 'review-field') ? args['review-field'] : []
  const values = Object.hasOwn(args, 'review-value') ? args['review-value'] : []
  const allowed = Object.values(POINTER_FIELDS)
  if (fields.length === 0 || fields.length > allowed.length || fields.length !== values.length) {
    throw new GuardError('--review-field/--review-value must be given as 1 or 2 pairs')
  }
  const pairs = {}
  fields.forEach((field, i) => {
    if (!allowed.includes(field)) throw new GuardError(`--review-field must be specReview or planReview (got: ${field})`)
    if (Object.hasOwn(pairs, field)) throw new GuardError(`--review-field given twice: ${field}`)
    if (typeof values[i] !== 'string') throw new GuardError(`--review-value for ${field} must be --review-value=<value>`)
    pairs[field] = values[i]
  })
  return pairs
}

// ---------- 해시·파일 조작·자식 프로세스 ----------

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

// 파일 내용 해시. 읽을 수 없으면 null
export function hashOrNull(absPath) {
  return tryOr(() => sha256(readFileSync(absPath)), null)
}

function listFilesRecursive(base, prefix = '') {
  return readdirSync(join(base, prefix), { withFileTypes: true }).flatMap(entry => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    return entry.isDirectory() ? listFilesRecursive(base, rel) : [rel]
  })
}

// 디렉토리 트리 해시: 하위 파일의 상대 경로와 내용(읽을 수 없으면 표시값)으로 계산한다
export function hashTree(base) {
  const hash = createHash('sha256')
  for (const rel of listFilesRecursive(base).sort()) {
    const content = tryOr(() => readFileSync(join(base, rel)), Buffer.from('\0unreadable'))
    hash.update(`${rel}\0${content.length}\0`).update(content)
  }
  return hash.digest('hex')
}

// 이름(.pending 접미어 제외) + .rejected, 이미 있으면 .rejected.<n>(1부터). 반환: 새 절대 경로
export function rejectFile(absPath) {
  const base = `${absPath.replace(/\.pending$/, '')}.rejected`
  let target = base
  for (let n = 1; existsSync(target); n += 1) target = `${base}.${n}`
  renameSync(absPath, target)
  return target
}

// 상태 쓰기는 저장소의 dev-context.js 자식 프로세스로만 한다(대상 파일은 contextPath)
export function runDevContext(repoRoot, contextPath, args) {
  const script = join(repoRoot, '.harness/scripts/dev-context.js')
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot, encoding: 'utf8', env: { ...process.env, DEV_CONTEXT_PATH: contextPath },
  })
  return { ok: r.status === 0, stderr: String(r.stderr ?? r.error?.message ?? '').trim() }
}

// 저장소 설정이 명령을 실행하지 못하게 fsmonitor 훅과 untracked 캐시를 끄고 git을 실행한다
// (리뷰어가 .git/config에 core.fsmonitor를 넣어 verify 중 임의 명령을 실행하는 경로 차단)
export function runGit(repoRoot, args) {
  const safe = ['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', ...args]
  const r = spawnSync('git', safe, { cwd: repoRoot, maxBuffer: 256 * 1024 * 1024 })
  if (r.status !== 0) {
    throw new GuardError(`git ${args[0]} failed: ${String(r.stderr ?? r.error?.message ?? '').trim()}`)
  }
  return r.stdout
}

// ---------- 정리·기록 재료 (§3.3 1–2번) ----------

// 정리 대상 이름: *.pending 전부와, baseline보다 뒤이고 두 포인터 어느 값도 아닌 발행 형태 보고서(두 종류)
export function staleReviewFiles(fileNames, topicData, reviewDir) {
  const baselineTs = baselineTimestamp(topicData)
  const pointers = new Set(Object.values(POINTER_FIELDS)
    .map(field => ownString(topicData, field))
    .filter(Boolean)
    .map(p => posix.normalize(toPosix(p))))
  return fileNames.filter(name => {
    if (name.endsWith('.pending')) return true
    const parsed = parsePublishedName(name)
    return parsed !== null && parsed.ts > baselineTs && !pointers.has(posix.join(reviewDir, name))
  })
}

// 읽기 전용 입력의 해시. 등록 경로가 없거나 파일이 없으면 예외
export function inputHashes(repoRoot, topicData, kind) {
  return INPUT_FIELDS[kind].map(field => {
    const path = ownString(topicData, field)
    const hash = isSafeRelPath(path) ? hashOrNull(join(repoRoot, path)) : null
    if (hash === null) throw new GuardError(`read-only input not found: topics.${field}`)
    return { path, sha256: hash }
  })
}

// 리뷰 디렉토리 항목 해시. 하위 디렉토리는 'dir:<트리 해시>'로 기록해 안쪽 변경도 잡는다
export function reviewDirEntries(repoRoot, reviewDir) {
  return listReviewDir(repoRoot, reviewDir, { missingOk: true }).map(name => {
    const abs = join(repoRoot, reviewDir, name)
    const isDir = tryOr(() => statSync(abs).isDirectory(), false)
    return { name, sha256: isDir ? `dir:${hashTree(abs)}` : hashOrNull(abs) }
  })
}

// git status -z 출력 → [{ path, line }]. 이름 바꾸기·복사 항목은 원래 경로를 줄에 붙인다
function parseStatusZ(text) {
  const parts = text.split('\0').filter(Boolean)
  const entries = []
  for (let i = 0; i < parts.length; i += 1) {
    const entry = parts[i]
    const moved = /^[RC]/.test(entry)
    entries.push({ path: entry.slice(3), line: moved ? `${entry} <- ${parts[i + 1]}` : entry })
    if (moved) i += 1
  }
  return entries
}

// 작업 트리 지문. excluded(저장소 상대 경로: pending·dev-context.json)는 따로 검사하므로 뺀다
export function worktreeFingerprint(repoRoot, excluded) {
  const skip = new Set(excluded)
  const status = parseStatusZ(runGit(repoRoot, ['status', '--porcelain=v1', '-uall', '-z']).toString('utf8'))
    .filter(entry => !skip.has(entry.path))
    .map(entry => entry.line)
  const pathspec = ['--', '.', ...excluded.map(p => `:(exclude,literal)${p}`)]
  const diffHash = sha256(runGit(repoRoot, ['diff', 'HEAD', '--binary', ...pathspec]))
  const untracked = runGit(repoRoot, ['ls-files', '--others', '--exclude-standard', '-z']).toString('utf8')
    .split('\0')
    .filter(p => p !== '' && !skip.has(p))
    .sort()
    .map(p => ({ path: p, sha256: hashOrNull(join(repoRoot, p)) }))
  return { status, diffHash, untracked }
}

// 지문 비교에서 뺄 경로: pending과, 저장소 안에 있을 때의 dev-context.json.
// dev-context.js는 <파일>.tmp에 쓴 뒤 rename하므로, 같은 체크아웃의 다른 세션이 대상 토픽 밖을
// 쓰는 순간 verify가 돌면 .tmp가 잠깐 보인다. 이 오탐을 막으려고 .tmp도 뺀다(내용은 rename 뒤 본 파일 검사가 본다).
export function excludedPaths(repoRoot, pendingPath, contextPath) {
  const rel = toPosix(relative(repoRoot, contextPath))
  const inside = rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
  return [pendingPath, ...(inside ? [rel, `${rel}.tmp`] : [])]
}

// ---------- 기록 (immutable/·work/) ----------

// 기록 해시: immutable/ 아래 파일의 상대 경로와 내용만으로 계산한다(work/ 제외)
export function recordHash(recordDir) {
  return hashTree(join(recordDir, 'immutable'))
}

export function readRecordJson(recordDir, name) {
  return JSON.parse(readFileSync(join(recordDir, 'immutable', name), 'utf8'))
}

// 해시가 메인 세션 값과 같을 때만 기록을 읽는다. 다르거나 읽을 수 없으면 null
export function readVerifiedRecord(recordDir, expect) {
  if (tryOr(() => recordHash(recordDir), null) !== expect) return null
  return tryOr(() => ({
    meta: readRecordJson(recordDir, 'meta.json'),
    inputs: readRecordJson(recordDir, 'inputs.json'),
    reviewDir: readRecordJson(recordDir, 'review-dir.json'),
    worktree: readRecordJson(recordDir, 'worktree.json'),
    context: readRecordJson(recordDir, 'dev-context.json'),
  }), null)
}

// 두 JSON 값의 바뀐 경로(점 표기). 한쪽에만 있는 객체는 빈 객체와 비교해 잎 경로를 낸다
export function jsonDiff(a, b, prefix = '') {
  const objA = isPlainObject(a) || (a === undefined && isPlainObject(b))
  const objB = isPlainObject(b) || (b === undefined && isPlainObject(a))
  if (!objA || !objB) return JSON.stringify(a) === JSON.stringify(b) ? [] : [prefix]
  const left = a ?? {}
  const right = b ?? {}
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort()
  return keys.flatMap(key => jsonDiff(
    Object.hasOwn(left, key) ? left[key] : undefined,
    Object.hasOwn(right, key) ? right[key] : undefined,
    prefix ? `${prefix}.${key}` : key,
  ))
}


// ---------- 기록 디렉토리 경로·삭제 ----------

// 기록 디렉토리의 부모($HOME 기준)
const RECORD_ROOT = '.cache/harness-review-guard'
const RECORD_NAME_RE = /^run-[A-Za-z0-9]+$/

export function recordParent(env) {
  return resolve(ownString(env, 'HOME') || homedir(), RECORD_ROOT)
}

// --record 인자 검증: 기록 루트 바로 아래 run-* 이름이고, 있으면 심볼릭 링크가 아닌 디렉토리.
// 삭제 대상이 되므로 이 밖의 경로는 받지 않는다. 반환: 정규화한 절대 경로
export function assertRecordPath(env, record) {
  if (typeof record !== 'string' || !isAbsolute(record)) throw new GuardError('--record must be an absolute path')
  const normalized = resolve(record)
  const inRoot = dirname(normalized) === recordParent(env) && RECORD_NAME_RE.test(posix.basename(toPosix(normalized)))
  if (!inRoot) throw new GuardError(`--record must be a run directory under ${recordParent(env)}`)
  const stat = tryOr(() => lstatSync(normalized), null)
  if (stat !== null && !stat.isDirectory()) throw new GuardError('--record is not a directory')
  return normalized
}

export function removeRecord(record) {
  rmSync(record, { recursive: true, force: true })
}

// ---------- 상태·리뷰 필드 복구 (§3.3 6번, reject·recover·publish 공용) ----------

// 복구 전 현재 토픽. 반환: { topicData } | { error }
function readTopicForRestore(contextPath, topic) {
  const ctx = tryOr(() => JSON.parse(readFileSync(contextPath, 'utf8')), undefined)
  if (!isPlainObject(ctx)) return { error: `dev-context.json is unreadable or not valid JSON: ${contextPath}` }
  const topicData = tryOr(() => getTopic(ctx, topic), null)
  return topicData ? { topicData } : { error: `target topic '${topic}' is missing from dev-context.json` }
}

// 실행 전 값과 다른 항목만 dev-context.js 명령으로 만든다. pre에 없는 리뷰 필드는 건드리지 않는다.
// force-state에는 --allow-unsafe-force를 항상 붙인다: dev-context.js는 순방향 이동에서만 이 플래그를 보고,
// 목표는 언제나 신뢰할 수 있는 실행 전 상태이므로 검증되지 않은 상태로 앞당기는 일이 없다.
// set-field는 값 "null"을 JSON null로 저장하므로, 실행 전 값이 문자열 "null"이면 그대로 되돌리지 못한다(알려진 제약).
function restoreSteps(current, topic, pre) {
  const from = `${ownString(current, 'phase')}:${ownString(current, 'status')}`
  const stateStep = from === `${pre.phase}:${pre.status}` ? [] : [{
    name: 'phase:status',
    args: ['force-state', `--topic=${topic}`, `--phase=${pre.phase}`, `--status=${pre.status}`, '--allow-unsafe-force'],
  }]
  const fieldSteps = Object.values(POINTER_FIELDS)
    .filter(field => Object.hasOwn(pre, field))
    .filter(field => (Object.hasOwn(current, field) ? current[field] : '') !== pre[field])
    .map(field => ({ name: field, args: ['set-field', `--topic=${topic}`, `--field=${field}`, `--value=${pre[field]}`] }))
  return [...stateStep, ...fieldSteps]
}

// 대상 토픽의 상태와 리뷰 필드를 실행 전 값으로 되돌린다. pre: { phase, status, specReview?, planReview? }
// 반환: { ok:true, restored[] } | { ok:false, error, restored[] }
export function restoreTopicState(repoRoot, contextPath, topic, pre) {
  const current = readTopicForRestore(contextPath, topic)
  if (current.error) return { ok: false, error: current.error, restored: [] }
  const steps = restoreSteps(current.topicData, topic, pre)
  for (const [i, { name, args }] of steps.entries()) {
    const r = runDevContext(repoRoot, contextPath, args)
    const restored = steps.slice(0, i).map(step => step.name)
    if (!r.ok) return { ok: false, error: `dev-context.js ${args[0]} failed for ${name}: ${r.stderr}`, restored }
  }
  return { ok: true, restored: steps.map(step => step.name) }
}

// POSIX 셸 인자 인용: 안전 문자만이면 그대로, 아니면 작은따옴표로 감싼다
function shellQuote(arg) {
  return /^[A-Za-z0-9_\-.,:=/@%+]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`
}

// 사용자가 상태 파일을 고친 뒤 실행할 recover 명령(저장소 루트에서 실행)
export function buildRecoverCommand({ topic, record, pre }) {
  const pairs = Object.values(POINTER_FIELDS)
    .filter(field => Object.hasOwn(pre, field))
    .flatMap(field => [`--review-field=${field}`, `--review-value=${pre[field]}`])
  return ['node', '.harness/scripts/review-guard.js', 'recover', `--topic=${topic}`,
    ...(record ? [`--record=${record}`] : []), `--phase=${pre.phase}`, `--status=${pre.status}`, ...pairs]
    .map(shellQuote).join(' ')
}

// 복구 루틴: 성공하면 기록 디렉토리를 지우고, 복구 불가면 기록을 남기고 recover 안내를 낸다.
// blockingError: 상태 복구와 별개로 이미 실패한 앞 단계(예: 이름 변경)의 오류. 있으면 복구는 하되
// 기록을 남기고 복구 불가 형태로 끝낸다(복구 오류가 있으면 그쪽을 error로 낸다).
// 반환: { ok:true, restored, recordRemoved } | { ok:false, unrecoverable:true, topic, record, pre, error, restored, recoverCommand }
export function restoreAndCleanup({ repoRoot, contextPath, topic, pre, record, blockingError }) {
  const r = restoreTopicState(repoRoot, contextPath, topic, pre)
  const error = r.ok ? blockingError : r.error
  if (error) {
    return {
      ok: false, unrecoverable: true, topic, record: record ?? null, pre, error, restored: r.restored,
      stateRestored: r.ok, recoverCommand: buildRecoverCommand({ topic, record, pre }),
    }
  }
  if (record) removeRecord(record)
  return { ok: true, restored: r.restored, stateRestored: true, recordRemoved: Boolean(record) }
}

// ---------- 발행 도우미 (§3.4 1·3번) ----------

const ENGINE_LINE_RE = /^- Engine:/
// 하드 링크를 만들 수 없는 파일 시스템의 linkSync 오류: 이때만 rename으로 대신한다
const NO_HARDLINK_CODES = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV'])
const DEFAULT_MOVE_FS = Object.freeze({ linkSync, renameSync, unlinkSync, lstatSync })

// 수락 검사(linesWithPrefix)와 같은 판정 줄 규칙
function isDecisionLine(line) {
  return line === '- Decision:' || line.startsWith('- Decision: ')
}

// 경로에 무엇이든(깨진 심볼릭 링크 포함) 있는가
export function pathExists(absPath, lstat = lstatSync) {
  return tryOr(() => Boolean(lstat(absPath)), false)
}

// 보고서 본문의 "- Decision:" 다음 줄에 "- Engine: <engine>"을 넣는다. 리뷰어가 쓴 Engine 줄은 모두 지운다.
// 수락 검사를 통과한 본문(Decision 줄이 정확히 하나)을 전제로 한다
export function stampEngine(content, engine) {
  const lines = String(content).split(/\r?\n/).filter(line => !ENGINE_LINE_RE.test(line))
  const at = lines.findIndex(isDecisionLine)
  if (at < 0) throw new GuardError('report has no "- Decision:" line')
  return [...lines.slice(0, at + 1), `- Engine: ${engine}`, ...lines.slice(at + 1)].join('\n')
}

// 덮어쓰지 않는 이동: 하드 링크(최종 이름이 있으면 EEXIST로 실패) 뒤 원래 이름을 지운다.
// 존재 검사와 이동 사이의 경쟁을 없앤다. 하드 링크를 지원하지 않는 파일 시스템(NO_HARDLINK_CODES)에서만
// lstat 재검사 뒤 rename으로 대신한다(이 경로는 재검사와 rename 사이 경쟁이 남는다).
// fs: 테스트용 주입(linkSync·renameSync·unlinkSync·lstatSync).
// 반환: { status:'ok', pendingRemoved } | { status:'collision' } | { status:'error', error }
export function moveNoClobber(fromAbs, toAbs, fs = {}) {
  const ops = { ...DEFAULT_MOVE_FS, ...fs }
  try {
    ops.linkSync(fromAbs, toAbs)
  } catch (err) {
    if (err.code === 'EEXIST') return { status: 'collision' }
    if (!NO_HARDLINK_CODES.has(err.code)) return moveError(fromAbs, toAbs, err)
    return renameNoClobber(fromAbs, toAbs, ops)
  }
  // 원래 이름 삭제 실패는 보고만 한다: 같은 내용의 pending은 다음 snapshot 정리가 .rejected로 바꾼다
  const pendingRemoved = tryOr(() => (ops.unlinkSync(fromAbs), true), false)
  return { status: 'ok', pendingRemoved }
}

function renameNoClobber(fromAbs, toAbs, ops) {
  if (pathExists(toAbs, ops.lstatSync)) return { status: 'collision' }
  try {
    ops.renameSync(fromAbs, toAbs)
  } catch (err) {
    return moveError(fromAbs, toAbs, err)
  }
  return { status: 'ok', pendingRemoved: true }
}

function moveError(fromAbs, toAbs, err) {
  return { status: 'error', error: `failed to move ${fromAbs} to ${toAbs}: ${err.message}` }
}
