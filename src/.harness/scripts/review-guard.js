#!/usr/bin/env node
// review-guard.js — 리뷰 보고서 이름 규칙·공통 수락 검사·회차 선택 CLI
// 사용법: node .harness/scripts/review-guard.js <subcommand> [--key=value ...]
// 저장소 루트 = 실행 cwd. 모든 출력은 stdout 한 줄 JSON({"ok":true,...} 또는 {"ok":false,"error":...})이고
// 실패 시 종료 코드 1이다.

import { readFileSync, readdirSync, existsSync, statSync, realpathSync } from 'node:fs'
import { join, dirname, isAbsolute, resolve, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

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
const TIMESTAMP_RE = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/
// 실행 종류별 포인터 필드와 대상(등록 경로) 필드
const POINTER_FIELDS = { spec: 'specReview', plan: 'planReview' }
const TARGET_FIELDS = { spec: 'spec', plan: 'plan' }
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

export function assertKind(kind) {
  if (!REPORT_KINDS.has(kind)) throw new GuardError(`--kind must be spec or plan (got: ${kind})`)
}

// 저장소 상대 경로인지 확인한다(절대 경로·'..' 세그먼트 거부)
export function isSafeRelPath(p) {
  if (typeof p !== 'string' || p === '' || isAbsolute(p)) return false
  return !p.split(/[\\/]/).includes('..')
}

function isFile(absPath) {
  try {
    return statSync(absPath).isFile()
  } catch {
    return false
  }
}

// ---------- 타임스탬프 ----------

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
  const m = RESERVED_NAME_RE.exec(posix.basename(String(nameOrPath).replaceAll('\\', '/')))
  return m ? m[1] : null
}

// ---------- 리뷰 디렉토리 ----------

// 실행 종류의 리뷰 디렉토리(저장소 상대): 등록된 spec/plan 파일의 디렉토리
export function reviewDirFor(topicData, kind) {
  assertKind(kind)
  const field = TARGET_FIELDS[kind]
  const target = ownString(topicData, field)
  if (!isSafeRelPath(target)) {
    throw new GuardError(`topic has no valid registered ${field} path`)
  }
  return posix.dirname(target.replaceAll('\\', '/'))
}

export function listReviewDir(repoRoot, reviewDir) {
  const abs = join(repoRoot, reviewDir)
  if (!existsSync(abs)) throw new GuardError(`review directory not found: ${reviewDir}`)
  return readdirSync(abs)
}

// ---------- 이름 규칙 (§3.5) ----------

