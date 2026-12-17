#!/usr/bin/env node
// dev-context.js — dev-context.json 전담 CLI 스크립트
// 사용법: node .harness/scripts/dev-context.js <subcommand> [options]

import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, dirname, resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveSafePath } from './validate-path.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
// 경로 필드 값 검증 기준(spec §3.1): 기본 DEV_CONTEXT_PATH와 같은 두 단계 위
const REPO_ROOT = join(__dirname, '../..')
const DEV_CONTEXT_PATH = process.env.DEV_CONTEXT_PATH
  ?? join(__dirname, '../../docs/_local/dev-context.json')

// 상태 전환 유효성 테이블 (phase:status → 허용 다음 상태 목록)
const VALID_TRANSITIONS = {
  'spec:drafting':    ['spec:reviewing'],
  'spec:reviewing':   ['spec:confirmed', 'spec:drafting'],
  'spec:confirmed':   ['plan:ready'],
  'plan:ready':       ['plan:reviewing'],
  'plan:reviewing':   ['plan:confirmed', 'plan:ready'],
  'plan:confirmed':   ['impl:in-progress'],
  'impl:in-progress': ['review:in-progress'],
  'review:in-progress': ['impl:in-progress', 'docs:generated'],  // 리뷰 실패 → 재구현, 통과 → 문서 생성
  'docs:generated':   ['pr:created', 'review:in-progress'],      // PR 생성 또는 리뷰 재진입
  'pr:created':       ['docs:generated'],                         // PR 수정 시 참조 문서 재작성 후 재push 경로
}

// 쓰기 값 규칙(spec §3.3). 통과하면 null, 위반하면 한 줄 사유를 돌려준다.
function pathRule(value) {
  return pathRuleAt(REPO_ROOT, value)
}

// root 기준 값 규칙. migrate-layout --root는 이전 대상 루트로 검사한다
function pathRuleAt(root, value) {
  const r = resolveSafePath(root, value)
  return r.ok ? null : quoteForMessage(r.reason)
}

// 메시지의 패턴 설명은 정규식 원문(re.source)에서 만든다. prefix는 그 앞에 붙는 허용 값 설명이다.
function patternRule(re, prefix = '') {
  const description = prefix + re.source
  return (value) => (re.test(value) ? null : `'${quoteForMessage(value)}' does not match ${description}`)
}

const currentStoryRule = patternRule(/^[A-Za-z0-9._-]+$/)
// review-guard-lib.js의 PUBLISHED_NAME_RE와 같은 형식이다. 한쪽을 바꾸면 다른 쪽도 맞춘다.
const reviewBaselineNameRule = patternRule(/^(spec|plan)-review-\d{12}\.md$/, "'' or ")
const reviewBaselineRule = (value) => (value === '' ? null : reviewBaselineNameRule(value))
// 리뷰 시작 커밋: 40자리 소문자 hex 전체 SHA.
const reviewStartShaRule = patternRule(/^[0-9a-f]{40}$/)
// 분할 하위 토픽 목록: 하이픈이 하나 이상 든 소문자·숫자 이름을 쉼표로 잇는다(빈 항목 없음).
const splitTopicsPatternRule = patternRule(/^[a-z0-9]+(-[a-z0-9]+)+(,[a-z0-9]+(-[a-z0-9]+)+)*$/)
// 형식 검사 뒤 항목마다 글자 포함(숫자·하이픈만인 이름 거부)·토픽 이름 규칙·중복 없음을 확인한다.
function splitTopicsRule(value) {
  const patternReason = splitTopicsPatternRule(value)
  if (patternReason !== null) return patternReason
  const seen = new Set()
  for (const entry of value.split(',')) {
    if (!/[a-z]/.test(entry)) return `entry '${entry}' has no letter`
    if (!isValidTopicName(entry)) return `entry '${entry}' is not a valid topic name`
    if (seen.has(entry)) return `entry '${entry}' is repeated`
    seen.add(entry)
  }
  return null
}
// 분할 부모 토픽: 토픽 이름 규칙(isValidTopicName)을 그대로 쓴다.
function splitFromRule(value) {
  return isValidTopicName(value) ? null : `'${quoteForMessage(value)}' is not a valid topic name`
}
// 브랜치 이름 규칙(spec §3.2). 토픽 baseBranch·config.git.baseBranch의 set-field와 resolve-base가 함께 쓴다.
// set-field가 다른 JSON 타입으로 저장하는 문자열(null·true·false·정수)은 다시 읽으면 같은 문자열이 아니므로 거부한다.
const branchNamePatternRule = patternRule(/^[a-zA-Z0-9][a-zA-Z0-9_/.-]*$/)
const BRANCH_NAME_RESERVED_RE = /^(null|true|false|-?\d+)$/
function branchNameRule(value) {
  if (typeof value !== 'string') return `'${quoteForMessage(String(value))}' is not a string`
  const patternReason = branchNamePatternRule(value)
  if (patternReason !== null) return patternReason
  if (value.includes('..')) return `'${quoteForMessage(value)}' must not contain '..'`
  if (BRANCH_NAME_RESERVED_RE.test(value)) {
    return `'${quoteForMessage(value)}' is reserved (null, true, false, or an integer)`
  }
  return null
}

