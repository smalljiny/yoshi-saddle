#!/usr/bin/env node
// spec-review 스킬의 앵커 검사. 두 파일을 읽기만 하고 아무 파일도 쓰지 않는다.
// 사용법: node .harness/scripts/spec-anchor-check.js <decisions-path> <spec-path>
// 형식: .harness/contracts/spec-decisions.md > Parsing 0–5

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const USAGE = 'Usage: node .harness/scripts/spec-anchor-check.js <decisions-path> <spec-path>\n'

const readLines = (path) => fs.readFileSync(path, 'utf8').split(/\r?\n/)

/** 완전한 앵커마다 `R<n>-<k> present|absent` 한 줄을 파일 순서대로 돌려준다 */
export function checkAnchors(lines, specLines) {
  const spec = new Set(specLines.map((line) => line.trimEnd()))
  const results = []
  let inRound = false
  let i = 0
  while (i < lines.length) {
    if (/^## /.test(lines[i])) {
      inRound = /^## Round /.test(lines[i])
      i += 1
      continue
    }
    const heading = lines[i].match(/^### Anchor (R[0-9]+-[0-9]+)$/)
    if (heading === null || !inRound) {
      i += 1
      continue
    }
    let open = i + 1
    while (open < lines.length && lines[open].trim() === '') open += 1
    const fence = open < lines.length ? lines[open].match(/^(~{4,})text$/) : null
    if (fence === null) {
      i = open
      continue
    }
    const close = lines.indexOf(fence[1], open + 1)
    // 닫히지 않은 울타리는 파일 끝까지 이어지므로 더 읽을 앵커가 없다
    if (close === -1) break
    if (close === open + 2) {
      const state = spec.has(lines[open + 1].trimEnd()) ? 'present' : 'absent'
      results.push(`${heading[1]} ${state}`)
    }
    i = close + 1
  }
  return results
}

function main(args) {
  // 빈 문자열도 인자 하나로 센다. 개수만 검사한다
  if (args.length !== 2) {
    process.stderr.write(USAGE)
    return 2
  }
  const [decisionsPath, specPath] = args
  if (!fs.existsSync(decisionsPath)) return 0
  const results = checkAnchors(readLines(decisionsPath), readLines(specPath))
  if (results.length > 0) process.stdout.write(`${results.join('\n')}\n`)
  return 0
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
