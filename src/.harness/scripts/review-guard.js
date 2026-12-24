#!/usr/bin/env node
// review-guard.js — 리뷰 회차 선택·실행 전 기록·실행 후 검증·실패 무효화·상태 복구·발행 CLI (공용 도우미는 review-guard-lib.js)
// 사용법: node .harness/scripts/review-guard.js <subcommand> [--key=value ...]
// 저장소 루트 = 실행 cwd. 모든 출력은 stdout 한 줄 JSON({"ok":true,...} 또는 {"ok":false,"error":...})이고
// 실패 시 종료 코드 1이다. 예외: publish의 발행 4 실패(보고서는 발행됨, published:true)는 종료 코드 2다.

import { readFileSync, realpathSync, mkdirSync, mkdtempSync, writeFileSync, existsSync, lstatSync } from 'node:fs'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GuardError, POINTER_FIELDS, ownString, tryOr, assertKind, isSafeRelPath, isFile, parsePublishedName,
  baselineTimestamp, latestReportName, latestBaselineName, reviewDirFor, listReviewDir, nextReportName,
  acceptReport, readDecision, validateTopicName, devContextPath, getTopic, loadTopic, parseArgs,
  hashOrNull, rejectFile, runDevContext, staleReviewFiles, inputHashes, reviewDirEntries,
  excludedPaths, recordHash, readVerifiedRecord, jsonDiff, isPlainObject, parseReviewPairs, recordParent,
  assertRecordPath, restoreAndCleanup, removeRecord, stampEngine, moveNoClobber, decisionOf, pathExists,
} from './review-guard-lib.js'
import {
  runGit, worktreeFingerprint, changedFiles, headCommit, committedChanges, gitMetaSnapshot, gitMetaCheck, NESTED_REPO,
  ROOT_INSTRUCTION_FILES,
} from './review-guard-git.js'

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
  const gitMeta = gitMetaSnapshot(repoRoot)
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
  // HEAD를 지문보다 먼저 읽는다: 지문을 만드는 동안 생긴 커밋은 verify의 HEAD 비교에 남는다
  const head = headCommit(repoRoot, gitMeta)
  const worktree = worktreeFingerprint(repoRoot, excluded, gitMeta)
  const record = writeRecord(recordParent(env), {
    'meta.json': { topic, kind, reviewDir, finalPath, pendingPath, contextPath, excluded, pre, gitMeta, head },
    'inputs.json': inputs,
    'review-dir.json': reviewEntries,
    'worktree.json': worktree,
  }, readFileSync(contextPath))
  return {
    topic, kind, record, recordHash: recordHash(record), reviewDir, finalPath, pendingPath,
    beforeList: reviewEntries.map(entry => entry.name),
    workContextPath: join(record, 'work/dev-context.json'), pre, renamed,
  }
}

// ---------- verify (§3.3 4–5번) ----------

