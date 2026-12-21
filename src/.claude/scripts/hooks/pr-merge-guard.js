#!/usr/bin/env node
/**
 * PreToolUse 훅(Bash): PR 병합을 토픽 브랜치(`feature/*`)로 가는 PR에만 허용한다.
 *
 * 병렬 Story 워커의 PR을 토픽 브랜치에 squash 병합하는 오케스트레이션은 허용하고,
 * develop·main 등 기준 브랜치로 가는 병합은 막는다. 판정은 fail-closed다 — 명령을 해석하지
 * 못하거나 PR base를 조회하지 못하면 거부한다.
 *
 * 규칙 (명령 분리는 `lib/shell-split.js`):
 * - 실행 세그먼트의 `gh api`가 병합 엔드포인트(`pulls/<n>/merge`·`merges`)에 쓰기 요청(GET이 아닌 메서드나
 *   필드 지정)을 보내거나, GraphQL 병합 mutation을 보내거나, GraphQL 질의를 파일·stdin에서 읽거나, 해석하지 못하는
 *   짧은 옵션 묶음과 병합 경로를 함께 쓰면 거부한다.
 * - 병합 언급은 주석을 뺀 토큰과 본문에서, 목록 항목(`&&`·`;`·줄바꿈으로 나뉜 파이프라인) 단위로 판정한다.
 *   병합을 언급하는 항목에 명령 치환·서브셸이 있거나, 같은 항목에 래퍼·인터프리터(bash·eval·xargs·env·timeout·
 *   python 등)가 있으면 실행 여부를 알 수 없으므로 거부한다. 병합 문구를 담은 변수를 래퍼에 넘기거나 명령 단어로
 *   쓰는 형태도 거부한다.
 * - heredoc·here-string 본문과 큰따옴표 안 `$(cat <<'X' … X)` 본문은 데이터로 읽는다. 본문이 병합을 언급하면
 *   그 본문을 받는 목록 항목의 모든 세그먼트가 데이터 명령(cat·git·gh·echo 등)일 때만 통과시킨다.
 * - 실제로 실행되는 `gh pr merge`는 첫 세그먼트의 첫 단어로 오는 단독 명령(연결 연산자·리다이렉션·변수 접두·
 *   셸 키워드·접두 명령 없음)이어야 하고 PR을 명시해야 한다. 단어는 따옴표·백슬래시·경로를 풀어 비교한다.
 * - `gh pr view`로 조회한 base가 `feature/`로 시작할 때만 통과시킨다(통과 시 결정을 내지 않아 기존 권한 흐름을 따른다).
 * - 한계: `gh` alias, 스크립트 파일 안의 호출, git이 셸을 실행하는 형태(`git rebase -x`·`!` alias),
 *   ANSI-C 따옴표(`$'\x67h'`)로 만든 단어는 보지 못한다.
 */

import { execFileSync } from 'node:child_process'
import { isEntryPoint, readHookInput } from './lib/hook-io.js'
import { splitShell } from './lib/shell-split.js'

const ALLOWED_BASE = /^feature\/[A-Za-z0-9._/-]+$/
// 하이픈 단어(`pr-merge-guard`·`auto-merge`)는 언급으로 보지 않는다
const PR_MERGE_MENTION = /(?<!-)\bgh\b(?!-)[\s\S]*(?<!-)\bpr\b(?!-)[\s\S]*(?<!-)\bmerge\b(?!-)/
const API_MENTION = /\bgh\b[\s\S]*\bapi\b/
const API_MERGE_PATH = /\/merges?(?![A-Za-z0-9_-])/
const API_MERGE_MUTATION = /\b(?:mergePullRequest|enablePullRequestAutoMerge|enqueuePullRequest|mergeBranch)\b/
const GRAPHQL_ENDPOINT = /(?:^|\/)graphql\/?$/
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
// 값을 받는 `gh pr merge` 짧은 옵션 글자
const SHORT_VALUE_OPTIONS = new Set(['R', 't', 'b', 'F', 'A'])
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
// 값을 받는 `gh api` 짧은 옵션 글자
const API_SHORT_VALUE_OPTIONS = new Set(['X', 'H', 'f', 'F', 'q', 't', 'p'])
// 명령 단어 앞에 올 수 있는 셸 키워드
const SHELL_KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '{', '}', '!', 'time', 'coproc'])
// 다른 명령이나 코드를 실행하는 래퍼·인터프리터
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
  'builtin',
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
])
// 프로그램 문자열 안의 실행 구문으로만 명령을 실행하는 인터프리터
const AWK = new Set(['awk', 'gawk'])
// system(), 명령 | getline, print … | "명령" — print 출력 파이프는 문장·블록 경계를 넘지 않고 `||`가 아니어야 한다
const AWK_EXEC = /\bsystem\s*\(|\|\s*getline|\bprint[^|;\n}]*\|(?!\|)/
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
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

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

