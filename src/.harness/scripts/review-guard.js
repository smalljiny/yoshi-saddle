#!/usr/bin/env node
// review-guard.js — 리뷰 회차 선택·실행 전 기록·실행 후 검증 CLI (공용 도우미는 review-guard-lib.js)
// 사용법: node .harness/scripts/review-guard.js <subcommand> [--key=value ...]
// 저장소 루트 = 실행 cwd. 모든 출력은 stdout 한 줄 JSON({"ok":true,...} 또는 {"ok":false,"error":...})이고
// 실패 시 종료 코드 1이다.

import { readFileSync, realpathSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, isAbsolute, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import {
  GuardError, POINTER_FIELDS, ownString, tryOr, assertKind, isSafeRelPath, isFile, parsePublishedName,
  baselineTimestamp, latestReportName, latestBaselineName, reviewDirFor, listReviewDir, nextReportName,
  acceptReport, readDecision, validateTopicName, devContextPath, getTopic, loadTopic, parseArgs,
  hashOrNull, rejectFile, runDevContext, runGit, staleReviewFiles, inputHashes, reviewDirEntries, worktreeFingerprint,
  excludedPaths, recordHash, readVerifiedRecord, jsonDiff,
} from './review-guard-lib.js'

// 기록 디렉토리의 부모($HOME 기준)
const RECORD_ROOT = '.cache/harness-review-guard'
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
  return staleReviewFiles(listReviewDir(repoRoot, reviewDir), topicData, reviewDir).map(name => {
    const to = rejectFile(join(repoRoot, reviewDir, name))
    return { from: posix.join(reviewDir, name), to: posix.join(reviewDir, posix.basename(to)) }
  })
}

// $HOME/.cache/harness-review-guard/ 아래 새 기록 디렉토리. contextBytes는 비교용·작업용 사본 내용
function writeRecord(home, immutableFiles, contextBytes) {
  const parent = join(home, RECORD_ROOT)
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
  const record = writeRecord(ownString(env, 'HOME') || homedir(), {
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

// ---------- CLI ----------

// 하위 명령 표. 이후 Story가 reject·recover·publish를 여기에 더한다
const SUBCOMMANDS = Object.freeze({
  select: (args, { cwd, env }) => {
    const { topic, kind } = topicKindArgs(args)
    return selectReport({ repoRoot: cwd, topicData: loadTopic(cwd, env, topic), kind })
  },
  snapshot: (args, { cwd, env, now }) => snapshot({ repoRoot: cwd, env, ...topicKindArgs(args), now: now() }),
  // verify는 검사를 마치면 종료 코드 0이고 결과(ok·class)는 JSON으로 낸다. 인자·입력 오류만 비-0
  verify: (args, { cwd }) => verify({ repoRoot: cwd, args }),
})

// 반환: 종료 코드. 출력은 write로 한 줄 JSON
export function main(argv, {
  cwd = process.cwd(), env = process.env, now = () => new Date(), write = s => process.stdout.write(s),
} = {}) {
  const [subcommand, ...rest] = argv
  try {
    if (!Object.hasOwn(SUBCOMMANDS, subcommand)) {
      throw new GuardError(`unknown subcommand: ${subcommand}. Available: ${Object.keys(SUBCOMMANDS).join(', ')}`)
    }
    const output = SUBCOMMANDS[subcommand](parseArgs(rest), { cwd, env, now })
    write(`${JSON.stringify({ ok: true, ...output })}\n`)
    return 0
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
