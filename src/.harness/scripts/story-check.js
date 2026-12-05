#!/usr/bin/env node
// story-check.js — Story 완료 보고서 대조 CLI (계약: .harness/contracts/completion-report.md)
// 사용법: node .harness/scripts/story-check.js <subcommand> --story=S<N> --topic-dir=<dir> [--plan=<plan>]
// 저장소 루트 = 실행 cwd(최상위가 아니면 실패). 출력은 stdout 한 줄 JSON이다. 판정 결과의 ok:false는
// 종료 코드 0이고, 인자 오류·기록 누락 같은 실행 실패는 {"ok":false,"error":...}와 종료 코드 1이며
// stderr에 사용법을 쓴다.
import { readFileSync, readdirSync, renameSync, existsSync, mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CheckError, RECORD_KINDS, parseArgs, requireString, validateStoryId, validateRelPath,
  currentChanges, changeProblems, loadPlanStory, readJsonFile, readRecord, writeRecord,
  reportsDir, recordPath, isPlainObject, own, newAttemptId, workingState, assertRepoRoot,
} from './story-check-lib.js'

const USAGE = [
  'usage: node .harness/scripts/story-check.js <subcommand> --story=S<N> --topic-dir=<dir> [--plan=<plan>]',
  'subcommands: snapshot | verify --plan=<plan>',
].join('\n')

// --story·--topic-dir 공통 검증
function storyArgs(args) {
  return {
    storyId: validateStoryId(requireString(args, 'story')),
    topicDir: validateRelPath(requireString(args, 'topic-dir'), 'topic-dir'),
  }
}

// ---------- snapshot ----------

// 같은 Story의 기존 파일을 attempts/<id>-<이전 attempt>/로 옮긴다. 이전 attempt는 기준선의 시도 ID를
// 먼저 쓰고(보고서의 attempt는 구현 주체가 쓴 값이라 뒤로 둔다), 읽을 수 없으면 unknown이다
function rotatePrevious(root, topicDir, storyId) {
  const names = [...RECORD_KINDS.map(k => `${storyId}.${k}.json`), `${storyId}.json`]
  const dir = join(root, reportsDir(topicDir))
  const present = names.filter(n => existsSync(join(dir, n)))
  if (present.length === 0) return null
  const previous = present
    .map(n => own(readJsonFile(join(dir, n)).value, 'attempt'))
    .find(a => typeof a === 'string' && /^[A-Za-z0-9._-]+$/.test(a)) ?? 'unknown'
  const dest = freeDir(join(dir, 'attempts'), `${storyId}-${previous}`)
  mkdirSync(dest, { recursive: true })
  for (const n of present) renameSync(join(dir, n), join(dest, n))
  return previous
}

function freeDir(parent, name) {
  const taken = existsSync(parent) ? new Set(readdirSync(parent)) : new Set()
  if (!taken.has(name)) return join(parent, name)
  let i = 2
  while (taken.has(`${name}-${i}`)) i += 1
  return join(parent, `${name}-${i}`)
}

function snapshot({ root, args, now }) {
  const { storyId, topicDir } = storyArgs(args)
  rotatePrevious(root, topicDir, storyId)
  const attempt = newAttemptId(now())
  const files = workingState(root, [], reportsDir(topicDir))
  writeRecord(root, topicDir, storyId, 'baseline', { schema: 1, story: storyId, attempt, files })
  return { ok: true, attempt }
}

// ---------- verify ----------

// 기준선을 읽고 형식을 확인한다(깨졌으면 기존 변경이 Story 변경처럼 보이므로 실행 실패)
export function loadBaseline(root, topicDir, storyId) {
  const baseline = readRecord(root, topicDir, storyId, 'baseline')
  const filesOk = isPlainObject(baseline.files) && Object.values(baseline.files)
    .every(f => isPlainObject(f) && typeof f.xy === 'string' && typeof f.hash === 'string')
  if (baseline.story !== storyId || typeof baseline.attempt !== 'string' || !filesOk) {
    throw new CheckError(`${recordPath(topicDir, storyId, 'baseline')} is malformed; run snapshot again`)
  }
  return baseline
}

const REPORT_FIELDS = ['schema', 'story', 'attempt', 'result', 'tasks', 'changedFiles', 'testRuns', 'failureReason']
const isString = v => typeof v === 'string'

// 보고서 형식 검사. 반환: 문제 설명 목록(비면 통과)
export function schemaErrors(r) {
  if (!isPlainObject(r)) return ['report is not a JSON object']
  const errors = []
  for (const key of REPORT_FIELDS) if (!Object.hasOwn(r, key)) errors.push(`missing field: ${key}`)
  for (const key of Object.keys(r)) if (!REPORT_FIELDS.includes(key)) errors.push(`unknown field: ${key}`)
  if (errors.length > 0) return errors
  if (r.schema !== 1) errors.push('schema must be 1')
  if (!isString(r.story)) errors.push('story must be a string')
  if (!isString(r.attempt)) errors.push('attempt must be a string')
  if (r.result !== 'complete' && r.result !== 'failed') errors.push('result must be complete or failed')
  const taskOk = t => isPlainObject(t) && isString(t.id) && typeof t.done === 'boolean' && isString(t.evidence)
  if (!Array.isArray(r.tasks) || !r.tasks.every(taskOk)) errors.push('tasks must be [{id, done, evidence}]')
  else if (new Set(r.tasks.map(t => t.id)).size !== r.tasks.length) errors.push('tasks has a duplicate id')
  if (!Array.isArray(r.changedFiles) || !r.changedFiles.every(isString)) errors.push('changedFiles must be [string]')
  const runOk = t => isPlainObject(t) && isString(t.command) && Number.isInteger(t.exitCode) && isString(t.summary)
  if (!Array.isArray(r.testRuns) || !r.testRuns.every(runOk)) errors.push('testRuns must be [{command, exitCode, summary}]')
  if (r.failureReason !== null && !isString(r.failureReason)) errors.push('failureReason must be a string or null')
  if (r.result === 'failed' && !(isString(r.failureReason) && r.failureReason.trim() !== '')) {
    errors.push('failed result needs a non-empty failureReason')
  }
  return errors
}

