#!/usr/bin/env node
// check-skill-versions.mjs — stack 스킬의 출처 표를 읽어 낡은 스킬을 알린다. 파일을 바꾸지 않는다.
//
// Usage: node scripts/check-skill-versions.mjs [--offline]
//
//   invalid    출처 표가 없거나 형식이 틀렸다
//   outdated   최신 버전의 주 버전이 더 높다. 0.x 는 부 버전으로 비교한다
//   stale      확인한 지 90일이 넘었다
//   unchecked  레지스트리에서 최신 버전을 알아내지 못했다
//
// --offline 은 invalid 만 찾는다. CI 가 쓴다. 새 버전이나 네트워크 때문에 무관한 PR 이 실패하지 않는다.
// 종료 코드: 0 문제없음 / 1 invalid·outdated·stale 이 있음 / 2 그 밖에 unchecked 만 있음, 또는 오류
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), '../src/.claude/skills')
const USAGE = 'Usage: node scripts/check-skill-versions.mjs [--offline]'
// 특정 도구의 버전에 묶이지 않는 스킬
const EXCLUDED = new Set(['stack-prompt'])
const COLUMNS = ['Kind', 'Name', 'Version', 'Checked', 'Source']
const MAX_AGE_DAYS = 90
const TIMEOUT_MS = 10_000
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

const KINDS = {
  npm: {
    name: /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/,
    version: /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/,
    url: (name) => `https://registry.npmjs.org/${encodeURIComponent(name)}/latest`,
    latest: (body) => body?.version,
  },
  pypi: {
    name: /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/,
    version: /^\d+(?:\.\d+)+(?:(?:a|b|rc)\d+)?(?:\.post\d+)?$/,
    // 정규화하지 않은 이름은 다른 주소로 넘어간다 (PEP 503)
    url: (name) => `https://pypi.org/pypi/${encodeURIComponent(name.toLowerCase().replace(/[-_.]+/g, '-'))}/json`,
    latest: (body) => body?.info?.version,
  },
  // 레지스트리로 비교할 수 없는 것: 모델 목록, 런타임, Docker 이미지
  doc: { name: /\S/, version: /^-$/ },
}

const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10)

function isDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const ms = Date.parse(text)
  return !Number.isNaN(ms) && isoDate(ms) === text
}

// "| a | b |" 의 칸. 표의 행이 아니면 null.
function cells(line) {
  const text = line.trim()
  return text.length > 1 && text.startsWith('|') && text.endsWith('|')
    ? text.slice(1, -1).split('|').map((cell) => cell.trim())
    : null
}

// 코드 블록의 줄을 빈 줄로 바꾼다. 예시로 든 표와 제목을 진짜로 읽지 않는다.
function withoutCodeBlocks(lines) {
  let fence = null
  return lines.map((line) => {
    const mark = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(line)
    if (!fence) {
      if (mark) fence = mark[1]
      return mark ? '' : line
    }
    if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && mark[2].trim() === '') fence = null
    return ''
  })
}

function rowProblem([kind, name, version, checked, source]) {
  if (!Object.hasOwn(KINDS, kind)) return `Kind must be npm, pypi, or doc: "${kind}"`
  if (!KINDS[kind].name.test(name)) return `Name is not a valid ${kind} name: "${name}"`
  if (!KINDS[kind].version.test(version)) {
    return `Version of ${kind} ${name} must be ${kind === 'doc' ? '"-"' : 'an exact version'}: "${version}"`
  }
  if (!isDate(checked)) return `Checked of ${kind} ${name} must be a YYYY-MM-DD date: "${checked}"`
  // 어느 시간대에서 적은 오늘 날짜도 미래로 보지 않는다. 가장 이른 시간대는 UTC+14 다.
  if (checked > isoDate(Date.now() + 14 * HOUR_MS)) return `Checked of ${kind} ${name} is in the future: ${checked}`
  if (!/^https:\/\/\S+$/.test(source)) return `Source of ${kind} ${name} must be an https URL: "${source}"`
  return null
}

