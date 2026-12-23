// agent-command-safety.test.js — Bash를 쓰는 에이전트에 명령 안전 기준이 있는지 검사한다.
// 기준의 전체 내용은 .claude/rules/common/command-safety.md 에 있고, 에이전트에는 아래 고정 문장이 그대로 있어야 한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const AGENTS_DIR = '.claude/agents'
const RULE_FILE = '.claude/rules/common/command-safety.md'
const SECTION = '## Command Safety'
const CORE_BAN =
  'Do not change anything outside the repository, except for new temporary files and files that a tool adds or updates in its own shared cache and logs during a project install, `pnpm dlx`, an existing check or build command, or a report-only dependency audit (`npm audit`, `pnpm audit`, without `fix` or `--fix`): no installing, removing, or updating packages in global or shared environments, no clearing shared stores or caches, and no changing user configuration.'
const RULE_LOAD = 'Load `.claude/rules/common/command-safety.md` and follow its process.'
const REVIEWER_BAN =
  "Do not change the files or git state of the original working tree either, except for git-ignored output written by the project's existing check commands (tests, type check, lint); run any other command that writes files, apart from a report-only dependency audit, only in an isolated copy."
const REVIEWERS = new Set(['code-reviewer.md', 'security-reviewer.md'])

const MISSING = {
  section: `'${SECTION}' 절`,
  coreBan: '핵심 금지 문장',
  ruleLoad: '규칙 읽기 문장',
  reviewerBan: '리뷰어 추가 문장',
  ruleFile: '규칙 파일',
}

function readText(path) {
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
}

