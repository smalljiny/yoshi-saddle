// plan-standard-checks.test.js — 계획 계약의 Standard Checks에 적힌 명령을 임시 저장소에서 실행하는 테스트
// 표준 명령은 계약에서 읽는다. 여기에 복사하면 계약만 바뀌었을 때 알아채지 못한다.
// 이 파일에 직접 적은 명령은 스펙 1.1의 잘못된 형태뿐이다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanEnv, write as writeFile } from './topic-docs-fixture.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const CONTRACT = join(HERE, '../contracts/implementation-plan.md')
const FLOW_IMPL = join(HERE, '../../.claude/skills/flow-impl/SKILL.md')

const SECTION = '## Standard Checks'
const PURPOSE = {
  noDeleted: 'No deleted lines',
  absent: 'Phrase absent from added lines',
  present: 'Phrase present in added lines',
  changedFiles: 'Only the listed files changed',
}

const EXISTING = 'doc.md'
const NEW_FILE = 'new.md'
const NESTED_FILE = 'sub/new.md'
const MISSING = 'missing.md'
const TOPIC = 'my-topic'
const PHRASE = 'banned phrase'
const INITIAL = '# Title\n\n- old item\n- keep item\n'

// --- 계약 읽기 ---

function readSection() {
  const lines = readFileSync(CONTRACT, 'utf8').split('\n')
  const start = lines.indexOf(SECTION)
  assert.notEqual(start, -1, `계약에 "${SECTION}" 섹션이 없다`)
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(line => line.startsWith('## '))
  return end === -1 ? rest : rest.slice(0, end)
}

