// spec-anchor-check.js — 결정 기록의 앵커 검사 시험
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkAnchors } from './spec-anchor-check.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'spec-anchor-check.js')
const dir = mkdtempSync(join(tmpdir(), 'spec-anchor-check-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
const write = (name, text) => {
  const path = join(dir, name)
  writeFileSync(path, text)
  return path
}
const ROUND = '## Round 1 — a.md'
const block = (id, ...lines) => [`### Anchor ${id}`, '', '~~~~text', ...lines, '~~~~', '']

describe('checkAnchors', () => {
  test('있는 줄은 present, 없는 줄은 absent이고 줄 끝 공백은 양쪽 모두 무시한다', () => {
    const lines = [ROUND, ...block('R1-1', 'kept  '), ...block('R1-2', 'gone'), ...block('R1-3', 'other')]
    assert.deepEqual(checkAnchors(lines, ['kept', 'other \t']), ['R1-1 present', 'R1-2 absent', 'R1-3 present'])
  })
  test('Round 밖의 앵커는 내지 않는다', () => {
    const lines = [...block('R0-1', 'x'), ROUND, '## Reset — after a.md', ...block('R1-3', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), [])
  })
  test('한 줄이 아닌 앵커는 내지 않고 다음 앵커를 읽는다', () => {
    const lines = [ROUND, ...block('R1-1', 'x', 'y'), ...block('R1-2'), ...block('R1-3', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-3 present'])
  })
  test('울타리 안의 Reset 제목은 읽지 않는다', () => {
    const lines = [ROUND, ...block('R1-1', '## Reset — after a.md'), ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-1 absent', 'R1-2 present'])
  })
  test('울타리 안의 앵커 제목은 새 앵커로 읽지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', '', '~~~~~text', ...block('R9-9', 'x'), '~~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-2 present'])
  })
  test('닫히지 않은 울타리 뒤는 읽지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', '~~~~~text', 'x', '~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), [])
  })
  test('앵커 제목과 울타리 사이의 공백만 있는 줄은 건너뛴다', () => {
    const lines = [ROUND, '### Anchor R1-1', '', '  ', '\t', '~~~~text', 'x', '~~~~']
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-1 present'])
  })
  test('빈 줄 다음이 울타리가 아니면 완전한 앵커로 보지 않는다', () => {
    const lines = [ROUND, '### Anchor R1-1', ' ', 'note', '~~~~text', 'x', '~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-2 present'])
  })
  test('앵커 제목으로 파일이 끝나면 완전한 앵커로 보지 않는다', () => {
    assert.deepEqual(checkAnchors([ROUND, '### Anchor R1-1', ''], ['x']), [])
  })
  test('울타리 없는 앵커 바로 다음의 제목은 건너뛰지 않는다', () => {
    const next = [ROUND, '### Anchor R1-1', '', ...block('R1-2', 'x')]
    const reset = [ROUND, '### Anchor R1-1', '## Reset — after a.md', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(next, ['x']), ['R1-2 present'])
    assert.deepEqual(checkAnchors(reset, ['x']), [])
  })
  test('여는 울타리와 완전히 같은 줄만 닫는 울타리로 본다', () => {
    const lines = [ROUND, '### Anchor R1-1', '~~~~text', 'x', '~~~~ ', '~~~~~', '~~~~', ...block('R1-2', 'x')]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-2 present'])
  })
  test('더 긴 울타리로 감싼 한 줄 앵커도 읽는다', () => {
    const lines = [ROUND, '### Anchor R1-1', '~~~~~text', '~~~~', '~~~~~']
    assert.deepEqual(checkAnchors(lines, ['~~~~']), ['R1-1 present'])
    assert.deepEqual(checkAnchors(lines, ['x']), ['R1-1 absent'])
  })
  test('형식이 다른 여는 울타리와 앵커 제목은 인정하지 않는다', () => {
    const fenced = (heading, open, close) => [ROUND, heading, open, 'x', close]
    assert.deepEqual(checkAnchors(fenced('### Anchor R1-1', '~~~text', '~~~'), ['x']), [])
    assert.deepEqual(checkAnchors(fenced('### Anchor R1-1', '~~~~text foo', '~~~~'), ['x']), [])
    assert.deepEqual(checkAnchors(fenced('### Anchor R1-1 메모', '~~~~text', '~~~~'), ['x']), [])
  })
  test('여러 Round의 앵커를 파일 순서대로 낸다', () => {
    const lines = [
      '## Round 2 — b.md',
      ...block('R2-1', 'x'),
      ROUND,
      ...block('R1-2', 'gone'),
      ...block('R1-1', 'x'),
    ]
    assert.deepEqual(checkAnchors(lines, ['x']), ['R2-1 present', 'R1-2 absent', 'R1-1 present'])
  })
})