/** 따옴표·백슬래시·줄 이음을 지운 텍스트. */
function normalize(text) {
  return text.replace(/\\\n|[\\'"]/g, '')
}

function mentionsMerge(text) {
  const normalized = normalize(text)
  return (
    PR_MERGE_MENTION.test(normalized) ||
    (API_MENTION.test(normalized) && (API_MERGE_PATH.test(normalized) || API_MERGE_MUTATION.test(normalized)))
  )
}

/** 짧은 옵션 묶음(`-sb`)에서 첫 글자가 아닌 자리에 값 옵션 글자가 있는지. 첫 글자가 값 옵션이면 붙은 값이다. */
function hasHiddenValueOption(token, valueLetters) {
  if (!/^-[^-]./.test(token) || valueLetters.has(token[1])) return false
  return [...token.slice(2)].some((letter) => valueLetters.has(letter))
}

/** `gh api` 인자에서 엔드포인트·메서드·요청 본문 옵션 값을 뽑는다. */
function parseApiArgs(args) {
  let endpoint = null
  let method = null
  let bodyValues = []
  let hasBody = false
  let opaque = false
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
    if (hasHiddenValueOption(token, API_SHORT_VALUE_OPTIONS)) opaque = true
    if (eq === -1 && API_OPTIONS_WITH_VALUE.has(token)) k += 1
    else if (!token.startsWith('-') && endpoint === null) endpoint = token
  }
  return { endpoint, method, hasBody, bodyValues, opaque }
}

function apiArgs(tokens) {
  const i = commandIndex(tokens)
  return commandWord(tokens) === 'gh' && tokens[i + 1] === 'api' ? tokens.slice(i + 2) : null
}

function isGraphqlEndpoint(endpoint) {
  return endpoint !== null && GRAPHQL_ENDPOINT.test(endpoint)
}

function isApiGraphqlInvocation(tokens) {
  const args = apiArgs(tokens)
  return args !== null && isGraphqlEndpoint(parseApiArgs(args).endpoint)
}

function isApiMergeInvocation(tokens) {
  const args = apiArgs(tokens)
  if (args === null) return false
  const { endpoint, method, hasBody, bodyValues, opaque } = parseApiArgs(args)
  if (opaque) {
    // 옵션 묶음을 해석하지 못하면 인자 어디든 병합 경로·GraphQL이 있을 때 거부한다
    return args.some((t) => API_MERGE_PATH.test(t) || GRAPHQL_ENDPOINT.test(t) || API_MERGE_MUTATION.test(t))
  }
  if (isGraphqlEndpoint(endpoint)) {
    return bodyValues.some((value) => API_MERGE_MUTATION.test(value) || /^(?:[^=]*=)?@/.test(value))
  }
  const writes = hasBody || (method !== null && method.toUpperCase() !== 'GET')
  return endpoint !== null && API_MERGE_PATH.test(endpoint) && writes
}

/**
 * 서브커맨드 앞에 플래그가 있는 `gh pr merge`: `gh <flags> pr merge`, 또는 `gh pr -R o/r merge`처럼
 * pr 바로 뒤에 상속 플래그가 오고 그 뒤에 merge가 있는 세그먼트.
 */
function hasFlagsBeforePrMerge(tokens) {
  const i = commandIndex(tokens)
  if (commandWord(tokens) !== 'gh') return false
  if (tokens.some((token, k) => k > i + 1 && token === 'pr' && tokens[k + 1] === 'merge')) return true
  return tokens[i + 1] === 'pr' && (tokens[i + 2] ?? '').startsWith('-') && tokens.slice(i + 3).includes('merge')
}

function deny(reason) {
  return { kind: 'deny', reason }
}

/** 목록 항목마다 주석을 뺀 텍스트(토큰과 본문)에서 `test`가 참인 항목 번호. */
function itemsMatching({ segments, items, bodies }, test) {
  const texts = new Map()
  const add = (item, text) => texts.set(item, [...(texts.get(item) ?? []), text])
  segments.forEach((tokens, s) => add(items[s], tokens.join(' ')))
  bodies.forEach((body) => add(body.item, body.text))
  return new Set([...texts].filter(([, list]) => test(list.join('\n'))).map(([item]) => item))
}

function mentionedItems(parsed) {
  return itemsMatching(parsed, mentionsMerge)
}

/**
 * `gh api graphql` 세그먼트와 같은 목록 항목에 병합 mutation 이름이 있거나, 어딘가의 변수 대입 값에 있으면 참.
 * 변수로 넘긴 질의는 값을 볼 수 없어서다.
 */
function isGraphqlWithMutation(parsed) {
  const { segments, items } = parsed
  const hasMutation = (text) => API_MERGE_MUTATION.test(normalize(text))
  const mutationItems = itemsMatching(parsed, hasMutation)
  const assigned = segments.some((tokens) => tokens.some((t) => ASSIGNMENT.test(t) && hasMutation(t)))
  return segments.some(
    (tokens, s) => isApiGraphqlInvocation(tokens) && (assigned || mutationItems.has(items[s])),
  )
}

/** 병합 언급과 함께 쓴 치환·래퍼·변수·heredoc 형태를 검사한다. 거부 사유 또는 null. */
function checkIndirection(parsed, mentioned) {
  const { segments, items, expands, bodies, substItems } = parsed
  if (substItems.some((item) => mentioned.has(item))) {
    return 'A command that mentions a PR merge may not use command substitution or subshells.'
  }
  // 병합 문구를 변수에 담아 다른 항목에서 쓰는 형태(`X="…"; bash -c "$X"`, `$X`)
  const variableMention = segments.some((tokens) => tokens.some((t) => ASSIGNMENT.test(t) && mentionsMerge(t)))
  const wrapperHit = segments.some((tokens, s) => {
    const word = commandWord(tokens)
    if (AWK.has(word)) return mentioned.has(items[s]) && AWK_EXEC.test(tokens.join(' '))
    if (word.startsWith('$')) return variableMention || mentioned.has(items[s])
    return WRAPPERS.has(word) && (mentioned.has(items[s]) || (expands[s] && variableMention))
  })
  if (wrapperHit) {
    return 'A PR merge may not run through a wrapper, interpreter or variable (bash, eval, xargs, env, timeout, python, $CMD, ...).'
  }
  const sinkMiss = bodies.some(
    (body) =>
      mentionsMerge(body.text) &&
      segments.some((tokens, s) => items[s] === body.item && !DATA_SINKS.has(commandWord(tokens))),
  )
  return sinkMiss ? 'A heredoc that mentions a PR merge may only feed data commands (cat, git, gh, echo, ...).' : null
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
    // `-st 17`처럼 묶음 뒤쪽의 값 옵션은 다음 토큰을 값으로 먹으므로 PR 인자 위치를 알 수 없다
    if (hasHiddenValueOption(token, SHORT_VALUE_OPTIONS)) {
      return deny('Write value options (-R, -t, -b, -F, -A) separately from flag groups.')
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
  const normalized = normalize(command)
  const rawMention = mentionsMerge(command)
  if (!rawMention && !API_MENTION.test(normalized)) return { kind: 'none' }
  const parsed = splitShell(command)
  if (parsed === null) return rawMention ? deny('Could not parse a command that mentions a PR merge.') : { kind: 'none' }
  const { segments, hasRedir } = parsed
  if (isGraphqlWithMutation(parsed) || segments.some(isApiMergeInvocation)) {
    return deny('gh api merge endpoints and mutations are not allowed; use `gh pr merge <PR>`.')
  }
  const mentioned = mentionedItems(parsed)
  if (mentioned.size === 0) return { kind: 'none' }
  const reason = checkIndirection(parsed, mentioned)
  if (reason !== null) return deny(reason)
  if (segments.some(hasFlagsBeforePrMerge)) {
    return deny('Put `gh pr merge` options after the subcommand: `gh pr merge <PR> [flags]`.')
  }
  if (!segments.some((tokens) => prMergeIndex(tokens) !== -1)) return { kind: 'none' }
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
