// pr-merge-guard.test.js — PR 병합 명령 분류(classifyCommand)·base 판정(isAllowedBase)·stdin 거부 출력 검증
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyCommand, isAllowedBase } from './pr-merge-guard.js'
import { splitShell } from './lib/shell-split.js'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'pr-merge-guard.js')

function runHook(command) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  })
  return { status: r.status, stdout: r.stdout }
}

describe('classifyCommand', () => {
  test('병합과 무관한 명령은 none', () => {
    assert.deepEqual(classifyCommand('git status'), { kind: 'none' })
    assert.deepEqual(classifyCommand('gh pr view 12'), { kind: 'none' })
    assert.deepEqual(classifyCommand('git merge --squash feature/x'), { kind: 'none' })
    assert.deepEqual(classifyCommand(''), { kind: 'none' })
  })

  test('단독 gh pr merge는 PR과 repo를 뽑아 check', () => {
    assert.deepEqual(classifyCommand('gh pr merge 17 --squash --subject "feat: x (#17)" --body ""'), {
      kind: 'check',
      selector: '17',
      repo: null,
    })
    assert.deepEqual(classifyCommand('gh pr merge --squash -R o/r 5'), { kind: 'check', selector: '5', repo: 'o/r' })
    assert.deepEqual(classifyCommand('gh pr merge 5 --repo=o/r'), { kind: 'check', selector: '5', repo: 'o/r' })
  })

  test('따옴표 안의 연산자는 허용', () => {
    assert.equal(classifyCommand('gh pr merge 3 --subject "a; b && c"').kind, 'check')
  })

  test('연결·리다이렉션·치환·PR 미지정·복수 PR은 deny', () => {
    for (const cmd of [
      'gh pr merge 3 && echo ok',
      'gh pr merge 3; true',
      'gh pr merge 3 2>/dev/null',
      'gh pr merge $(gh pr list -q .[0].number)',
      'gh pr merge "$(cat n)"',
      'gh pr merge --squash',
      'gh pr merge 3 4',
      'cd x && gh pr merge 3',
      'GH_TOKEN=x gh pr merge 3',
      'gh pr merge 3 --subject "unterminated',
      'bash -c "gh pr merge 3"',
      'echo 3 | xargs gh pr merge',
      'eval gh pr merge 3',
      '(gh pr merge 3)',
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })

  test('실행하지 않고 언급만 하면 none', () => {
    for (const cmd of [
      "echo '- gh pr merge deny 대신 훅' >> MEMORY.md",
      'grep -rn "gh pr merge" scripts',
      'git log --grep "gh pr merge"',
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('gh api 병합 엔드포인트는 항상 deny', () => {
    assert.equal(classifyCommand('gh api -X PUT repos/o/r/pulls/3/merge').kind, 'deny')
  })

  test('따옴표 delimiter heredoc 본문의 언급은 none', () => {
    for (const cmd of [
      // 보안 규칙이 요구하는 커밋 메시지 형식
      `git commit -m "$(cat <<'EOF'\nfix(hook): gh pr merge 가드 보강 (언급)\nEOF\n)"`,
      `cat > note.md <<'EOF'\ndon't run gh pr merge 3 here\nEOF`,
      `git commit -F - <<'EOF'\ngh api repos/o/r/pulls/1/merge 는 금지\nEOF`,
      `cat <<-"EOF" > n\n\tgh pr merge 3; it's data\n\tEOF`,
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('gh api 병합 판정은 실행 세그먼트만 본다', () => {
    for (const cmd of [
      'echo "gh api repos/o/r/pulls/1/merge 는 금지"',
      'gh api repos/o/r/pulls/1',
      'grep -n gh docs/api.md docs/specs/pr-merge-guard.md',
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('경로·백슬래시·따옴표로 감싼 gh pr merge도 check', () => {
    for (const cmd of [
      '/opt/homebrew/bin/gh pr merge 5 --squash',
      'g\\h pr merge 5',
      'gh pr mer\\ge 5',
      "gh pr mer''ge 5",
      'gh pr me"rg"e 5',
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'check', selector: '5', repo: null }, cmd)
    }
  })

  test('우회 형태의 병합은 deny', () => {
    for (const cmd of [
      `gh api graphql -f query='mutation{mergePullRequest(input:{pullRequestId:"X"}){clientMutationId}}'`,
      `gh api graphql -f query='mutation{enablePullRequestAutoMerge(input:{pullRequestId:"X"}){clientMutationId}}'`,
      'gh api -X POST repos/o/r/merges -f base=develop -f head=feature/x',
      'gh api graphql -F query=@merge.graphql',
      `gh api graphql --input - <<'EOF'\n{"query":"..."}\nEOF`,
      `Q='mutation{mergePullRequest(input:{pullRequestId:"X"}){clientMutationId}}'; gh api graphql -f query="$Q"`,
      '/usr/bin/gh api -X PUT repos/o/r/pulls/3/merge',
      'gh a\\pi -X PUT repos/o/r/pulls/3/merge',
      'gh api "$(echo repos/o/r/pulls/3/merge)"',
      'echo "gh pr merge 3" | bash',
      `bash <<'EOF'\ngh pr merge 3\nEOF`,
      `cat <<EOF\n$(gh pr merge 3)\nEOF`,
      `git commit -m "$(cat <<'EOF' | sed s/a/b/\ngh pr merge 3\nEOF\n)"`,
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })

  test('따옴표 밖 치환·인터프리터·키워드·접두 명령 형태의 병합은 deny', () => {
    for (const cmd of [
      // 따옴표 밖 치환은 단어로 나뉘어 실행된다
      `$(cat <<'X'\ngh pr merge 5 --admin\nX\n)`,
      `gh $(cat <<'X'\npr merge 5\nX\n)`,
      // heredoc 본문을 실행하는 인터프리터
      `python3 <<'EOF'\nimport os; os.system("gh pr merge 5")\nEOF`,
      `node <<'EOF'\nrequire("child_process").execSync("gh pr merge 5")\nEOF`,
      `cat <<'EOF' | python3\nimport os; os.system("gh pr merge 5")\nEOF`,
      `source /dev/stdin <<'EOF'\ngh pr merge 5\nEOF`,
      `python3 -c "$(cat <<'EOF'\nimport os; os.system('gh pr merge 5')\nEOF\n)"`,
      `node -e "require('child_process').execSync('gh pr merge 5')"`,
      // 셸 키워드·중괄호·접두 명령 뒤
      'for n in 280 281; do gh pr merge $n --squash; done',
      'if true; then gh pr merge 5; fi',
      '{ gh pr merge 5; }',
      '! gh pr merge 5',
      'printf 5 | while read n; do bash -c "gh pr merge $n"; done',
      'timeout 60 gh pr merge 5',
      'nice gh pr merge 5',
      // 주석 안 heredoc 연산자가 다음 줄을 삼키지 않는다
      'ls # see <<EOF\ngh pr merge 5 --admin',
      // 해석하지 못하는 -R 묶음
      'gh pr merge 5 -dR o/r',
      // 경로로 부른 GraphQL, 붙여 쓴 필드 옵션
      `gh api /graphql -f query='mutation{mergePullRequest(input:{pullRequestId:"X"}){clientMutationId}}'`,
      `gh api https://api.github.com/graphql -f query='mutation{mergePullRequest(input:{pullRequestId:"X"}){clientMutationId}}'`,
      'gh api repos/o/r/merges -fbase=develop -fhead=feature/x',
      'gh api graphql -Fquery=@m.graphql',
      // gh와 pr 사이의 플래그, 변수로 넘긴 래퍼 인자
      'gh --repo o/r pr merge 5',
      'X="gh pr merge 5"; bash -c "$X"',
      'echo "gh pr merge 3" |& bash',
      `awk 'BEGIN{system("gh pr merge 5")}'`,
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })

  test('붙여 쓴 -R도 repo로 읽는다', () => {
    assert.deepEqual(classifyCommand('gh pr merge 5 -Ro/r'), { kind: 'check', selector: '5', repo: 'o/r' })
    assert.deepEqual(classifyCommand('gh pr merge 5 -R=o/r'), { kind: 'check', selector: '5', repo: 'o/r' })
    assert.deepEqual(classifyCommand('gh pr merge 5 -tRelease'), { kind: 'check', selector: '5', repo: null })
  })

  test('병합 언급이 없는 목록 항목의 래퍼·명령은 막지 않는다', () => {
    for (const cmd of [
      `mkdir -p tests && cat > tests/g.test.js <<'EOF'\nit('denies gh pr merge 5')\nEOF`,
      `cd /repo && cat > notes.md <<'EOF'\nrun gh pr merge 5\nEOF`,
      `cat > notes.md <<'EOF'\ngh pr merge 5\nEOF\nnpm test`,
      `cat > p.mjs <<'EOF'\nconst G = 'gh pr merge'\nEOF\nnode p.mjs`,
      'gh pr view 5 --json baseRefName && node --test src/.claude/scripts/hooks/pr-merge-guard.test.js',
      `sed 's/a/b/' <<'EOF'\ngh pr merge 5\nEOF`,
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('주석과 읽기 전용 gh api는 none', () => {
    for (const cmd of [
      "git status # don't gh pr merge",
      'git status # (check) gh pr merge',
      'gh api repos/o/r/pulls/5/merge',
      "gh api repos/o/r/issues/5/comments -f body='see /merge docs'",
      `gh pr create --title t --body "$(cat <<'EOF'\ngh pr merge 는 훅이 막는다 (설명)\nEOF\n)"`,
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  const MUTATION = (name) => `mutation{${name}(input:{pullRequestId:"X"}){clientMutationId}}`

  test('리다이렉션·줄바꿈 파이프·옵션 묶음 뒤의 병합은 deny', () => {
    for (const cmd of [
      'gh api 2>&1 -X PUT repos/o/r/pulls/5/merge',
      'gh 2>&1 pr merge 5',
      'gh pr 2>&1 merge 5',
      'echo "gh pr merge 5" 2>&1 | bash',
      'bash 2>&1 -c "gh pr merge 5"',
      `python3 2>&1 -c "import os; os.system('gh pr merge 5')"`,
      'gh api >/dev/null -X PUT repos/o/r/pulls/5/merge',
      'gh api 2>/dev/null -X PUT repos/o/r/pulls/5/merge',
      `gh api >/tmp/out graphql -f query='${MUTATION('mergePullRequest')}'`,
      '>/tmp/out gh api -X PUT repos/o/r/pulls/5/merge',
      '</dev/null bash -c "gh pr merge 5"',
      'echo "gh pr merge 5" |\nbash',
      'echo "gh pr merge 5" |&\nbash',
      `cat <<'EOF' |\ngh pr merge 5\nEOF\nbash`,
      'bash <<< "gh pr merge 5"',
      'gh pr merge -st 17',
      'gh pr merge -dt 17',
      'gh pr merge -sb 17',
      'gh api -iX PUT repos/o/r/pulls/5/merge',
      'gh api -if base=develop -if head=feature/x repos/o/r/merges',
      'gh api -iF query=@merge.graphql graphql',
      'builtin eval "gh pr merge 5"',
      `gh api graphql -f query='${MUTATION('enqueuePullRequest')}'`,
      'X="gh pr merge 5"; $X',
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })

  test('줄 이음으로 쪼갠 단어도 check', () => {
    assert.deepEqual(classifyCommand('g\\\nh pr merge 5'), { kind: 'check', selector: '5', repo: null })
  })

  test('병합 언급이 없는 항목의 치환·awk 필터·리다이렉션은 none', () => {
    for (const cmd of [
      `cat 2>&1 <<'EOF'\ngh pr merge 5 is blocked\nEOF`,
      '# check gh pr merge guard\necho "branch: $(git branch --show-current)"',
      'git commit -m "fix: gh pr merge guard" && echo "sha: $(git rev-parse --short HEAD)"',
      'gh api repos/o/r/pulls/5/merge && echo "checked at $(date)"',
      'gh pr view 131 && echo "auto-merge check $(date)"',
      `git log --grep "gh pr merge" --oneline | awk '{print $1}'`,
      `echo "gh pr merge" > note.md && ps aux | awk '{print $2}'`,
      `cat > note.md <<'EOF'\ngh pr merge 5\nEOF\nnode "$FILE"`,
      `echo "ok" | (cat;)\necho "gh pr merge"`,
      `# note: mergePullRequest is blocked\ngh api graphql -f query='query{viewer{login}}'`,
      `git commit -m "docs: block mergePullRequest" && gh api graphql -f query='query{viewer{login}}'`,
      `git log --grep "gh pr merge" --oneline | awk '/a/ { print $1 } /b|c/ { print $2 }'`,
      'gh pr comment 5 -b merge',
      'gh pr list --search merge',
    ]) {
      assert.deepEqual(classifyCommand(cmd), { kind: 'none' }, cmd)
    }
  })

  test('치환·프로세스 치환 안, pr 뒤 상속 플래그, 큰따옴표 치환 안 실행은 deny', () => {
    for (const cmd of [
      'cat <(gh pr merge 5)',
      'cat <(gh api -X PUT repos/o/r/pulls/5/merge)',
      'tee >(gh pr merge 5)',
      'cat >$(gh pr merge 5)',
      'cat >`gh pr merge 5`',
      'gh pr -R o/r merge 5',
      'gh pr --repo o/r merge 5',
      'gh pr --repo=o/r merge 5',
      `out="$(ruby -e "x=1; system 'gh pr merge 5'")"`,
      `out="$(perl -e "1; system 'gh pr merge 5'")"`,
      `awk 'BEGIN { print "x" | "sh" }' && echo gh pr merge`,
    ]) {
      assert.equal(classifyCommand(cmd).kind, 'deny', cmd)
    }
  })
})

describe('isAllowedBase', () => {
  test('feature/* 만 허용', () => {
    assert.equal(isAllowedBase('feature/teach-command'), true)
    assert.equal(isAllowedBase('feature/teach-command\n'), true)
    assert.equal(isAllowedBase('develop'), false)
    assert.equal(isAllowedBase('main'), false)
    assert.equal(isAllowedBase('fix/x'), false)
    assert.equal(isAllowedBase(''), false)
  })
})

describe('splitShell', () => {
  test('따옴표를 벗기고 세그먼트·토큰으로 나눈다', () => {
    assert.deepEqual(splitShell(`gh pr merge 1 -t 'a b' --body "" && ls`), {
      segments: [['gh', 'pr', 'merge', '1', '-t', 'a b', '--body', ''], ['ls']],
      items: [0, 2],
      expands: [false, false],
      bodies: [],
      substItems: [],
      hasRedir: false,
    })
  })

  test('파이프로 이은 세그먼트는 같은 목록 항목 (줄바꿈이 이어져도)', () => {
    assert.deepEqual(splitShell('a | b |& c || d; e').items, [0, 0, 0, 2, 3])
    assert.deepEqual(splitShell('a |\n  b |&\nc\nd').items, [0, 0, 0, 1])
  })

  test('리다이렉션의 fd 번호와 대상 단어는 토큰이 아니다', () => {
    const r = splitShell('gh api 2>&1 -X PUT x >/dev/null 2> e.log &>> all <in cmd')
    assert.deepEqual(r.segments, [['gh', 'api', '-X', 'PUT', 'x', 'cmd']])
    assert.equal(r.hasRedir, true)
    assert.deepEqual(splitShell('a 2>&1 && b').items, [0, 2])
  })

  test('here-string 단어는 본문이다', () => {
    assert.deepEqual(splitShell('bash <<< "x y"').bodies, [{ text: 'x y', item: 0 }])
  })

  test('작은따옴표 밖 변수 확장을 기록한다', () => {
    assert.deepEqual(splitShell(`awk '{print $1}' | node "$F"`).expands, [false, true])
  })

  test('큰따옴표 안 $(cat <<\'X\' … X) 본문은 치환이 아닌 리터럴 토큰', () => {
    const r = splitShell(`git commit -m "$(cat <<'EOF'\nmsg (x) it's\nEOF\n)"`)
    assert.deepEqual(r.segments, [['git', 'commit', '-m', "msg (x) it's"]])
    assert.deepEqual(r.substItems, [])
    assert.deepEqual(r.bodies, [{ text: "msg (x) it's", item: 0 }])
  })

  test('따옴표 밖 $(cat <<\'X\' … X)는 치환이다', () => {
    assert.deepEqual(splitShell(`echo $(cat <<'EOF'\nx\nEOF\n)`).substItems, [0])
  })

  test('치환·서브셸 안의 구분자는 바깥 목록 항목을 끊지 않는다', () => {
    assert.deepEqual(splitShell('x=$(\na; b\n) && c').items, [0, 0, 0, 2])
    assert.deepEqual(splitShell('(a\nb); c').items, [0, 0, 1])
  })

  test('큰따옴표 안 $( 안의 큰따옴표는 바깥 따옴표를 닫지 않는다', () => {
    const r = splitShell('o="$(r -e "a; b")" && c')
    assert.deepEqual(r.segments, [['o=', 'r', '-e', 'a; b', ''], ['c']])
    assert.deepEqual(r.items, [0, 2])
    assert.deepEqual(r.substItems, [0])
  })

  test('프로세스·명령 치환 안의 첫 단어는 리다이렉션 대상이 아니다', () => {
    assert.deepEqual(splitShell('cat <(gh x)').segments, [['cat', 'gh', 'x']])
  })

  test('파이프 뒤 서브셸이 끝나면 다음 줄은 새 목록 항목', () => {
    assert.deepEqual(splitShell('a | (b;)\nc').items, [0, 0, 1])
  })

  test('heredoc 본문은 세그먼트가 아니다', () => {
    const r = splitShell(`cat <<'EOF' > f\na; b\nEOF\nls`)
    assert.deepEqual(r.segments, [['cat'], ['ls']])
    assert.deepEqual(r.items, [0, 1])
    assert.deepEqual(r.bodies, [{ text: 'a; b\n', item: 0 }])
  })

  test('단어 시작의 #부터 줄 끝은 주석', () => {
    assert.deepEqual(splitShell("ls a#b # it's <<EOF\npwd").segments, [['ls', 'a#b'], ['pwd']])
  })
})

describe('hook process', () => {
  test('무관한 명령은 출력 없이 exit 0', () => {
    assert.deepEqual(runHook('ls'), { status: 0, stdout: '' })
  })

  test('금지 형태는 deny JSON', () => {
    const { status, stdout } = runHook('gh pr merge 3 && true')
    assert.equal(status, 0)
    const out = JSON.parse(stdout)
    assert.equal(out.hookSpecificOutput.permissionDecision, 'deny')
    assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse')
  })
})
