#!/usr/bin/env node
// check-root-drift.mjs — 루트의 하네스 사본이 src/ 와 다른지 검사한다. 파일을 바꾸지 않는다.
//
// Usage: node scripts/check-root-drift.mjs [--json]
//
//   changed   내용이나 실행 권한이 다르다. 루트의 경로가 일반 파일이 아니거나 상위가 폴더가 아닌 경우도 포함한다
//   missing   src/ 에 있고 루트에 없다
//   leftover  이전 매니페스트에 있고 src/ 에 없는데 루트에 파일이나 링크가 남아 있다
//
// 종료 코드: 0 같음 / 1 다른 파일이 있음 / 2 다른 파일은 없지만 확인하지 못한 항목이 있음, 또는 오류
//
// scripts/ 는 배포되지 않아 복사본이 없다. 루트 사본이 낡아도 이 검사는 항상 최신이다.
import { spawnSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const HELPER = join(ROOT, 'src/.harness/scripts/deploy-manifest.js')
const MANIFEST = '.harness/.deploy-manifest.json'
const USAGE = 'Usage: node scripts/check-root-drift.mjs [--json]'
const KINDS = ['changed', 'missing', 'leftover']
const SYNC_HINT = 'run: bash scripts/deploy-harness.sh (edits made directly in the root copies are lost)'
// 매니페스트를 다시 만들면 옛 파일의 기록이 사라져 다음 검사가 남은 파일을 찾지 못한다.
const LEFTOVER_WARNING =
  'Files removed from src/ earlier may remain in the root copies. The sync may not remove them and later checks may not report them; check them yourself.'
const MAX_DRIFT_EXAMPLES = 5
const MAX_UNCHECKED_EXAMPLES = 3
const MAX_HELPER_OUTPUT = 64 * 1024 * 1024

// 헬퍼를 실행해 출력한 경로 목록을 돌려준다. 실패하면 { reason }.
// stderr 도 파이프로 받는다. 상속하면 훅이 시간 제한으로 이 검사를 끝낸 뒤에도 헬퍼가 훅의 파이프를 잡고 있을 수 있다.
function runHelper(command, path) {
  const result = spawnSync(process.execPath, [HELPER, command, path], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: MAX_HELPER_OUTPUT,
  })
  if (result.status === 0) return { paths: result.stdout.split('\n').filter(Boolean) }
  const lines = (result.stderr ?? '').split('\n').filter((line) => line.trim() !== '')
  const detail = lines.find((line) => /^\w*Error: /.test(line)) ?? lines[0]
  return { reason: `${command} failed: ${detail ?? result.error?.message ?? `exit code ${result.status}`}` }
}

// deploy-manifest.js read-files 가 의심스러운 경로로 거르는 조건과 같다. 시험이 두 판정을 비교한다.
function isSuspicious(rawEntry) {
  const entry = rawEntry.replaceAll('\\', '/')
  return entry.startsWith('/') || /(?:^|\/)\.\.(?:\/|$)/.test(entry) || /[\0\n\r]/.test(entry)
}

// 이전 배포의 파일 목록. read-files 는 매니페스트가 없거나 손상되어도 빈 목록으로 성공하므로 먼저 직접 확인한다.
function readPreviousFiles() {
  const path = join(ROOT, MANIFEST)
  let raw
  try {
    const state = inspect(MANIFEST)
    if (state === 'missing') return { reason: 'not found' }
    // 링크 너머의 매니페스트는 이 저장소의 배포 기록이 아닐 수 있다.
    if (state !== 'file') return { reason: 'not a regular file' }
    raw = readFileSync(path, 'utf8')
  } catch (error) {
    if (!error.code) throw error
    return { reason: `cannot be read (${error.code})` }
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return { reason: 'not valid JSON' }
  }
  if (!Array.isArray(data?.files)) return { reason: '"files" is not an array' }
  const invalid = data.files.findIndex((entry) => typeof entry !== 'string' || isSuspicious(entry))
  if (invalid !== -1) return { reason: `invalid entry in "files" (index ${invalid})` }
  return runHelper('read-files', path)
}

// 루트의 경로를 링크를 따라가지 않고 판정한다. ENOENT 가 아닌 오류는 던진다.
// blocked: 상위 경로가 링크이거나 폴더가 아니다 / other: 링크 등 파일도 폴더도 아니다
function inspect(rel) {
  const parts = rel.split('/')
  let path = ROOT
  for (const [index, part] of parts.entries()) {
    path = join(path, part)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) return 'missing'
    if (index < parts.length - 1) {
      if (!stat.isDirectory()) return 'blocked'
    } else if (stat.isFile()) {
      return 'file'
    } else {
      return stat.isDirectory() ? 'directory' : 'other'
    }
  }
}

function readCopy(rel) {
  const path = join(ROOT, rel)
  try {
    return { content: readFileSync(path), executable: lstatSync(path).mode & 0o111 }
  } catch (error) {
    throw Object.assign(error, { rel })
  }
}

