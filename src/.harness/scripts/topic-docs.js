#!/usr/bin/env node
// topic-docs.js — 토픽 문서(docs/topics/<topic>/)의 기준 브랜치 확정 커밋·커밋 확인 CLI
// 사용법: node .harness/scripts/topic-docs.js <subcommand> --topic=<topic> [options]
//   commit --kind=<spec|plan>   (stdin: 커밋 메시지) 대상 문서를 경로 한정 커밋하고 기준 브랜치로 push한다
//   check [--ref=<branch>]      세 문서가 <ref>에 커밋돼 있고 작업 트리와 같은지 확인한다
//   retire                      (stdin: 커밋 메시지) 추적 토픽 폴더를 지우는 커밋을 만들고 push한다
// 저장소 루트 = 실행 cwd. 출력은 stdout 한 줄 JSON이다. 판정 문제는 종료 코드 0 + ok:false(problems[{code,detail}]),
// 인자·실행 오류는 종료 코드 1 + {"ok":false,"error":...}이며 stderr에 사용법을 쓴다.
// 재실행하면 "커밋 안 됨"·"push 안 됨"을 감지해 남은 단계부터 이어 간다. push 거절 시 rebase·merge하지 않는다.
import { readFileSync, realpathSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  TopicDocsError, TRACKED_ROOT, validateTopic, isValidRefName, parseArgs, optionalString, requireString,
  git, gitOk, failureText, splitZ, assertRepoRoot, readTopicField, resolveBase, resolveRemote, isInTopicDir,
  currentBranch, existsInTree, hasChanges, commitPaths,
} from './topic-docs-lib.js'

const USAGE = [
  'usage: node .harness/scripts/topic-docs.js <subcommand> --topic=<topic> [options]',
  'subcommands: commit --kind=<spec|plan> (stdin: message) | check [--ref=<branch>] | retire (stdin: message)',
].join('\n')

const DOC_FILE_DECISIONS = 'spec-decisions.md'
const KIND_FIELDS = Object.freeze({ spec: 'spec', plan: 'plan' })

const problem = (code, detail) => ({ code, detail })
const result = (committed, pushed, problems) => ({ ok: problems.length === 0, committed, pushed, problems })
const parentDir = path => path.slice(0, path.lastIndexOf('/'))

// 작업 트리나 rev 트리 중 한쪽에 있는 경로인지
const presentIn = (root, rev, path) => existsSync(join(root, path)) || existsInTree(root, rev, path)

// 커밋이 필요할 때만 stdin 메시지를 읽는다. 비어 있으면 실행 오류(아무것도 바꾸기 전)
function requireMessage(readStdin) {
  const message = readStdin()
  if (message.trim() === '') throw new TopicDocsError('commit message (stdin) is empty')
  return message
}

const headSha = root => gitOk(root, ['rev-parse', 'HEAD']).trim()

// ---------- 기준 브랜치 커밋·push 공통 흐름 ----------

// 기준 브랜치·원격을 정하고 체크아웃 브랜치를 확인한 뒤 stage()로 커밋하고, 앞선 커밋이 모두
// docs/topics/ 아래만 바꿀 때만 push한다. stage()는 커밋 SHA 또는 null(커밋할 것 없음)을 돌려준다
function publish(root, topic, stage) {
  const base = resolveBase(root, topic, { pin: true })
  if (base === null) return result(null, false, [problem('base-not-configured', topic)])
  const remote = resolveRemote(root)
  const branch = currentBranch(root)
  if (branch !== base) {
    return result(null, false, [problem('branch-mismatch', `${branch || '(detached HEAD)'} != ${base}`)])
  }
  const committed = stage()
  return result(committed, ...pushAhead(root, remote, base))
}