describe('명령', () => {
  test('결정 기록이 없으면 아무것도 내지 않고 0으로 끝난다', () => {
    const { status, stdout, stderr } = run(join(dir, 'none.md'), write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  test('CRLF 파일을 읽고 앵커마다 한 줄씩 낸다', () => {
    const decisions = write('d.md', [ROUND, ...block('R1-1', 'x'), ...block('R1-2', 'gone')].join('\r\n'))
    const { status, stdout } = run(decisions, write('s.md', 'x\r\n'))
    assert.deepEqual([status, stdout], [0, 'R1-1 present\nR1-2 absent\n'])
  })
  test('결정 기록이 없으면 스펙이 없어도 아무것도 내지 않고 0으로 끝난다', () => {
    const { status, stdout, stderr } = run(join(dir, 'none.md'), join(dir, 'none-spec.md'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  test('완전한 앵커가 없으면 아무것도 내지 않고 0으로 끝난다', () => {
    const decisions = write('d.md', '# Spec Decisions\n\n- Spec: s.md\n- Initial spec lines: 1\n')
    const { status, stdout, stderr } = run(decisions, write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  test('결정 기록은 있으나 스펙을 읽지 못하면 표준 오류를 내고 1로 끝난다', () => {
    const decisions = write('d.md', [ROUND, ...block('R1-1', 'x')].join('\n'))
    const { status, stdout, stderr } = run(decisions, join(dir, 'none.md'))
    assert.deepEqual([status, stdout], [1, ''])
    assert.notEqual(stderr, '')
  })
  test('결정 기록 경로가 빈 문자열이어도 개수 오류가 아니며 0으로 끝난다', () => {
    const { status, stdout, stderr } = run('', write('s.md', 'x\n'))
    assert.deepEqual([status, stdout, stderr], [0, '', ''])
  })
  for (const args of [[], ['one'], ['a', 'b', 'c']]) {
    test(`인자가 ${args.length}개이면 표준 오류에 사용법을 내고 2로 끝난다`, () => {
      const { status, stdout, stderr } = run(...args)
      assert.deepEqual([status, stdout], [2, ''])
      assert.match(stderr, /^Usage: .*spec-anchor-check\.js/)
    })
  }
})

// 하네스 원본 저장소(상위에 scripts/deploy-harness.sh가 있는 src/)에서만 실행한다.
// 이 파일도 배포되므로, 대상 프로젝트가 고친 스킬과 설정은 검사하지 않는다.
const TREE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const IS_HARNESS_SOURCE = existsSync(join(TREE_ROOT, '..', 'scripts', 'deploy-harness.sh')) && basename(TREE_ROOT) === 'src'
const SCRIPT_PATH = '.harness/scripts/spec-anchor-check.js'

const readTree = (path) => readFileSync(join(TREE_ROOT, path), 'utf8').replaceAll('\r\n', '\n')

// `### <제목>` 절에 있는 bash 코드 블록의 본문 목록. 절은 다음 1~3단계 제목 앞에서 끝난다.
// 코드 블록 안의 `# ` 줄은 제목으로 보지 않는다.
function bashBlocks(text, heading) {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => line === heading || line.startsWith(`${heading} `))
  assert.notEqual(start, -1, `'${heading}' 절을 찾지 못했다`)
  const blocks = []
  let body = null
  let isBash = false
  for (const line of lines.slice(start + 1)) {
    if (body === null) {
      if (/^#{1,3} /.test(line)) break
      if (line.startsWith('```')) {
        body = []
        isBash = line === '```bash'
      }
    } else if (line === '```') {
      if (isBash) blocks.push(body.join('\n'))
      body = null
    } else {
      body.push(line)
    }
  }
  assert.ok(blocks.length > 0, `'${heading}' 절에서 bash 코드 블록을 찾지 못했다`)
  return blocks
}

// node 허용 항목 가운데 `.harness/scripts/` 아래의 .js 파일 하나를 지정하지 않은 것
const broadNodeEntries = (allow) =>
  allow.filter(
    (entry) => /^command\(\s*node/.test(entry) && !/^command\(node \.harness\/scripts\/[\w-]+\.js\)$/.test(entry),
  )

describe('새 명령과의 일치', { skip: !IS_HARNESS_SOURCE }, () => {
  const allowList = () => JSON.parse(readTree('.harness/review/antigravity-settings.json')).permissions.allow

  test('스킬 지침의 Anchor check 명령이 새 스크립트를 실행한다', () => {
    const text = readTree('.agents/skills/spec-review/references/rules-and-inputs.md')
    assert.deepEqual(bashBlocks(text, '### Anchor check'), [`node ${SCRIPT_PATH} "<decisions-path>" "<spec-path>"`])
  })
  test('agy 허용 목록에 새 스크립트 명령이 있다', () => {
    assert.ok(allowList().includes(`command(node ${SCRIPT_PATH})`))
  })
  test('리뷰 어댑터의 R5 해시 목록에 새 스크립트가 있다', () => {
    const blocks = bashBlocks(readTree('.claude/skills/adapter-review-cli/SKILL.md'), '### R5')
    const command = blocks.find((block) => block.startsWith('shasum -a 256 '))
    assert.ok(command, 'R5 절에서 shasum 명령을 찾지 못했다')
    assert.ok(command.split(/\s+/).includes(SCRIPT_PATH))
  })
  test('agy 허용 목록의 node 항목은 모두 스크립트 하나를 지정한다', () => {
    assert.deepEqual(broadNodeEntries(allowList()), [])
  })
})

test('스크립트를 지정하지 않은 node 허용 항목을 찾아낸다', () => {
  const broad = ['command(node)', 'command(node -e)', 'command(node .harness/scripts/)']
  assert.deepEqual(broadNodeEntries([...broad, `command(node ${SCRIPT_PATH})`, 'command(grep)']), broad)
})