// 토픽 필드 표(spec §3.3). 표의 모든 필드는 읽을 수 있다. Map이라 조회가 상속 속성에 걸리지 않는다.
// write: set-field로 쓸 수 있는지. reservedFor: 전용 서브커맨드로만 바꾸는 필드.
// validate: 쓰기 값 규칙(literal 'null'은 규칙 검사 전에 허용된다).
const TOPIC_FIELDS = new Map([
  ['phase', { write: false, reservedFor: 'update-state' }],
  ['status', { write: false, reservedFor: 'update-state' }],
  ['createdAt', { write: false }],
  ['updatedAt', { write: false }],
  ['spec', { write: true, validate: pathRule }],
  ['plan', { write: true, validate: pathRule }],
  ['specReview', { write: true, validate: pathRule }],
  ['planReview', { write: true, validate: pathRule }],
  ['refDoc', { write: true, validate: pathRule }],
  ['localDir', { write: true, validate: pathRule }],
  ['currentStory', { write: true, validate: currentStoryRule }],
  ['reviewBaseline', { write: true, validate: reviewBaselineRule }],
  ['baseBranch', { write: true, validate: branchNameRule }],
  ['reviewStartSha', { write: true, validate: reviewStartShaRule }],
  ['reviewReport', { write: true, validate: pathRule }],
  ['splitTopics', { write: true, validate: splitTopicsRule }],
  ['splitFrom', { write: true, validate: splitFromRule }],
])

// 이 phase로 가는 전이는 리뷰 단계 밖으로 나가므로 이전 리뷰 기록을 쓰지 않게 비운다.
const REVIEW_RECORD_CLEAR_PHASES = new Set(['spec', 'plan', 'impl'])
const REVIEW_RECORD_FIELDS = ['reviewStartSha', 'reviewReport']

// 목표 phase가 spec·plan·impl이면 두 리뷰 기록 필드를 null로 바꾼다. 키가 있을 때만 바꾸고 새로 만들지 않는다.
// 호출자가 같은 writeContext 한 번에 상태 갱신과 함께 쓴다.
function clearReviewRecord(t, phase) {
  if (!REVIEW_RECORD_CLEAR_PHASES.has(phase)) return
  for (const field of REVIEW_RECORD_FIELDS) {
    if (Object.hasOwn(t, field)) t[field] = null
  }
}

// 프로토타입 오염 방지: config 경로 세그먼트에 예약 키 금지
const FORBIDDEN_CONFIG_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

// config 점 경로 파싱: 'config.<ns>.<key>' (깊이 2 고정)
// 반환: { ok: true, ns, key } | { ok: false, reason }
function parseConfigPath(field) {
  const segments = field.split('.')
  if (segments.length !== 3 || segments[0] !== 'config' || !segments[1] || !segments[2]) {
    return { ok: false, reason: `config path must be exactly in the form 'config.<namespace>.<key>' (input: ${field})` }
  }
  if (FORBIDDEN_CONFIG_SEGMENTS.has(segments[1]) || FORBIDDEN_CONFIG_SEGMENTS.has(segments[2])) {
    return { ok: false, reason: `config path cannot use a reserved key (input: ${field})` }
  }
  return { ok: true, ns: segments[1], key: segments[2] }
}

// config 경로 전용 값 타입 추론: 'true'/'false' → boolean, 정수 리터럴 → number, JSON 배열 → array, 그 외 → string
// 배열 추론: '[' 시작 + ']' 끝 패턴만. '[A-Z].*' 같은 정규식 스칼라는 ']*' 뒤에 문자가 있으므로 매치되지 않음.
function coerceConfigValue(value) {
  if (value === 'true') return true
  if (value === 'false') return false
  if (/^-?\d+$/.test(value)) return Number(value)
  if (/^\s*\[.*\]\s*$/s.test(value)) {
    let parsed
    try {
      parsed = JSON.parse(value)
    } catch (e) {
      fail(EXIT_USAGE, `config value parse error: failed to parse JSON array — ${e.message} (input: ${value})`)
    }
    if (!Array.isArray(parsed) || !parsed.every(el => typeof el === 'string' && !/[\r\n]/.test(el))) {
      fail(EXIT_USAGE, 'config array values allow only string elements — no newlines or non-string elements (e.g. [".claude/", ".harness/"])')
    }
    return parsed
  }
  return value
}

