#!/usr/bin/env node
/**
 * PreToolUse 훅(Bash): PR 병합을 토픽 브랜치(`feature/*`)로 가는 PR에만 허용한다.
 *
 * 병렬 Story 워커의 PR을 토픽 브랜치에 squash 병합하는 오케스트레이션은 허용하고,
 * develop·main 등 기준 브랜치로 가는 병합은 막는다. 판정은 fail-closed다 — 명령을 해석하지
 * 못하거나 PR base를 조회하지 못하면 거부한다.
 *
 * 규칙:
 * - 실행 세그먼트의 `gh api`가 병합 엔드포인트(`pulls/<n>/merge`·`merges`)에 쓰기 요청(GET이 아닌 메서드나
 *   필드 지정)을 보내거나, GraphQL 병합 mutation(`mergePullRequest`·`enablePullRequestAutoMerge`·`mergeBranch`)을
 *   보내거나, GraphQL 질의를 파일·stdin에서 읽으면 거부한다.
 * - 병합을 언급만 하는 명령(echo·grep·주석·커밋 메시지)은 검사하지 않는다. 다만 언급과 함께 명령 치환·서브셸·
 *   래퍼(bash·eval·xargs·env·timeout·인터프리터 등)가 있으면 실행 여부를 알 수 없으므로 거부한다.
 * - heredoc 본문과 큰따옴표 안 `$(cat <<'X' … X)` 본문은 데이터로 읽는다. 본문이 병합을 언급하면 명령의 모든
 *   세그먼트가 데이터를 받기만 하는 명령(cat·git·gh·echo 등)일 때만 통과시킨다.
 * - 실제로 실행되는 `gh pr merge`는 첫 세그먼트의 첫 단어로 오는 단독 명령(연결 연산자·리다이렉션·변수 접두·
 *   셸 키워드·접두 명령 없음)이어야 하고 PR을 명시해야 한다. 단어는 따옴표·백슬래시·경로를 풀어 비교한다.
 * - `gh pr view`로 조회한 base가 `feature/`로 시작할 때만 통과시킨다(통과 시 결정을 내지 않아 기존 권한 흐름을 따른다).
 * - 래퍼·heredoc 검사는 목록 항목(파이프라인) 단위다 — `&&`·`;`·줄바꿈으로 나뉜 다른 항목의 명령은 그 항목이
 *   병합을 언급할 때만 본다.
 * - 한계: `gh` alias, 스크립트 파일 안의 호출, git이 셸을 실행하는 형태(`git rebase -x`·`!` alias),
 *   ANSI-C 따옴표(`$'\x67h'`)로 만든 단어는 보지 못한다.
 */

import { execFileSync } from 'node:child_process'
import { isEntryPoint, readHookInput } from './lib/hook-io.js'