const commandsIn = text => [...text.matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(c => /^(git (diff|status)|grep) /.test(c))

// 표의 행: { purpose, commands }. Do not use 칸의 명령은 읽지 않는다
function readRows() {
  const table = readSection().filter(line => line.startsWith('|'))
  assert.ok(table.length > 2, `"${SECTION}" 섹션에 표가 없다`)
  const [header, , ...body] = table.map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
  assert.deepEqual(header, ['Purpose', 'Standard form', 'Do not use'], '표의 열이 다르다')
  return body.map(cells => {
    assert.equal(cells.length, 3, `표의 행이 세 칸이 아니다: ${cells.join(' / ')}`)
    return { purpose: cells[0], commands: commandsIn(cells[1]) }
  })
}

function standardCommand(purpose, tool) {
  const row = readRows().find(r => r.purpose === purpose)
  assert.ok(row, `표에 "${purpose}" 행이 없다`)
  const command = row.commands.find(c => c.startsWith(`${tool} `))
  assert.ok(command, `"${purpose}" 행의 Standard form에 ${tool} 명령이 없다`)
  return command
}

function pathCheckCommand() {
  const item = readSection().find(line => line.startsWith('- **Path check**'))
  assert.ok(item, `"${SECTION}" 섹션에 Path check 항목이 없다`)
  const [command] = commandsIn(item)
  assert.ok(command, 'Path check 항목에 명령이 없다')
  return command
}

function fill(command, { path = EXISTING, phrase = PHRASE } = {}) {
  const filled = command
    .replaceAll('<path>', () => path)
    .replaceAll('<phrase>', () => phrase)
    .replaceAll('<topic>', TOPIC)
  assert.doesNotMatch(filled, /<[^<>]*>/, `값을 채우지 못한 자리가 있다: ${filled}`)
  return filled
}

const standard = (purpose, tool, values) => fill(standardCommand(purpose, tool), values)

// --- 금지 토큰 읽기 ---

function readForbiddenTokens() {
  const marker = 'for these tokens and refuse the Bash call'
  const line = readFileSync(FLOW_IMPL, 'utf8').split('\n').find(l => l.includes(marker))
  assert.ok(line, `flow-impl 스킬에 "${marker}" 문장이 없다`)
  const listed = [...line.slice(line.indexOf(marker)).matchAll(/`([^`]+)`/g)].map(m => m[1])
  // 백틱과 줄바꿈은 문장에 글로 적혀 있다
  return [...listed, '`', '\n']
}

// rm 같은 단어는 단어 단위로, 기호가 든 토큰은 부분 문자열로 비교한다
const hasToken = (command, token) => (
  /^[a-z]+$/.test(token) ? new RegExp(`\\b${token}\\b`).test(command) : command.includes(token)
)

function assertNoForbiddenToken(command) {
  const tokens = readForbiddenTokens()
  // 문장이 바뀌어 목록이 비면 아래 비교가 그냥 통과하므로 먼저 확인한다
  for (const token of ['|', '>', '<', ';', '&', 'rm']) {
    assert.ok(tokens.includes(token), `금지 토큰 목록에서 ${token}을 읽지 못했다`)
  }
  assert.deepEqual(tokens.filter(t => hasToken(command, t)), [], `금지 토큰이 있다: ${command}`)
}

// --- 임시 저장소 ---

const repoEnv = () => cleanEnv({
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
})

describe('계획 계약의 Standard Checks', () => {
  let repo

  const write = (path, content) => writeFile(repo, path, content)

  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: repoEnv() })
    assert.equal(r.status, 0, `git ${args.join(' ')} 실패: ${r.stderr}`)
  }

  // 계약은 문서이므로, 읽은 명령이 다른 명령을 잇지 않는지 확인한 뒤에만 셸에 넘긴다
  const shell = command => {
    assertNoForbiddenToken(command)
    const r = spawnSync(command, { cwd: repo, encoding: 'utf8', env: repoEnv(), shell: true })
    assert.equal(r.error, undefined, `명령을 실행하지 못했다: ${command}`)
    return { status: r.status, lines: r.stdout.split('\n').filter(Boolean) }
  }

  // git 명령은 결과가 비어도 오류가 아니었음을 확인한다
  const gitLines = command => {
    const { status, lines } = shell(command)
    assert.equal(status, 0, `종료 코드가 0이 아니다: ${command}`)
    return lines
  }

  const deletedCount = command => {
    const lines = gitLines(command)
    assert.equal(lines.length, 1, `한 줄을 출력해야 한다: ${command}`)
    return lines[0].split('\t')[1]
  }

  const addedLines = command => {
    const lines = gitLines(command)
    return lines.slice(lines.findIndex(l => l.startsWith('@@'))).filter(l => l.startsWith('+'))
  }

  const commitDoc = content => {
    write(EXISTING, content)
    git('add', EXISTING)
    git('commit', '-qm', 'doc')
  }

  beforeEach(() => {
    repo = mkdtempSync(join(realpathSync(tmpdir()), 'plan-standard-checks-'))
    git('init', '-q', '-b', 'main')
    commitDoc(INITIAL)
  })

  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  test('목록 줄을 지우면 잘못된 형태는 놓치고 표준 형태는 1줄 삭제로 센다', () => {
    write(EXISTING, INITIAL.replace('- old item\n', ''))

    const diff = gitLines('git diff HEAD')
    assert.ok(diff.includes('-- old item'), '목록 줄이 지워진 상태여야 한다')
    assert.deepEqual(diff.filter(l => /^-[^-]/.test(l)), [], '잘못된 형태는 지운 줄을 찾지 못한다')

    assert.equal(deletedCount(standard(PURPOSE.noDeleted, 'git')), '1')
  })

  test('줄을 추가만 하면 표준 형태의 둘째 열이 0이다', () => {
    write(EXISTING, `${INITIAL}- new item\n`)

    assert.equal(deletedCount(standard(PURPOSE.noDeleted, 'git')), '0')
  })

  test('전부터 있던 문구는 잘못된 형태만 찾고 표준 형태는 찾지 않는다', () => {
    const before = `${INITIAL}${PHRASE}\n`
    commitDoc(before)
    write(EXISTING, `${before}unrelated line\n`)

    assert.equal(shell(`grep '${PHRASE}' ${EXISTING}`).status, 0, '잘못된 형태는 전부터 있던 문구를 찾는다')

    assert.deepEqual(gitLines(standard(PURPOSE.absent, 'git')), [])
    assert.equal(gitLines(fill(pathCheckCommand())).length, 1)
    assert.deepEqual(addedLines(standard(PURPOSE.present, 'git')), ['+unrelated line'])
  })

  test('기존 파일에 추가한 문구를 두 표준 형태가 모두 찾는다', () => {
    write(EXISTING, `${INITIAL}a ${PHRASE} here\n`)

    assert.equal(gitLines(standard(PURPOSE.absent, 'git')).length, 1)
    const added = addedLines(standard(PURPOSE.present, 'git'))
    assert.deepEqual(added, [`+a ${PHRASE} here`])
  })

  for (const [raw, wrapped] of [['foo(bar)', 'foo[(]bar[)]'], ['a+b', 'a[+]b']]) {
    test(`정규식 특수 문자가 든 문구 ${raw}는 대괄호로 감싸야 찾는다`, () => {
      write(EXISTING, `${INITIAL}call ${raw} now\n`)

      assert.deepEqual(gitLines(standard(PURPOSE.absent, 'git', { phrase: raw })), [], '그대로 넣으면 추가한 문구를 놓친다')
      assert.equal(gitLines(standard(PURPOSE.absent, 'git', { phrase: wrapped })).length, 1)
    })
  }

  test('새 파일은 grep 종료 코드로 문구가 없음과 있음을 구분한다', () => {
    const commands = [PURPOSE.absent, PURPOSE.present].map(p => standard(p, 'grep', { path: NEW_FILE }))

    write(NEW_FILE, 'clean line\n')
    assert.deepEqual(commands.map(c => shell(c).status), [1, 1])

    write(NEW_FILE, `a ${PHRASE} here\n`)
    assert.deepEqual(commands.map(c => shell(c).status), [0, 0])
  })

  test('새 파일에서도 대괄호가 든 문구는 감싸야 grep이 찾는다', () => {
    write(NEW_FILE, '- [ ] T1\n')
    const status = phrase => shell(standard(PURPOSE.absent, 'grep', { path: NEW_FILE, phrase })).status

    assert.equal(status('[ ] T1'), 1, '그대로 넣으면 문구를 놓친다')
    assert.equal(status('[[] []] T1'), 0)
  })

  test('-로 시작하는 문구는 첫 글자를 감싸야 grep이 찾는다', () => {
    write(NEW_FILE, 'run --quiet now\n')
    const status = phrase => shell(standard(PURPOSE.absent, 'grep', { path: NEW_FILE, phrase })).status

    assert.equal(status('--quiet'), 1, '그대로 넣으면 옵션으로 읽혀 문구를 놓친다')
    assert.equal(status('[-]-quiet'), 0)
  })

  test('잘못된 정규식은 출력이 비어도 종료 코드로 드러난다', () => {
    write(EXISTING, `${INITIAL}eval(x)\n`)
    const { status, lines } = shell(standard(PURPOSE.absent, 'git', { phrase: 'eval(' }))

    assert.deepEqual(lines, [])
    assert.equal(status, 128)
  })

  test('추적되지 않은 새 파일은 잘못된 형태에 없고 표준 형태에 나온다', () => {
    write(EXISTING, `${INITIAL}- new item\n`)
    write(NEW_FILE, 'x\n')
    write(NESTED_FILE, 'x\n')

    assert.deepEqual(gitLines('git diff --name-only HEAD'), [EXISTING], '잘못된 형태는 새 파일을 빠뜨린다')

    const listed = gitLines(standard(PURPOSE.changedFiles, 'git'))
    assert.deepEqual(listed.map(l => l.slice(3)).sort(), [EXISTING, NEW_FILE, NESTED_FILE].sort())
  })

  test('바뀐 파일 목록은 이 토픽 폴더만 빼고 저장소 전체에서 찾는다', () => {
    const progress = `docs/topics/${TOPIC}/implementation-plan.md`
    const otherTopic = 'docs/topics/other/spec.md'
    write(progress, '- [ ] T1.1\n')
    git('add', progress)
    git('commit', '-qm', 'plan')
    write(progress, '- [x] T1.1\n')
    write(NESTED_FILE, 'x\n')
    write(NEW_FILE, 'x\n')
    write(otherTopic, 'x\n')

    const paths = command => gitLines(command).map(l => l.slice(3)).sort()
    const narrow = 'git status --porcelain --untracked-files=all -- sub'
    assert.deepEqual(paths(narrow), [NESTED_FILE], '좁은 범위는 범위 밖의 변경을 놓친다')
    assert.deepEqual(paths(standard(PURPOSE.changedFiles, 'git')), [NEW_FILE, NESTED_FILE, otherTopic].sort())
  })

  test('스테이징한 변경도 기존 파일용 표준 명령이 모두 찾는다', () => {
    write(EXISTING, `${INITIAL.replace('- old item\n', '')}a ${PHRASE} here\n`)
    git('add', EXISTING)

    assert.equal(deletedCount(standard(PURPOSE.noDeleted, 'git')), '1')
    assert.equal(gitLines(standard(PURPOSE.absent, 'git')).length, 1)
    assert.deepEqual(addedLines(standard(PURPOSE.present, 'git')), [`+a ${PHRASE} here`])
    assert.equal(gitLines(fill(pathCheckCommand())).length, 1)
  })

  test('틀린 경로는 Path check가 비고 새 파일용 grep은 2로 끝나 드러난다', () => {
    write(EXISTING, `${INITIAL}a ${PHRASE} here\n`)
    const wrong = { path: MISSING }

    assert.deepEqual(gitLines(standard(PURPOSE.absent, 'git', wrong)), [])
    assert.deepEqual(gitLines(fill(pathCheckCommand(), wrong)), [])
    assert.equal(shell(standard(PURPOSE.absent, 'grep', wrong)).status, 2)
  })
})

test('값을 채운 표준 명령에 flow-impl이 금지하는 토큰이 없다', () => {
  const commands = [...readRows().flatMap(r => r.commands), pathCheckCommand()].map(c => fill(c))
  commands.forEach(assertNoForbiddenToken)
})

test('섹션의 경로 지정 git diff 명령은 모두 HEAD와 비교한다', () => {
  const commands = commandsIn(readSection().join('\n')).filter(c => c.startsWith('git diff') && c.includes(' -- '))
  assert.ok(commands.length > 0, '경로를 지정한 git diff 명령을 찾지 못했다')
  assert.deepEqual(commands.filter(c => !c.includes(' HEAD -- ')), [])
})