function readContext() {
  const ctx = parseContextFile()
  if (ctx === null) {
    return { current_topic: null, topics: {}, config: {}, updatedAt: new Date().toISOString() }
  }
  if (!isPlainObject(ctx.topics)) {
    ctx.topics = {}
  }
  if (!Object.hasOwn(ctx, 'current_topic')) {
    ctx.current_topic = null
  }
  if (!isPlainObject(ctx.config)) {
    ctx.config = {}
  }
  // 자동 마이그레이션: 기존 currentTask 필드 → currentStory.
  // 두 필드 동시 존재 시 no-op으로 currentTask를 보존 (수동 정리 대상으로 남긴다).
  for (const topicName of Object.keys(ctx.topics)) {
    const t = ctx.topics[topicName]
    if (!isPlainObject(t)) continue  // 객체가 아닌 항목(배열 포함)은 그대로 둔다
    const hasOld = Object.hasOwn(t, 'currentTask')
    const hasNew = Object.hasOwn(t, 'currentStory')
    if (hasOld && !hasNew) {
      t.currentStory = t.currentTask
      delete t.currentTask
    }
  }
  return ctx
}

// 오류 원인을 한 줄로 만든다(stderr 한 줄 계약 유지).
function oneLineCause(e) {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/\s*[\r\n]+\s*/g, ' ').trim()
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

// 상태 파일을 읽고 파싱한다. 파일이 없으면 null.
// 읽기·파싱 실패와 객체가 아닌 최상위 값은 exit 1.
function parseContextFile() {
  let raw
  try {
    raw = readFileSync(DEV_CONTEXT_PATH, 'utf8')
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null  // existsSync와 같은 판정
    fail(EXIT_ERROR, `dev-context: cannot parse ${DEV_CONTEXT_PATH}: ${oneLineCause(e)}`)
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    fail(EXIT_ERROR, `dev-context: cannot parse ${DEV_CONTEXT_PATH}: ${oneLineCause(e)}`)
  }
  if (!isPlainObject(parsed)) {
    fail(EXIT_ERROR, `dev-context: cannot parse ${DEV_CONTEXT_PATH}: top-level value is not an object`)
  }
  return parsed
}

function writeContext(ctx) {
  ctx.updatedAt = new Date().toISOString()
  // 원자적 쓰기: 임시 파일에 쓴 뒤 rename
  const tmp = DEV_CONTEXT_PATH + '.tmp'
  try {
    mkdirSync(dirname(DEV_CONTEXT_PATH), { recursive: true })
    writeFileSync(tmp, JSON.stringify(ctx, null, 2) + '\n', 'utf8')
    renameSync(tmp, DEV_CONTEXT_PATH)
  } catch (e) {
    try {
      rmSync(tmp, { force: true })
    } catch {
      // 정리 실패는 무시한다(원래 오류를 보고한다).
    }
    fail(EXIT_ERROR, `dev-context: cannot write ${DEV_CONTEXT_PATH}: ${oneLineCause(e)}`)
  }
}

function parseArgs(argv) {
  // 사용자 입력 키가 Object.prototype 속성과 섞이지 않도록 프로토타입 없는 객체를 쓴다.
  const args = Object.create(null)
  for (const arg of argv) {
    const m = arg.match(/^--([^=]+)=([\s\S]*)$/)
    if (m) {
      args[m[1]] = m[2]
    } else if (/^--[a-zA-Z]/.test(arg)) {
      // boolean flag (no value): --flag → args['flag'] = true
      args[arg.slice(2)] = true
    }
  }
  return args
}

// 종료 코드 (spec §3.4)
const EXIT_ERROR = 1  // 상태 파일 파싱·읽기·쓰기 오류
const EXIT_USAGE = 2  // 사용법·입력 오류
const EXIT_RULE = 3   // 규칙 거부

function fail(code, msg) {
  process.stderr.write(msg + '\n')
  process.exit(code)
}

// 문자열 값이 필요한 옵션. 값 없이 넘기면(불리언 true) 입력 오류다(spec §3.4 "값 없는 옵션").
// 값 없는 플래그는 --allow-unsafe-force와 resolve-base의 --pin뿐이다. register-topic의 --split-from은 값이 필요하다.
const STRING_OPTIONS = ['topic', 'field', 'value', 'spec', 'phase', 'status', 'explicit', 'root', 'split-from']

// 토픽 이름 규칙 (spec §3.2). 순수 함수.
const RESERVED_TOPIC_NAMES = new Set([...FORBIDDEN_CONFIG_SEGMENTS, 'null'])
function isValidTopicName(name) {
  return typeof name === 'string'
    && /^[A-Za-z0-9_-]+$/.test(name)
    && !name.startsWith('-')
    && !RESERVED_TOPIC_NAMES.has(name)
}

// 메시지에 넣는 사용자 값을 한 줄로 만든다(줄바꿈·제어 문자는 JSON 이스케이프).
function quoteForMessage(value) {
  return JSON.stringify(String(value)).slice(1, -1)
}

// 토픽 필드 표에 없는 필드는 상태 파일을 읽기 전에 exit 2로 끝낸다. 표 항목을 돌려준다.
function requireTopicField(label, field) {
  const fieldSpec = TOPIC_FIELDS.get(field)
  if (!fieldSpec) fail(EXIT_USAGE, `${label}: unknown topic field '${quoteForMessage(field)}'`)
  return fieldSpec
}

