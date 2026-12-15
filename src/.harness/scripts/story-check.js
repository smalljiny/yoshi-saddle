#!/usr/bin/env node
// story-check.js — Story 완료 보고서 대조 CLI (계약: .harness/contracts/completion-report.md)
// 사용법: node .harness/scripts/story-check.js <subcommand> --story=S<N> --topic-dir=<dir> [--plan=<plan>]
//         [--tracked-dir=docs/topics/<topic>]
// --tracked-dir(추적 토픽 폴더)는 snapshot이 기준선에 기록하고, 이후 대조·커밋 확인에서 그 아래 경로를 뺀다.
// 저장소 루트 = 실행 cwd(최상위가 아니면 실패). 출력은 stdout 한 줄 JSON이다. 판정 결과의 ok:false는
// 종료 코드 0이고, 인자 오류·기록 누락 같은 실행 실패는 {"ok":false,"error":...}와 종료 코드 1이며
// stderr에 사용법을 쓴다.
import { readFileSync, readdirSync, renameSync, existsSync, mkdirSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CheckError, RECORD_KINDS, parseArgs, requireString, validateStoryId, validateRelPath,
  currentChanges, changeProblems, loadPlanStory, readJsonFile, readRecord, writeRecord,
  reportsDir, recordPath, isPlainObject, own, newAttemptId, workingState, assertRepoRoot, runGit, splitZ, DELETED,
  isSafeCommand, isUnderAny,
} from './story-check-lib.js'

const USAGE = [
  'usage: node .harness/scripts/story-check.js <subcommand> --story=S<N> --topic-dir=<dir> [--plan=<plan>]',
  'subcommands: snapshot [--tracked-dir=docs/topics/<topic>] | verify --plan=<plan> | finalize | record-retest (stdin: runs)',
  '             record-criteria --plan=<plan> (stdin: criteria) | precommit | postcommit',
].join('\n')

// --story·--topic-dir 공통 검증
function storyArgs(args) {
  return {
    storyId: validateStoryId(requireString(args, 'story')),
    topicDir: validateRelPath(requireString(args, 'topic-dir'), 'topic-dir'),
  }
}

// --tracked-dir 인자(선택). 없으면 undefined. 끝의 /는 지워 docs/topics/x/와 docs/topics/x를 같은 값으로 기록·비교한다
// (남기면 경로 접두 비교가 아무것도 빼지 못한다). ./처럼 지운 뒤 저장소 루트가 되는 값은 validateRelPath가 거부한다
const stripTrailingSlash = value => value.replace(/[/\\]+$/, '')
// 추적 토픽 폴더 형식. 이 밖의 폴더(src 등)를 받으면 그 아래 변경이 Story 대조·커밋 확인에서 빠진다
const TRACKED_DIR_PATTERN = /^docs\/topics\/[A-Za-z0-9_-]+$/
const isTrackedTopicDir = value => TRACKED_DIR_PATTERN.test(value)
function trackedDirArg(args) {
  if (!Object.hasOwn(args, 'tracked-dir')) return undefined
  const raw = requireString(args, 'tracked-dir')
  const dir = stripTrailingSlash(validateRelPath(stripTrailingSlash(raw) || raw, 'tracked-dir'))
  if (!isTrackedTopicDir(dir)) throw new CheckError(`--tracked-dir must be docs/topics/<topic>: ${raw}`)
  return dir
}

// 기록의 trackedDir(문자열 또는 null). 필드가 없으면(이전 형식 기록) null이고, 그 밖의 값이면 undefined(형식 오류)
function recordedTrackedDir(record) {
  const value = own(record, 'trackedDir')
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || value === '') return undefined
  try {
    return validateRelPath(value, 'tracked-dir') === value && isTrackedTopicDir(value) ? value : undefined
  } catch {
    return undefined
  }
}

// 이후 서브커맨드의 --tracked-dir는 기록 값과 같아야 한다(다른 폴더를 빼면 대조가 달라진다). 반환: 기록 값
function matchTrackedDir(args, recorded, source) {
  const given = trackedDirArg(args)
  if (given !== undefined && given !== recorded) {
    throw new CheckError(`--tracked-dir=${given} does not match ${source} (${recorded ?? 'none'})`)
  }
  return recorded
}

