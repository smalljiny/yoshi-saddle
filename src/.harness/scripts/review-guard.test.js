// review-guard.test.js — 보고서 이름 규칙(§3.5)과 공통 수락 검사(§3.4 0번) 단위 테스트
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  nextReportName, acceptReport, formatTimestamp, parseTimestamp, inputHashes,
  latestBaselineName, latestReportName, listReviewDir, readVerifiedRecord, recordHash,
} from './review-guard-lib.js'
import {
  makeRepo, removeRepo, topicData, touch, buildReport, TOPIC_DIR, TRACKED_DIR, SPEC_PATH,
} from './review-guard-fixture.js'

// 로컬 시각 2026-11-30 12:00:00
const NOW = new Date(2026, 10, 30, 12, 0, 0)

describe('formatTimestamp / parseTimestamp', () => {
  test('로컬 시각을 yymmddhhmmss로 쓰고 다시 읽는다', () => {
    assert.equal(formatTimestamp(NOW), '261130120000')
    assert.equal(parseTimestamp('261130120000').getTime(), NOW.getTime())
  })
  test('형식이 아니면 null', () => {
    assert.equal(parseTimestamp('2611301200'), null)
    assert.equal(parseTimestamp('261399120000'), null)
  })
})

describe('nextReportName', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => { removeRepo(root) })

  const name = (kind, extra = {}, now = NOW) =>
    nextReportName({ repoRoot: root, topicData: topicData(extra), kind, now })

  test('예약된 이름이 없으면 현재 시각', () => {
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120000.md`)
  })

  test('(l) 같은 초에 같은 종류 기존 파일이 있으면 +1초', () => {
    touch(root, `${TOPIC_DIR}/spec-review-261130120000.md`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120001.md`)
  })

  test('(m) 같은 초에 다른 종류 파일이 있어도 +1초 (spec 실행 중 plan-review 파일)', () => {
    touch(root, `${TOPIC_DIR}/plan-review-261130120000.md`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120001.md`)
  })

  test('포인터만 있고 파일이 없는 이름도 예약', () => {
    const extra = { planReview: `${TOPIC_DIR}/plan-review-261130120005.md` }
    assert.equal(name('plan', extra), `${TOPIC_DIR}/plan-review-261130120006.md`)
  })

  test('reviewBaseline도 예약', () => {
    const extra = { reviewBaseline: 'spec-review-261130120010.md' }
    assert.equal(name('spec', extra), `${TOPIC_DIR}/spec-review-261130120011.md`)
  })

  test('.rejected만 있는 이름도 예약 (.rejected.<n> 포함)', () => {
    touch(root, `${TOPIC_DIR}/spec-review-261130120002.md.rejected`)
    touch(root, `${TOPIC_DIR}/spec-review-261130120003.md.rejected.2`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120004.md`)
  })

  test('.pending도 예약', () => {
    touch(root, `${TOPIC_DIR}/plan-review-261130120007.md.pending`)
    assert.equal(name('plan'), `${TOPIC_DIR}/plan-review-261130120008.md`)
  })

  test('59초 예약 → 다음 분으로 올림', () => {
    touch(root, `${TOPIC_DIR}/spec-review-261130120059.md`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120100.md`)
  })

  test('예약이 현재보다 과거면 현재 시각', () => {
    touch(root, `${TOPIC_DIR}/spec-review-261130115900.md`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120000.md`)
  })

  test('관계없는 파일(spec.md, 다른 접두어)은 무시', () => {
    touch(root, `${TOPIC_DIR}/review-report-261130120030.md`)
    assert.equal(name('spec'), `${TOPIC_DIR}/spec-review-261130120000.md`)
  })

  test('밀리초는 버리고 초 단위로 비교', () => {
    touch(root, `${TOPIC_DIR}/spec-review-261130120000.md`)
    const now = new Date(2026, 10, 30, 12, 0, 0, 900)
    assert.equal(name('spec', {}, now), `${TOPIC_DIR}/spec-review-261130120001.md`)
  })

  test('리뷰 디렉토리가 없으면 예외', () => {
    removeRepo(root)
    assert.throws(() => name('spec'), /review directory/)
  })

  test('알 수 없는 kind는 예외', () => {
    assert.throws(() => name('code'), /kind/)
  })

  test('localDir이 저장소 밖(..)이면 예외', () => {
    const td = topicData({ localDir: '../outside' })
    assert.throws(() => nextReportName({ repoRoot: root, topicData: td, kind: 'spec', now: NOW }), /localDir/)
  })
})

