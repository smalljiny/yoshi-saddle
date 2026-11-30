#!/usr/bin/env node
// review-guard.js — 리뷰 회차 선택·실행 전 기록·실행 후 검증·실패 무효화·상태 복구 CLI (공용 도우미는 review-guard-lib.js)
// 사용법: node .harness/scripts/review-guard.js <subcommand> [--key=value ...]
// 저장소 루트 = 실행 cwd. 모든 출력은 stdout 한 줄 JSON({"ok":true,...} 또는 {"ok":false,"error":...})이고
// 실패 시 종료 코드 1이다.

import { readFileSync, realpathSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, isAbsolute, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GuardError, POINTER_FIELDS, ownString, tryOr, assertKind, isSafeRelPath, isFile, parsePublishedName,
  baselineTimestamp, latestReportName, latestBaselineName, reviewDirFor, listReviewDir, nextReportName,
  acceptReport, readDecision, validateTopicName, devContextPath, getTopic, loadTopic, parseArgs,
  hashOrNull, rejectFile, runDevContext, runGit, staleReviewFiles, inputHashes, reviewDirEntries, worktreeFingerprint,
  excludedPaths, recordHash, readVerifiedRecord, jsonDiff, isPlainObject, parseReviewPairs, recordParent,
  assertRecordPath, restoreAndCleanup,
} from './review-guard-lib.js'

const ENGINES = new Set(['codex', 'antigravity'])

// --topic·--kind 공통 검증. 반환: { topic, kind }
function topicKindArgs(args) {
  const topic = validateTopicName(ownString(args, 'topic'))
  const kind = ownString(args, 'kind')
  assertKind(kind)
  return { topic, kind }
}

// ---------- 회차 선택 (§3.5) ----------

// 포인터가 이 종류의 발행 보고서 이름(<kind>-review-<ts>.md)인 저장소 상대 경로인가
function isPublishedPointer(pointer, kind) {
  return isSafeRelPath(pointer) && parsePublishedName(pointer)?.kind === kind
}

// baseline 규칙: 포인터가 이 토픽 리뷰 디렉토리의 보고서이고, 타임스탬프가 baseline보다 뒤
// (같은 시각 제외)이며, 파일이 존재할 때만. baseline은 종류와 무관하게 타임스탬프로 비교한다.
function pickWithBaseline(repoRoot, topicData, kind) {
  const pointer = ownString(topicData, POINTER_FIELDS[kind])
  if (!isPublishedPointer(pointer, kind)) return null
  if (posix.dirname(posix.normalize(pointer)) !== reviewDirFor(topicData, kind)) return null
  if (parsePublishedName(pointer).ts <= baselineTimestamp(topicData)) return null
  return isFile(join(repoRoot, pointer)) ? pointer : null
}

