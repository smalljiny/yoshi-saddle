/**
 * 훅이 Bash 명령을 판정하려고 쓰는 단순 셸 분리기.
 *
 * 셸 문법을 모두 해석하지 않는다. 판정에 필요한 만큼만 읽는다:
 * - 따옴표를 벗기고 백슬래시 이스케이프·줄 이음을 풀며, 단어 시작의 `#`부터 줄 끝은 주석으로 버린다.
 * - 따옴표 밖의 `;`·`&`·`&&`·`||`·줄바꿈은 목록 항목을, 파이프(`|`·`|&`, 뒤에 줄바꿈이 와도 같음)는 같은 항목 안의
 *   세그먼트를 나눈다.
 * - 리다이렉션(`<`·`>`·`>>`·`>|`·`<>`·`>&`·`<&`·`&>`·`&>>`)은 앞에 붙은 fd 번호와 대상 단어를 토큰에서 뺀다.
 *   here-string(`<<<`)의 단어와 heredoc 본문, 큰따옴표 안 `$(cat <<'X' … X)` 본문은 bodies에 모은다(마지막은 토큰에도 넣는다).
 * - 명령 치환(`$(`·백틱, 따옴표 없는 delimiter heredoc 본문 안 포함)·서브셸 괄호는 그 목록 항목을 substItems에 넣는다.
 */