function parseVerifyArgs(args, env) {
  const { topic, kind } = topicKindArgs(args)
  const record = assertRecordPath(env, ownString(args, 'record'))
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

// 바뀐 gitlink(submodule) 항목의 경로. 반환: 경로[] (sha만 바뀐 항목은 두 번)
function changedGitlinks(recorded, current) {
  const pathOf = entry => entry.slice(entry.indexOf(' ') + 1)
  return [...recorded.filter(e => !current.includes(e)), ...current.filter(e => !recorded.includes(e))].map(pathOf)
}

// 바뀌면 변조인 경로: 저장소 루트의 하네스·에이전트 설정, 대상 토픽 폴더, 모든 깊이의 git 속성·무시·submodule 파일
const PROTECTED_ROOT_DIRS = ['.claude', '.agents', '.harness', '.codex', '.gemini', '.agent', '_agents', '_agent']
const PROTECTED_ROOT_PATHS = [...PROTECTED_ROOT_DIRS, ...ROOT_INSTRUCTION_FILES]

// 대소문자 접기. APFS는 `ſ`(U+017F)를 `s`와, `ẞ`(U+1E9E)를 `ss`와 같은 이름으로 보므로 소문자를 거쳐 대문자로 접는다
const foldCase = text => text.toLowerCase().toUpperCase()
const PROTECTED_NAMES = new Set(['.gitattributes', '.gitignore', '.gitmodules'].map(foldCase))

// 비교용 경로: 끝의 `/`(중첩 저장소)를 떼고 대소문자를 접는다
const foldPath = path => foldCase(path.replace(/\/$/, ''))

// paths에서 known에 이미 있는 경로를 뺀다
function withoutKnown(paths, known) {
  const seen = new Set([...known].map(foldPath))
  return paths.filter(path => !seen.has(foldPath(path)))
}

// 보호 경로와 같거나 그 아래이거나 그 상위 경로 자체인가
function touchesProtected(path, topic) {
  const target = foldPath(path)
  return [...PROTECTED_ROOT_PATHS, `docs/topics/${topic}`].map(foldCase)
    .some(root => target === root || target.startsWith(`${root}/`) || root.startsWith(`${target}/`))
}

// git status나 커밋에 나온 경로: 위의 관계이거나 이름이 보호 대상인가
const isProtectedPath = (path, topic) =>
  foldPath(path).split('/').some(name => PROTECTED_NAMES.has(name)) || touchesProtected(path, topic)

// 숨은 .gitignore가 보호 경로의 파일을 숨길 수 있는 폴더에 있는가. 저장소 루트는 모든 경로의 상위다.
// 다른 도구의 캐시 폴더도 자기를 숨기는 .gitignore를 만들므로 이름만으로 변조로 보지 않는다
function hidesProtected(path, topic) {
  const folder = posix.dirname(path)
  return folder === '.' || touchesProtected(folder, topic)
}

const sortedUnion = (...lists) => [...new Set(lists.flat())].sort()

// 기록한 HEAD와 지금 HEAD 비교(스펙 3.4). 반환: { reasons, range(커밋 범위 알림), files, gitlinks(두 커밋 사이의 경로) }
function headCheck(repoRoot, { head: recorded, excluded, gitMeta }, current) {
  const none = { reasons: [], range: [], files: [], gitlinks: [] }
  if (recorded === current) return none
  const changes = committedChanges(repoRoot, recorded, current, gitMeta)
  if (changes === null) return { ...none, reasons: ['HEAD commit changed'] }
  const paths = isGitlink => changes.filter(c => c.gitlink === isGitlink).map(c => c.path)
  return {
    ...none,
    range: [`HEAD: ${recorded.slice(0, 7)}..${current.slice(0, 7)}`],
    files: paths(false).filter(path => !excluded.includes(path)),
    gitlinks: paths(true),
  }
}

// 작업 트리와 HEAD 비교. 바뀐 경로는 지문이 다른 경로와 두 커밋 사이에 바뀐 경로의 합이다.
// 루트 지침 파일과 숨은 .gitignore는 git status에 나오지 않는 변경도 잡으려고 따로 비교하고, 이미 변조 사유로 나온 경로는 뺀다.
// 반환: { reasons(변조 사유), range(커밋 범위 알림), files(보호 대상 밖에서 바뀐 경로) }
function worktreeCheck(repoRoot, rec) {
  const { topic, excluded, gitMeta } = rec.meta
  // HEAD를 지문보다 나중에 읽는다: 지문을 만드는 동안 생긴 커밋이 HEAD 비교에 남는다
  const current = worktreeFingerprint(repoRoot, excluded, gitMeta)
  const head = headCheck(repoRoot, rec.meta, headCommit(repoRoot, gitMeta))
  const gitlinks = sortedUnion(changedGitlinks(rec.worktree.gitlinks, current.gitlinks), head.gitlinks)
  const nestedRepos = files => files.filter(f => f.state === NESTED_REPO).map(f => f.path)
  const oldRepos = new Set(nestedRepos(rec.worktree.files))
  const newRepos = new Set(nestedRepos(current.files).filter(path => !oldRepos.has(path)))
  const changed = sortedUnion(changedFiles(rec.worktree.files, current.files), head.files)
  const tampered = new Set(changed.filter(path => isProtectedPath(path, topic) || newRepos.has(path)))
  const reported = new Set([...tampered, ...gitlinks])
  const ignores = withoutKnown(changedFiles(rec.worktree.hiddenIgnores, current.hiddenIgnores), reported)
  const hidden = [
    ...withoutKnown(changedFiles(rec.worktree.rootFiles, current.rootFiles), reported),
    ...ignores.filter(path => hidesProtected(path, topic)),
  ]
  return {
    reasons: [
      ...head.reasons,
      ...(gitlinks.length === 0 ? [] : [`gitlink entries changed: ${gitlinks.join(', ')}`]),
      ...[...tampered, ...hidden].map(path => `protected path changed: ${path}`),
    ],
    range: head.range,
    files: sortedUnion(changed.filter(path => !reported.has(path)), ignores.filter(path => !hidesProtected(path, topic))),
  }
}

const MAX_NOTICES = 20

// 저장소 변경 알림을 MAX_NOTICES개까지 두고, 넘으면 남은 개수 한 항목을 붙인다
function capNotices(notices) {
  const rest = notices.length - MAX_NOTICES
  return rest > 0 ? [...notices.slice(0, MAX_NOTICES), `(+${rest} more)`] : notices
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

// git 메타데이터 검사는 어떤 git 명령보다 먼저 한다. 바뀌었으면 이미 tamper이므로 작업 트리 지문(git 실행)을 건너뛴다.
// 같으면 기록한 git 위치로 고정해 지문을 비교하고, git 실행 중 바뀐 메타데이터(TOCTOU)를 잡으려고 한 번 더 검사한다.
// 반환: { reasons(변조 사유), notices(알림) }. 알림은 커밋 범위, 설정 키, 파일 순이다: 파일이 많아도 앞의 둘이 개수 제한에 덜 잘린다
function gitCheck(repoRoot, rec) {
  const configNotices = (...checks) => sortedUnion(...checks.map(c => c.configKeys)).map(key => `.git/config: ${key}`)
  const before = gitMetaCheck(repoRoot, rec.meta.gitMeta)
  if (before.reasons.length > 0) return { reasons: before.reasons, notices: configNotices(before) }
  const worktree = worktreeCheck(repoRoot, rec)
  const after = gitMetaCheck(repoRoot, rec.meta.gitMeta)
  return {
    reasons: [...after.reasons, ...worktree.reasons],
    notices: [...worktree.range, ...configNotices(before, after), ...worktree.files],
  }
}

// 분류: tamper > switchable > other. 반환: { ok, class, reasons, changedOutsideTopic }
// changedOutsideTopic: dev-context.json의 대상 토픽 밖 값(제한 없음) 뒤에 저장소 변경 알림(capNotices)을 붙인다
export function verify({ repoRoot, env, args }) {
  const a = parseVerifyArgs(args, env)
  const rec = readVerifiedRecord(a.record, a.expect)
  if (rec === null) return result('tamper', ['record hash mismatch: record changed after snapshot'], [])
  assertRecordMatches(rec.meta, a)
  const git = gitCheck(repoRoot, rec)
  const context = contextCheck(rec.context, rec.meta.contextPath, a.topic)
  const outside = [...context.outside, ...capNotices(git.notices)]
  const tamper = [
    ...git.reasons,
    ...inputReasons(repoRoot, rec.inputs),
    ...reviewDirReasons(repoRoot, rec.meta, rec.reviewDir),
    ...context.reasons,
    // agy가 자동 거부할 때 내는 문구다. codex의 표준 오류에는 읽은 파일의 내용이 섞이므로 검사하지 않는다
    ...(a.engine === 'antigravity' && /auto-denied/.test(a.stderr) ? ['permission auto-denied (stderr auto-denied)'] : []),
  ]
  const stages = [['tamper', () => tamper], ['switchable', () => switchableReasons(a)],
    ['other', () => otherReasons(repoRoot, a, getTopic(rec.context, a.topic))]]
  for (const [cls, reasonsOf] of stages) {
    const reasons = reasonsOf()
    if (reasons.length > 0) return result(cls, reasons, outside)
  }
  return result(null, [], outside)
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
    finalPath: pick('finalPath'), beforeList, pre: Object.fromEntries(PRE_FIELDS.map(field => [field, pre[field]])),
  }
}

// --before-json(값 또는 '-'이면 stdin)을 읽고, --topic과 같은지, 기록된 값이 있는 항목은 인자와 같은지 확인한다.
// pairs: [[인자 이름, before-json의 기록값, 인자 값]]
function readBeforeJson(args, readStdin, topic, pairsOf) {
  const raw = ownString(args, 'before-json')
  if (raw === undefined) throw new GuardError('--before-json is required (use - to read stdin)')
  const before = parseBeforeJson(raw === '-' ? readStdin() : raw)
  if (before.topic !== topic) throw new GuardError('--topic does not match --before-json.topic')
  const mismatch = pairsOf(before).find(([, recorded, given]) => recorded !== undefined && recorded !== given)
  if (mismatch) throw new GuardError(`--${mismatch[0]} does not match --before-json`)
  return before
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
  const before = readBeforeJson(args, readStdin, topic, b => [
    ['kind', b.kind, kind], ['review-dir', b.reviewDir, reviewDir], ['pending', b.pendingPath, pending],
  ])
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

// ---------- publish (§3.4) ----------

const PUBLISH_ENGINES = new Set(['codex', 'antigravity', 'claude'])
// 발행 4 실패: 보고서는 최종 이름으로 발행됐고 상태 전이만 남았다(재진입 flow-plan이 마무리)
const EXIT_PUBLISHED_STAGE4_FAILED = 2

// 인자 검증은 모든 부작용 전에 끝낸다(불일치면 파일·상태를 바꾸지 않고 비-0)
function parsePublishArgs(args, env, readStdin) {
  const { topic, kind } = topicKindArgs(args)
  const final = ownString(args, 'final')
  const finalOk = isSafeRelPath(final) && posix.normalize(final) === final && parsePublishedName(final)?.kind === kind
  if (!finalOk) throw new GuardError(`--final must be a normalized repository-relative ${kind}-review-<yymmddhhmmss>.md path`)
  const pending = ownString(args, 'pending')
  if (pending !== `${final}.pending`) throw new GuardError('--pending must be --final followed by .pending')
  const engine = ownString(args, 'engine')
  if (!PUBLISH_ENGINES.has(engine)) throw new GuardError('--engine must be codex, antigravity, or claude')
  const record = assertRecordPath(env, ownString(args, 'record'))
  const before = readBeforeJson(args, readStdin, topic, b => [
    ['kind', b.kind, kind], ['pending', b.pendingPath, pending], ['final', b.finalPath, final],
  ])
  return { topic, kind, final, pending, engine, record, pre: before.pre }
}

// 0 공통 수락 검사. pending은 심볼릭 링크가 아니고 다른 하드 링크가 없는 일반 파일이어야 한다.
// 본문은 한 번만 읽고 판정과 1단계 Engine 줄 삽입에 같은 내용을 쓴다. 반환: { reasons, decision, content }
function acceptPending(repoRoot, a, topicData) {
  const abs = join(repoRoot, a.pending)
  const stat = tryOr(() => lstatSync(abs), null)
  const rejectedBy = reason => ({ reasons: [reason], decision: null, content: null })
  if (stat === null) return rejectedBy('pending report was not written')
  if (!stat.isFile()) return rejectedBy('pending report is not a regular file')
  if (stat.nlink !== 1) return rejectedBy('pending report has multiple hard links')
  const content = readFileSync(abs, 'utf8')
  const { reasons } = acceptReport({ kind: a.kind, content, topicData })
  return { reasons, decision: reasons.length === 0 ? decisionOf(content) : null, content }
}

// pending(있으면)을 .rejected로. 반환: { renamed, renameError? }
function rejectPending(repoRoot, pending) {
  if (!existsSync(join(repoRoot, pending))) return { renamed: [] }
  try {
    return { renamed: rejectNames(repoRoot, posix.dirname(pending), [posix.basename(pending)]) }
  } catch (err) {
    return { renamed: [], renameError: `failed to rename ${pending}: ${err.message}` }
  }
}

// 0–3 실패 공통: pending을 .rejected로 바꾸고 상태·두 리뷰 필드를 실행 전 값(before-json.pre)으로 되돌린다.
// 복구하면 기록을 지우고, 복구 불가(또는 이름 변경 실패)면 기록을 남기고 recover 안내를 낸다
function failUnpublished({ repoRoot, contextPath, a }, fields) {
  const rejected = rejectPending(repoRoot, a.pending)
  const outcome = restoreAndCleanup({
    repoRoot, contextPath, topic: a.topic, pre: a.pre, record: a.record, blockingError: rejected.renameError,
  })
  return { ...outcome, ...fields, ok: false, topic: a.topic, ...rejected }
}

// 3 충돌(사전 검사 또는 rename 직전): 리뷰어가 최종 이름을 직접 썼다. 포인터를 복원하면 충돌 파일은 그대로 둔다.
// 복원하지 못하면 포인터가 충돌 파일을 가리킨 채 남으므로, select가 고르지 못하게 충돌 파일을 .rejected로 바꾼다
function failCollision(ctx) {
  const { repoRoot, a } = ctx
  const result = failUnpublished(ctx, {
    stage: 3, class: 'tamper', collision: a.final, reasons: [`final report name already exists: ${a.final}`],
  })
  if (result.stateRestored) return { ...result, pointerRestored: true, collisionRenamed: null }
  try {
    const to = rejectFile(join(repoRoot, a.final))
    return { ...result, pointerRestored: false, collisionRenamed: posix.join(posix.dirname(a.final), posix.basename(to)) }
  } catch (err) {
    return { ...result, pointerRestored: false, collisionRenamed: null, collisionRenameError: `failed to rename ${a.final}: ${err.message}` }
  }
}

// 4 plan만 판정대로 전이. 발행은 끝났으므로 전이 실패에도 보고서·포인터를 두고 기록을 지운다
function finishPublish({ repoRoot, contextPath, a }, { decision, pendingRemoved }) {
  const published = { report: a.final, decision, engine: a.engine, pendingRemoved }
  if (a.kind === 'spec') {
    removeRecord(a.record)
    return { stage: 3, ...published, recordRemoved: true }
  }
  const status = decision === 'NOT READY' ? 'ready' : 'confirmed'
  const r = runDevContext(repoRoot, contextPath, ['update-state', `--topic=${a.topic}`, '--phase=plan', `--status=${status}`])
  removeRecord(a.record)
  if (!r.ok) {
    return { ok: false, stage: 4, published: true, ...published, error: `dev-context.js update-state failed: ${r.stderr}`, recordRemoved: true }
  }
  return { stage: 4, ...published, state: `plan:${status}`, recordRemoved: true }
}

// 1 Engine 줄을 넣어 pending에 다시 쓴다. 반환: 실패 원인 메시지(stampEngine 판정 오류 또는 I/O 오류) | null
function writeStamped(pendingAbs, content, engine) {
  try {
    writeFileSync(pendingAbs, stampEngine(content, engine))
    return null
  } catch (err) {
    return err.message
  }
}

// 0 수락 → 사전 충돌 검사 → 1 Engine 줄 → 2 포인터 기록 → 3 덮어쓰지 않는 이동 → 4 plan 전이
export function publish({ repoRoot, env, args, readStdin }) {
  const a = parsePublishArgs(args, env, readStdin)
  const contextPath = devContextPath(repoRoot, env)
  const topicData = loadTopic(repoRoot, env, a.topic)
  if (posix.dirname(a.final) !== reviewDirFor(topicData, a.kind)) throw new GuardError('--final is not in the topic review directory')
  const ctx = { repoRoot, contextPath, a }
  const accepted = acceptPending(repoRoot, a, topicData)
  if (accepted.reasons.length > 0) return failUnpublished(ctx, { stage: 0, class: 'other', reasons: accepted.reasons })
  if (pathExists(join(repoRoot, a.final))) return failCollision(ctx)
  const pendingAbs = join(repoRoot, a.pending)
  const stampError = writeStamped(pendingAbs, accepted.content, a.engine)
  if (stampError) return failUnpublished(ctx, { stage: 1, class: 'other', reasons: [`failed to write the Engine line: ${stampError}`] })
  const field = POINTER_FIELDS[a.kind]
  const r = runDevContext(repoRoot, contextPath, ['set-field', `--topic=${a.topic}`, `--field=${field}`, `--value=${a.final}`])
  if (!r.ok) return failUnpublished(ctx, { stage: 2, class: 'other', reasons: [`dev-context.js set-field ${field} failed: ${r.stderr}`] })
  const moved = moveNoClobber(pendingAbs, join(repoRoot, a.final))
  if (moved.status === 'collision') return failCollision(ctx)
  if (moved.status !== 'ok') return failUnpublished(ctx, { stage: 3, class: 'other', reasons: [moved.error] })
  return finishPublish(ctx, { decision: accepted.decision, pendingRemoved: moved.pendingRemoved })
}

// ---------- CLI ----------

// 하위 명령 표
const SUBCOMMANDS = Object.freeze({
  select: (args, { cwd, env }) => {
    const { topic, kind } = topicKindArgs(args)
    return selectReport({ repoRoot: cwd, topicData: loadTopic(cwd, env, topic), kind })
  },
  snapshot: (args, { cwd, env, now }) => snapshot({ repoRoot: cwd, env, ...topicKindArgs(args), now: now() }),
  // verify는 검사를 마치면 종료 코드 0이고 결과(ok·class)는 JSON으로 낸다. 인자·입력 오류만 비-0
  verify: (args, { cwd, env }) => verify({ repoRoot: cwd, env, args }),
  reject: (args, { cwd, env, readStdin }) => reject({ repoRoot: cwd, env, args, readStdin }),
  recover: (args, { cwd, env }) => recover({ repoRoot: cwd, env, args }),
  publish: (args, { cwd, env, readStdin }) => publish({ repoRoot: cwd, env, args, readStdin }),
})

// 결과 JSON의 ok:false를 종료 코드 1로 내는 하위 명령(verify는 판정 결과라 0)
const EXIT_ON_NOT_OK = new Set(['reject', 'recover', 'publish'])

// 결과 JSON의 종료 코드. publish의 발행 4 실패만 2로 구분한다
function exitCodeFor(subcommand, output) {
  if (output.ok !== false || !EXIT_ON_NOT_OK.has(subcommand)) return 0
  return subcommand === 'publish' && output.published === true ? EXIT_PUBLISHED_STAGE4_FAILED : 1
}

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
    return exitCodeFor(subcommand, output)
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
