// dev-context-migrate.js — migrate-layout: 옛 단계 폴더(docs/_local/backlog|active/<topic>/)의 토픽을
// 추적 폴더(docs/topics/<topic>/)와 로컬 폴더(docs/_local/topics/<topic>/)로 옮긴다(spec 3.4).
// 계획(planMigration)과 실행(applyMoves)을 나눈다: 전체 이동 목록과 충돌·링크를 먼저 계산하고,
// 오류가 없을 때만 옮긴다. 커밋하지 않으며 git을 호출하지 않는다. done/은 읽지도 않는다.

import { lstatSync, readdirSync, readFileSync, mkdirSync, renameSync, rmSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'

const STAGES = ['backlog', 'active']
// 추적 폴더로 가는 세 문서. 그 밖의 파일(하위 디렉토리 포함)은 로컬 폴더로 간다.
const TRACKED_NAMES = new Set(['spec.md', 'spec-decisions.md', 'implementation-plan.md'])
const PATH_FIELDS = ['spec', 'plan', 'specReview', 'planReview']
const OLD_PREFIX_RE = /^docs\/_local\/(?:backlog|active)\/([^/]+)\/(.+)$/

const trackedDir = (topic) => `docs/topics/${topic}`
const localDir = (topic) => `docs/_local/topics/${topic}`

// 링크를 따라가지 않고 종류를 본다. 없으면 null.
function kindOf(abs) {
  try {
    const st = lstatSync(abs)
    if (st.isSymbolicLink()) return 'link'
    if (st.isDirectory()) return 'dir'
    if (st.isFile()) return 'file'
    return 'other'
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null
    throw e
  }
}

// 토픽 폴더 안의 파일(상대 경로)과 디렉토리를 모은다. 링크·특수 파일은 errors에 넣는다.
function walkTopic(root, relDir, sub = '') {
  const abs = join(root, relDir, sub)
  return readdirSync(abs).sort().reduce((acc, name) => {
    const rel = sub === '' ? name : `${sub}/${name}`
    const kind = kindOf(join(abs, name))
    if (kind === 'dir') {
      const inner = walkTopic(root, relDir, rel)
      return {
        files: [...acc.files, ...inner.files],
        dirs: [...acc.dirs, ...inner.dirs, rel],
        errors: [...acc.errors, ...inner.errors],
      }
    }
    if (kind === 'file') return { ...acc, files: [...acc.files, rel] }
    return { ...acc, errors: [...acc.errors, `${kind === 'link' ? 'symlink' : 'not a regular file'}: ${relDir}/${rel}`] }
  }, { files: [], dirs: [], errors: [] })
}

// 단계 폴더 아래 토픽 폴더 목록. 일반 파일(.DS_Store 등)은 건너뛰고, 링크·잘못된 이름은 오류다.
// 단계 폴더와 그 조상(docs, docs/_local)도 lstat으로 본다: 링크된 조상을 따라가지 않는다.
function findTopicFolders(root, isValidTopicName) {
  return STAGES.reduce((acc, stage) => {
    const stageRel = `docs/_local/${stage}`
    const blocked = blockingAncestor(root, `${stageRel}/-`)
    if (blocked !== null) return { ...acc, errors: [...acc.errors, `symlink or non-directory: ${blocked}`] }
    if (kindOf(join(root, stageRel)) === null) return acc
    return readdirSync(join(root, stageRel)).sort().reduce((inner, name) => {
      const rel = `${stageRel}/${name}`
      const kind = kindOf(join(root, rel))
      if (kind === 'file') return inner
      if (kind === 'link') return { ...inner, errors: [...inner.errors, `symlink: ${rel}`] }
      if (kind !== 'dir') return { ...inner, errors: [...inner.errors, `not a directory: ${rel}`] }
      if (!isValidTopicName(name)) return { ...inner, errors: [...inner.errors, `invalid topic folder name: ${rel}`] }
      return { ...inner, folders: [...inner.folders, { topic: name, rel }] }
    }, acc)
  }, { folders: [], errors: [] })
}

// 크기가 다르면 읽지 않고 다르다고 본다.
function sameBytes(a, b) {
  return lstatSync(a).size === lstatSync(b).size && readFileSync(a).equals(readFileSync(b))
}

// 대상 경로의 조상(토픽 대상 폴더 위쪽 포함)에 디렉토리가 아닌 항목이 있으면 그 경로를 돌려준다.
function blockingAncestor(root, relTarget) {
  const parts = relTarget.split('/')
  for (let i = 1; i < parts.length; i++) {
    const rel = parts.slice(0, i).join('/')
    const kind = kindOf(join(root, rel))
    if (kind === null) return null
    if (kind !== 'dir') return rel
  }
  return null
}

// 파일 하나의 처리 방법: move(이동) | drop(같은 내용이 이미 있어 원본만 지움) | 충돌 사유
function decideFile(root, from, to) {
  const blocked = blockingAncestor(root, to)
  if (blocked !== null) return { conflict: `symlink or non-directory: ${blocked}` }
  const kind = kindOf(join(root, to))
  if (kind === null) return { action: 'move' }
  if (kind === 'file' && sameBytes(join(root, from), join(root, to))) return { action: 'drop' }
  return { conflict: `target exists with different content: ${to}` }
}

// 토픽 폴더 하나의 이동 계획
function planFolder(root, folder) {
  const walked = walkTopic(root, folder.rel)
  const entries = walked.files.map((file) => {
    const { kind, to } = targetFor(folder.topic, file)
    const from = `${folder.rel}/${file}`
    return { from, to, kind, ...decideFile(root, from, to) }
  })
  return { ...folder, entries, dirs: walked.dirs, errors: walked.errors }
}

// 같은 토픽이 backlog와 active에 모두 있으면 어느 쪽이 맞는지 정할 수 없으므로 오류다.
function duplicateTopics(folders) {
  const byTopic = folders.reduce((acc, f) => ({ ...acc, [f.topic]: [...(acc[f.topic] ?? []), f.rel] }), Object.create(null))
  return Object.values(byTopic)
    .filter((rels) => rels.length > 1)
    .map((rels) => `same topic in more than one stage folder: ${rels.join(', ')}`)
}

// 토픽 폴더 안 상대 경로의 대상 폴더. 파일 이동과 필드 갱신이 같은 분류를 쓴다.
function targetFor(topic, relFile) {
  const tracked = TRACKED_NAMES.has(relFile)
  return { kind: tracked ? 'tracked' : 'local', to: `${(tracked ? trackedDir : localDir)(topic)}/${relFile}` }
}

// 필드 값이 옛 접두를 가지면 새 경로를 돌려준다. 아니면 null.
function rewritePath(topic, value) {
  if (typeof value !== 'string') return null
  const m = OLD_PREFIX_RE.exec(value)
  if (m === null || m[1] !== topic) return null
  return targetFor(topic, m[2]).to
}

// 등록 토픽 하나의 필드 변경 목록 [{field, value}]
function topicFieldChanges(topic, entry) {
  const pathChanges = PATH_FIELDS
    .filter((field) => Object.hasOwn(entry, field))
    .map((field) => ({ field, value: rewritePath(topic, entry[field]) }))
    .filter((c) => c.value !== null)
  const current = Object.hasOwn(entry, 'localDir') ? entry.localDir : undefined
  const needsLocalDir = typeof current !== 'string' || current === ''
  return needsLocalDir ? [...pathChanges, { field: 'localDir', value: localDir(topic) }] : pathChanges
}

// 모든 등록 토픽의 필드 변경 계획. 값 규칙(pathRule) 위반은 errors로 모은다.
function planFields(ctx, { isValidTopicName, pathRule, isPlainObject }) {
  const topics = isPlainObject(ctx.topics) ? ctx.topics : {}
  return Object.keys(topics).reduce((acc, topic) => {
    const entry = topics[topic]
    if (!isValidTopicName(topic) || !isPlainObject(entry)) return acc
    const changes = topicFieldChanges(topic, entry)
    const errors = changes.flatMap(({ field, value }) => {
      const reason = pathRule(value)
      return reason === null ? [] : [`invalid new value for ${topic}.${field}: ${reason}`]
    })
    const updates = changes.length > 0 ? [...acc.updates, { topic, changes }] : acc.updates
    return { updates, errors: [...acc.errors, ...errors] }
  }, { updates: [], errors: [] })
}

// 전체 계획. 파일 시스템을 바꾸지 않는다. errors가 비어 있어야 실행할 수 있다.
export function planMigration(root, ctx, helpers) {
  const found = findTopicFolders(root, helpers.isValidTopicName)
  const folders = found.folders.map((f) => planFolder(root, f))
  const fields = planFields(ctx, helpers)
  const errors = [
    ...found.errors,
    ...duplicateTopics(found.folders),
    ...folders.flatMap((f) => f.errors),
    ...folders.flatMap((f) => f.entries.filter((e) => e.conflict).map((e) => e.conflict)),
    ...fields.errors,
  ]
  return { folders, fieldUpdates: fields.updates, errors: [...new Set(errors)] }
}

// 이동 도중 실패. 실패한 원본·대상과 이미 처리한 파일 수를 담는다.
export class MoveError extends Error {
  constructor(cause, { from, to, moved }) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'MoveError'
    this.code = cause?.code
    this.from = from
    this.to = to
    this.moved = moved
  }
}

