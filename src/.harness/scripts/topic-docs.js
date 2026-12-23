#!/usr/bin/env node
// topic-docs.js — 토픽 문서(docs/topics/<topic>/)의 기준 브랜치 확정 커밋·커밋 확인 CLI
// 사용법: node .harness/scripts/topic-docs.js <subcommand> --topic=<topic> [options]
//   commit --kind=<spec|plan>   (stdin: 커밋 메시지) 대상 문서를 경로 한정 커밋하고 기준 브랜치로 push한다
//   check [--ref=<branch>]      세 문서가 <ref>에 커밋돼 있고 작업 트리와 같은지 확인한다
//   retire                      (stdin: 커밋 메시지) 추적 토픽 폴더를 지우는 커밋을 만들고 push한다
// 저장소 루트 = 실행 cwd. 출력은 stdout 한 줄 JSON이다. 판정 문제는 종료 코드 0 + ok:false(problems[{code,detail}]),
// 인자·실행 오류는 종료 코드 1 + {"ok":false,"error":...}이며 stderr에 사용법을 쓴다.
// commit·retire는 커밋 전에 원격 기준 브랜치를 가져와 비교한다. 원격만 앞서고 토픽 폴더가 같으면 fast-forward한 뒤
// 커밋하고, 맞출 수 없으면 커밋 전에 멈춘다. 당겨 온 커밋 수는 fastForwarded로 알린다(당긴 뒤 난 실행 오류 포함).
// 재실행하면 "커밋 안 됨"·"push 안 됨"을 감지해 남은 단계부터 이어 간다. rebase·merge 커밋은 만들지 않으며,
// 가져온 뒤 원격이 또 바뀌는 등으로 push가 거절되면 커밋은 로컬에 남는다.
import { readFileSync, realpathSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  TopicDocsError, TRACKED_ROOT, validateTopic, isValidRefName, parseArgs, optionalString, requireString,
  git, gitOk, failureText, fullFailureText, splitZ, assertRepoRoot, readTopicField, resolveBase, resolveRemote,
  isInTopicDir, currentBranch, existsInTree, hasChanges, commitPaths,
} from './topic-docs-lib.js'

const USAGE = [
  'usage: node .harness/scripts/topic-docs.js <subcommand> --topic=<topic> [options]',
  'subcommands: commit --kind=<spec|plan> (stdin: message) | check [--ref=<branch>] | retire (stdin: message)',
].join('\n')

const DOC_FILE_DECISIONS = 'spec-decisions.md'
const KIND_FIELDS = Object.freeze({ spec: 'spec', plan: 'plan' })

const problem = (code, detail) => ({ code, detail })
const result = (committed, pushed, problems, fastForwarded = 0) => ({
  ok: problems.length === 0, committed, pushed, fastForwarded, problems,
})
const stopped = (...problems) => result(null, false, problems)
const errorText = err => (err instanceof TopicDocsError ? err.message : `unexpected error: ${err.message}`)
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

// 순서: 기준 브랜치 확인 → 변경 감지·메시지 읽기 → fetch → 원격과 비교 → fast-forward → 커밋 → push.
// needsCommit()은 커밋할 변경이 있는지, makeCommit(message)은 커밋을 만드는 함수다. 맞출 수 없으면 커밋 전에 멈춘다
function publish(root, topic, { needsCommit, makeCommit, readStdin }) {
  const base = resolveBase(root, topic, { pin: true })
  if (base === null) return stopped(problem('base-not-configured', topic))
  const remote = resolveRemote(root)
  const mismatch = branchMismatch(root, base)
  if (mismatch !== null) return stopped(mismatch)
  const message = needsCommit() ? requireMessage(readStdin) : null
  const tracking = `refs/remotes/${remote}/${base}`
  const fetched = git(root, ['fetch', '-q', remote, `+refs/heads/${base}:${tracking}`])
  if (fetched.status !== 0) return stopped(problem('fetch-failed', failureText(fetched)))
  // fetch하는 동안 다른 세션이 브랜치를 바꿨을 수 있으므로 HEAD를 쓰기 전에 다시 확인한다
  const switched = branchMismatch(root, base)
  if (switched !== null) return stopped(switched)
  // 다른 worktree의 fetch가 추적 ref를 옮길 수 있으므로 한 번만 읽고, 이후 판정은 모두 이 SHA로 한다
  const remoteSha = gitOk(root, ['rev-parse', '--verify', `${tracking}^{commit}`]).trim()
  const { ahead, behind } = divergence(root, remoteSha)
  if (behind > 0) {
    const problems = remoteConflicts(root, topic, remoteSha, { ahead, behind })
    if (problems.length > 0) return stopped(...problems)
    if (message === null) return stopped()
    const failure = fastForward(root, base, remoteSha)
    if (failure !== null) return stopped(problem('fast-forward-failed', failure))
  }
  return withFastForwarded(behind, () => {
    const moved = branchMismatch(root, base)
    if (moved !== null) return result(null, false, [moved], behind)
    const committed = message !== null && needsCommit() ? makeCommit(message) : null
    return result(committed, ...pushAhead(root, remote, base, remoteSha), behind)
  })
}

// 체크아웃한 브랜치가 기준 브랜치와 다르면 그 문제, 같으면 null
function branchMismatch(root, base) {
  const branch = currentBranch(root)
  return branch === base ? null : problem('branch-mismatch', `${branch || '(detached HEAD)'} != ${base}`)
}