// 작업 트리 대조에서 뺄 디렉토리: 스크립트 기록 폴더와 추적 토픽 폴더
const excludedDirs = (topicDir, trackedDir) => [reportsDir(topicDir), ...(trackedDir === null ? [] : [trackedDir])]

// 기준선을 읽고 --tracked-dir를 맞춰 본다. 반환: { baseline, exclude }
function loadScope(root, args, topicDir, storyId) {
  const baseline = loadBaseline(root, topicDir, storyId)
  const trackedDir = matchTrackedDir(args, baseline.trackedDir, recordPath(topicDir, storyId, 'baseline'))
  return { baseline, exclude: excludedDirs(topicDir, trackedDir) }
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
  const trackedDir = trackedDirArg(args) ?? null
  rotatePrevious(root, topicDir, storyId)
  const attempt = newAttemptId(now())
  const files = workingState(root, [], excludedDirs(topicDir, trackedDir))
  writeRecord(root, topicDir, storyId, 'baseline', { schema: 1, story: storyId, attempt, trackedDir, files })
  return { ok: true, attempt }
}

// ---------- verify ----------

// 기준선을 읽고 형식을 확인한다(깨졌으면 기존 변경이 Story 변경처럼 보이므로 실행 실패).
// 반환 값의 trackedDir은 문자열 또는 null이다
export function loadBaseline(root, topicDir, storyId) {
  const baseline = readRecord(root, topicDir, storyId, 'baseline')
  const filesOk = isPlainObject(baseline.files) && Object.values(baseline.files)
    .every(f => isPlainObject(f) && typeof f.xy === 'string' && typeof f.hash === 'string')
  const trackedDir = recordedTrackedDir(baseline)
  if (baseline.story !== storyId || typeof baseline.attempt !== 'string' || !filesOk || trackedDir === undefined) {
    throw new CheckError(`${recordPath(topicDir, storyId, 'baseline')} is malformed; run snapshot again`)
  }
  return { ...baseline, trackedDir }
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
  if (r.result === 'complete' && r.failureReason !== null) errors.push('complete result needs failureReason null')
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

// 보고서 testRuns에 대한 문제: 재실행할 수 없는 명령, prompt Story의 실행 기록, complete 보고서의 실패 실행,
// tdd·refactor Story의 성공 실행 부재
function testRunProblems(report, type) {
  const runs = report.testRuns
  const problems = runs.filter(t => !isSafeCommand(t.command))
    .map(t => ({ code: 'unsafe-test-command', detail: JSON.stringify(t.command) }))
  if (type === 'prompt' && runs.length > 0) {
    problems.push({ code: 'prompt-test-run', detail: `prompt Story must leave testRuns empty (${runs.length} given)` })
  }
  if (report.result === 'complete') {
    problems.push(...runs.filter(t => t.exitCode !== 0)
      .map(t => ({ code: 'test-run-failed', detail: `${JSON.stringify(t.command)} exited ${t.exitCode}` })))
  }
  if (NEEDS_TEST_RUN.has(type) && !runs.some(t => t.exitCode === 0)) {
    problems.push({ code: 'no-test-run', detail: `${type} Story needs a test run with exitCode 0` })
  }
  return problems
}

function verify({ root, args }) {
  const { storyId, topicDir } = storyArgs(args)
  const plan = loadPlanStory(root, validateRelPath(requireString(args, 'plan'), 'plan'), storyId)
  const { baseline, exclude } = loadScope(root, args, topicDir, storyId)
  const baseFiles = baseline.files
  const read = readJsonFile(join(root, recordPath(topicDir, storyId)))
  const changed = currentChanges(root, baseFiles, exclude)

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
  if (report) problems.push(...testRunProblems(report, plan.type))

  if (problems.length > 0) return { ok: false, problems }
  writeRecord(root, topicDir, storyId, 'verified', { schema: 1, story: storyId, attempt: baseline.attempt, files: changed })
  return { ok: true, problems: [] }
}

// ---------- finalize · record-retest · record-criteria ----------

// 두 경로→해시 맵이 같은 경로 집합·같은 해시인가. 한계: 상태(xy)만 바뀐 변경(예: 스테이징)은 내용이
// 같으므로 같다고 본다 — 재시험 판단과 retest-side-effect 모두 내용 기준이다
const sameHashes = (a, b) => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && b[k] === a[k])
}

