# Rules and Inputs

## Rules to load

Load and apply where relevant:
- `.harness/rules/coding-style.md`
- `.harness/rules/security.md`
- `.claude/rules/common/development-workflow.md`

## Topic states and input sources

Every topic, in any phase, is registered in `dev-context.json` from the moment
`/flow-spec` saves the draft. There is no distinction between "registered" and "unregistered" topics.

### Spec path resolution

Resolve spec path using priority order:

1. **Explicit argument** (preferred) — user provides the path directly
2. **Auto-resolution** — read from dev-context.json via CLI:
   ```bash
   node .harness/scripts/dev-context.js read --field=current_topic
   node .harness/scripts/dev-context.js read --topic=<current_topic> --field=spec
   ```
3. **User prompt** — if neither applies, ask for the spec path

### Expected dev-context.json shape

```json
{
  "current_topic": "<topic-name>",
  "topics": {
    "<topic-name>": {
      "phase": "spec",
      "status": "reviewing",
      "spec": "docs/topics/<topic-name>/spec.md",
      "localDir": "docs/_local/topics/<topic-name>",
      "specReview": null,
      "plan": null,
      "planReview": null,
      "currentStory": null,
      "createdAt": "<ISO 8601>",
      "updatedAt": "<ISO 8601>"
    }
  },
  "updatedAt": "<ISO 8601>"
}
```

Phase/status at review time is typically `spec:reviewing` (set by `/flow-spec` before invoking Codex).

### specReview update responsibility

After writing the report, Codex spec-review **owns** the `specReview` field update:

```bash
node .harness/scripts/dev-context.js set-field \
  --topic=<current_topic> \
  --field=specReview \
  --value=<report-path>
```

Do NOT set `specConfirmed` — that field no longer exists. State transitions are handled by
Claude `/flow-spec` via `update-state`, not by Codex.

### Report path

- `<localDir>/spec-review-<yymmddhhmmss>.md`, where `<localDir>` is the topic's local folder (`node .harness/scripts/dev-context.js read --topic=<topic> --field=localDir`; `docs/_local/topics/<topic>` for a topic registered by `/flow-spec`). The spec and the decision record stay in the tracked folder `docs/topics/<topic>/`; reports never go there.
- Manual mode: when `localDir` is empty, write no report and stop.

Where `<yymmddhhmmss>` is the current local datetime at review time.

## Decision record and previous report

### Location

- Decision record: `<dirname(spec)>/spec-decisions.md`, next to the spec. Format, parsing, and table cell encoding: `.harness/contracts/spec-decisions.md`.
- Previous report: before writing the new report, list `<localDir>` with the file-listing tool (or, without one, the `grep -R -l` listing command in SKILL.md "Shell commands") and keep the names matching `spec-review-*.md`; the previous report is the first name in descending filename sort.

### When absent

A new topic gets a header-only decision record when its draft is saved, so the file can exist on a first review with no decision rows; with no decision rows, there is nothing to apply. The file is missing only for a topic created before the decision record contract; then review without it. If no `spec-review-*.md` file exists, review without a previous report. Neither case is an error, and neither needs a question.

### Previous report decision

Use the previous report only to read the original text of Required Fixes item `<k>` in the report named by a decision row's Round heading. Judge every check against the current spec; do not carry over the previous Decision or previous findings.

Read the previous report's decision only from its header: from the first line up to the first `## ` heading, the trimmed value of the first line matching `^- Decision: (.*)$`. The same text elsewhere in the file (Checklist, Notes, Required Fixes, code blocks) is not the decision. Its Required Fixes position `<k>` (counted from 1 over the `^- ` lines outside code blocks, as in `.harness/contracts/spec-decisions.md` > Report Counting) is the `<k>` in the decision ID `R<n>-<k>` when that report is the one named in a Round heading.

### Reading Rounds, tables, and Anchors

Read the decision record with `.harness/contracts/spec-decisions.md` > Parsing (line scan, fences, structure-token positions) and > Table Cell Encoding (split rows only on `|` not preceded by `\`; `\|` in a cell is a literal `|`). Anchor lines are not encoded: compare them verbatim.

### Anchor check

Run this command once per review when the decision record exists, from the repository root, with the decision record path and the spec path as arguments:

```bash
node -e 'const fs=require("fs");const d=process.argv[1],s=process.argv[2];if(fs.existsSync(d)===false)process.exit(0);const L=fs.readFileSync(d,"utf8").split(/\r?\n/);const S=new Set(fs.readFileSync(s,"utf8").split(/\r?\n/).map(x=>x.trimEnd()));let r=false,i=0;while(i<L.length){const t=L[i];if(/^## /.test(t)){r=/^## Round /.test(t);i++;continue}const m=t.match(/^### Anchor (R[0-9]+-[0-9]+)$/);if(m===null||r===false){i++;continue}let j=i+1;while(j<L.length&&L[j].trim()==="")j++;const f=j<L.length?L[j].match(/^(~{4,})text$/):null;if(f===null){i=j;continue}let k=j+1;for(;k<L.length;k++){if(L[k]===f[1])break}if(k>=L.length)break;if(k===j+2)console.log(m[1]+" "+(S.has(L[j+1].trimEnd())?"present":"absent"));i=k+1}' "<decisions-path>" "<spec-path>"
```

Behavior (contract Parsing rules 0–5):

- Decision record file missing → prints nothing, exit 0.
- Scans top to bottom. A `## ` heading outside a fence starts a section; `### Anchor R<n>-<k>` is recognized only outside a fence and inside a `## Round ` section.
- After an Anchor heading, blank lines (whitespace only) are skipped. The next line opens the fence only if it matches `^(~{4,})text$`; the captured `~` string is `<F>`. The closing fence is the first later line exactly equal to `<F>`.
- Lines between the fences are never read as structure tokens, so a fenced line such as `### Anchor R9-9` or `## Reset — after ...` starts no block and no section.
- A complete Anchor has exactly one line between its fences. For each complete Anchor, in file order, it prints `R<n>-<k> present` when some spec line equals the Anchor line after removing trailing whitespace from both, otherwise `R<n>-<k> absent`. An incomplete block prints nothing. An opening fence with no closing fence fences the rest of the file.

## Suggested evidence sources

- The spec document itself (read in full)
- `docs/_local/dev-context.json` (for topic context)
- Related spec or design documents referenced in the spec's "관련 문서" or "Related Documents" section, if present