// 예약된 타임스탬프: 리뷰 디렉토리의 두 종류 보고서 전부 + reviewBaseline + 두 포인터
export function collectReservedTimestamps(fileNames, topicData) {
  const fieldValues = ['reviewBaseline', 'specReview', 'planReview']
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

// ---------- 계약 읽기 ----------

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

// ---------- 공통 수락 검사 (§3.4 0번) ----------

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

// ---------- 회차 선택 (§3.5) ----------

// 포인터가 이 종류의 발행 보고서 이름(<kind>-review-<ts>.md)인 저장소 상대 경로인가
function isPublishedPointer(pointer, kind) {
  if (!isSafeRelPath(pointer)) return false
  return new RegExp(`^${kind}-review-\\d{12}\\.md$`).test(posix.basename(pointer.replaceAll('\\', '/')))
}

// baseline 규칙: 포인터가 이 토픽 리뷰 디렉토리의 보고서이고, 타임스탬프가 baseline보다 뒤
// (같은 시각 제외)이며, 파일이 존재할 때만. baseline은 종류와 무관하게 타임스탬프로 비교한다.
function pickWithBaseline(repoRoot, topicData, kind) {
  const pointer = ownString(topicData, POINTER_FIELDS[kind])
  if (!isPublishedPointer(pointer, kind)) return null
  if (posix.dirname(posix.normalize(pointer)) !== reviewDirFor(topicData, kind)) return null
  const baselineTs = reportTimestampOf(ownString(topicData, 'reviewBaseline') ?? '') ?? ''
  if (reportTimestampOf(pointer) <= baselineTs) return null
  return isFile(join(repoRoot, pointer)) ? pointer : null
}

// 레거시 규칙(reviewBaseline 키 없음): 최신 .md 보고서가 포인터와 같을 때만
function pickLegacy(repoRoot, topicData, kind) {
  const pointer = ownString(topicData, POINTER_FIELDS[kind])
  if (!isPublishedPointer(pointer, kind)) return null
  const reviewDir = reviewDirFor(topicData, kind)
  if (!existsSync(join(repoRoot, reviewDir))) return null
  const pattern = new RegExp(`^${kind}-review-\\d{12}\\.md$`)
  const latest = readdirSync(join(repoRoot, reviewDir)).filter(name => pattern.test(name)).sort().at(-1)
  if (!latest) return null
  return posix.join(reviewDir, latest) === posix.normalize(pointer) ? pointer : null
}

// 보고서의 판정 값. "- Decision:" 줄이 정확히 하나이고 허용 값일 때만, 아니면 null
export function readDecision(absPath) {
  const { decision } = checkDecisionLine(readFileSync(absPath, 'utf8').split(/\r?\n/))
  return decision
}

// 결과: { report: <저장소 상대 경로>|null, decision|null, baselinePresent }
export function selectReport({ repoRoot, topicData, kind }) {
  assertKind(kind)
  const baselinePresent = Object.hasOwn(topicData, 'reviewBaseline')
  const report = baselinePresent
    ? pickWithBaseline(repoRoot, topicData, kind)
    : pickLegacy(repoRoot, topicData, kind)
  return { report, decision: report ? readDecision(join(repoRoot, report)) : null, baselinePresent }
}

// ---------- dev-context.json 읽기 ----------

export function validateTopicName(name) {
  if (typeof name !== 'string' || name === '') throw new GuardError('--topic is required')
  if (RESERVED_KEYS.has(name)) throw new GuardError(`topic name is reserved: ${name}`)
  if (!TOPIC_NAME_RE.test(name)) throw new GuardError(`invalid topic name: ${name}`)
  return name
}

// DEV_CONTEXT_PATH(비어 있지 않을 때) 또는 <cwd>/docs/_local/dev-context.json을 JSON으로 읽는다
export function readDevContext(cwd, env) {
  const configured = ownString(env, 'DEV_CONTEXT_PATH')
  const path = resolve(cwd, configured || DEFAULT_DEV_CONTEXT)
  let ctx
  try {
    ctx = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    throw new GuardError(`cannot read dev-context.json: ${path} (${err.message})`)
  }
  if (ctx === null || typeof ctx !== 'object' || Array.isArray(ctx)) {
    throw new GuardError(`dev-context.json is not an object: ${path}`)
  }
  return ctx
}

// 토픽 객체를 own 속성으로만 읽는다
export function getTopic(ctx, name) {
  const topics = Object.hasOwn(ctx, 'topics') ? ctx.topics : undefined
  const valid = topics !== null && typeof topics === 'object' && !Array.isArray(topics)
  const topic = valid && Object.hasOwn(topics, name) ? topics[name] : undefined
  if (topic === null || typeof topic !== 'object' || Array.isArray(topic)) {
    throw new GuardError(`topic '${name}' not found`)
  }
  return topic
}

// ---------- CLI ----------

// "--key=value" / "--flag" → { key: value | true } (own 속성만)
export function parseArgs(argv) {
  return Object.fromEntries(argv
    .filter(arg => arg.startsWith('--'))
    .map(arg => {
      const eq = arg.indexOf('=')
      return eq < 0 ? [arg.slice(2), true] : [arg.slice(2, eq), arg.slice(eq + 1)]
    }))
}

function runSelect(args, { cwd, env }) {
  const topic = validateTopicName(ownString(args, 'topic'))
  const kind = ownString(args, 'kind')
  assertKind(kind)
  const topicData = getTopic(readDevContext(cwd, env), topic)
  return selectReport({ repoRoot: cwd, topicData, kind })
}

// 하위 명령 표. 이후 Story가 snapshot·verify·reject·recover·publish를 여기에 더한다
const SUBCOMMANDS = Object.freeze({
  select: runSelect,
})

// 반환: 종료 코드. 출력은 write로 한 줄 JSON
export function main(argv, { cwd = process.cwd(), env = process.env, write = s => process.stdout.write(s) } = {}) {
  const [subcommand, ...rest] = argv
  try {
    if (!Object.hasOwn(SUBCOMMANDS, subcommand)) {
      throw new GuardError(`unknown subcommand: ${subcommand}. Available: ${Object.keys(SUBCOMMANDS).join(', ')}`)
    }
    const result = SUBCOMMANDS[subcommand](parseArgs(rest), { cwd, env })
    write(`${JSON.stringify({ ok: true, ...result })}\n`)
    return 0
  } catch (err) {
    const error = err instanceof GuardError ? err.message : `unexpected error: ${err.message}`
    write(`${JSON.stringify({ ok: false, error })}\n`)
    return 1
  }
}

// 직접 실행할 때만 CLI로 동작한다(테스트의 import는 실행하지 않음)
function isEntryPoint() {
  try {
    return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isEntryPoint()) process.exitCode = main(process.argv.slice(2))