// frontmatter의 tools 값. 다음 최상위 키 앞까지의 YAML 목록(빈 줄·주석 포함)도 읽고, tools가 없으면 null이다.
function toolsValue(text) {
  const frontmatter = text.match(/^---\n([\s\S]*?)\n---(\n|$)/)?.[1] ?? ''
  return frontmatter.match(/^tools:(.*(?:\n(?![^\s#-]).*)*)/m)?.[1] ?? null
}

// 목록 기호와 YAML의 빈 값은 도구 이름이 아니다.
const NOT_TOOL_NAMES = new Set(['', '-', '~', 'null'])

// tools가 없거나 비었거나 *이면 모든 도구를 쓰므로 Bash도 쓴다.
function usesBash(text) {
  const names = (toolsValue(text) ?? '')
    .replace(/\([^)\n]*\)/g, '')
    .replace(/(^|\s)#.*$/gm, '')
    .split(/[\s,[\]"']+/)
    .filter(name => !NOT_TOOL_NAMES.has(name))
  return names.length === 0 || names.includes('Bash') || names.includes('*')
}

function bashAgentFiles(treeRoot) {
  const dir = join(treeRoot, AGENTS_DIR)
  return readdirSync(dir)
    .filter(name => name.endsWith('.md') && usesBash(readText(join(dir, name))))
    .sort()
}

// 절의 줄 목록. 다음 1~2단계 제목 앞에서 끝나고, 절이 없으면 null이다.
function sectionLines(text) {
  const lines = text.split('\n')
  const start = lines.indexOf(SECTION)
  if (start === -1) return null
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(line => /^#{1,2} /.test(line))
  return end === -1 ? rest : rest.slice(0, end)
}

function missingInAgent(name, text) {
  const lines = sectionLines(text)
  if (!lines) return [MISSING.section]
  const required = [
    [CORE_BAN, MISSING.coreBan],
    [RULE_LOAD, MISSING.ruleLoad],
    ...(REVIEWERS.has(name) ? [[REVIEWER_BAN, MISSING.reviewerBan]] : []),
  ]
  return required.filter(([sentence]) => !lines.includes(sentence)).map(([, label]) => label)
}

// 루트 폴더를 받아 '<파일>: <빠진 것>' 목록을 돌려준다.
function findMissing(treeRoot) {
  const ruleFile = existsSync(join(treeRoot, RULE_FILE)) ? [] : [`${RULE_FILE}: ${MISSING.ruleFile}`]
  const agents = bashAgentFiles(treeRoot).flatMap(name =>
    missingInAgent(name, readText(join(treeRoot, AGENTS_DIR, name))).map(label => `${AGENTS_DIR}/${name}: ${label}`),
  )
  return [...ruleFile, ...agents]
}

let root

function write(rel, content) {
  const abs = join(root, rel)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content, 'utf8')
}

function agent({ tools = 'tools: Read, Bash', section = SECTION, lines = [CORE_BAN, RULE_LOAD], after = '' } = {}) {
  const frontmatter = ['---', 'version: 1', 'name: demo', ...(tools ? [tools] : []), 'model: opus', '---'].join('\n')
  const body = section ? `${section}\n\n${lines.join('\n\n')}\n` : ''
  return `${frontmatter}\n\nDemo agent.\n\n## Language\n\nText.\n\n${body}\n## Role\n\nText.\n${after}`
}

const without = (...removed) => [CORE_BAN, REVIEWER_BAN, RULE_LOAD].filter(line => !removed.includes(line))
const at = name => `${AGENTS_DIR}/${name}`

describe('에이전트의 명령 안전 기준 검사', () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'agent-command-safety-'))
    write(RULE_FILE, '---\nversion: 1\n---\n# Command Safety\n')
    write(at('builder.md'), agent())
    write(at('code-reviewer.md'), agent({ lines: without() }))
    write(at('security-reviewer.md'), agent({ lines: without() }))
    write(at('planner.md'), agent({ tools: 'tools: Read, Grep', section: null }))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  test('모두 있으면 빈 목록을 돌려주고 Bash를 쓰는 에이전트만 대상으로 한다', () => {
    assert.deepEqual(findMissing(root), [])
    assert.deepEqual(bashAgentFiles(root), ['builder.md', 'code-reviewer.md', 'security-reviewer.md'])
  })

  const omissions = [
    ['절', 'builder.md', { section: null }, MISSING.section],
    ['핵심 금지', 'builder.md', { lines: [RULE_LOAD] }, MISSING.coreBan],
    ['규칙 읽기', 'builder.md', { lines: [CORE_BAN] }, MISSING.ruleLoad],
    ['code-reviewer의 추가 문장', 'code-reviewer.md', { lines: without(REVIEWER_BAN) }, MISSING.reviewerBan],
    ['security-reviewer의 추가 문장', 'security-reviewer.md', { lines: without(REVIEWER_BAN) }, MISSING.reviewerBan],
  ]
  for (const [label, file, options, missing] of omissions) {
    test(`${label} 누락: 그 항목 하나만 보고한다`, () => {
      write(at(file), agent(options))
      assert.deepEqual(findMissing(root), [`${at(file)}: ${missing}`])
    })
  }

  test('규칙 파일이 없으면 그 항목 하나만 보고한다', () => {
    rmSync(join(root, RULE_FILE))
    assert.deepEqual(findMissing(root), [`${RULE_FILE}: ${MISSING.ruleFile}`])
  })

  test('문장이 다른 절에만 있으면 누락으로 보고한다', () => {
    write(at('builder.md'), agent({ lines: [RULE_LOAD], after: `\n## Notes\n\n${CORE_BAN}\n` }))
    assert.deepEqual(findMissing(root), [`${at('builder.md')}: ${MISSING.coreBan}`])
  })

  test('문장의 일부만 있으면 누락으로 보고한다', () => {
    write(at('builder.md'), agent({ lines: [CORE_BAN.slice(0, 60), RULE_LOAD] }))
    assert.deepEqual(findMissing(root), [`${at('builder.md')}: ${MISSING.coreBan}`])
  })

  test('문장 앞에 다른 글자가 붙으면 누락으로 보고한다', () => {
    write(at('builder.md'), agent({ lines: [`Example: ${CORE_BAN}`, RULE_LOAD] }))
    assert.deepEqual(findMissing(root), [`${at('builder.md')}: ${MISSING.coreBan}`])
  })

  const checkedTools = [
    ['한 줄 목록', 'tools: Read, Bash, Grep'],
    ['대괄호 목록', 'tools: [Read, "Bash"]'],
    ['YAML 목록', 'tools:\n  - Read\n  - Bash'],
    ['들여쓰지 않은 YAML 목록', 'tools:\n- Read\n- Bash'],
    ['빈 줄이 낀 YAML 목록', 'tools:\n  - Read\n\n  - Bash'],
    ['주석이 낀 YAML 목록', 'tools:\n  - Read\n# 실행 도구\n  - Bash'],
    ['한 줄 Bash(...)', 'tools: Read, Bash(git diff:*)'],
    ['YAML 목록의 Bash(...)', 'tools:\n  - Read\n  - Bash(git log:*, git diff:*)'],
    ['괄호 안에 #이 있는 Bash(...)', 'tools: Read, Bash(git commit -m "fix #1")'],
    ['닫히지 않은 괄호가 있는 주석 뒤의 Bash(...)', 'tools:\n  - Read # 읽기 (전용\n  - Bash(git log:*)'],
    ['모든 도구(*)', 'tools: "*"'],
    ['값이 null', 'tools: null'],
    ['값 없이 주석만 있음', 'tools: # 모두 허용'],
    ['tools 없음', null],
  ]
  for (const [label, tools] of checkedTools) {
    test(`이름을 모르는 새 에이전트도 절이 없으면 보고한다: ${label}`, () => {
      write(at('brand-new.md'), agent({ tools, section: null }))
      assert.deepEqual(findMissing(root), [`${at('brand-new.md')}: ${MISSING.section}`])
    })
  }

  const ignoredTools = [
    ['한 줄 목록', 'tools: Read, Grep'],
    ['YAML 목록', 'tools:\n  - Read\n  - Grep'],
    ['들여쓰지 않은 YAML 목록', 'tools:\n- Read\n- Grep'],
    ['주석에만 Bash가 있음', 'tools: Read, Grep # Bash 제외'],
    ['이름이 비슷한 도구', 'tools: Read, BashOutput'],
  ]
  for (const [label, tools] of ignoredTools) {
    test(`Bash가 없는 에이전트는 보고하지 않는다: ${label}`, () => {
      write(at('reader.md'), agent({ tools, section: null }))
      assert.deepEqual(findMissing(root), [])
    })
  }
})

// 하네스 원본 저장소(상위에 scripts/deploy-harness.sh가 있는 src/)에서만 실행한다.
// 이 파일도 배포되므로, 대상 프로젝트가 직접 만든 에이전트는 검사하지 않는다.
const TREE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const IS_HARNESS_SOURCE = existsSync(join(TREE_ROOT, '..', 'scripts', 'deploy-harness.sh')) && basename(TREE_ROOT) === 'src'

test('실제 하네스 트리의 에이전트에 빠진 기준이 없다', { skip: !IS_HARNESS_SOURCE }, () => {
  assert.ok(bashAgentFiles(TREE_ROOT).length > 0, 'Bash를 쓰는 에이전트를 찾지 못했다')
  assert.deepEqual(findMissing(TREE_ROOT), [])
})