// 레거시 규칙(reviewBaseline 키 없음): 최신 .md 보고서가 포인터와 같을 때만
function pickLegacy(repoRoot, topicData, kind) {
  const pointer = ownString(topicData, POINTER_FIELDS[kind])
  if (!isPublishedPointer(pointer, kind)) return null
  const reviewDir = reviewDirFor(topicData, kind)
  const latest = latestReportName(listReviewDir(repoRoot, reviewDir, { missingOk: true }), kind)
  if (!latest) return null
  return posix.join(reviewDir, latest) === posix.normalize(pointer) ? pointer : null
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

// ---------- snapshot (§3.3 1–2번) ----------

// reviewBaseline 키가 없으면 그 시점 두 종류 중 최신 보고서 파일명(없으면 '')을 기록한다
function ensureBaseline({ repoRoot, contextPath, topic, topicData, reviewDir }) {
  if (Object.hasOwn(topicData, 'reviewBaseline')) return
  const latest = latestBaselineName(listReviewDir(repoRoot, reviewDir))
  const r = runDevContext(repoRoot, contextPath, ['set-field', `--topic=${topic}`, '--field=reviewBaseline', `--value=${latest}`])
  if (!r.ok) throw new GuardError(`failed to record reviewBaseline: ${r.stderr}`)
}

// 반환: [{ from, to }] (저장소 상대 경로)
function cleanupReviewDir(repoRoot, topicData, reviewDir) {
  return rejectNames(repoRoot, reviewDir, staleReviewFiles(listReviewDir(repoRoot, reviewDir), topicData, reviewDir))
}

// 리뷰 디렉토리의 names를 .rejected로 바꾼다. 반환: [{ from, to }] (저장소 상대 경로)
function rejectNames(repoRoot, reviewDir, names) {
  return names.map(name => {
    const to = rejectFile(join(repoRoot, reviewDir, name))
    return { from: posix.join(reviewDir, name), to: posix.join(reviewDir, posix.basename(to)) }
  })
}

// $HOME/.cache/harness-review-guard/ 아래 새 기록 디렉토리. contextBytes는 비교용·작업용 사본 내용
function writeRecord(parent, immutableFiles, contextBytes) {
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  const record = mkdtempSync(join(parent, 'run-'))
  mkdirSync(join(record, 'immutable'))
  mkdirSync(join(record, 'work'))
  for (const [name, value] of Object.entries(immutableFiles)) {
    writeFileSync(join(record, 'immutable', name), `${JSON.stringify(value, null, 2)}\n`)
  }
  writeFileSync(join(record, 'immutable/dev-context.json'), contextBytes)
  writeFileSync(join(record, 'work/dev-context.json'), contextBytes)
  return record
}

// baseline 기록 → 정리 → 이름 확정. 반환: { topicData, renamed, finalPath }
function prepareRun({ repoRoot, env, contextPath, topic, kind, reviewDir, initial, now }) {
  ensureBaseline({ repoRoot, contextPath, topic, topicData: initial, reviewDir })
  const topicData = loadTopic(repoRoot, env, topic)
  const renamed = cleanupReviewDir(repoRoot, topicData, reviewDir)
  const finalPath = nextReportName({ repoRoot, topicData, kind, now })
  return { topicData, renamed, finalPath }
}

// 부작용(baseline 기록·정리) 전에 git 저장소와 읽기 전용 입력을 확인한다
export function snapshot({ repoRoot, env, topic, kind, now }) {
  assertKind(kind)
  runGit(repoRoot, ['rev-parse', '--verify', 'HEAD'])
  const contextPath = devContextPath(repoRoot, env)
  const initial = loadTopic(repoRoot, env, topic)
  const reviewDir = reviewDirFor(initial, kind)
  const inputs = inputHashes(repoRoot, initial, kind)
  const { topicData, renamed, finalPath } = prepareRun({ repoRoot, env, contextPath, topic, kind, reviewDir, initial, now })
  const pendingPath = `${finalPath}.pending`
  const excluded = excludedPaths(repoRoot, pendingPath, contextPath)
  const pre = Object.fromEntries(['phase', 'status', ...Object.values(POINTER_FIELDS)]
    .map(field => [field, ownString(topicData, field) ?? '']))
  const reviewEntries = reviewDirEntries(repoRoot, reviewDir)
  const record = writeRecord(recordParent(env), {
    'meta.json': { topic, kind, reviewDir, finalPath, pendingPath, contextPath, excluded, pre },
    'inputs.json': inputs,
    'review-dir.json': reviewEntries,
    'worktree.json': worktreeFingerprint(repoRoot, excluded),
  }, readFileSync(contextPath))
  return {
    topic, kind, record, recordHash: recordHash(record), reviewDir, finalPath, pendingPath,
    beforeList: reviewEntries.map(entry => entry.name),
    workContextPath: join(record, 'work/dev-context.json'), pre, renamed,
  }
}

// ---------- verify (§3.3 4–5번) ----------

function parseVerifyArgs(args) {
  const { topic, kind } = topicKindArgs(args)
  const record = ownString(args, 'record')
  if (!record || !isAbsolute(record)) throw new GuardError('--record must be an absolute path')
  const expect = ownString(args, 'expect')
  if (!/^[0-9a-f]{64}$/.test(expect ?? '')) throw new GuardError('--expect must be a sha256 hex hash')
  const pending = ownString(args, 'pending')
  if (!isSafeRelPath(pending)) throw new GuardError('--pending must be a repository-relative path')
  const engine = ownString(args, 'engine')
  if (!ENGINES.has(engine)) throw new GuardError('--engine must be codex or antigravity')
  const exitRaw = ownString(args, 'exit-code')
  if (!/^-?\d+$/.test(exitRaw ?? '')) throw new GuardError('--exit-code must be an integer')
  const timedOut = Object.hasOwn(args, 'timed-out') && [true, 'true'].includes(args['timed-out'])
  return {
    topic, kind, record, expect, pending, engine, exitCode: Number(exitRaw), timedOut,
    stdout: readOptional(ownString(args, 'stdout-file')), stderr: readOptional(ownString(args, 'stderr-file')),
  }
}

// 엔진 출력 파일 내용. 경로가 없거나 읽을 수 없으면 ''
function readOptional(path) {
  return path ? tryOr(() => readFileSync(path, 'utf8'), '') : ''
}

// 기록(해시 검증됨)과 메인 세션 인자가 같은 실행을 가리키는지
function assertRecordMatches(meta, a) {
  const pairs = [['topic', meta.topic, a.topic], ['kind', meta.kind, a.kind], ['pending', meta.pendingPath, a.pending]]
  for (const [name, recorded, given] of pairs) {
    if (recorded !== given) throw new GuardError(`--${name} does not match the record`)
  }
}

function inputReasons(repoRoot, inputs) {
  return inputs
    .filter(({ path, sha256: hash }) => hashOrNull(join(repoRoot, path)) !== hash)
    .map(({ path }) => `read-only input changed: ${path}`)
}

function reviewDirReasons(repoRoot, meta, recorded) {
  const before = new Map(recorded.map(entry => [entry.name, entry.sha256]))
  const after = new Map(reviewDirEntries(repoRoot, meta.reviewDir).map(entry => [entry.name, entry.sha256]))
  const pendingName = posix.basename(meta.pendingPath)
  const at = name => posix.join(meta.reviewDir, name)
  return [
    ...[...before.keys()].filter(name => !after.has(name)).map(name => `existing review-dir file deleted: ${at(name)}`),
    ...[...before.keys()].filter(name => after.has(name) && after.get(name) !== before.get(name))
      .map(name => `existing review-dir file changed: ${at(name)}`),
    ...[...after.keys()].filter(name => !before.has(name) && name !== pendingName)
      .map(name => `unexpected new file in review dir: ${at(name)}`),
  ]
}

function worktreeReasons(repoRoot, recorded, excluded) {
  const current = worktreeFingerprint(repoRoot, excluded)
  const symmetric = (a, b) => [...a.filter(x => !b.includes(x)), ...b.filter(x => !a.includes(x))]
  const untrackedKey = list => list.map(entry => `${entry.path}\0${entry.sha256}`)
  const untrackedPaths = symmetric(untrackedKey(recorded.untracked), untrackedKey(current.untracked))
    .map(key => key.split('\0')[0])
  return [
    ...symmetric(recorded.status, current.status).map(line => `working tree status changed: ${line}`),
    ...(recorded.diffHash === current.diffHash ? [] : ['tracked file contents changed (git diff HEAD)']),
    ...[...new Set(untrackedPaths)].map(p => `untracked file changed: ${p}`),
  ]
}

// 실제 dev-context.json 검사. 반환: { reasons(변조 사유), outside(대상 토픽 밖 바뀐 경로) }
function contextCheck(before, contextPath, topic) {
  const after = tryOr(() => JSON.parse(readFileSync(contextPath, 'utf8')), undefined)
  if (after === undefined) return { reasons: ['dev-context.json is unreadable or not valid JSON'], outside: [] }
  const topicPrefix = `topics.${topic}`
  const changed = jsonDiff(before, after)
  const inTopic = p => p === topicPrefix || p.startsWith(`${topicPrefix}.`)
  const missing = tryOr(() => getTopic(after, topic), null) ? [] : ['target topic is missing from dev-context.json']
  const fields = changed.filter(inTopic).map(p => p.slice(topicPrefix.length + 1) || '(topic)')
  return {
    reasons: [...missing, ...(fields.length > 0 ? [`target topic changed: ${fields.join(', ')}`] : [])],
    outside: changed.filter(p => !inTopic(p)),
  }
}

// agy --output-format json의 status. 전체 또는 마지막 비어 있지 않은 줄을 JSON으로 읽는다
function antigravityStatus(stdout) {
  const lastLine = stdout.trim().split('\n').at(-1) ?? ''
  const statuses = [stdout, lastLine].map(text => tryOr(() => ownString(JSON.parse(text), 'status'), undefined))
  return statuses.find(status => status !== undefined) ?? null
}

function switchableReasons(a) {
  const status = a.engine === 'antigravity' ? antigravityStatus(a.stdout) : 'SUCCESS'
  const quota = a.engine === 'codex' && /usage limit/.test(`${a.stdout}\n${a.stderr}`)
  return [
    ...(a.timedOut ? ['engine timed out'] : []),
    ...(a.exitCode === 0 ? [] : [quota ? 'usage limit reached (quota)' : `engine exited with code ${a.exitCode}`]),
    ...(status === 'SUCCESS' ? [] : [`antigravity status is not SUCCESS: ${status ?? 'unknown'}`]),
  ]
}

function otherReasons(repoRoot, a, topicData) {
  const abs = join(repoRoot, a.pending)
  if (!isFile(abs)) return ['pending report was not written']
  const { reasons } = acceptReport({ kind: a.kind, content: readFileSync(abs, 'utf8'), topicData })
  return reasons.map(reason => `acceptance check failed: ${reason}`)
}

function result(cls, reasons, outside) {
  return { ok: cls === null, class: cls, reasons, changedOutsideTopic: outside }
}

// 분류: tamper > switchable > other. 반환: { ok, class, reasons, changedOutsideTopic }
export function verify({ repoRoot, args }) {
  const a = parseVerifyArgs(args)
  const rec = readVerifiedRecord(a.record, a.expect)
  if (rec === null) return result('tamper', ['record hash mismatch: record changed after snapshot'], [])
  assertRecordMatches(rec.meta, a)
  const context = contextCheck(rec.context, rec.meta.contextPath, a.topic)
  const tamper = [
    ...inputReasons(repoRoot, rec.inputs),
    ...reviewDirReasons(repoRoot, rec.meta, rec.reviewDir),
    ...worktreeReasons(repoRoot, rec.worktree, rec.meta.excluded),
    ...context.reasons,
    ...(/auto-denied/.test(a.stderr) ? ['permission auto-denied (stderr auto-denied)'] : []),
  ]
  const stages = [['tamper', () => tamper], ['switchable', () => switchableReasons(a)],
    ['other', () => otherReasons(repoRoot, a, getTopic(rec.context, a.topic))]]
  for (const [cls, reasonsOf] of stages) {
    const reasons = reasonsOf()
    if (reasons.length > 0) return result(cls, reasons, context.outside)
  }
  return result(null, [], context.outside)
}

// ---------- reject (§3.3 6번) ----------

const PRE_FIELDS = ['phase', 'status', ...Object.values(POINTER_FIELDS)]
// 이미 무효 형태인 이름(.rejected, .rejected.<n>)은 다시 바꾸지 않는다
const REJECTED_SUFFIX_RE = /\.rejected(?:\.\d+)?$/
const REVIEW_PREFIX_RE = /^(?:spec|plan)-review-/
// 토픽 밖 변경 보고에서 뺄 필드: 복구 대상과 dev-context.js가 쓰기마다 갱신하는 시각
const RESTORED_OR_BOOKKEEPING = new Set([...PRE_FIELDS, 'updatedAt'])

// 메인 세션이 보관한 snapshot stdout JSON. 반환: { topic, kind, reviewDir, pendingPath, beforeList, pre }
function parseBeforeJson(raw) {
  const before = tryOr(() => JSON.parse(raw), undefined)
  if (!isPlainObject(before)) throw new GuardError('--before-json must be the snapshot JSON object')
  const pre = Object.hasOwn(before, 'pre') && isPlainObject(before.pre) ? before.pre : {}
  if (!PRE_FIELDS.every(field => ownString(pre, field) !== undefined) || !pre.phase || !pre.status) {
    throw new GuardError('--before-json.pre must have phase, status, specReview, planReview strings')
  }
  const beforeList = Object.hasOwn(before, 'beforeList') ? before.beforeList : undefined
  if (!Array.isArray(beforeList) || !beforeList.every(name => typeof name === 'string')) {
    throw new GuardError('--before-json.beforeList must be an array of file names')
  }
  const pick = key => ownString(before, key)
  return {
    topic: pick('topic'), kind: pick('kind'), reviewDir: pick('reviewDir'), pendingPath: pick('pendingPath'),
    beforeList, pre: Object.fromEntries(PRE_FIELDS.map(field => [field, pre[field]])),
  }
}

// 인자 검증은 모든 부작용 전에 끝낸다(불일치면 파일·상태를 바꾸지 않고 비-0)
function parseRejectArgs(args, env, readStdin) {
  const { topic, kind } = topicKindArgs(args)
  const reviewDir = ownString(args, 'review-dir')
  if (!isSafeRelPath(reviewDir)) throw new GuardError('--review-dir must be a repository-relative path')
  const pending = ownString(args, 'pending')
  const pendingOk = isSafeRelPath(pending) && pending.endsWith('.pending')
    && posix.dirname(posix.normalize(pending)) === posix.normalize(reviewDir)
  if (!pendingOk) throw new GuardError('--pending must be a .pending path inside --review-dir')
  const raw = ownString(args, 'before-json')
  if (raw === undefined) throw new GuardError('--before-json is required (use - to read stdin)')
  const before = parseBeforeJson(raw === '-' ? readStdin() : raw)
  if (before.topic !== topic) throw new GuardError('--topic does not match --before-json.topic')
  const optional = [['kind', before.kind, kind], ['review-dir', before.reviewDir, reviewDir], ['pending', before.pendingPath, pending]]
  const mismatch = optional.find(([, recorded, given]) => recorded !== undefined && recorded !== given)
  if (mismatch) throw new GuardError(`--${mismatch[0]} does not match --before-json`)
  const record = Object.hasOwn(args, 'record') ? assertRecordPath(env, ownString(args, 'record')) : undefined
  const expect = ownString(args, 'expect')
  if (expect !== undefined && !/^[0-9a-f]{64}$/.test(expect)) throw new GuardError('--expect must be a sha256 hex hash')
  if (expect !== undefined && record === undefined) throw new GuardError('--expect requires --record')
  return { topic, reviewDir: posix.normalize(reviewDir), pending: posix.normalize(pending), before, record, expect }
}

// pending과, 실행 전 목록에 없던 두 종류 리뷰 파일(확장자 무관)을 .rejected로.
// 보존 기준은 실행 전 목록뿐이다: 실행 전 포인터가 없는 이름(발행 2 직후 중단)을 가리켜도
// 그 이름으로 새로 생긴 파일은 미검증이므로 무효화한다.
// 반환: { renamed, renameError|undefined } — 중간에 실패하면 그때까지 바꾼 목록과 오류
function rejectNewReports(repoRoot, a) {
  const keep = new Set(a.before.beforeList)
  const pendingName = posix.basename(a.pending)
  const names = listReviewDir(repoRoot, a.reviewDir, { missingOk: true }).filter(name => name === pendingName
    || (REVIEW_PREFIX_RE.test(name) && !keep.has(name) && !REJECTED_SUFFIX_RE.test(name)))
  const renamed = []
  for (const name of names) {
    try {
      renamed.push(...rejectNames(repoRoot, a.reviewDir, [name]))
    } catch (err) {
      return { renamed, renameError: `failed to rename ${posix.join(a.reviewDir, name)}: ${err.message}` }
    }
  }
  return { renamed, renameError: undefined }
}

// 복구할 실행 전 값: 기록 해시가 맞으면 비교용 사본, 아니면 메인 세션의 snapshot pre
function trustedPre(rec, topic, fallback) {
  const recorded = rec !== null && rec.meta.topic === topic ? tryOr(() => getTopic(rec.context, topic), null) : null
  return recorded ? Object.fromEntries(PRE_FIELDS.map(field => [field, ownString(recorded, field) ?? ''])) : fallback
}

// 대상 토픽에서 복구하지 않는 바뀐 필드(보고만). null은 "비교할 수 없음"(검증된 기록이 없거나
// 현재 값을 읽을 수 없음)이고, []는 "비교했고 바뀐 필드 없음"이다
function otherChangedFields(rec, contextPath, topic) {
  if (rec === null) return null
  const before = tryOr(() => getTopic(rec.context, topic), null)
  const after = tryOr(() => getTopic(JSON.parse(readFileSync(contextPath, 'utf8')), topic), null)
  if (before === null || after === null) return null
  const fields = jsonDiff(before, after).map(p => p.split('.')[0]).filter(f => !RESTORED_OR_BOOKKEEPING.has(f))
  return [...new Set(fields)].sort()
}

// 파일 무효화 → 실행 전 값 결정 → 상태·리뷰 필드 복구. 복구 불가면 기록 디렉토리를 남긴다.
// 이름 변경이 실패해도 상태 복구는 하고, 기록을 남긴 복구 불가 형태(renameError 포함)로 끝낸다
export function reject({ repoRoot, env, args, readStdin }) {
  const a = parseRejectArgs(args, env, readStdin)
  const { renamed, renameError } = rejectNewReports(repoRoot, a)
  const rec = a.record && a.expect ? readVerifiedRecord(a.record, a.expect) : null
  const contextPath = devContextPath(repoRoot, env)
  const otherFields = otherChangedFields(rec, contextPath, a.topic)
  const pre = trustedPre(rec, a.topic, a.before.pre)
  const outcome = restoreAndCleanup({ repoRoot, contextPath, topic: a.topic, pre, record: a.record, blockingError: renameError })
  return {
    ...outcome, topic: a.topic, renamed, ...(renameError ? { renameError } : {}),
    otherChangedFields: otherFields, recordVerified: rec !== null,
  }
}

// ---------- recover (§3.3 6번 복구 불가 뒤 재시도) ----------

const STATE_PART_RE = /^[a-z][a-z-]*$/

function parseRecoverArgs(args, env) {
  const topic = validateTopicName(ownString(args, 'topic'))
  const phase = ownString(args, 'phase')
  const status = ownString(args, 'status')
  if (!STATE_PART_RE.test(phase ?? '') || !STATE_PART_RE.test(status ?? '')) {
    throw new GuardError('--phase and --status are required (lowercase state names)')
  }
  const pairs = parseReviewPairs(args)
  const record = Object.hasOwn(args, 'record') ? assertRecordPath(env, ownString(args, 'record')) : undefined
  return { topic, record, pre: { phase, status, ...pairs } }
}

// reject와 같은 복구 루틴. 성공하면 기록 디렉토리를 지운다
export function recover({ repoRoot, env, args }) {
  const a = parseRecoverArgs(args, env)
  const outcome = restoreAndCleanup({ repoRoot, contextPath: devContextPath(repoRoot, env), ...a })
  return { ...outcome, topic: a.topic }
}

// ---------- CLI ----------

// 하위 명령 표. 이후 Story가 publish를 여기에 더한다
const SUBCOMMANDS = Object.freeze({
  select: (args, { cwd, env }) => {
    const { topic, kind } = topicKindArgs(args)
    return selectReport({ repoRoot: cwd, topicData: loadTopic(cwd, env, topic), kind })
  },
  snapshot: (args, { cwd, env, now }) => snapshot({ repoRoot: cwd, env, ...topicKindArgs(args), now: now() }),
  // verify는 검사를 마치면 종료 코드 0이고 결과(ok·class)는 JSON으로 낸다. 인자·입력 오류만 비-0
  verify: (args, { cwd }) => verify({ repoRoot: cwd, args }),
  reject: (args, { cwd, env, readStdin }) => reject({ repoRoot: cwd, env, args, readStdin }),
  recover: (args, { cwd, env }) => recover({ repoRoot: cwd, env, args }),
})

// 결과 JSON의 ok:false를 종료 코드 1로 내는 하위 명령(verify는 판정 결과라 0)
const EXIT_ON_NOT_OK = new Set(['reject', 'recover'])

// 반환: 종료 코드. 출력은 write로 한 줄 JSON
export function main(argv, {
  cwd = process.cwd(), env = process.env, now = () => new Date(), write = s => process.stdout.write(s),
  readStdin = () => readFileSync(0, 'utf8'),
} = {}) {
  const [subcommand, ...rest] = argv
  try {
    if (!Object.hasOwn(SUBCOMMANDS, subcommand)) {
      throw new GuardError(`unknown subcommand: ${subcommand}. Available: ${Object.keys(SUBCOMMANDS).join(', ')}`)
    }
    const output = { ok: true, ...SUBCOMMANDS[subcommand](parseArgs(rest), { cwd, env, now, readStdin }) }
    write(`${JSON.stringify(output)}\n`)
    return output.ok === false && EXIT_ON_NOT_OK.has(subcommand) ? 1 : 0
  } catch (err) {
    const error = err instanceof GuardError ? err.message : `unexpected error: ${err.message}`
    write(`${JSON.stringify({ ok: false, error })}\n`)
    return 1
  }
}

// 직접 실행할 때만 CLI로 동작한다(테스트의 import는 실행하지 않음)
function isEntryPoint() {
  return tryOr(() => realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url)), false)
}

if (isEntryPoint()) process.exitCode = main(process.argv.slice(2))
