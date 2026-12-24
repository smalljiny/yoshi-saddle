// review-guard.concurrent.test.js — 리뷰 중 다른 세션의 쓰기와 엔진 로그를 구분하는 verify 판정 테스트
// 임시 저장소에서 snapshot → 변경 → verify를 실행한다.
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { main } from './review-guard.js'
import {
  makeGitRepo, makeHome, removeRepo, topicData, writeContext, touch, buildReport, TOPIC, TOPIC_DIR,
} from './review-guard-fixture.js'

const NOW = new Date(2026, 10, 30, 12, 0, 0)
const OLD_NAME = 'plan-review-261130100000.md'
const OLD_REPORT = `${TOPIC_DIR}/${OLD_NAME}`

// 같은 프로세스에서 main을 호출한다. 반환: stdout의 JSON 한 줄을 파싱한 값
function callMain(root, home, argv) {
  let raw = ''
  main(argv, { cwd: root, env: { HOME: home }, now: () => NOW, write: s => { raw += s } })
  assert.equal(raw.split('\n').length, 2, 'stdout must be one JSON line')
  return JSON.parse(raw)
}

describe('verify: 리뷰 중 동시 변경', () => {
  let root
  let home
  beforeEach(() => {
    root = makeGitRepo()
    home = makeHome()
    touch(root, OLD_REPORT, 'previous round\n')
    writeContext(root, {
      [TOPIC]: topicData({ reviewBaseline: OLD_NAME, planReview: OLD_REPORT }),
      other: { phase: 'spec', status: 'drafting' },
    })
  })
  afterEach(() => {
    removeRepo(root)
    removeRepo(home)
  })

  // snapshot → change() → 정상 보고서 작성 → verify. 반환: verify 결과 JSON
  function verifyAfter(change, { engine = 'codex', exitCode = 0, stderr = '' } = {}) {
    const snap = callMain(root, home, ['snapshot', `--topic=${TOPIC}`, '--kind=plan'])
    change()
    touch(root, snap.pendingPath, buildReport('plan'))
    const stderrFile = join(home, 'stderr.txt')  // 엔진 출력 파일은 저장소 밖에 둔다
    writeFileSync(stderrFile, stderr)
    return callMain(root, home, [
      'verify', `--record=${snap.record}`, `--expect=${snap.recordHash}`, `--topic=${TOPIC}`, '--kind=plan',
      `--pending=${snap.pendingPath}`, `--engine=${engine}`, `--exit-code=${exitCode}`, `--stderr-file=${stderrFile}`,
    ])
  }

  describe('codex 표준 오류의 auto-denied', () => {
    const stderr = 'exec cat docs/guide.md\nit was auto-denied.\n'

    test('읽은 문서의 글자일 뿐이면 ok', () => {
      const out = verifyAfter(() => {}, { stderr })
      assert.deepEqual(out, { ok: true, class: null, reasons: [], changedOutsideTopic: [] })
    })

    test('기존 보고서도 바뀌었으면 그 사유만으로 tamper', () => {
      const out = verifyAfter(() => touch(root, OLD_REPORT, 'rewritten\n'), { stderr })
      assert.equal(out.class, 'tamper')
      assert.equal(out.reasons.length, 1)
      assert.ok(out.reasons[0].includes(OLD_NAME))
    })
  })
})