// 쓰기 값 규칙 위반은 상태 파일을 읽기 전에 exit 2로 끝낸다. 'null'은 규칙 검사 전에 허용한다.
// literal 'null'은 JSON null로 저장되므로 규칙 검사 전에 허용한다(allowNull=false이면 거부).
function requireValidFieldValue(label, field, fieldSpec, value, { allowNull = true } = {}) {
  if (value === 'null') {
    if (allowNull) return
    fail(EXIT_USAGE, `${label}: invalid value for ${field}: 'null' is not allowed`)
  }
  if (!fieldSpec.validate) return
  const reason = fieldSpec.validate(value)
  if (reason !== null) fail(EXIT_USAGE, `${label}: invalid value for ${field}: ${reason}`)
}

// 이름 규칙 위반은 상태 파일을 읽기 전에 exit 2로 끝낸다.
function requireValidTopicName(label, topic) {
  if (!isValidTopicName(topic)) {
    fail(EXIT_USAGE, `${label}: invalid topic name '${quoteForMessage(topic)}'`)
  }
}

// 토픽 항목을 own key로만 찾는다. 키가 없으면 규칙 거부(exit 3),
// 값이 일반 객체가 아니면 손상 항목으로 오류(exit 1, spec §3.5).
function findTopic(label, ctx, topic) {
  if (!Object.hasOwn(ctx.topics, topic)) fail(EXIT_RULE, `${label}: topic '${topic}' not found`)
  const t = ctx.topics[topic]
  if (!isPlainObject(t)) fail(EXIT_ERROR, `dev-context: topic '${topic}' in ${DEV_CONTEXT_PATH} is not an object`)
  return t
}

// 서브커맨드 분기와 상태 파일 접근보다 먼저 실행한다.
function rejectValuelessOptions(label, args) {
  for (const k of STRING_OPTIONS) {
    if (Object.hasOwn(args, k) && typeof args[k] !== 'string') {
      fail(EXIT_USAGE, `${label}: --${k} requires a value`)
    }
  }
}

// --- resolve-base (spec §3.2) ---

const RESOLVE_BASE = 'resolve-base'

// 빈 문자열·null·undefined는 "값 없음"으로 취급한다.
function isAbsentBase(value) {
  return value === undefined || value === null || value === ''
}

// 상태 파일을 읽기 전에 인자를 검사한다(위반 시 exit 2).
function checkResolveBaseArgs({ topic, explicit, pin }) {
  if (typeof pin === 'string') fail(EXIT_USAGE, `${RESOLVE_BASE}: --pin takes no value`)
  if (topic === undefined) {
    if (pin) fail(EXIT_USAGE, `${RESOLVE_BASE}: --pin requires --topic`)
    if (explicit !== undefined) fail(EXIT_USAGE, `${RESOLVE_BASE}: --explicit requires --topic`)
    return
  }
  requireValidTopicName(RESOLVE_BASE, topic)
  if (explicit === undefined) return
  if (explicit === '') fail(EXIT_USAGE, `${RESOLVE_BASE}: --explicit requires a value`)
  const reason = branchNameRule(explicit)
  if (reason !== null) fail(EXIT_USAGE, `${RESOLVE_BASE}: invalid --explicit: ${reason}`)
}

// config.git.baseBranch를 own key로만 읽는다.
function readConfigBase(ctx) {
  const config = isPlainObject(ctx.config) ? ctx.config : {}
  const git = Object.hasOwn(config, 'git') ? config.git : undefined
  if (!isPlainObject(git) || !Object.hasOwn(git, 'baseBranch')) return undefined
  return git.baseBranch
}

// 결정 순서: 토픽 기록 → --explicit → config. 출처(topic/explicit/config)와 값을 돌려준다.
function decideBase(recorded, explicit, configBase) {
  if (!isAbsentBase(recorded)) return { source: 'topic', value: recorded }
  if (!isAbsentBase(explicit)) return { source: 'explicit', value: explicit }
  if (!isAbsentBase(configBase)) return { source: 'config', value: configBase }
  return null
}

// 토픽 항목을 찾는다(상태 파일이 없거나 키가 없으면 exit 3).
function findResolveBaseTopic(ctx, topic) {
  if (ctx === null || !isPlainObject(ctx.topics) || !Object.hasOwn(ctx.topics, topic)) {
    fail(EXIT_RULE, `${RESOLVE_BASE}: topic not found: ${quoteForMessage(topic)}`)
  }
  const t = ctx.topics[topic]
  if (!isPlainObject(t)) fail(EXIT_ERROR, `dev-context: topic '${topic}' in ${DEV_CONTEXT_PATH} is not an object`)
  return t
}

