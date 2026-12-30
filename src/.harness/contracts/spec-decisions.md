# Contract: Spec Decisions Record

- **Producer**: Claude `/flow-spec` (Step 3 draft save, Step 1 header recovery, Step 4 auto-review loop, Step 5 manual reflection)
- **Consumers**: the selected review engine running the `spec-review` skill (resolution check for accepted decisions, re-raise check against rejected decisions), Claude `/flow-spec` early warning (baseline line count, Reset, Round position)

## File Location

```
<dirname(spec)>/spec-decisions.md
```

The file lives in the tracked topic folder next to `spec.md`: `docs/topics/<topic>/spec-decisions.md`. It is committed to the base branch together with the spec when the spec is confirmed, and `/flow-docs` deletes it with the rest of the tracked topic folder after carrying its decisions into the reference document.

## Required Format

````markdown
# Spec Decisions

- Spec: <spec path>
- Initial spec lines: <N>

## Round <n> — <spec-review file name>

- Early warning: <none | count | lines | count+lines> -> <rework | continue | stop>

| ID | Fix | Disposition | Detail |
|----|-----|-------------|--------|
| R<n>-<k> | <Required Fix summary> | accepted | <section where the fix was applied> |
| R<n>-<k> | <Required Fix summary> | rejected | <rationale> |

### Anchor R<n>-<k>

~~~~text
<the one spec line the finding targeted>
~~~~

## Reset — after <spec-review file name>

- Spec lines: <N>
````

## Rules

- One Round corresponds to one NOT READY review report. `<n>` is the order in which Rounds were first written to this file, starting at 1. `<k>` is the item's position in that report's Required Fixes list, starting at 1.
- Each time a report is processed, append one `- Early warning:` line. With no warning the value is `none` and the arrow part is omitted. With `rework` or `stop`, write no table.
- Re-entering after `stop` with the same report does not create a new Round. That Round is the last section of the file, so append a new `- Early warning:` line (and, for `continue`, the table) at the end of the file. When a Round has several `- Early warning:` lines, the last one is effective.
- For every `rejected` row, put one `### Anchor R<n>-<k>` block below the table. The block holds the one spec line the finding targeted, copied verbatim.
  - The fence uses `~`. Its length is the larger of 4 and (longest run of consecutive `~` in the line + 1).
  - Restore the line by reading the single line inside the fence.
  - Compare by checking whether any one line of the current spec equals the Anchor line, after removing trailing whitespace from both.
- A finding with no target line in the spec cannot be rejected and is accepted. Examples: a missing required section, a request to fill an empty Rationale cell.
- When `/flow-spec` next enters Step 4 after a `rework` choice, append a `Reset` section before requesting the review. Its `<spec-review file name>` is the report of the Round whose effective `- Early warning:` value is `rework`; its `Spec lines` is the `spec.md` line count at that moment (see Line Counting). The last valid Reset's `Spec lines` replaces `Initial spec lines` as the lines baseline.
- `<spec-review file name>` is the report's basename (`spec-review-<YYMMDDHHmmss>.md`), not a path.
- Headings, field keys, column names, `accepted`, `rejected`, and warning values are fixed English tokens. Summaries and rationales use the docs language.
- The file is append-only. Content already written is never edited or deleted, except in these two cases:
  - `/flow-spec` Step 3 deletes the existing file before the new draft is published as `spec.md`, then writes it again with a fresh header for the new draft. Step 3 runs for an unregistered topic and for a registered topic that has no spec file.
  - `/flow-spec` Step 1 writes only the header when a registered `spec:drafting` topic has `spec.md` but no `spec-decisions.md` (a save that stopped after the spec was published). The header's `Initial spec lines` is the current `spec.md` line count.
- `/flow-spec` Step 3 and the Step 1 header recovery save `spec.md` and the header of this file by writing each to `<name>.tmp` in the same folder and then moving it to the final name with `mv` (in Step 3, `spec.md` first). A file under its final name is therefore a finished save of those steps. Other writes (the first header created when a NOT READY report is reflected without a record, Round and Reset appends, spec edits during reflection) do not use `.tmp`. `/flow-spec` Step 1 deletes leftover `.tmp` files on re-entry.
- A Round block is written in one write: the Round heading, its `- Early warning:` line, the table, and every Anchor block go to the file together.
- Round completion: the "record trace" of a Round is every table line and `### Anchor ` heading after its last `- Early warning:` line (after the Round heading when that line is absent) up to the next `## ` heading or the end of the file.
  - A `rework` or `stop` Round is normal when it has a `- Early warning:` line and no record trace.
  - A `none` or `continue` Round is complete only when its record trace has (1) a decision row `R<n>-<k>` for every Required Fixes position `k = 1..N` of that Round's report and (2) a complete Anchor block with the same ID for every `rejected` row.
  - Every other state (table header only, missing rows or Anchors, no table after `none` or `continue`, no `- Early warning:` line, record trace after `rework` or `stop`) is an incomplete record.