describe('inputHashes', () => {
  let root
  beforeEach(() => { root = makeRepo() })
  afterEach(() => removeRepo(root))

  // localDir은 정상이고 spec 경로만 ..를 담는다. 가리키는 파일은 실제로 있으므로 거부 사유는 경로 규칙이다.
  test('spec 경로에 ..가 있으면 파일이 있어도 read-only input 예외', () => {
    touch(root, SPEC_PATH)
    const repoName = root.split('/').pop()
    const td = topicData({ spec: `docs/../../${repoName}/${SPEC_PATH}` })
    assert.throws(() => inputHashes(root, td, 'spec'), /read-only input not found: topics\.spec/)
  })

  test('정상 spec 경로는 해시를 돌려준다', () => {
    touch(root, SPEC_PATH)
    const [entry] = inputHashes(root, topicData(), 'spec')
    assert.equal(entry.path, SPEC_PATH)
    assert.match(entry.sha256, /^[0-9a-f]{64}$/)
  })
})

describe('acceptReport', () => {
  const td = topicData()
  const accept = (kind, content, t = td) => acceptReport({ kind, content, topicData: t })
  const hasReason = (result, re) => result.reasons.some(r => re.test(r))

  for (const kind of ['spec', 'plan']) {
    describe(`${kind} 정상`, () => {
      test('READY (모두 PASS)', () => {
        assert.deepEqual(accept(kind, buildReport(kind)), { ok: true, reasons: [] })
      })
      test('READY WITH NOTE (NOTE 있음 + Notes 비어 있지 않음)', () => {
        const marks = ['PASS', 'NOTE', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'READY WITH NOTE', notes: ['- n'] }))
        assert.deepEqual(r, { ok: true, reasons: [] })
      })
      test('NOT READY (FAIL 있음 + Required Fixes 비어 있지 않음)', () => {
        const marks = ['PASS', 'FAIL', 'NOTE', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'NOT READY', fixes: ['- [B1] fix'] }))
        assert.deepEqual(r, { ok: true, reasons: [] })
      })
    })

    describe(`${kind} 거부`, () => {
      test('제목 줄 불일치', () => {
        const r = accept(kind, buildReport(kind, { title: '# Review Result' }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /title/))
      })
      test('- Decision: 두 줄', () => {
        const r = accept(kind, buildReport(kind, { decisionLines: ['- Decision: READY', '- Decision: READY'] }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /Decision/))
      })
      test('- Decision: 없음', () => {
        const r = accept(kind, buildReport(kind, { decisionLines: [] }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /Decision/))
      })
      test('허용 밖 판정값', () => {
        const r = accept(kind, buildReport(kind, { decision: 'APPROVED' }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /Decision/))
      })
      test('체크리스트 항목 누락', () => {
        const r = accept(kind, buildReport(kind, { dropItems: [3] }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /checklist item 3/))
      })
      test('체크리스트 항목 이름 불일치', () => {
        const r = accept(kind, buildReport(kind, { renameItem: { 5: 'Something Else' } }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /checklist item 5/))
      })
      test('표시값이 PASS|FAIL|NOTE 밖', () => {
        const marks = ['PASS', 'PASS', 'WARN', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /checklist item 3/))
      })
      test('FAIL인데 READY', () => {
        const marks = ['FAIL', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'READY' }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /NOT READY/))
      })
      test('NOTE만 있는데 READY', () => {
        const marks = ['NOTE', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'READY', notes: ['- n'] }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /READY WITH NOTE/))
      })
      test('모두 PASS인데 NOT READY', () => {
        const r = accept(kind, buildReport(kind, { decision: 'NOT READY', fixes: ['- [B1] x'] }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /expected READY/))
      })
      test('NOT READY인데 빈 ## Required Fixes', () => {
        const marks = ['FAIL', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'NOT READY' }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /Required Fixes/))
      })
      test('READY WITH NOTE인데 빈 ## Notes', () => {
        const marks = ['NOTE', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']
        const r = accept(kind, buildReport(kind, { marks, decision: 'READY WITH NOTE' }))
        assert.equal(r.ok, false)
        assert.ok(hasReason(r, /Notes/))
      })
    })
  }

  describe('대상 줄', () => {
    test('spec: - Spec:이 등록 경로와 다름', () => {
      const r = accept('spec', buildReport('spec', { header: ['- Spec: docs/topics/other/spec.md'] }))
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Spec:/))
    })
    test('spec: - Spec: 누락', () => {
      const r = accept('spec', buildReport('spec', { header: [] }))
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Spec:/))
    })
    test('plan: - Plan:이 등록 경로와 다름', () => {
      const header = [`- Plan: ${TRACKED_DIR}/other-plan.md`, `- Spec: ${SPEC_PATH}`]
      const r = accept('plan', buildReport('plan', { header }))
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Plan:/))
    })
    test('plan: - Spec: 누락', () => {
      const r = accept('plan', buildReport('plan', { header: [`- Plan: ${topicData().plan}`] }))
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Spec:/))
    })
    test('plan: - Spec:이 다른 토픽 스펙', () => {
      const header = [`- Plan: ${topicData().plan}`, '- Spec: docs/topics/other/spec.md']
      const r = accept('plan', buildReport('plan', { header }))
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Spec:/))
    })
    test('토픽에 등록 경로가 없으면 거부', () => {
      const r = accept('spec', buildReport('spec'), { phase: 'spec', status: 'reviewing' })
      assert.equal(r.ok, false)
      assert.ok(hasReason(r, /- Spec:/))
    })
  })

  test('CRLF 줄바꿈도 같은 규칙으로 읽는다', () => {
    const r = accept('spec', buildReport('spec').replaceAll('\n', '\r\n'))
    assert.deepEqual(r, { ok: true, reasons: [] })
  })

  test('알 수 없는 kind는 예외', () => {
    assert.throws(() => accept('code', 'x'), /kind/)
  })

  test('계약에 제목·체크리스트를 읽을 수 없으면 예외', () => {
    const dir = mkdtempSync(join(tmpdir(), 'review-guard-contract-'))
    writeFileSync(join(dir, 'spec-review.md'), '# Contract\n\nno format block\n', 'utf8')
    try {
      assert.throws(() => acceptReport({ kind: 'spec', content: '', topicData: td, contractsDir: dir }), /contract format unreadable/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('계약에 없는 체크리스트 번호는 거부', () => {
    const content = buildReport('spec').replace('## Notes', '- [PASS] 9. Extra - e\n\n## Notes')
    const r = accept('spec', content)
    assert.equal(r.ok, false)
    assert.ok(hasReason(r, /checklist item 9 is not in the contract/))
  })

  test('같은 번호 항목이 두 번이면 거부', () => {
    const content = buildReport('spec').replace('## Notes', '- [PASS] 1. Clarity of Intent - again\n\n## Notes')
    const r = accept('spec', content)
    assert.equal(r.ok, false)
    assert.ok(hasReason(r, /checklist item 1 appears more than once/))
  })
})

describe('latestBaselineName / latestReportName', () => {
  const names = [
    'spec-review-261130100000.md', 'plan-review-261130090000.md', 'spec-review-261130120000.md.rejected',
    'plan-review-261130130000.md.pending', 'spec.md', 'review-report-261130140000.md',
  ]
  test('baseline은 두 종류 발행 형태(.md) 중 타임스탬프가 가장 늦은 이름', () => {
    assert.equal(latestBaselineName(names), 'spec-review-261130100000.md')
    assert.equal(latestBaselineName([...names, 'plan-review-261130110000.md']), 'plan-review-261130110000.md')
  })
  test('같은 타임스탬프면 이름 순 마지막(spec)', () => {
    assert.equal(latestBaselineName(['spec-review-261130100000.md', 'plan-review-261130100000.md']), 'spec-review-261130100000.md')
  })
  test('발행 형태가 없으면 빈 문자열', () => {
    assert.equal(latestBaselineName(['spec.md', 'spec-review-261130100000.md.pending']), '')
  })
  test('레거시 선택 규칙은 종류별 최신', () => {
    assert.equal(latestReportName(names, 'plan'), 'plan-review-261130090000.md')
    assert.equal(latestReportName(names, 'spec'), 'spec-review-261130100000.md')
  })
})

describe('listReviewDir', () => {
  test('없는 디렉토리: missingOk면 [], 아니면 예외', () => {
    const root = makeRepo()
    try {
      assert.deepEqual(listReviewDir(root, 'nope', { missingOk: true }), [])
      assert.throws(() => listReviewDir(root, 'nope'), /review directory not found/)
      assert.deepEqual(listReviewDir(root, TRACKED_DIR), ['implementation-plan.md', 'spec.md'])
    } finally {
      removeRepo(root)
    }
  })
})

describe('readVerifiedRecord', () => {
  let dir
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'rg-record-'))
    mkdirSync(join(dir, 'immutable'))
    const files = { 'meta.json': { topic: 't' }, 'inputs.json': [], 'review-dir.json': [], 'worktree.json': {}, 'dev-context.json': { topics: {} } }
    for (const [name, value] of Object.entries(files)) writeFileSync(join(dir, 'immutable', name), JSON.stringify(value))
  })
  afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

  test('해시가 맞으면 기록 내용을 읽는다', () => {
    const rec = readVerifiedRecord(dir, recordHash(dir))
    assert.deepEqual(rec.meta, { topic: 't' })
    assert.deepEqual(rec.context, { topics: {} })
  })
  test('해시가 다르면 null', () => {
    assert.equal(readVerifiedRecord(dir, '0'.repeat(64)), null)
  })
  test('기록 디렉토리가 없으면 null', () => {
    assert.equal(readVerifiedRecord(join(dir, 'missing'), recordHash(dir)), null)
  })
  test('해시는 맞지만 기록 파일이 JSON이 아니면 null', () => {
    writeFileSync(join(dir, 'immutable/meta.json'), '{broken')
    assert.equal(readVerifiedRecord(dir, recordHash(dir)), null)
  })
})