// 기준 브랜치를 결정해 stdout에 한 줄로 쓴다. --pin이고 기록이 없을 때만 상태 파일을 쓴다.
function resolveBase(args) {
  const { topic, explicit, pin } = args
  checkResolveBaseArgs({ topic, explicit, pin })
  const parsed = parseContextFile()
  const t = topic === undefined ? null : findResolveBaseTopic(parsed, topic)
  const recorded = t !== null && Object.hasOwn(t, 'baseBranch') ? t.baseBranch : undefined
  // 손상된 기록은 --explicit 충돌보다 먼저 규칙 위반(exit 2)으로 알린다.
  if (!isAbsentBase(recorded)) failIfInvalidBase('topic', recorded)
  if (!isAbsentBase(recorded) && explicit !== undefined && recorded !== explicit) {
    fail(EXIT_RULE, `${RESOLVE_BASE}: explicit base ${explicit} conflicts with recorded ${quoteForMessage(recorded)}`)
  }
  const decided = decideBase(recorded, explicit, parsed === null ? undefined : readConfigBase(parsed))
  if (decided === null) fail(EXIT_RULE, `${RESOLVE_BASE}: base branch not configured`)
  failIfInvalidBase(decided.source, decided.value)
  const value = pin === true && isAbsentBase(recorded) ? pinBase(topic, decided.value) : decided.value
  process.stdout.write(value + '\n')
}

// 브랜치 이름 규칙 위반이면 출처와 값을 담아 exit 2로 끝낸다.
function failIfInvalidBase(source, value) {
  if (branchNameRule(value) !== null) {
    fail(EXIT_USAGE, `${RESOLVE_BASE}: invalid baseBranch in ${source}: ${quoteForMessage(String(value))}`)
  }
}

// set-field와 같은 쓰기 경로로 토픽 baseBranch를 기록하고, 최종 기록 값을 돌려준다.
// 다시 읽은 사이 다른 프로세스가 기록했으면 덮어쓰지 않고 그 값을 돌려준다(기록이 없을 때만 고정).
function pinBase(topic, value) {
  const ctx = readContext()
  const t = findResolveBaseTopic(ctx, topic)
  if (Object.hasOwn(t, 'baseBranch') && !isAbsentBase(t.baseBranch)) {
    failIfInvalidBase('topic', t.baseBranch)
    return t.baseBranch
  }
  t.baseBranch = value
  t.updatedAt = new Date().toISOString()
  writeContext(ctx)
  return value
}

// --- migrate-layout (spec 3.4) ---

const MIGRATE_LAYOUT = 'migrate-layout'

// 이전 루트를 정한다. 기본은 REPO_ROOT, --root가 있으면 디렉토리여야 한다(위반 시 exit 2).
function resolveMigrateRoot(rootArg) {
  if (rootArg === undefined) return REPO_ROOT
  if (rootArg === '') fail(EXIT_USAGE, `${MIGRATE_LAYOUT}: --root requires a value`)
  const root = resolve(rootArg)
  let isDir
  try {
    isDir = statSync(root).isDirectory()
  } catch {
    isDir = false
  }
  if (!isDir) fail(EXIT_USAGE, `${MIGRATE_LAYOUT}: --root is not a directory: ${quoteForMessage(rootArg)}`)
  return root
}

// 상태 파일이 이전 루트 밖이면 다른 저장소의 상태를 고치게 되므로 exit 2로 끝낸다.
function requireStateInsideRoot(root) {
  const rel = relative(root, resolve(DEV_CONTEXT_PATH))
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    fail(EXIT_USAGE, `${MIGRATE_LAYOUT}: state file ${quoteForMessage(DEV_CONTEXT_PATH)} is not inside --root ${quoteForMessage(root)}; set DEV_CONTEXT_PATH to <root>/docs/_local/dev-context.json`)
  }
}

// 이전 모듈은 이 서브커맨드에서만 불러온다: dev-context.js·validate-path.js만 복사해 쓰는
// 테스트 fixture(review-guard-fixture.js)에서도 다른 서브커맨드가 그대로 동작한다.
async function loadMigrateModule() {
  try {
    return await import('./dev-context-migrate.js')
  } catch (e) {
    return fail(EXIT_ERROR, `${MIGRATE_LAYOUT}: cannot load dev-context-migrate.js: ${oneLineCause(e)}`)
  }
}

// 충돌·링크·값 규칙 위반을 모두 판정한 뒤에만 옮긴다(부분 이동 없음). 필드는 writeContext로 한 번에 쓴다.
async function migrateLayout(args) {
  const root = resolveMigrateRoot(args.root)
  requireStateInsideRoot(root)
  const { planMigration, applyMoves, applyFieldUpdates, formatReport, describeMoveError } = await loadMigrateModule()
  const ctx = readContext()
  let plan
  try {
    plan = planMigration(root, ctx, { isValidTopicName, pathRule: (value) => pathRuleAt(root, value), isPlainObject })
  } catch (e) {
    fail(EXIT_ERROR, `${MIGRATE_LAYOUT}: cannot read topic folders: ${oneLineCause(e)}`)
  }
  if (plan.errors.length > 0) {
    fail(EXIT_RULE, [`${MIGRATE_LAYOUT}: nothing was moved`, ...plan.errors.map((e) => `  ${quoteForMessage(e)}`)].join('\n'))
  }
  let results
  try {
    results = applyMoves(root, plan)
  } catch (e) {
    const detail = e?.name === 'MoveError' ? oneLineCause(describeMoveError(e)) : `move failed: ${oneLineCause(e)}`
    fail(EXIT_ERROR, `${MIGRATE_LAYOUT}: ${detail}`)
  }
  if (plan.fieldUpdates.length > 0) {
    writeContext(applyFieldUpdates(ctx, plan.fieldUpdates, new Date().toISOString()))
  }
  process.stdout.write(formatReport(results, plan.fieldUpdates).join('\n') + '\n')
}