// 경로→해시 맵 a와 b에서 경로가 더해지거나 빠지거나 해시가 다른 경로(정렬)
const differingPaths = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
  .filter(k => !Object.hasOwn(a, k) || !Object.hasOwn(b, k) || a[k] !== b[k])
  .sort()

// verified.json을 읽는다. 형식이 깨졌거나 기준선과 다른 시도의 기록이면 CheckError
function loadVerified(root, topicDir, storyId, baseline) {
  const verified = readRecord(root, topicDir, storyId, 'verified')
  if (verified.attempt !== baseline.attempt || !isPlainObject(verified.files)) {
    throw new CheckError(`${recordPath(topicDir, storyId, 'verified')} is malformed; run verify again`)
  }
  return verified
}

// final.json을 읽는다. 형식이 깨졌거나 기준선과 다른 시도의 기록이면 CheckError
function loadFinal(root, topicDir, storyId, baseline) {
  const final = readRecord(root, topicDir, storyId, 'final')
  if (final.attempt !== baseline.attempt || !Array.isArray(final.finalFiles) || !isPlainObject(final.hashes)
    || typeof final.retestNeeded !== 'boolean') {
    throw new CheckError(`${recordPath(topicDir, storyId, 'final')} is malformed; run finalize again`)
  }
  return final
}

// 재시험이 다시 실행할 보고서 testRuns 명령의 형식을 다시 확인한다. verify 뒤에 보고서가 바뀌었을 수 있으므로
// 실행 직전 단계에서 결정론적으로 막는다. 보고서를 읽을 수 없거나 testRuns가 배열이 아니면 그것도 문제다
function retestCommandProblems(root, topicDir, storyId) {
  const read = readJsonFile(join(root, recordPath(topicDir, storyId)))
  const runs = read.status === 'ok' ? own(read.value, 'testRuns') : undefined
  if (!Array.isArray(runs)) return [{ code: 'schema', detail: 'report testRuns cannot be read for the retest' }]
  return runs.map(t => own(t, 'command')).filter(c => !isSafeCommand(c))
    .map(c => ({ code: 'unsafe-test-command', detail: JSON.stringify(c ?? null) }))
}

// 검증 이후 리뷰가 바꾼 것까지 포함한 순변경을 커밋 대상(finalFiles)으로 확정한다
function finalize({ root, args }) {
  const { storyId, topicDir } = storyArgs(args)
  const { baseline, exclude } = loadScope(root, args, topicDir, storyId)
  const verified = loadVerified(root, topicDir, storyId, baseline)
  const changed = currentChanges(root, baseline.files, exclude)
  const finalFiles = Object.keys(changed)
  const retestNeeded = !sameHashes(changed, verified.files)
  const problems = [
    ...(finalFiles.length === 0 ? [{ code: 'no-change', detail: 'no path changed since the baseline' }] : []),
    ...changeProblems(changed, baseline.files),
    ...(retestNeeded ? retestCommandProblems(root, topicDir, storyId) : []),
  ]
  if (problems.length > 0) {
    // 앞서 성공한 finalize의 기록이 남아 이후 단계가 그것을 믿지 않도록 지운다
    rmSync(join(root, recordPath(topicDir, storyId, 'final')), { force: true })
    return { ok: false, finalFiles, retestNeeded, problems }
  }
  writeRecord(root, topicDir, storyId, 'final', {
    schema: 1, story: storyId, attempt: verified.attempt, finalFiles, hashes: changed,
    retestNeeded, retestRuns: [], criteria: null,
  })
  return { ok: true, finalFiles, retestNeeded, problems: [] }
}

// stdin의 JSON 배열을 읽어 각 항목을 itemOk로 확인한다. 형식이 틀리면 CheckError
function readStdinArray(readStdin, itemOk, shape) {
  let value
  try {
    value = JSON.parse(readStdin())
  } catch (err) {
    throw new CheckError(`stdin is not JSON: ${err.message}`)
  }
  if (!Array.isArray(value) || !value.every(itemOk)) throw new CheckError(`stdin must be a JSON array of ${shape}`)
  return value
}

const isRun = t => isPlainObject(t) && typeof t.command === 'string' && Number.isInteger(t.exitCode)
  && typeof t.summary === 'string'
