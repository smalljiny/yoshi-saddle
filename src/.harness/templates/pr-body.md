<!--
PR body template. `/flow-pr` passes it to `gh pr create --body`.

Placeholders:
  {{topic}}         — current topic name (dev-context.json current_topic)
  {{reference_doc}} — reference doc path (docs/specs/<name>.md, written by /flow-docs; the final spec of the topic)
  {{branch}}        — current branch name (git rev-parse --abbrev-ref HEAD)
  {{base_branch}}   — PR target branch (resolve-base output: topic record → config.git.baseBranch)

Keep the Impact checklist in sync with the scope list in `.harness/commit-scopes.md`.
When a scope is added or removed, update the checklist below as well.
-->

## Changes

<!-- Summarize what changed in 1-2 sentences -->
<!-- Do not mention workflow tools (slash commands, subagent names, etc.). Describe only the changed artifacts and why. -->

## Purpose

<!-- Explain why this change is needed -->
<!-- Do not mention workflow tools. -->

## Impact

Select the harness components this change affects (based on `.harness/commit-scopes.md`):

- [ ] agent
- [ ] skill
- [ ] command
- [ ] rule
- [ ] hook
- [ ] script
- [ ] contract
- [ ] template
- [ ] docs
- [ ] harness

## Testing

- [ ] All Completion Criteria items pass
- [ ] harness-audit.js runs without failures (`node .claude/scripts/harness-audit.js`)
- [ ] Related commands checked manually

## Checklist

- [ ] Code and docs are readable and names are clear
- [ ] No sensitive data outside `docs/_local/`
- [ ] Bumped the `version` field of changed components by 1 (where applicable)
- [ ] Passed `/flow-verify` (build · type-check · lint · test · security)
- [ ] No breaking changes (if any, list them in a "Breaking Changes" section below)

## Reference Docs

- Spec: {{reference_doc}}

## Related Issues

<!-- Closes #issue-number or Refs #issue-number -->