// HEAD에만 있는 커밋 수(ahead)와 원격에만 있는 커밋 수(behind)
function divergence(root, remoteSha) {
  const counts = gitOk(root, ['rev-list', '--left-right', '--count', `HEAD...${remoteSha}`]).trim().split(/\s+/)
  const [ahead, behind] = counts.map(Number)
  return { ahead, behind }
}

// 원격이 앞서 있을 때 fast-forward로 맞출 수 없는 이유. 없으면 빈 배열
function remoteConflicts(root, topic, remoteSha, { ahead, behind }) {
  if (ahead > 0) return [problem('base-diverged', `ahead ${ahead}, behind ${behind}`)]
  const args = ['diff-tree', '-r', '-z', '--name-only', '--no-renames', 'HEAD', remoteSha, '--', `${TRACKED_ROOT}${topic}`]
  return splitZ(gitOk(root, args)).map(p => problem('remote-topic-changed', p))
}

// 기준 브랜치를 remoteSha로 fast-forward한다. 반환: 실패 설명 또는 null(성공)
// 사용자 설정(branch.<base>.mergeOptions의 --squash·-s ours, pull.twohead=ours)이 있으면 --ff-only여도 HEAD가
// 그대로이거나 merge 커밋이 생긴다. 두 설정을 덮어쓰되 mergeOptions의 서명 검증 옵션은 다시 넘기고,
// 끝난 뒤 HEAD가 remoteSha인지 확인한다
function fastForward(root, base, remoteSha) {
  const overrides = ['-c', `branch.${base}.mergeOptions=`, '-c', 'pull.twohead=ort']
  const options = ['--ff-only', '--no-autostash', '--no-overwrite-ignore', ...signatureOptions(root, base)]
  const merged = git(root, [...overrides, 'merge', ...options, remoteSha])
  if (merged.status !== 0) return fullFailureText(merged)
  const head = headSha(root)
  if (head === remoteSha) return null
  return `HEAD is ${head}, not ${remoteSha}, after the merge; the local branch or index may have changed. `
    + 'Check git hooks and merge settings before rerunning'
}

// branch.<base>.mergeOptions에 있는 서명 검증 옵션(--verify-signatures·--no-verify-signatures)
function signatureOptions(root, base) {
  const configured = git(root, ['config', '--get', `branch.${base}.mergeOptions`]).stdout
  return configured.split(/\s+/).filter(option => /^--(no-)?verify-signatures$/.test(option))
}

// fast-forward한 뒤의 단계를 실행한다. 실행 오류가 나도 기준 브랜치를 옮긴 사실을 알리도록 커밋 수를 싣는다
function withFastForwarded(fastForwarded, step) {
  try {
    return step()
  } catch (err) {
    if (fastForwarded === 0) throw err
    throw new TopicDocsError(errorText(err), { fastForwarded, cause: err })
  }
}

// 앞선 커밋이 모두 docs/topics/ 아래만 바꿀 때만 push한다. 반환: [pushed, problems]
function pushAhead(root, remote, base, remoteSha) {
  const ahead = gitOk(root, ['rev-list', `${remoteSha}..HEAD`]).split('\n').filter(Boolean)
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
  if (!isInTopicDir(docPath, topic)) return stopped(problem('outside-topic-dir', docPath))
  // 주 문서는 작업 트리에 있어야 한다. HEAD에만 있으면(작업 트리에서 지워짐) 삭제를 확정 커밋으로 올리지 않는다
  if (!existsSync(join(root, docPath))) return stopped(problem('doc-missing', docPath))
  const paths = commitTargets(root, kind, docPath)
  const makeCommit = message => {
    // git rm으로 지운 경로는 add할 수 없다. 작업 트리에 있는 경로만 add하고, 삭제는 경로 한정 커밋이 기록한다
    const present = paths.filter(p => existsSync(join(root, p)))
    if (present.length > 0) gitOk(root, ['add', '--', ...present])
    gitOk(root, ['commit', '-q', '-F', '-', '--', ...paths], { input: message })
    return headSha(root)
  }
  return publish(root, topic, { needsCommit: () => hasChanges(root, paths), makeCommit, readStdin })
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
  if (edited.length > 0) return stopped(...edited.map(p => problem('uncommitted-changes', p)))
  const needsCommit = () => gitOk(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', dir]) !== ''
  const makeCommit = message => {
    gitOk(root, ['rm', '-r', '-q', '--ignore-unmatch', '--', dir])
    gitOk(root, ['commit', '-q', '-F', '-', '--', dir], { input: message })
    return headSha(root)
  }
  const { committed, pushed, fastForwarded, problems } = publish(root, topic, { needsCommit, makeCommit, readStdin })
  // 추적되지 않아 커밋으로 지워지지 않은 파일이 폴더에 남으면 알린다(커밋·push 결과는 그대로 보고)
  const left = withFastForwarded(fastForwarded, () =>
    splitZ(gitOk(root, ['ls-files', '-z', '--others', '--exclude-standard', '--', dir])))
  return result(committed, pushed, [...problems, ...left.map(p => problem('untracked-left', p))], fastForwarded)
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
    const moved = err.fastForwarded > 0 ? { fastForwarded: err.fastForwarded } : {}
    write(`${JSON.stringify({ ok: false, error: errorText(err), ...moved })}\n`)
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