const isCriterion = c => isPlainObject(c) && typeof c.text === 'string' && typeof c.pass === 'boolean'
  && typeof c.evidence === 'string'

// 재시험 결과를 retestRuns에 쓰고, 실패 명령과 재시험이 남긴 작업 트리 변화를 문제로 낸다
function recordRetest({ root, args, readStdin }) {
  const { storyId, topicDir } = storyArgs(args)
  const runs = readStdinArray(readStdin, isRun, '{command, exitCode, summary}')
  const { baseline, exclude } = loadScope(root, args, topicDir, storyId)
  const final = loadFinal(root, topicDir, storyId, baseline)
  writeRecord(root, topicDir, storyId, 'final', { ...final, retestRuns: runs })
  const changed = currentChanges(root, baseline.files, exclude)
  const problems = [
    ...runs.filter(r => r.exitCode !== 0).map(r => ({ code: 'retest-failed', detail: r.command })),
    ...differingPaths(final.hashes, changed).map(p => ({ code: 'retest-side-effect', detail: p })),
  ]
  return { ok: problems.length === 0, problems }
}

// Completion Criteria 기준별 판정을 criteria에 덮어쓴다(계획 문서의 최상위 기준 줄 수와 같을 때만)
function recordCriteria({ root, args, readStdin }) {
  const { storyId, topicDir } = storyArgs(args)
  const plan = loadPlanStory(root, validateRelPath(requireString(args, 'plan'), 'plan'), storyId)
  const items = readStdinArray(readStdin, isCriterion, '{text, pass, evidence}')
  const final = loadFinal(root, topicDir, storyId, loadScope(root, args, topicDir, storyId).baseline)
  if (items.length !== plan.criteria.length) {
    return { ok: false, problems: [{ code: 'criteria-count', detail: `${items.length} != ${plan.criteria.length}` }] }
  }
  writeRecord(root, topicDir, storyId, 'final', { ...final, criteria: items })
  return { ok: true, problems: [] }
}

// ---------- precommit · postcommit ----------

const LITERAL = '--literal-pathspecs'

// precommit의 기본 스테이징 단계: 경로마다 별도 인자로 리터럴 스테이징한다(테스트는 주입으로 바꾼다)
export function defaultStage(root, paths) {
  runGit(root, [LITERAL, 'add', '-A', '--', ...paths])
}

// `ls-files -s -z`·`ls-tree -r -z` 레코드(`<meta>\t<path>`) → path → blob 해시. pick(meta 필드)이 해시를 고른다
function blobMap(output, pick) {
  return new Map(splitZ(output).map(rec => {
    const tab = rec.indexOf('\t')
    return [rec.slice(tab + 1), pick(rec.slice(0, tab).split(' '))]
  }))
}

// 인덱스의 경로별 blob(충돌 단계 항목은 stage<N>로 표기해 어떤 해시와도 다르게 한다)
const indexBlobs = (root, paths) => blobMap(
  runGit(root, [LITERAL, 'ls-files', '-s', '-z', '--', ...paths]),
  ([, sha, stage]) => (stage === '0' ? sha : `stage${stage}`),
)

// ① 네 기록(baseline·보고서·verified·final)의 attempt가 모두 있고 같은가
function attemptProblems(root, topicDir, storyId) {
  const sources = ['baseline', undefined, 'verified', 'final']
  const values = sources.map(kind => {
    const r = readJsonFile(join(root, recordPath(topicDir, storyId, kind)))
    return r.status === 'ok' ? own(r.value, 'attempt') : undefined
  })
  const same = values.every(v => typeof v === 'string' && v === values[0])
  if (same) return []
  const detail = sources.map((kind, i) => `${kind ?? 'report'}=${values[i] ?? 'missing'}`).join(', ')
  return [{ code: 'attempt-mismatch', detail }]
}