// 반환: [pushed, problems]
function pushAhead(root, remote, base) {
  const tracking = `refs/remotes/${remote}/${base}`
  const fetched = git(root, ['fetch', '-q', remote, `+refs/heads/${base}:${tracking}`])
  if (fetched.status !== 0) return [false, [problem('fetch-failed', failureText(fetched))]]
  const ahead = gitOk(root, ['rev-list', `${tracking}..HEAD`]).split('\n').filter(Boolean)
  if (ahead.length === 0) return [false, []]
  const unrelated = ahead.flatMap(sha => commitPaths(root, sha)
    .filter(p => !p.startsWith(TRACKED_ROOT))
    .map(p => problem('unrelated-local-commits', `${sha.slice(0, 12)} ${p}`)))
  if (unrelated.length > 0) return [false, unrelated]
  const pushed = git(root, ['push', '-q', remote, `HEAD:refs/heads/${base}`])
  if (pushed.status !== 0) return [false, [problem('push-rejected', failureText(pushed))]]
  return [true, []]
}

// ---------- commit ----------

// 커밋 대상 경로. spec은 spec-decisions.md가 작업 트리나 HEAD 트리에 있을 때만 더한다
function commitTargets(root, kind, docPath) {
  if (kind !== 'spec') return [docPath]
  const decisions = `${parentDir(docPath)}/${DOC_FILE_DECISIONS}`
  return presentIn(root, 'HEAD', decisions) ? [docPath, decisions] : [docPath]
}

function commitCmd({ root, args, readStdin }) {
  const topic = validateTopic(requireString(args, 'topic'))
  const kind = requireString(args, 'kind')
  if (!Object.hasOwn(KIND_FIELDS, kind)) throw new TopicDocsError(`invalid --kind: ${kind} (expected spec or plan)`)
  const docPath = readTopicField(root, topic, KIND_FIELDS[kind])
  if (docPath === '') throw new TopicDocsError(`topic field ${KIND_FIELDS[kind]} is not set`)
  if (!isInTopicDir(docPath, topic)) return result(null, false, [problem('outside-topic-dir', docPath)])
  // 주 문서는 작업 트리에 있어야 한다. HEAD에만 있으면(작업 트리에서 지워짐) 삭제를 확정 커밋으로 올리지 않는다
  if (!existsSync(join(root, docPath))) return result(null, false, [problem('doc-missing', docPath)])
  const paths = commitTargets(root, kind, docPath)
  return publish(root, topic, () => {
    if (!hasChanges(root, paths)) return null
    const message = requireMessage(readStdin)
    // git rm으로 지운 경로는 add할 수 없다. 작업 트리에 있는 경로만 add하고, 삭제는 경로 한정 커밋이 기록한다
    const present = paths.filter(p => existsSync(join(root, p)))
    if (present.length > 0) gitOk(root, ['add', '--', ...present])
    gitOk(root, ['commit', '-q', '-F', '-', '--', ...paths], { input: message })
    return headSha(root)
  })
}

// ---------- retire ----------