## Table Cell Encoding

The `Fix` and `Detail` values are encoded before they are written to the table:

1. Replace each maximal run of whitespace that contains a CR or LF with one space, so the value is a single line.
2. Remove leading and trailing whitespace.
3. Replace every `|` with `\|`.

`ID` (`R<n>-<k>`) and `Disposition` (`accepted` / `rejected`) have fixed formats and are not encoded.

To read a row, split it only on `|` characters not preceded by `\`, then turn each `\|` in a cell back into `|`. A decision row is therefore always one line with exactly 4 cells. Anchor lines are not encoded; they are written verbatim inside their fence.

## Parsing

Every reader of this file uses the same line scan:

0. If the file does not exist, do not parse it; treat it as "no record". The Anchor check prints nothing and exits 0. The `/flow-spec` state command reports `decisions=missing`.
1. Read the file top to bottom, one line at a time.
2. Outside a fence, a line matching `^### Anchor (R[0-9]+-[0-9]+)$` starts an Anchor block. Skip the blank lines after it (lines containing only whitespace). If the first following line matches `^(~{4,})text$`, it is the opening fence and the captured `~` string is `<F>`. Otherwise the block is not a complete Anchor.
3. The first later line that is exactly `<F>` is the closing fence. The first line between the opening and closing fences is the Anchor line. A block with no closing fence is not a complete Anchor. A complete Anchor has exactly one line between its fences.
4. Lines between an opening and closing fence are never read as structure tokens (`## Round `, `## Reset — after `, `- Initial spec lines:`, `- Spec lines:`, `- Early warning:`, table lines starting with `|`, `### Anchor `).
5. Structure tokens are recognized only outside fences and only in their own position:
   - `- Initial spec lines:` only before the first `## ` heading (the header).
   - `- Spec lines:` only directly under a `## Reset — after ` heading (before the next `## ` heading).
   - `- Early warning:`, table lines, and `### Anchor ` only inside a `## Round ` section.
   - A table line is any line starting with `|` (header, separator, or decision row). A decision row is a table line starting with `^\| R[0-9]+-[0-9]+ \|`.
   - A Reset section without a `- Spec lines: <integer>` line is not a valid Reset.

A run of `~` inside an Anchor line is always shorter than `<F>`, so the Anchor line is never mistaken for the closing fence.

## Line Counting

The line count of a file is the number of pieces obtained by splitting its content on `\n`; when the content ends with `\n`, the last empty piece is not counted. An empty file has 0 lines. The first draft, the current spec, and every Reset use this same method.

## Report Counting

- The decision of a review report is read only from its header field: from the first line up to the first `## ` heading, the value (trimmed) of the first line matching `^- Decision: (.*)$`. The same text elsewhere (Checklist, Notes, Required Fixes, code blocks) is not the decision. A file with no Decision in its header counts toward no decision.
- The `count` condition counts the `spec-review-*.md` files in the topic's local folder (dev-context `localDir`, `docs/_local/topics/<topic>/`) whose header Decision is exactly `NOT READY`. When a valid Reset exists, count only files whose filename timestamp is later than the report named by the last valid Reset.
- The number of Required Fixes items in a report is the number of `^- ` lines outside code blocks (a fenced code block closes only at a fence of the same character that is at least as long as the opening fence) from the `## Required Fixes` heading up to the next `## ` heading or the end of the file.

## Missing File

When a topic has no `spec-decisions.md` (for example, a topic started before this contract), create it at the first point the file is needed, whether in the Step 4 auto loop or Step 5 manual reflection:

- `Initial spec lines` is the `spec.md` line count at that moment.
- Round numbers start at 1.
- Existing review reports in the topic's local folder are not recorded retroactively, but they are included in the `count` condition.

In this case, the file is created when the first NOT READY report is reflected; Step 4 does not create it before requesting a review. A topic that passes Step 3 under this contract already has the file.