// 기록(final·precommit)의 finalFiles가 비지 않은 문자열 집합(중복 없음)이고 hashes 키와 같은지 확인한다(손으로
// 고친 기록 대비). 빈 finalFiles로 경로 없는 커밋을 하면 인덱스 전체가 커밋되고, 경로 없는 ls-tree는 트리 전체를
// 읽으므로 여기서 막는다
function assertFinalShape(record, topicDir, storyId, kind = 'final') {
  const files = record.finalFiles
  const keys = isPlainObject(record.hashes) ? Object.keys(record.hashes) : []
  const valid = Array.isArray(files) && files.length > 0 && files.every(p => typeof p === 'string' && p !== '')
    && new Set(files).size === files.length && keys.length === files.length && files.every(p => keys.includes(p))
    && files.every(p => typeof record.hashes[p] === 'string')
  if (!valid) throw new CheckError(`${recordPath(topicDir, storyId, kind)} has empty or inconsistent finalFiles`)
}

// final.json에 재시험·기준 기록이 끝났는가(앞 단계의 실패를 놓치고 커밋으로 넘어오는 것을 막는 방어선).
// 재시험이 필요했으면 retestRuns가 보고서 testRuns와 같은 명령을 같은 순서로 모두 성공했어야 하고,
// criteria는 record-criteria가 배열로 기록했어야 한다(finalize는 null로 둔다)
function recordProblems(root, topicDir, storyId, final) {
  const problems = []
  if (final.retestNeeded === true) {
    const report = readJsonFile(join(root, recordPath(topicDir, storyId)))
    const expected = report.status === 'ok' && Array.isArray(own(report.value, 'testRuns'))
      ? report.value.testRuns.map(t => own(t, 'command')) : null
    const runs = Array.isArray(final.retestRuns) ? final.retestRuns : null
    const same = expected !== null && runs !== null && runs.length === expected.length
      && runs.every((r, i) => isPlainObject(r) && typeof expected[i] === 'string' && r.command === expected[i]
        && r.exitCode === 0)
    if (!same) problems.push({ code: 'retest-incomplete', detail: 'retestRuns do not show every report test command passing' })
  }
  if (!Array.isArray(final.criteria)) problems.push({ code: 'criteria-missing', detail: 'criteria not recorded' })
  return problems
}

// ③ 스테이징 대상: 이미 인덱스에 반영된 삭제(해시 deleted이고 인덱스에 없음)는 git add에 넘기지 않는다
const stageTargets = (finalFiles, hashes, index) =>
  finalFiles.filter(p => !(hashes[p] === DELETED && !index.has(p)))

// 스테이징 후 인덱스 blob이 final.json과 다른 경로(인덱스 부재는 deleted)
function indexMismatches(root, finalFiles, hashes) {
  const index = indexBlobs(root, finalFiles)
  return finalFiles.filter(p => (index.get(p) ?? DELETED) !== hashes[p])
}

// spec 3.3 경로 한정 롤백: finalFiles의 인덱스 항목만 HEAD 기준으로 되돌린다(작업 트리 무변경).
// 경로 없는 reset은 인덱스 전체를 되돌리므로 빈 목록이면 아무것도 하지 않는다
function rollback(root, finalFiles) {
  if (finalFiles.length === 0) return
  runGit(root, [LITERAL, 'reset', '-q', '--', ...finalFiles])
}

function stageAndCheck(root, final, stage) {
  const { finalFiles, hashes } = final
  const targets = stageTargets(finalFiles, hashes, indexBlobs(root, finalFiles))
  try {
    if (targets.length > 0) stage(root, targets)
  } catch (err) {
    try {
      rollback(root, finalFiles)
    } catch (rollbackErr) {
      throw new CheckError(`staging failed (${err.message}) and rollback failed (${rollbackErr.message})`)
    }
    throw new CheckError(`staging failed: ${err.message}`)
  }
  const bad = indexMismatches(root, finalFiles, hashes)
  if (bad.length > 0) rollback(root, finalFiles)
  return bad
}