// SKILL.md 의 출처 표. 형식이 맞는 행은 rows, 틀린 점은 problems 에 담는다.
function parseSources(text) {
  const lines = withoutCodeBlocks(text.split(/\r?\n/))
  const starts = lines.flatMap((line, index) => (/^## Sources\s*$/.test(line) ? [index] : []))
  if (starts.length === 0) return { rows: [], problems: ['no "## Sources" section'] }
  if (starts.length > 1) return { rows: [], problems: ['more than one "## Sources" section'] }
  const section = lines.slice(starts[0] + 1)
  if (section.some((line) => /^#{1,2} /.test(line))) return { rows: [], problems: ['"## Sources" must be the last section'] }

  const first = section.findIndex((line) => line.trim() !== '')
  const header = cells(section[first] ?? '')
  const divider = cells(section[first + 1] ?? '')
  if (header?.join('|') !== COLUMNS.join('|') || divider?.length !== COLUMNS.length || !divider.every((cell) => /^:?-+:?$/.test(cell))) {
    return { rows: [], problems: [`the table header must be | ${COLUMNS.join(' | ')} |`] }
  }
  const body = section.slice(first + 2)
  const end = body.findIndex((line) => !line.trim().startsWith('|'))
  const tableLines = end === -1 ? body : body.slice(0, end)
  const rest = end === -1 ? [] : body.slice(end)
  if (tableLines.length === 0) return { rows: [], problems: ['the table has no rows'] }

  const checked = tableLines.map((line) => {
    const row = cells(line)
    if (row?.length !== COLUMNS.length) return { problem: `a row must have ${COLUMNS.length} columns: ${line.trim()}` }
    const [kind, name, version, date] = row
    return { problem: rowProblem(row), row: { kind, name, version, checked: date } }
  })
  // 표에 바로 이어진 줄은 "|" 가 없어도 화면에 행으로 보이므로 Not verified 도 빈 줄 뒤에만 둔다.
  const stray = rest
    .filter((line, index) => line.trim() !== '' && (index === 0 || !line.startsWith('Not verified:')))
    .map((line) => `a line is outside the table: ${line.trim()}`)
  return {
    rows: checked.filter((item) => !item.problem).map((item) => item.row),
    problems: [...checked.flatMap((item) => item.problem ?? []), ...stray],
  }
}

function readSkill(name) {
  try {
    return { name, ...parseSources(readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')) }
  } catch (error) {
    if (!error.code) throw error
    return { name, rows: [], problems: [`SKILL.md cannot be read (${error.code})`] }
  }
}

function readSkills() {
  const names = readdirSync(SKILLS, { withFileTypes: true })
    .filter((entry) => entry.name.startsWith('stack-') && !entry.isFile() && !EXCLUDED.has(entry.name))
    .map((entry) => entry.name)
    .sort()
  if (names.length === 0) throw new Error(`no stack skills in ${SKILLS}`)
  return names.map(readSkill)
}

// 최신 버전 { version } 또는 알아내지 못한 이유 { reason }
async function lookUp({ kind, name }) {
  const { url, latest, version } = KINDS[kind]
  try {
    const response = await fetch(url(name), { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) return { reason: `HTTP ${response.status}` }
    const found = latest(await response.json())
    return typeof found === 'string' && version.test(found) ? { version: found } : { reason: 'unexpected response' }
  } catch (error) {
    return { reason: error.cause?.code ?? error.message }
  }
}

function isOutdated(current, latest) {
  const [major, minor] = current.split('.', 2).map((part) => Number.parseInt(part, 10))
  const [latestMajor, latestMinor] = latest.split('.', 2).map((part) => Number.parseInt(part, 10))
  return latestMajor > major || (major === 0 && latestMinor > minor)
}

function compareRow({ kind, name, version, checked }, latest) {
  const found = []
  if (latest?.reason) found.push({ verdict: 'unchecked', reason: `${kind} ${name}: ${latest.reason}` })
  if (latest?.version && isOutdated(version, latest.version)) {
    found.push({ verdict: 'outdated', reason: `${kind} ${name} ${version}, latest is ${latest.version}` })
  }
  const days = Math.round((Date.parse(isoDate(Date.now())) - Date.parse(checked)) / DAY_MS)
  if (days > MAX_AGE_DAYS) {
    found.push({ verdict: 'stale', reason: `${kind} ${name} was checked ${days} days ago (${checked})` })
  }
  return found
}

async function compareSkills(skills) {
  const key = ({ kind, name }) => `${kind} ${name}`
  const packages = new Map(skills.flatMap(({ rows }) => rows.filter((row) => row.kind !== 'doc').map((row) => [key(row), row])))
  const latest = new Map(await Promise.all([...packages].map(async ([id, row]) => [id, await lookUp(row)])))
  return skills.flatMap(({ name, rows }) =>
    rows.flatMap((row) => compareRow(row, latest.get(key(row))).map((item) => ({ skill: name, ...item }))),
  )
}

// 표와 응답에 든 제어 문자와 보이지 않는 글자를 터미널에 그대로 내지 않는다.
const printable = (text) => text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu, '?')

async function main(args) {
  if (args.some((arg) => arg !== '--offline')) throw new Error(`unknown argument\n${USAGE}`)
  const skills = readSkills()
  const invalid = skills.flatMap(({ name, problems }) =>
    problems.map((reason) => ({ skill: name, verdict: 'invalid', reason })),
  )
  const found = [...invalid, ...(args.length > 0 ? [] : await compareSkills(skills))].sort((a, b) =>
    a.skill < b.skill ? -1 : Number(a.skill > b.skill),
  )
  const lines = found.map(({ skill, verdict, reason }) => printable(`${skill}: ${verdict}: ${reason}`))
  process.stdout.write(`${lines.join('\n') || `${skills.length} skill(s) checked, no problems found.`}\n`)
  if (found.length === 0) return 0
  return found.every(({ verdict }) => verdict === 'unchecked') ? 2 : 1
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  process.stderr.write(`check-skill-versions: ${error.message}\n`)
  process.exitCode = 2
}