// 파일 하나를 처리한다. drop은 원본만 지우고, move는 대상 폴더를 만든 뒤 이름을 바꾼다.
function moveEntry(root, e) {
  if (e.action === 'drop') {
    rmSync(join(root, e.from))
    return
  }
  mkdirSync(join(root, e.to, '..'), { recursive: true })
  renameSync(join(root, e.from), join(root, e.to))
}

// 옛 폴더를 지운다(빈 디렉토리만 아래에서 위로). walkTopic이 dirs를 자식 먼저(후위) 순서로 모은다.
function removeFolder(root, folder) {
  folder.dirs.forEach((d) => rmdirSync(join(root, folder.rel, d)))
  rmdirSync(join(root, folder.rel))
}

// 계획대로 옮기고 옛 폴더를 지운다. 토픽별 집계를 돌려준다. 실패하면 MoveError를 던진다.
export function applyMoves(root, plan) {
  const state = plan.folders.reduce((acc, folder) => {
    const counts = folder.entries.reduce((c, e) => {
      try {
        moveEntry(root, e)
      } catch (err) {
        throw new MoveError(err, { from: e.from, to: e.to, moved: acc.moved + c.handled })
      }
      const key = e.action === 'drop' ? 'duplicates' : e.kind
      return { ...c, [key]: c[key] + 1, handled: c.handled + 1 }
    }, { tracked: 0, local: 0, duplicates: 0, handled: 0 })
    try {
      removeFolder(root, folder)
    } catch (err) {
      throw new MoveError(err, { from: folder.rel, to: null, moved: acc.moved + counts.handled })
    }
    const { handled, ...result } = counts
    return { moved: acc.moved + handled, results: [...acc.results, { topic: folder.topic, ...result }] }
  }, { moved: 0, results: [] })
  return state.results
}

