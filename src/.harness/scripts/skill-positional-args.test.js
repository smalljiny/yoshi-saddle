// skill-positional-args.test.js — 스킬·커맨드 본문의 중괄호 없는 위치 인자($0~$9) 금지 검사
// Claude Code는 스킬·커맨드를 불러올 때 본문의 `$0`·`$1`… 를 호출 인자로 치환한다.
// 셸 함수 인자나 awk 레코드로 쓴 `$1`·`$0`이 토픽 이름·플래그로 바뀌면 실행 블록이 깨진다.
// 중괄호 표기(`${1}`, `${3:-none}`)는 치환되지 않으므로 허용한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// 이 파일은 <root>/.harness/scripts/ 에 있다 (src/ 원본과 self-sync 사본 모두 같은 구조).
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

// `$` 뒤에 숫자가 바로 오는 표기. 치환기가 `\$1`·`$$1` 을 예외로 두는지 확인된 바 없으므로
// 예외 없이 모두 금지한다 (필요하면 `${1}` 로 쓴다).
const POSITIONAL_RE = /\$[0-9]/

function collectMarkdown(dir, pick) {
  if (!existsSync(dir)) return []
  const out = []
  const stack = [dir]
  while (stack.length > 0) {
    const cur = stack.pop()
    for (const ent of readdirSync(cur, { withFileTypes: true })) {
      if (ent.isSymbolicLink()) continue
      const full = join(cur, ent.name)
      if (ent.isDirectory()) stack.push(full)
      else if (ent.isFile() && pick(ent.name)) out.push(full)
    }
  }
  return out
}

export function findPositionalArgs(text) {
  return text
    .split('\n')
    .map((line, i) => ({ line: i + 1, text: line }))
    .filter(({ text: l }) => POSITIONAL_RE.test(l))
}

test('findPositionalArgs: 중괄호 없는 위치 인자를 찾는다', () => {
  assert.equal(findPositionalArgs('lookup "$1"').length, 1)
  assert.equal(findPositionalArgs("awk '{print $0}'").length, 1)
  assert.equal(findPositionalArgs('$2 at line start').length, 1)
  assert.equal(findPositionalArgs('echo \\$1').length, 1)
  assert.equal(findPositionalArgs('echo $$1').length, 1)
})

test('findPositionalArgs: 중괄호 표기와 숫자가 아닌 $ 표기는 허용한다', () => {
  assert.equal(findPositionalArgs('lookup "${1}" "${3:-none}"').length, 0)
  assert.equal(findPositionalArgs('price is 10$ or "$ARGUMENTS"').length, 0)
})

test('스킬·커맨드 본문에 중괄호 없는 위치 인자가 없다', () => {
  const files = [
    ...collectMarkdown(join(ROOT, '.claude', 'skills'), (n) => n === 'SKILL.md'),
    ...collectMarkdown(join(ROOT, '.claude', 'commands'), (n) => n.endsWith('.md')),
  ]
  assert.ok(files.length > 0, `no skill or command files found under ${ROOT}`)
  const hits = files.flatMap((f) =>
    findPositionalArgs(readFileSync(f, 'utf8')).map(
      ({ line, text }) => `${relative(ROOT, f)}:${line}: ${text.trim()}`,
    ),
  )
  assert.deepEqual(hits, [], `unbraced positional arguments:\n${hits.join('\n')}`)
})