function precommit({ root, args, stage = defaultStage }) {
  const { storyId, topicDir } = storyArgs(args)
  const mismatch = attemptProblems(root, topicDir, storyId)
  if (mismatch.length > 0) return { ok: false, finalFiles: [], problems: mismatch }
  const { baseline, exclude } = loadScope(root, args, topicDir, storyId)
  const final = loadFinal(root, topicDir, storyId, baseline)
  assertFinalShape(final, topicDir, storyId)
  const { finalFiles, hashes } = final
  const unrecorded = recordProblems(root, topicDir, storyId, final)
  if (unrecorded.length > 0) return { ok: false, finalFiles, problems: unrecorded }
  // ② 스테이징 전: 작업 트리 순변경이 final.json과 같은가
  const drift = differingPaths(hashes, currentChanges(root, baseline.files, exclude))
  if (drift.length > 0) {
    return { ok: false, finalFiles, problems: drift.map(p => ({ code: 'changed-after-check', detail: p })) }
  }
  // ③ 스테이징 후: 인덱스 blob이 final.json과 같은가
  const bad = stageAndCheck(root, final, stage)
  if (bad.length > 0) {
    return { ok: false, finalFiles, problems: bad.map(p => ({ code: 'changed-after-check', detail: p })) }
  }
  const headBefore = runGit(root, ['rev-parse', 'HEAD']).trim()
  writeRecord(root, topicDir, storyId, 'precommit', {
    schema: 1, story: storyId, attempt: final.attempt, headBefore, trackedDir: baseline.trackedDir, finalFiles, hashes,
  })
  return { ok: true, finalFiles, problems: [] }
}

// precommit.json을 읽는다. headBefore는 전체 SHA(SHA-1 40자 또는 SHA-256 64자)여야 git 인자에 옵션으로 읽히지
// 않고, finalFiles·hashes는 precommit이 쓴 형태여야 한다. 반환 값의 trackedDir은 문자열 또는 null이다
function loadPrecommit(root, topicDir, storyId) {
  const pre = readRecord(root, topicDir, storyId, 'precommit')
  const rel = recordPath(topicDir, storyId, 'precommit')
  if (typeof pre.headBefore !== 'string' || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(pre.headBefore)) {
    throw new CheckError(`${rel} is malformed: headBefore is not a full SHA`)
  }
  assertFinalShape(pre, topicDir, storyId, 'precommit')
  const trackedDir = recordedTrackedDir(pre)
  if (trackedDir === undefined) throw new CheckError(`${rel} is malformed: trackedDir is not a repository path`)
  return { ...pre, trackedDir }
}

// HEAD의 부모 SHA 목록(루트 커밋이면 빈 배열)
function headParents(root) {
  return runGit(root, ['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ').slice(1)
}

// HEAD 커밋이 precommit.json과 맞는지 읽기만 하며 확인한다(단일 부모·경로 집합·트리 blob). attempt는 보지 않는다.
// 추적 토픽 폴더 아래 경로(함께 실은 진행 표시)는 "커밋에 추가된 경로" 검사에서 뺀다
function postcommit({ root, args }) {
  const { storyId, topicDir } = storyArgs(args)
  const pre = loadPrecommit(root, topicDir, storyId)
  const trackedDir = matchTrackedDir(args, pre.trackedDir, recordPath(topicDir, storyId, 'precommit'))
  const extraAllowed = trackedDir === null ? [] : [trackedDir]
  const sha = runGit(root, ['rev-parse', 'HEAD']).trim()
  const parents = headParents(root)
  const parent = parents[0] ?? null
  const committed = splitZ(runGit(root, [
    'diff-tree', '-r', '--no-commit-id', '--no-renames', '--name-only', '-z', pre.headBefore, 'HEAD',
  ]))
  const tree = blobMap(runGit(root, [LITERAL, 'ls-tree', '-r', '-z', 'HEAD', '--', ...pre.finalFiles]), ([, , blob]) => blob)
  const mismatch = detail => ({ code: 'commit-mismatch', detail })
  const problems = [
    ...(parent === pre.headBefore ? [] : [mismatch(`parent: ${parent} != ${pre.headBefore}`)]),
    ...(parents.length > 1 ? [mismatch(`parents: HEAD is a merge commit with ${parents.length} parents`)] : []),
    ...committed.filter(p => !pre.finalFiles.includes(p) && !isUnderAny(p, extraAllowed)).map(p => mismatch(`path: ${p}`)),
    ...pre.finalFiles.filter(p => !committed.includes(p)).map(p => mismatch(`path: ${p}`)),
    ...pre.finalFiles.filter(p => (tree.get(p) ?? DELETED) !== own(pre.hashes, p)).map(p => mismatch(`hash: ${p}`)),
  ]
  return { ok: problems.length === 0, sha, problems }
}

// ---------- 진입점 ----------

const SUBCOMMANDS = Object.freeze({
  snapshot, verify, finalize, 'record-retest': recordRetest, 'record-criteria': recordCriteria, precommit, postcommit,
})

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
