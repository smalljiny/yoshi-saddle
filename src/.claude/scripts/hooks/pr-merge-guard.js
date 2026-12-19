#!/usr/bin/env node
/**
 * PreToolUse 훅(Bash): PR 병합을 토픽 브랜치(`feature/*`)로 가는 PR에만 허용한다.
 *
 * 병렬 Story 워커의 PR을 토픽 브랜치에 squash 병합하는 오케스트레이션은 허용하고,
 * develop·main 등 기준 브랜치로 가는 병합은 막는다. 판정은 fail-closed다 — 명령을 해석하지
 * 못하거나 PR base를 조회하지 못하면 거부한다.
 *
 * 규칙:
 * - `gh api`로 병합 엔드포인트(`.../merge`)를 부르는 명령은 항상 거부한다.
 * - `gh pr merge`를 언급만 하는 명령(echo·커밋 메시지 인자 등)은 검사하지 않는다. 다만 언급과 함께
 *   명령 치환·서브셸·래퍼(bash -c·eval·xargs 등)가 있으면 실행 여부를 알 수 없으므로 거부한다.
 * - 실제로 실행되는 `gh pr merge`는 단독 명령(연결 연산자·리다이렉션·변수 접두 없음)이어야 하고 PR을 명시해야 한다.
 * - `gh pr view`로 조회한 base가 `feature/`로 시작할 때만 통과시킨다(통과 시 결정을 내지 않아 기존 권한 흐름을 따른다).
 */

import { execFileSync } from 'node:child_process'
import { isEntryPoint, readHookInput } from './lib/hook-io.js'

const ALLOWED_BASE = /^feature\/[A-Za-z0-9._/-]+$/
const API_MERGE = /\bgh\b[\s\S]*\bapi\b[\s\S]*\/merge\b/
const PR_MERGE_MENTION = /\bgh\b[\s\S]*\bpr\b[\s\S]*\bmerge\b/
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
const SEGMENT_BREAK = new Set([';', '&', '|', '\n'])
const REDIRECT = new Set(['<', '>'])
// 다른 명령을 실행하는 래퍼 — 병합 언급과 함께 나오면 해석하지 않고 거부한다
const WRAPPERS = new Set(['bash', 'sh', 'zsh', 'eval', 'xargs', 'env', 'sudo', 'exec', 'command', 'nohup', 'time'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

/**
 * 단순 셸 분리. 따옴표 밖의 `;`·`&`·`|`·줄바꿈으로 세그먼트를 나누고 각 세그먼트를 토큰 배열로 돌려준다.
 * 명령 치환(`$(`·백틱)·서브셸 괄호가 있으면 hasSubst, 리다이렉션이 있으면 hasRedir를 켠다.
 * 닫히지 않은 따옴표면 null. here-doc 본문은 해석하지 않는다(본문 줄도 세그먼트로 보인다 — 보수적 판정).
 */
export function splitShell(command) {
  const segments = []
  let tokens = []
  let current = ''
  let quote = null
  let inToken = false
  let hasSubst = false
  let hasRedir = false
  const endToken = () => {
    if (inToken) tokens.push(current)
    current = ''
    inToken = false
  }
  const endSegment = () => {
    endToken()
    if (tokens.length > 0) segments.push(tokens)
    tokens = []
  }
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]
    const opensSubst = ch === '`' || (ch === '$' && command[i + 1] === '(')
    if (quote) {
      if (ch === quote) quote = null
      else {
        if (quote === '"' && opensSubst) hasSubst = true
        current += ch
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      inToken = true
    } else if (opensSubst || ch === '(' || ch === ')') {
      hasSubst = true
      endToken()
    } else if (SEGMENT_BREAK.has(ch)) {
      endSegment()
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
  return { segments, hasSubst, hasRedir }
}

/** 세그먼트 토큰에서 앞쪽 변수 대입을 건너뛴 명령 단어 위치. */
function commandIndex(tokens) {
  let i = 0
  while (i < tokens.length && ASSIGNMENT.test(tokens[i])) i += 1
  return i
}

function isPrMergeInvocation(tokens) {
  const i = commandIndex(tokens)
  return tokens[i] === 'gh' && tokens[i + 1] === 'pr' && tokens[i + 2] === 'merge'
}

function isWrapperMentioningMerge(tokens) {
  const word = tokens[commandIndex(tokens)] ?? ''
  return WRAPPERS.has(word.split('/').pop()) && PR_MERGE_MENTION.test(tokens.join(' '))
}

/**
 * 명령을 분류한다.
 * - { kind: 'none' }: PR 병합과 무관
 * - { kind: 'deny', reason }: 해석 불가·금지 형태
 * - { kind: 'check', selector, repo }: base 조회가 필요한 단독 `gh pr merge`
 */
export function classifyCommand(command) {
  if (typeof command !== 'string' || command === '') return { kind: 'none' }
  if (API_MERGE.test(command)) {
    return { kind: 'deny', reason: 'gh api merge endpoints are not allowed; use `gh pr merge <PR>`.' }
  }
  if (!PR_MERGE_MENTION.test(command)) return { kind: 'none' }
  const parsed = splitShell(command)
  if (parsed === null) return { kind: 'deny', reason: 'Could not parse a command that mentions `gh pr merge`.' }
  if (parsed.hasSubst) {
    return { kind: 'deny', reason: 'A command that mentions `gh pr merge` may not use command substitution or subshells.' }
  }
  if (parsed.segments.some(isWrapperMentioningMerge)) {
    return { kind: 'deny', reason: '`gh pr merge` may not run through a wrapper (bash -c, eval, xargs, env, sudo, ...).' }
  }
  const invocations = parsed.segments.filter(isPrMergeInvocation)
  if (invocations.length === 0) return { kind: 'none' }
  const tokens = invocations[0]
  if (parsed.segments.length > 1 || parsed.hasRedir || commandIndex(tokens) !== 0) {
    return {
      kind: 'deny',
      reason: '`gh pr merge` must run as a standalone command (no chaining, redirection or variable prefix).',
    }
  }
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
    if (token.startsWith('-')) continue
    if (selector !== null) return { kind: 'deny', reason: '`gh pr merge` takes a single PR argument.' }
    selector = token
  }
  if (selector === null) {
    return { kind: 'deny', reason: 'Name the PR explicitly: `gh pr merge <number|url|branch>`.' }
  }
  return { kind: 'check', selector, repo }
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