const ALLOWED_BASE = /^feature\/[A-Za-z0-9._/-]+$/
// 하이픈 단어(`pr-merge-guard`)는 언급으로 보지 않는다
const PR_MERGE_MENTION = /\bgh\b(?!-)[\s\S]*\bpr\b(?!-)[\s\S]*\bmerge\b(?!-)/
const API_MENTION = /\bgh\b[\s\S]*\bapi\b/
const API_MERGE_PATH = /\/merges?(?![A-Za-z0-9_-])/
const API_MERGE_MUTATION = /\b(?:mergePullRequest|enablePullRequestAutoMerge|mergeBranch)\b/
const GRAPHQL_ENDPOINT = /(?:^|\/)graphql\/?$/
// `$(cat <<'X'` 또는 `$(cat <<"X"` — 본문이 리터럴인 치환의 시작
const LITERAL_CAT_HEREDOC = /\$\(\s*cat\s+<<(-?)\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\2[ \t]*\n/y
const SUBST_CLOSE = /\s*\)/y
const DOUBLE_QUOTE_ESCAPABLE = new Set(['$', '`', '"', '\\', '\n'])
const WORD_END = /[\s;&|<>()]/
// 다음 토큰을 값으로 받는 `gh pr merge` 옵션
const OPTIONS_WITH_VALUE = new Set([
  '-R',
  '--repo',
  '-t',
  '--subject',
  '-b',
  '--body',
  '-F',
  '--body-file',
  '-A',
  '--author-email',
  '--match-head-commit',
])
// 다음 토큰을 값으로 받는 `gh api` 옵션과, 그중 요청 본문을 만드는 옵션
const API_OPTIONS_WITH_VALUE = new Set([
  '-X',
  '--method',
  '-H',
  '--header',
  '-f',
  '--raw-field',
  '-F',
  '--field',
  '--input',
  '-q',
  '--jq',
  '-t',
  '--template',
  '-p',
  '--preview',
  '--hostname',
  '--cache',
])
const API_BODY_OPTIONS = new Set(['-f', '--raw-field', '-F', '--field', '--input'])
const SEGMENT_BREAK = new Set([';', '&', '|'])
const REDIRECT = new Set(['<', '>'])
// 명령 단어 앞에 올 수 있는 셸 키워드
const SHELL_KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '{', '}', '!', 'time', 'coproc'])
// 다른 명령이나 코드를 실행하는 래퍼·인터프리터 — 병합 언급과 함께 나오면 해석하지 않고 거부한다
const WRAPPERS = new Set([
  'bash',
  'sh',
  'zsh',
  'dash',
  'ksh',
  'fish',
  'eval',
  'xargs',
  'env',
  'sudo',
  'exec',
  'command',
  'nohup',
  'time',
  'timeout',
  'nice',
  'stdbuf',
  'caffeinate',
  'parallel',
  'watch',
  'script',
  'source',
  '.',
  'python',
  'python3',
  'node',
  'deno',
  'bun',
  'perl',
  'ruby',
  'osascript',
  'awk',
  'gawk',
])
// heredoc·리터럴 본문을 데이터로만 받는 명령
const DATA_SINKS = new Set([
  'cat',
  'tee',
  'git',
  'gh',
  'echo',
  'printf',
  'grep',
  'rg',
  'head',
  'tail',
  'wc',
  'pbcopy',
  'sed',
  'jq',
  'sort',
  'uniq',
  'diff',
  'cut',
  'tr',
  'column',
  'base64',
])
// 값을 붙여 쓸 수 있는 `gh pr merge` 짧은 옵션 — 붙은 값 안의 R은 -R이 아니다
const SHORT_VALUE_OPTIONS = new Set(['t', 'b', 'F', 'A'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

/** `start`부터 delimiter 줄까지를 heredoc 본문으로 읽는다. end는 delimiter 줄 다음 위치. */
function readHeredocBody(command, start, delimiter, stripTabs) {
  let pos = start
  while (pos < command.length) {
    const nl = command.indexOf('\n', pos)
    const next = nl === -1 ? command.length : nl + 1
    const line = command.slice(pos, nl === -1 ? command.length : nl)
    if ((stripTabs ? line.replace(/^\t+/, '') : line) === delimiter) return { body: command.slice(start, pos), end: next }
    pos = next
  }
  return { body: command.slice(start), end: command.length }
}

/** `i`(`$` 위치)에서 `$(cat <<'X' … X)`가 시작하면 본문과 `)` 다음 위치를, 아니면 null. */
function matchLiteralCatHeredoc(command, i) {
  LITERAL_CAT_HEREDOC.lastIndex = i
  const m = LITERAL_CAT_HEREDOC.exec(command)
  if (m === null) return null
  const { body, end } = readHeredocBody(command, LITERAL_CAT_HEREDOC.lastIndex, m[3], m[1] === '-')
  SUBST_CLOSE.lastIndex = end
  if (!SUBST_CLOSE.test(command)) return null
  return { body: body.replace(/\n+$/, ''), end: SUBST_CLOSE.lastIndex }
}

/** `i`(`<<` 위치)의 heredoc 연산자를 읽는다. delimiter가 없거나 따옴표가 닫히지 않으면 null. */
function readHeredocOperator(command, i) {
  let pos = i + 2
  const stripTabs = command[pos] === '-'
  if (stripTabs) pos += 1
  while (command[pos] === ' ' || command[pos] === '\t') pos += 1
  let delimiter = ''
  let quoted = false
  let q = null
  for (; pos < command.length; pos += 1) {
    const ch = command[pos]
    if (q) {
      if (ch === q) q = null
      else delimiter += ch
    } else if (ch === "'" || ch === '"') {
      q = ch
      quoted = true
    } else if (ch === '\\') {
      quoted = true
    } else if (WORD_END.test(ch)) {
      break
    } else {
      delimiter += ch
    }
  }
  if (q || delimiter === '') return null
  return { delimiter, quoted, stripTabs, end: pos }
}

/**
 * 단순 셸 분리. 따옴표 밖의 `;`·`&`·`|`·줄바꿈으로 세그먼트를 나누고 각 세그먼트를 토큰 배열로 돌려준다.
 * 따옴표를 벗기고 백슬래시 이스케이프를 풀며, 단어 시작의 `#`부터 줄 끝은 주석으로 버린다.
 * items[s]는 세그먼트 s가 속한 목록 항목 번호다 — 파이프(`|`·`|&`)로 이은 세그먼트는 같은 번호, `;`·`&`·`&&`·`||`·
 * 줄바꿈으로 나뉘면 다른 번호.
 * heredoc 본문과 큰따옴표 안 `$(cat <<'X' … X)` 본문은 세그먼트로 보지 않고 bodies에 `{ text, item }`(item은 본문을
 * 받는 목록 항목)으로 모은다(후자는 토큰에도 넣는다).
 * 따옴표 없는 delimiter 본문에 치환이 있거나, 그 밖의 명령 치환(`$(`·백틱)·서브셸 괄호가 있으면 hasSubst,
 * 리다이렉션이 있으면 hasRedir를 켠다. 닫히지 않은 따옴표나 delimiter 없는 heredoc이면 null.
 */
export function splitShell(command) {
  const segments = []
  const items = []
  let item = 0
  let bodies = []
  let tokens = []
  let current = ''
  let quote = null
  let inToken = false
  let hasSubst = false
  let hasRedir = false
  let heredocs = []
  const endToken = () => {
    if (inToken) tokens.push(current)
    current = ''
    inToken = false
  }
  const endSegment = () => {
    endToken()
    if (tokens.length > 0) {
      segments.push(tokens)
      items.push(item)
    }
    tokens = []
  }
  const endItem = () => {
    endSegment()
    item += 1
  }
  const consumeHeredocs = (start) => {
    let pos = start
    for (const op of heredocs) {
      const { body, end } = readHeredocBody(command, pos, op.delimiter, op.stripTabs)
      if (!op.quoted && /`|\$\(/.test(body)) hasSubst = true
      bodies = [...bodies, { text: body, item: op.item }]
      pos = end
    }
    heredocs = []
    return pos
  }
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]
    const next = command[i + 1]
    if (quote === '"' && ch === '$' && next === '(') {
      const literal = matchLiteralCatHeredoc(command, i)
      if (literal) {
        current += literal.body
        bodies = [...bodies, { text: literal.body, item }]
        i = literal.end - 1
        continue
      }
    }
    const opensSubst = ch === '`' || (ch === '$' && next === '(')
    if (quote === "'") {
      if (ch === "'") quote = null
      else current += ch
    } else if (quote === '"') {
      if (ch === '"') quote = null
      else if (ch === '\\' && DOUBLE_QUOTE_ESCAPABLE.has(next)) {
        if (next !== '\n') current += next
        i += 1
      } else {
        if (opensSubst) hasSubst = true
        current += ch
      }
    } else if (ch === '\\') {
      if (next !== undefined && next !== '\n') {
        current += next
        inToken = true
      }
      i += 1
    } else if (ch === '#' && !inToken) {
      const nl = command.indexOf('\n', i)
      i = (nl === -1 ? command.length : nl) - 1
    } else if (ch === '"' || ch === "'") {
      quote = ch
      inToken = true
    } else if (opensSubst || ch === '(' || ch === ')') {
      hasSubst = true
      endToken()
    } else if (ch === '\n') {
      endItem()
      if (heredocs.length > 0) i = consumeHeredocs(i + 1) - 1
    } else if (ch === '|' && next !== '|' && command[i - 1] !== '|') {
      // 파이프: 같은 목록 항목
      endSegment()
      if (next === '&') i += 1
    } else if (SEGMENT_BREAK.has(ch)) {
      endItem()
    } else if (ch === '<' && next === '<' && command[i + 2] !== '<' && command[i - 1] !== '<') {
      hasRedir = true
      endToken()
      const op = readHeredocOperator(command, i)
      if (op === null) return null
      heredocs = [...heredocs, { ...op, item }]
      i = op.end - 1
    } else if (REDIRECT.has(ch)) {
      hasRedir = true
      endToken()
    } else if (/\s/.test(ch)) {
      endToken()
    } else {
      current += ch
      inToken = true
    }
  }
  if (quote) return null
  endSegment()
  return { segments, items, hasSubst, hasRedir, bodies }
}

/** 세그먼트 토큰에서 앞쪽 변수 대입과 셸 키워드를 건너뛴 명령 단어 위치. */
function commandIndex(tokens) {
  let i = 0
  while (i < tokens.length && (ASSIGNMENT.test(tokens[i]) || SHELL_KEYWORDS.has(tokens[i]))) i += 1
  return i
}

function basename(token) {
  return (token ?? '').split('/').pop()
}

/** 경로를 뗀 명령 단어. */
function commandWord(tokens) {
  return basename(tokens[commandIndex(tokens)])
}

/** 세그먼트 안에서 `gh pr merge` 연속 토큰이 시작하는 위치. 없으면 -1. */
function prMergeIndex(tokens) {
  return tokens.findIndex((token, k) => basename(token) === 'gh' && tokens[k + 1] === 'pr' && tokens[k + 2] === 'merge')
}

function mentionsMerge(text) {
  const normalized = text.replace(/[\\'"]/g, '')
  return (
    PR_MERGE_MENTION.test(normalized) ||
    (API_MENTION.test(normalized) && (API_MERGE_PATH.test(normalized) || API_MERGE_MUTATION.test(normalized)))
  )
}

/** `gh api` 인자에서 엔드포인트·메서드·요청 본문 옵션 값을 뽑는다. */
function parseApiArgs(args) {
  let endpoint = null
  let method = null
  let bodyValues = []
  let hasBody = false
  for (let k = 0; k < args.length; k += 1) {
    const token = args[k]
    const eq = token.startsWith('--') ? token.indexOf('=') : -1
    const name = eq === -1 ? token : token.slice(0, eq)
    const hasValue = eq !== -1 || API_OPTIONS_WITH_VALUE.has(token)
    const value = eq !== -1 ? token.slice(eq + 1) : (args[k + 1] ?? '')
    if (hasValue && (name === '-X' || name === '--method')) method = value
    if (hasValue && API_BODY_OPTIONS.has(name)) {
      hasBody = true
      bodyValues = [...bodyValues, name === '--input' ? '@stdin-or-file' : value]
    }
    if (/^-X./.test(token)) method = token.slice(2)
    if (/^-[fF]./.test(token)) {
      // 붙여 쓴 필드(`-fbase=develop`)
      hasBody = true
      bodyValues = [...bodyValues, token.slice(2)]
    }
    if (eq === -1 && API_OPTIONS_WITH_VALUE.has(token)) k += 1
    else if (!token.startsWith('-') && endpoint === null) endpoint = token
  }
  return { endpoint, method, hasBody, bodyValues }
}

function isGraphqlEndpoint(endpoint) {
  return endpoint !== null && GRAPHQL_ENDPOINT.test(endpoint)
}

function isApiGraphqlInvocation(tokens) {
  const i = commandIndex(tokens)
  return commandWord(tokens) === 'gh' && tokens[i + 1] === 'api' && isGraphqlEndpoint(parseApiArgs(tokens.slice(i + 2)).endpoint)
}

function isApiMergeInvocation(tokens) {
  const i = commandIndex(tokens)
  if (commandWord(tokens) !== 'gh' || tokens[i + 1] !== 'api') return false
  const { endpoint, method, hasBody, bodyValues } = parseApiArgs(tokens.slice(i + 2))
  if (isGraphqlEndpoint(endpoint)) {
    return bodyValues.some((value) => API_MERGE_MUTATION.test(value) || /^(?:[^=]*=)?@/.test(value))
  }
  const writes = hasBody || (method !== null && method.toUpperCase() !== 'GET')
  return endpoint !== null && API_MERGE_PATH.test(endpoint) && writes
}

/** `gh <flags> pr merge`처럼 gh와 pr 사이에 다른 토큰이 있는 세그먼트. */
function hasFlagsBeforePrMerge(tokens) {
  const i = commandIndex(tokens)
  if (commandWord(tokens) !== 'gh') return false
  return tokens.some((token, k) => k > i + 1 && token === 'pr' && tokens[k + 1] === 'merge')
}

/**
 * 목록 항목 단위로 래퍼·heredoc 검사를 한다. 거부 사유 또는 null.
 * - 래퍼·인터프리터 세그먼트는 같은 항목(파이프라인 포함)이 병합을 언급하거나, 변수(`$`)를 인자로 받으면 거부한다.
 * - 병합을 언급하는 본문을 받는 항목은 모든 세그먼트가 데이터 명령이어야 한다.
 */
function checkListItems(segments, items, bodies) {
  const itemMentions = (item) => {
    const words = segments.filter((_, s) => items[s] === item).map((tokens) => tokens.join(' '))
    const texts = bodies.filter((body) => body.item === item).map((body) => body.text)
    return mentionsMerge([...words, ...texts].join('\n'))
  }
  const wrapperHit = segments.some(
    (tokens, s) => WRAPPERS.has(commandWord(tokens)) && (itemMentions(items[s]) || tokens.some((t) => t.includes('$'))),
  )
  if (wrapperHit) {
    return 'A PR merge may not run through a wrapper or interpreter (bash, eval, xargs, env, timeout, python, ...).'
  }
  const sinkMiss = bodies.some(
    (body) =>
      mentionsMerge(body.text) &&
      segments.some((tokens, s) => items[s] === body.item && !DATA_SINKS.has(commandWord(tokens))),
  )
  return sinkMiss ? 'A heredoc that mentions a PR merge may only feed data commands (cat, git, gh, echo, ...).' : null
}

function deny(reason) {
  return { kind: 'deny', reason }
}

/** 단독 `gh pr merge` 토큰에서 PR과 repo를 뽑는다. */
function parsePrMergeArgs(tokens) {
  let selector = null
  let repo = null
  for (let i = 3; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (token.startsWith('--') && token.includes('=')) {
      const [name, value] = token.split(/=(.*)/s)
      if (name === '--repo') repo = value
      continue
    }
    if (OPTIONS_WITH_VALUE.has(token)) {
      if (token === '-R' || token === '--repo') repo = tokens[i + 1] ?? null
      i += 1
      continue
    }
    if (token.startsWith('-R')) {
      repo = token.slice(2).replace(/^=/, '')
      continue
    }
    // 불리언 플래그 묶음 안의 R(`-dR o/r`)은 repo 위치를 알 수 없다. `-tRelease`처럼 값 옵션에 붙은 값은 건너뛴다
    if (/^-[^-]/.test(token) && !SHORT_VALUE_OPTIONS.has(token[1]) && token.includes('R')) {
      return deny('Write `-R <owner/repo>` as a separate option.')
    }
    if (token.startsWith('-')) continue
    if (selector !== null) return deny('`gh pr merge` takes a single PR argument.')
    selector = token
  }
  if (selector === null) return deny('Name the PR explicitly: `gh pr merge <number|url|branch>`.')
  return { kind: 'check', selector, repo }
}

/**
 * 명령을 분류한다.
 * - { kind: 'none' }: PR 병합과 무관
 * - { kind: 'deny', reason }: 해석 불가·금지 형태
 * - { kind: 'check', selector, repo }: base 조회가 필요한 단독 `gh pr merge`
 */
export function classifyCommand(command) {
  if (typeof command !== 'string' || command === '') return { kind: 'none' }
  // 따옴표·백슬래시로 단어를 쪼개 언급 검사를 피하지 못하게 한다
  const normalized = command.replace(/[\\'"]/g, '')
  const mergeMention = mentionsMerge(command)
  if (!mergeMention && !API_MENTION.test(normalized)) return { kind: 'none' }
  const parsed = splitShell(command)
  if (parsed === null) return mergeMention ? deny('Could not parse a command that mentions a PR merge.') : { kind: 'none' }
  const { segments, items, hasSubst, hasRedir, bodies } = parsed
  // 변수 등으로 넘긴 GraphQL 질의는 값을 볼 수 없으므로, 명령 어딘가에 병합 mutation 이름이 있으면 거부한다
  const graphqlWithMutation = API_MERGE_MUTATION.test(normalized) && segments.some(isApiGraphqlInvocation)
  if (graphqlWithMutation || segments.some(isApiMergeInvocation)) {
    return deny('gh api merge endpoints and mutations are not allowed; use `gh pr merge <PR>`.')
  }
  if (!mergeMention) return { kind: 'none' }
  if (hasSubst) return deny('A command that mentions a PR merge may not use command substitution or subshells.')
  const reason = checkListItems(segments, items, bodies)
  if (reason !== null) return deny(reason)
  if (segments.some(hasFlagsBeforePrMerge)) {
    return deny('Put `gh pr merge` options after the subcommand: `gh pr merge <PR> [flags]`.')
  }
  const invocations = segments.filter((tokens) => prMergeIndex(tokens) !== -1)
  if (invocations.length === 0) return { kind: 'none' }
  if (segments.length > 1 || hasRedir || prMergeIndex(segments[0]) !== 0) {
    return deny(
      '`gh pr merge` must run as a standalone command (no chaining, loops, redirection, prefixes or variable assignments).',
    )
  }
  return parsePrMergeArgs(segments[0])
}

/** base 브랜치 이름으로 통과 여부를 정한다. */
export function isAllowedBase(base) {
  return typeof base === 'string' && ALLOWED_BASE.test(base.trim())
}

function lookupBase({ selector, repo }, cwd) {
  const args = ['pr', 'view', selector, '--json', 'baseRefName', '-q', '.baseRefName']
  if (repo) args.push('--repo', repo)
  return execFileSync('gh', args, {
    cwd,
    encoding: 'utf8',
    timeout: 15000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function denyOutput(reason) {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `[pr-merge-guard] ${reason}`,
    },
  })
}

async function main() {
  const input = await readHookInput()
  const verdict = classifyCommand(input?.tool_input?.command)
  if (verdict.kind === 'none') process.exit(0)
  if (verdict.kind === 'deny') {
    process.stdout.write(denyOutput(verdict.reason))
    process.exit(0)
  }
  let base
  try {
    base = lookupBase(verdict, typeof input?.cwd === 'string' ? input.cwd : undefined)
  } catch {
    process.stdout.write(denyOutput(`Could not look up the base branch of PR ${verdict.selector}.`))
    process.exit(0)
  }
  if (!isAllowedBase(base)) {
    process.stdout.write(
      denyOutput(`PR ${verdict.selector} targets '${base}'. Only PRs into feature/* topic branches may be merged.`),
    )
  }
  process.exit(0)
}

if (isEntryPoint(import.meta.url)) {
  main().catch(() => {
    process.stdout.write(denyOutput('Guard failed unexpectedly.'))
    process.exit(0)
  })
}