// 보고서 자체에 대한 문제(형식·Story·시도·결과·Task)
function reportProblems(report, { storyId, attempt, plan }) {
  const problems = []
  if (report.story !== storyId) problems.push({ code: 'story-mismatch', detail: `${report.story} != ${storyId}` })
  if (report.attempt !== attempt) problems.push({ code: 'attempt-mismatch', detail: `${report.attempt} != ${attempt}` })
  if (report.result === 'failed') problems.push({ code: 'reported-failure', detail: report.failureReason })
  const reported = report.tasks.map(t => t.id)
  for (const id of plan.taskIds.filter(id => !reported.includes(id))) problems.push({ code: 'task-missing', detail: id })
  for (const id of reported.filter(id => !plan.taskIds.includes(id))) problems.push({ code: 'task-unknown', detail: id })
  if (report.result === 'complete') {
    for (const t of report.tasks.filter(t => !t.done)) problems.push({ code: 'task-not-done', detail: t.id })
  }
  return problems
}

// 바뀐 경로와 changedFiles의 경로 단위 대조
function listProblems(changed, changedFiles) {
  const paths = Object.keys(changed)
  return [
    ...paths.filter(p => !changedFiles.includes(p)).map(p => ({ code: 'unreported-change', detail: p })),
    ...changedFiles.filter(p => !Object.hasOwn(changed, p)).map(p => ({ code: 'phantom-change', detail: p })),
  ]
}

const NEEDS_TEST_RUN = new Set(['tdd', 'refactor'])

function verify({ root, args }) {
  const { storyId, topicDir } = storyArgs(args)
  const plan = loadPlanStory(root, validateRelPath(requireString(args, 'plan'), 'plan'), storyId)
  const baseline = loadBaseline(root, topicDir, storyId)
  const baseFiles = baseline.files
  const read = readJsonFile(join(root, recordPath(topicDir, storyId)))
  const changed = currentChanges(root, baseFiles, reportsDir(topicDir))

  const problems = []
  let report = null
  if (read.status === 'missing') problems.push({ code: 'report-missing', detail: recordPath(topicDir, storyId) })
  else if (read.status === 'invalid') problems.push({ code: 'schema', detail: read.error })
  else {
    const errors = schemaErrors(read.value)
    if (errors.length > 0) problems.push({ code: 'schema', detail: errors.join('; ') })
    else report = read.value
  }
  if (report) problems.push(...reportProblems(report, { storyId, attempt: baseline.attempt, plan }))
  if (Object.keys(changed).length === 0) problems.push({ code: 'no-change', detail: 'no path changed since the baseline' })
  if (report) problems.push(...listProblems(changed, report.changedFiles))
  problems.push(...changeProblems(changed, baseFiles))
  if (report && NEEDS_TEST_RUN.has(plan.type) && !report.testRuns.some(t => t.exitCode === 0)) {
    problems.push({ code: 'no-test-run', detail: `${plan.type} Story needs a test run with exitCode 0` })
  }

  if (problems.length > 0) return { ok: false, problems }
  writeRecord(root, topicDir, storyId, 'verified', { schema: 1, story: storyId, attempt: baseline.attempt, files: changed })
  return { ok: true, problems: [] }
}

// ---------- 진입점 ----------

const SUBCOMMANDS = Object.freeze({ snapshot, verify })

// 반환: 종료 코드. 출력은 write로 한 줄 JSON
export function main(argv, {
  cwd = process.cwd(), now = () => new Date(), write = s => process.stdout.write(s),
  writeErr = s => process.stderr.write(s), readStdin = () => readFileSync(0, 'utf8'), stage,
} = {}) {
  const [subcommand, ...rest] = argv
  try {
    if (!Object.hasOwn(SUBCOMMANDS, subcommand)) {
      throw new CheckError(`unknown subcommand: ${subcommand}. Available: ${Object.keys(SUBCOMMANDS).join(', ')}`)
    }
    assertRepoRoot(cwd)
    const output = SUBCOMMANDS[subcommand]({ root: cwd, args: parseArgs(rest), now, readStdin, stage })
    write(`${JSON.stringify(output)}\n`)
    return 0
  } catch (err) {
    const error = err instanceof CheckError ? err.message : `unexpected error: ${err.message}`
    write(`${JSON.stringify({ ok: false, error })}\n`)
    writeErr(`${USAGE}\n`)
    return 1
  }
}

function isEntryPoint() {
  try {
    return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isEntryPoint()) process.exitCode = main(process.argv.slice(2))