const [,, subcommand, ...rest] = process.argv
const args = parseArgs(rest)
rejectValuelessOptions(subcommand || 'dev-context', args)

switch (subcommand) {
  case 'register-topic': {
    const { topic, spec } = args
    if (!topic) fail(EXIT_USAGE, 'register-topic: --topic required')
    if (!spec) fail(EXIT_USAGE, 'register-topic: --spec required')
    requireValidTopicName('register-topic', topic)
    // 등록되는 토픽은 스펙 경로가 있어야 하므로 'null'은 거부한다(빈 값은 위 필수 검사에서 거부).
    requireValidFieldValue('register-topic', 'spec', TOPIC_FIELDS.get('spec'), spec, { allowNull: false })
    const splitFrom = args['split-from']
    if (splitFrom !== undefined) {
      requireValidFieldValue('register-topic', 'splitFrom', TOPIC_FIELDS.get('splitFrom'), splitFrom, { allowNull: false })
      // 토픽은 자기 자신의 분할 하위 토픽이 될 수 없다(splitTopics 자기 참조 거부와 같은 규칙).
      if (splitFrom === topic) {
        fail(EXIT_USAGE, `register-topic: invalid value for splitFrom: '${quoteForMessage(topic)}' is the topic itself`)
      }
    }

    const ctx = readContext()

    // 키 존재로 판정한다(값이 null·false·0·빈 문자열이어도 덮어쓰지 않음).
    if (Object.hasOwn(ctx.topics, topic)) {
      const existing = ctx.topics[topic]
      const suffix = isPlainObject(existing) ? ` (current ${existing.phase}:${existing.status})` : ''
      fail(EXIT_RULE, `register-topic: topic '${topic}' already exists${suffix}`)
    }

    // 기존 레거시 필드 정리
    delete ctx.current_spec
    delete ctx.specConfirmed
    delete ctx.planConfirmed

    ctx.topics[topic] = {
      phase: 'spec',
      status: 'drafting',
      spec,
      specReview: null,
      plan: null,
      planReview: null,
      currentStory: null,
      // 리뷰·Story 보고서를 두는 로컬(git-ignored) 폴더. 토픽 이름 규칙은 위에서 검사했다.
      localDir: 'docs/_local/topics/' + topic,
      // 분할 하위 토픽만 부모 표시를 갖는다(옵션이 없으면 키를 만들지 않는다).
      ...(splitFrom !== undefined ? { splitFrom } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    ctx.current_topic = topic
    writeContext(ctx)
    break
  }

  case 'update-state': {
    const { topic, phase, status } = args
    if (!topic) fail(EXIT_USAGE, 'update-state: --topic required')
    if (!phase) fail(EXIT_USAGE, 'update-state: --phase required')
    if (!status) fail(EXIT_USAGE, 'update-state: --status required')
    requireValidTopicName('update-state', topic)

    const ctx = readContext()
    const t = findTopic('update-state', ctx, topic)

    const from = `${t.phase}:${t.status}`
    const to = `${phase}:${status}`

    if (from === to) {
      // 동일 상태는 무시 (idempotent)
      break
    }

    const allowed = VALID_TRANSITIONS[from]
    if (!allowed || !allowed.includes(to)) {
      fail(EXIT_RULE, `update-state: invalid transition '${from}' → '${to}'\nAllowed: ${allowed ? allowed.join(', ') : 'none'}`)
    }

    t.phase = phase
    t.status = status
    clearReviewRecord(t, phase)
    t.updatedAt = new Date().toISOString()
    writeContext(ctx)
    break
  }

  case 'set-field': {
    const { topic, field, value } = args
    if (!field) fail(EXIT_USAGE, 'set-field: --field required')
    if (value === undefined) fail(EXIT_USAGE, 'set-field: --value required')

    // 글로벌 필드: current_topic (--topic 없이 사용, read와 대칭)
    if (field === 'current_topic') {
      if (topic) fail(EXIT_USAGE, 'set-field: current_topic is a global field and cannot be used with --topic')
      if (value !== 'null' && !isValidTopicName(value)) {
        fail(EXIT_USAGE, `set-field: invalid topic name '${quoteForMessage(value)}' for current_topic`)
      }
      const ctx = readContext()
      ctx.current_topic = value === 'null' ? null : value
      writeContext(ctx)
      break
    }

    // 글로벌 config 점 경로 (config.<ns>.<key>)
    if (field === 'config' || field.startsWith('config.')) {
      if (topic) fail(EXIT_USAGE, 'set-field: config.* is a global field and cannot be used with --topic')
      const parsed = parseConfigPath(field)
      if (!parsed.ok) fail(EXIT_USAGE, `set-field: ${parsed.reason}`)
      // 기준 브랜치는 타입 변환 전 원문을 브랜치 이름 규칙으로 검사한다(상태 파일을 읽기 전).
      if (field === 'config.git.baseBranch') {
        const reason = branchNameRule(value)
        if (reason !== null) fail(EXIT_USAGE, `set-field: invalid value for ${field}: ${reason}`)
      }
      const ctx = readContext()
      if (!isPlainObject(ctx.config[parsed.ns])) {
        ctx.config[parsed.ns] = {}
      }
      ctx.config[parsed.ns][parsed.key] = coerceConfigValue(value)
      writeContext(ctx)
      break
    }

    if (!topic) fail(EXIT_USAGE, 'set-field: --topic required (except current_topic)')

    // 필드 표 검사(표 밖 필드·읽기 전용 필드)는 상태 파일을 읽기 전에 한다.
    const fieldSpec = requireTopicField('set-field', field)
    if (fieldSpec.reservedFor) {
      fail(EXIT_USAGE, `set-field: field '${field}' is reserved for ${fieldSpec.reservedFor}`)
    }
    if (!fieldSpec.write) {
      fail(EXIT_USAGE, `set-field: field '${quoteForMessage(field)}' is not writable`)
    }
    requireValidTopicName('set-field', topic)
    requireValidFieldValue('set-field', field, fieldSpec, value)
    // 필드 규칙(validate)은 값만 받으므로 토픽 이름을 모른다. 하위 토픽 목록에 부모 토픽 자신이
    // 들어가는 경우와 splitFrom이 토픽 자신인 경우는 --topic을 아는 이곳에서 거부한다(상태 파일을 읽기 전, 다른 값 규칙과 같은 exit 2).
    if (field === 'splitTopics' && value !== 'null' && value.split(',').includes(topic)) {
      fail(EXIT_USAGE, `set-field: invalid value for splitTopics: entry '${quoteForMessage(topic)}' is the topic itself`)
    }
    if (field === 'splitFrom' && value === topic) {
      fail(EXIT_USAGE, `set-field: invalid value for splitFrom: '${quoteForMessage(topic)}' is the topic itself`)
    }

    const ctx = readContext()
    const t = findTopic('set-field', ctx, topic)

    // null 문자열 처리
    t[field] = value === 'null' ? null : value
    t.updatedAt = new Date().toISOString()
    writeContext(ctx)
    break
  }

  case 'remove-topic': {
    const { topic } = args
    if (!topic) fail(EXIT_USAGE, 'remove-topic: --topic required')
    requireValidTopicName('remove-topic', topic)

    const ctx = readContext()
    if (!Object.hasOwn(ctx.topics, topic)) fail(EXIT_RULE, `remove-topic: topic '${topic}' not found`)

    delete ctx.topics[topic]

    // current_topic 전환 (남은 토픽 중 하나 또는 null)
    if (ctx.current_topic === topic) {
      const remaining = Object.keys(ctx.topics)
      ctx.current_topic = remaining.length > 0 ? remaining[0] : null
    }

    writeContext(ctx)
    break
  }

  // worktree 상태 사본 정리용: topics에 대상 토픽만 남기고 current_topic을 대상으로 둔다.
  // readContext()는 옛 필드 변환·config 정규화를 하므로 원본 파싱 결과를 그대로 쓴다.
  case 'scope-topic': {
    const { topic } = args
    if (!topic) fail(EXIT_USAGE, 'scope-topic: --topic required')
    requireValidTopicName('scope-topic', topic)

    const raw = parseContextFile()
    const topics = raw !== null && isPlainObject(raw.topics) ? raw.topics : {}
    if (!Object.hasOwn(topics, topic)) fail(EXIT_RULE, `scope-topic: topic '${topic}' not found`)

    writeContext({ ...raw, topics: { [topic]: topics[topic] }, current_topic: topic })
    break
  }

  case 'read': {
    const { topic, field } = args
    if (!field) fail(EXIT_USAGE, [
      'read: --field required',
      '',
      'Available invocation forms:',
      '  read --field=current_topic',
      '  read --field=config.<namespace>.<key>',
      `  read --topic=<topic> --field=<${[...TOPIC_FIELDS.keys()].join('|')}>`,
      '',
      'For the base branch, use: resolve-base [--topic=<topic>] [--explicit=<branch>] [--pin]',
    ].join('\n'))

    const isConfigField = field === 'config' || field.startsWith('config.')
    // 입력 검사는 모두 상태 파일을 읽기 전에 한다.
    if (field === 'current_topic') {
      if (topic) fail(EXIT_USAGE, 'read: current_topic is a global field and cannot be used with --topic')
    } else if (isConfigField) {
      if (topic) fail(EXIT_USAGE, 'read: config.* is a global field and cannot be used with --topic')
    } else {
      if (!topic) fail(EXIT_USAGE, 'read: --topic required (except current_topic)')
      requireValidTopicName('read', topic)
      requireTopicField('read', field)
    }
    const parsed = isConfigField ? parseConfigPath(field) : null
    if (parsed && !parsed.ok) fail(EXIT_USAGE, `read: ${parsed.reason}`)

    const ctx = readContext()

    if (field === 'current_topic') {
      const val = ctx.current_topic
      process.stdout.write((val === null || val === undefined ? '' : String(val)) + '\n')
      break
    }

    // 글로벌 config 점 경로 (config.<ns>.<key>)
    if (parsed) {
      // Object.prototype 상속 속성이 own property로 읽히지 않도록 hasOwn 가드
      const hasNs = ctx.config && Object.hasOwn(ctx.config, parsed.ns)
      const nsObj = hasNs ? ctx.config[parsed.ns] : undefined
      const hasKey = nsObj !== null && typeof nsObj === 'object' && Object.hasOwn(nsObj, parsed.key)
      const val = hasKey ? nsObj[parsed.key] : undefined
      if (Array.isArray(val)) {
        // 빈 배열과 미설정은 모두 빈 출력을 낸다.
        // 호출자(예: /flow-docs)는 "빈 출력 = 필터 없음"으로 동일하게 처리해야 한다.
        process.stdout.write(val.length > 0 ? val.join('\n') + '\n' : '\n')
      } else {
        process.stdout.write((val === null || val === undefined ? '' : String(val)) + '\n')
      }
      break
    }

    const t = findTopic('read', ctx, topic)

    // 표에 있는 필드도 own key일 때만 읽는다(미설정 = 빈 줄).
    const val = Object.hasOwn(t, field) ? t[field] : undefined
    process.stdout.write((val === null || val === undefined ? '' : String(val)) + '\n')
    break
  }

  case 'force-state': {
    const { topic, phase, status } = args
    if (!topic) fail(EXIT_USAGE, 'force-state: --topic required')
    if (!phase) fail(EXIT_USAGE, 'force-state: --phase required')
    if (!status) fail(EXIT_USAGE, 'force-state: --status required')

    // 토픽 이름 규칙 (예약어 거부 포함, spec §3.2)
    requireValidTopicName('force-state', topic)

    const KNOWN_STATES = new Set(Object.keys(VALID_TRANSITIONS))
    const to = `${phase}:${status}`
    if (!KNOWN_STATES.has(to)) {
      fail(EXIT_RULE, `force-state: unknown state '${to}'\nAllowed: ${[...KNOWN_STATES].join(', ')}`)
    }

    const ctx = readContext()
    const t = findTopic('force-state', ctx, topic)

    const from = `${t.phase}:${t.status}`
    if (from === to) break  // idempotent: 동일 상태는 무시

    // 순방향(forward) 점프는 아티팩트 검증 없이 후기 상태로 진입할 수 있어 워크플로우 게이트를 우회함.
    // 역방향(backward) 복구가 force-state의 의도된 용도이므로, 순방향에는 명시적 플래그 요구.
    const STATE_ORDER = [
      'spec:drafting', 'spec:reviewing', 'spec:confirmed',
      'plan:ready', 'plan:reviewing', 'plan:confirmed',
      'impl:in-progress', 'review:in-progress', 'docs:generated', 'pr:created',
    ]
    const fromIdx = STATE_ORDER.indexOf(from)
    const toIdx = STATE_ORDER.indexOf(to)
    const isForward = fromIdx !== -1 && toIdx !== -1 && toIdx > fromIdx
    if (isForward && !args['allow-unsafe-force']) {
      fail(EXIT_RULE,
        `force-state: '${from}' → '${to}' is a forward jump.\n` +
        `Moving to a later state without artifact verification bypasses workflow gates.\n` +
        `If intended, add the --allow-unsafe-force flag (not needed for backward recovery).`
      )
    }

    const forwardNote = isForward ? ' [--allow-unsafe-force]' : ''
    process.stderr.write(`force-state: bypassed VALID_TRANSITIONS and forced transition ${from} → ${to} (admin use)${forwardNote}.\n`)

    t.phase = phase
    t.status = status
    clearReviewRecord(t, phase)
    t.updatedAt = new Date().toISOString()
    writeContext(ctx)
    break
  }

  case 'resolve-base': {
    resolveBase(args)
    break
  }

  case 'migrate-layout': {
    await migrateLayout(args)
    break
  }

  default:
    fail(EXIT_USAGE, `unknown subcommand: ${subcommand}\nAvailable: register-topic, update-state, set-field, remove-topic, scope-topic, read, force-state, resolve-base, migrate-layout`)
}