// src/ 에 있는 경로의 차이. 같으면 null.
function compareSource(rel) {
  const state = inspect(rel)
  if (state === 'missing') return { kind: 'missing', path: rel, notRegular: false }
  if (state !== 'file') return { kind: 'changed', path: rel, notRegular: true }
  const source = readCopy(`src/${rel}`)
  const copy = readCopy(rel)
  const same = source.executable === copy.executable && source.content.equals(copy.content)
  return same ? null : { kind: 'changed', path: rel, notRegular: false }
}

// src/ 에 없고 이전 매니페스트에 있는 경로의 차이. 상위가 링크이면 그 너머는 사본이 아니므로 알리지 않는다.
function compareLeftover(rel) {
  const state = inspect(rel)
  if (state !== 'file' && state !== 'other') return null
  return { kind: 'leftover', path: rel, notRegular: state === 'other' }
}

function compareAll(paths, compare) {
  const drift = []
  const unchecked = []
  for (const path of paths) {
    try {
      const found = compare(path)
      if (found) drift.push(found)
    } catch (error) {
      if (!error.code) throw error
      unchecked.push({ path: error.rel ?? path, reason: `cannot be read (${error.code})` })
    }
  }
  return { drift, unchecked }
}

function findDrift() {
  const source = runHelper('list-src', join(ROOT, 'src'))
  if (source.reason) return { drift: [], unchecked: [{ path: 'src/', reason: source.reason }] }
  const previous = readPreviousFiles()
  const known = new Set(source.paths)
  const current = compareAll(source.paths, compareSource)
  // read-files 는 매니페스트의 중복을 그대로 낸다.
  const removed = [...new Set(previous.paths ?? [])].filter((path) => !known.has(path))
  const old = compareAll(removed, compareLeftover)
  // 매니페스트를 맨 앞에 둔다. 개수 제한에 걸려도 훅이 매니페스트 문제를 알 수 있어야 한다.
  const manifest = previous.reason ? [{ path: MANIFEST, reason: previous.reason }] : []
  return {
    drift: [...current.drift, ...old.drift],
    unchecked: [...manifest, ...current.unchecked, ...old.unchecked],
  }
}

// 이름과 이유에 든 제어 문자와 보이지 않는 글자를 터미널과 모델에 그대로 내지 않는다.
const printable = (text) => text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu, '?')

function summarize({ drift, unchecked }) {
  const count = (kind) => drift.filter((item) => item.kind === kind).length
  // self-sync 로 고쳐지지 않을 수 있는 경로를 먼저 보여 준다.
  const ordered = [...drift.filter((item) => item.notRegular), ...drift.filter((item) => !item.notRegular)]
  return {
    drift: {
      total: drift.length,
      ...Object.fromEntries(KINDS.map((kind) => [kind, count(kind)])),
      examples: ordered.slice(0, MAX_DRIFT_EXAMPLES).map((item) => ({ ...item, path: printable(item.path) })),
    },
    unchecked: {
      total: unchecked.length,
      examples: unchecked
        .slice(0, MAX_UNCHECKED_EXAMPLES)
        .map(({ path, reason }) => ({ path: printable(path), reason: printable(reason) })),
    },
  }
}

const more = ({ total, examples }) => (total > examples.length ? [`  ... and ${total - examples.length} more`] : [])

function formatText({ drift, unchecked }) {
  if (drift.total === 0 && unchecked.total === 0) return 'Root copies match src/.'
  const lines = []
  if (drift.total > 0) {
    const counts = KINDS.map((kind) => `${kind}: ${drift[kind]}`).join(', ')
    lines.push(`${drift.total} root path(s) differ from src/ (${counts})`)
    for (const { kind, path, notRegular } of drift.examples) {
      lines.push(`  ${kind}: ${path}${notRegular ? ' (not a regular file)' : ''}`)
    }
    lines.push(...more(drift))
    lines.push(`To sync, ${SYNC_HINT}`)
    if (drift.examples.some((item) => item.notRegular)) {
      lines.push('If a path that is not a regular file remains after the sync, check it yourself.')
    }
  }
  if (unchecked.total > 0) {
    lines.push(`${unchecked.total} item(s) could not be checked`)
    for (const { path, reason } of unchecked.examples) lines.push(`  ${path}: ${reason}`)
    lines.push(...more(unchecked))
    if (unchecked.examples.some((item) => item.path === MANIFEST)) {
      if (drift.total === 0) lines.push(`To recreate the manifest, ${SYNC_HINT}`)
      lines.push(LEFTOVER_WARNING)
    }
  }
  return lines.join('\n')
}

function main(args) {
  if (args.some((arg) => arg !== '--json')) throw new Error(`unknown argument\n${USAGE}`)
  const summary = summarize(findDrift())
  process.stdout.write(`${args.length > 0 ? JSON.stringify(summary) : formatText(summary)}\n`)
  if (summary.drift.total > 0) return 1
  return summary.unchecked.total > 0 ? 2 : 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  process.stderr.write(`check-root-drift: ${error.message}\n`)
  process.exitCode = 2
}