function retireCmd({ root, args, readStdin }) {
  const topic = validateTopic(requireString(args, 'topic'))
  const dir = `${TRACKED_ROOT}${topic}`
  // 추적 파일의 미커밋 수정·추가가 있으면 지우지 않고 알린다(삭제만 스테이징된 이전 실행은 이어 간다)
  // 작업 트리(HEAD 대비)와 인덱스(--cached) 양쪽을 본다. 스테이징만 된 수정도 미커밋 편집이다
  const diffArgs = ['diff', '--name-only', '-z', '--no-renames', '--diff-filter=d']
  const edited = [...new Set([
    ...splitZ(gitOk(root, [...diffArgs, 'HEAD', '--', dir])),
    ...splitZ(gitOk(root, [...diffArgs, '--cached', 'HEAD', '--', dir])),
  ])].sort()
  if (edited.length > 0) return result(null, false, edited.map(p => problem('uncommitted-changes', p)))
  const published = publish(root, topic, () => {
    if (gitOk(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', dir]) === '') return null
    const message = requireMessage(readStdin)
    gitOk(root, ['rm', '-r', '-q', '--ignore-unmatch', '--', dir])
    gitOk(root, ['commit', '-q', '-F', '-', '--', dir], { input: message })
    return headSha(root)
  })
  // 추적되지 않아 커밋으로 지워지지 않은 파일이 폴더에 남으면 알린다(커밋·push 결과는 그대로 보고)
  const left = splitZ(gitOk(root, ['ls-files', '-z', '--others', '--exclude-standard', '--', dir]))
    .map(p => problem('untracked-left', p))
  return result(published.committed, published.pushed, [...published.problems, ...left])
}

// ---------- check ----------

// 한 경로가 ref에 커밋돼 있고 작업 트리와 같은지
function isCommitted(root, ref, path) {
  if (!existsInTree(root, ref, path) || !existsSync(join(root, path))) return false
  if (splitZ(gitOk(root, ['ls-files', '-z', '--others', '--exclude-standard', '--', path])).length > 0) return false
  const diff = git(root, ['diff', '--quiet', '--no-ext-diff', '--no-textconv', ref, '--', path])
  if (diff.status !== 0 && diff.status !== 1) throw new TopicDocsError(`git diff failed: ${failureText(diff)}`)
  return diff.status === 0
}

// spec·plan 필드 값을 읽고 검사한다. 반환: { paths, problems }
function checkTargets(root, topic, ref) {
  const problems = []
  const valid = {}
  for (const field of ['spec', 'plan']) {
    const value = readTopicField(root, topic, field)
    if (value === '') problems.push(problem('field-not-set', field))
    else if (!isInTopicDir(value, topic)) problems.push(problem('outside-topic-dir', value))
    else valid[field] = value
  }
  const paths = []
  if (Object.hasOwn(valid, 'spec')) {
    const decisions = `${parentDir(valid.spec)}/${DOC_FILE_DECISIONS}`
    paths.push(valid.spec, ...(presentIn(root, ref, decisions) ? [decisions] : []))
  }
  if (Object.hasOwn(valid, 'plan')) paths.push(valid.plan)
  return { paths, problems }
}

function checkCmd({ root, args }) {
  const topic = validateTopic(requireString(args, 'topic'))
  const given = optionalString(args, 'ref')
  if (given !== undefined && !isValidRefName(given)) throw new TopicDocsError(`invalid --ref: ${given}`)
  const ref = given ?? resolveBase(root, topic, { pin: false })
  if (ref === null) return { ok: false, ref: null, problems: [problem('base-not-configured', topic)] }
  if (git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).status !== 0) {
    return { ok: false, ref, problems: [problem('ref-not-found', ref)] }
  }
  const { paths, problems } = checkTargets(root, topic, ref)
  const missing = paths.filter(p => !isCommitted(root, ref, p)).map(p => problem('not-committed', p))
  const all = [...problems, ...missing]
  return { ok: all.length === 0, ref, problems: all }
}

// ---------- 진입점 ----------

const SUBCOMMANDS = Object.freeze({ commit: commitCmd, check: checkCmd, retire: retireCmd })

// 반환: 종료 코드. 출력은 write로 한 줄 JSON
export function main(argv, {
  cwd = process.cwd(), write = s => process.stdout.write(s), writeErr = s => process.stderr.write(s),
  readStdin = () => readFileSync(0, 'utf8'),
} = {}) {
  const [subcommand, ...rest] = argv
  try {
    if (!Object.hasOwn(SUBCOMMANDS, subcommand)) {
      throw new TopicDocsError(`unknown subcommand: ${subcommand}. Available: ${Object.keys(SUBCOMMANDS).join(', ')}`)
    }
    assertRepoRoot(cwd)
    const output = SUBCOMMANDS[subcommand]({ root: cwd, args: parseArgs(rest), readStdin })
    write(`${JSON.stringify(output)}\n`)
    return 0
  } catch (err) {
    const error = err instanceof TopicDocsError ? err.message : `unexpected error: ${err.message}`
    write(`${JSON.stringify({ ok: false, error })}\n`)
    writeErr(`${USAGE}\n`)
    return 1
  }
}

function isEntryPoint() {
  try {
    return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isEntryPoint()) process.exitCode = main(process.argv.slice(2))