// `$(cat <<'X'` 또는 `$(cat <<"X"` — 본문이 리터럴인 치환의 시작
const LITERAL_CAT_HEREDOC = /\$\(\s*cat\s+<<(-?)\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\2[ \t]*\n/y
const SUBST_CLOSE = /\s*\)/y
const DOUBLE_QUOTE_ESCAPABLE = new Set(['$', '`', '"', '\\', '\n'])
const WORD_END = /[\s;&|<>()]/
// `$` 다음에 오면 변수 확장이 일어나는 문자
const EXPANSION_START = /[A-Za-z_{0-9@*#?!$-]/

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
 * `i`의 리다이렉션 연산자 길이와 종류. 리다이렉션이 아니면 null.
 * kind: 'heredoc' | 'herestring' | 'file'(대상 단어를 버림)
 */
function redirectAt(command, i) {
  const ch = command[i]
  const next = command[i + 1]
  if (ch === '&' && next === '>') return { kind: 'file', length: command[i + 2] === '>' ? 3 : 2 }
  if (ch === '>') return { kind: 'file', length: next === '>' || next === '|' || next === '&' ? 2 : 1 }
  if (ch !== '<') return null
  if (next === '<' && command[i + 2] === '<') return { kind: 'herestring', length: 3 }
  if (next === '<') return { kind: 'heredoc', length: 2 }
  return { kind: 'file', length: next === '>' || next === '&' ? 2 : 1 }
}

/**
 * 명령을 나눈다. 닫히지 않은 따옴표나 delimiter 없는 heredoc이면 null.
 * 반환값:
 * - segments: 세그먼트별 토큰 배열
 * - items: 세그먼트별 목록 항목 번호
 * - expands: 세그먼트별로 작은따옴표 밖 변수 확장(`$X`)이 있었는지
 * - bodies: `{ text, item }` — heredoc·here-string·리터럴 치환 본문과 그것을 받는 목록 항목
 * - substItems: 명령 치환·서브셸이 있는 목록 항목 번호
 * - hasRedir: 리다이렉션 유무
 */
export function splitShell(command) {
  const segments = []
  const items = []
  const expands = []
  const substItems = new Set()
  let bodies = []
  let tokens = []
  let current = ''
  let quote = null
  let inToken = false
  let item = 0
  let segExpands = false
  let hasRedir = false
  let heredocs = []
  let redirTarget = null
  let afterPipe = false
  // 따옴표 밖 치환·서브셸 괄호 깊이와 백틱 안 여부 — 그 안의 구분자는 바깥 목록 항목을 끊지 않는다
  let depth = 0
  let inBacktick = false
  // 큰따옴표 안에서 연 `$(`의 깊이 — 짝이 되는 `)`에서 큰따옴표로 돌아간다(안쪽 `"`는 바깥 따옴표를 닫지 않는다)
  let quotedSubsts = []
  const endToken = () => {
    if (inToken) {
      if (redirTarget === 'herestring') bodies = [...bodies, { text: current, item }]
      else if (redirTarget === null) tokens.push(current)
      redirTarget = null
    }
    current = ''
    inToken = false
  }
  const endSegment = () => {
    endToken()
    redirTarget = null
    if (tokens.length > 0) {
      segments.push(tokens)
      items.push(item)
      expands.push(segExpands)
      afterPipe = false
    }
    tokens = []
    segExpands = false
  }
  const endItem = () => {
    endSegment()
    if (depth > 0 || inBacktick) return
    item += 1
    afterPipe = false
  }
  const consumeHeredocs = (start) => {
    let pos = start
    for (const op of heredocs) {
      const { body, end } = readHeredocBody(command, pos, op.delimiter, op.stripTabs)
      if (!op.quoted && /`|\$\(/.test(body)) substItems.add(op.item)
      bodies = [...bodies, { text: body, item: op.item }]
      pos = end
    }
    heredocs = []
    return pos
  }
  // 리다이렉션 시작: 바로 앞에 붙은 숫자 토큰은 fd 번호라 버린다
  const startRedirect = (kind) => {
    hasRedir = true
    if (inToken && /^\d+$/.test(current)) {
      current = ''
      inToken = false
    } else {
      endToken()
    }
    redirTarget = kind === 'file' ? 'drop' : kind === 'herestring' ? 'herestring' : null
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
    if (quote !== "'" && ch === '$' && next !== undefined && EXPANSION_START.test(next)) segExpands = true
    if (quote === "'") {
      if (ch === "'") quote = null
      else current += ch
      continue
    }
    if (quote === '"') {
      if (ch === '"') quote = null
      else if (ch === '$' && next === '(') {
        // 치환 안은 따옴표 밖처럼 읽는다
        substItems.add(item)
        endToken()
        depth += 1
        quotedSubsts = [...quotedSubsts, depth]
        quote = null
        i += 1
      } else if (ch === '\\' && DOUBLE_QUOTE_ESCAPABLE.has(next)) {
        if (next !== '\n') current += next
        i += 1
      } else {
        if (opensSubst) substItems.add(item)
        current += ch
      }
      continue
    }
    const redirect = redirectAt(command, i)
    if (ch === '\\') {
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
      substItems.add(item)
      endToken()
      // 치환·프로세스 치환(`<(`·`>(`) 안의 첫 단어는 리다이렉션 대상이 아니다
      redirTarget = null
      if (ch === '`') inBacktick = !inBacktick
      else if (ch === ')') {
        if (quotedSubsts.length > 0 && quotedSubsts[quotedSubsts.length - 1] === depth) {
          quotedSubsts = quotedSubsts.slice(0, -1)
          quote = '"'
          inToken = true
        }
        depth = Math.max(0, depth - 1)
      } else {
        depth += 1
        if (ch === '$') i += 1
      }
    } else if (ch === '\n') {
      // 파이프 바로 뒤 줄바꿈은 같은 파이프라인
      if (afterPipe && tokens.length === 0 && !inToken) endToken()
      else endItem()
      if (heredocs.length > 0) i = consumeHeredocs(i + 1) - 1
    } else if (ch === '|' && next !== '|' && command[i - 1] !== '|') {
      endSegment()
      afterPipe = true
      if (next === '&') i += 1
    } else if (redirect !== null) {
      startRedirect(redirect.kind)
      if (redirect.kind === 'heredoc') {
        const op = readHeredocOperator(command, i)
        if (op === null) return null
        heredocs = [...heredocs, { ...op, item }]
        i = op.end - 1
      } else {
        i += redirect.length - 1
      }
    } else if (ch === ';' || ch === '&' || ch === '|') {
      endItem()
    } else if (/\s/.test(ch)) {
      endToken()
    } else {
      current += ch
      inToken = true
    }
  }
  if (quote) return null
  endSegment()
  return { segments, items, expands, bodies, substItems: [...substItems], hasRedir }
}