// MoveError를 한 줄 메시지로 만든다. EXDEV는 다시 실행해도 해결되지 않음을 알린다.
export function describeMoveError(err) {
  const where = err.to === null ? `removing ${err.from}` : `${err.from} -> ${err.to}`
  const done = `already moved ${err.moved} file(s)`
  if (err.code === 'EXDEV') {
    return `cross-device rename is not supported (${where}); move docs/ onto one file system first, rerun will not help; ${done}`
  }
  return `move failed (${where}): ${err.message}; ${done}; rerun to continue`
}

// 필드 변경을 반영한 새 상태 객체를 만든다(입력은 바꾸지 않는다). 변경된 토픽만 updatedAt을 갱신한다.
export function applyFieldUpdates(ctx, fieldUpdates, now) {
  const topics = fieldUpdates.reduce((acc, { topic, changes }) => {
    const updated = changes.reduce((t, { field, value }) => ({ ...t, [field]: value }), acc[topic])
    return { ...acc, [topic]: { ...updated, updatedAt: now } }
  }, { ...ctx.topics })
  return { ...ctx, topics }
}

// stdout 줄: 토픽별 한 줄, 요약 한 줄, 커밋하지 않는다는 안내 한 줄
export function formatReport(results, fieldUpdates) {
  const sum = (k) => results.reduce((n, r) => n + r[k], 0)
  const topicLines = results.map((r) => `moved ${r.topic}: tracked=${r.tracked} local=${r.local}`)
  const summary = `migrate-layout: topics=${results.length} tracked=${sum('tracked')} local=${sum('local')}`
    + ` duplicates=${sum('duplicates')} fields=${fieldUpdates.length}`
  const note = 'No commit was made. Confirmed documents under docs/topics/ are committed when the topic enters its next step.'
  return [...topicLines, summary, note]
}
