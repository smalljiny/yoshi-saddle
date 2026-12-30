---
version: 7
name: stack-dependency-cruiser
description: Architecture and dependency analysis for JavaScript/TypeScript projects using dependency-cruiser. Detects circular dependencies, layer violations, orphan modules, and generates dependency graphs. Activate when package.json exists and circular deps or architecture validation is needed.
origin: SCE
capabilities: [analysis, typescript, dependency-cruiser]
---

# dependency-cruiser — Architecture & Dependency Analysis

Detect circular dependencies, architecture violations, and orphan modules in JS/TS projects.

## When to Activate

- `package.json` exists in the project root
- Investigating circular dependency errors or build issues
- Validating architecture layer rules before/after refactoring
- Generating dependency graphs for documentation or impact analysis

## Commands

```bash
pnpm deps:check           # Validate all dependency rules
pnpm deps:check:ci        # CI mode — detailed error output, non-zero exit on violations (see Output Interpretation)
pnpm deps:graph           # Generate dependency-graph.svg (module level)
pnpm deps:graph:archi     # Generate architecture-graph.svg (package level)
pnpm deps:report          # Generate dependency-report.html (interactive)
pnpm deps:focus <path>    # Analyze deps to/from a specific module (<path> is a regex: escape `[` and `]`; no `--` before it)
```

These are scripts in the project's `package.json`, not commands of the tool. When they are missing, add them, and replace `apps packages` with the project's source folders:

```json
{
  "scripts": {
    "deps:check": "depcruise apps packages",
    "deps:check:ci": "depcruise apps packages --output-type err-long",
    "deps:graph": "depcruise apps packages --output-type dot | dot -T svg > dependency-graph.svg",
    "deps:graph:archi": "depcruise apps packages --output-type archi | dot -T svg > architecture-graph.svg",
    "deps:report": "depcruise apps packages --output-type err-html --output-to dependency-report.html",
    "deps:focus": "depcruise apps packages --output-type text --focus"
  }
}
```

The graph scripts need the Graphviz `dot` command.

Generate report for refactor-cleaner agent:
```bash
pnpm deps:check 2>&1 | tee .deps-report.txt
```

## What dependency-cruiser Detects

It reports only what a rule in `.dependency-cruiser.cjs` forbids. `pnpm exec depcruise --init oneshot` creates a config without asking questions (plain `--init` is interactive), with rules for all of these except the architecture layers. The file is `.dependency-cruiser.js` unless `package.json` has `"type": "module"`; edit that file instead of adding a second config:

- **Circular dependencies**: A → B → A chains that cause build/runtime issues
- **Architecture violations**: Layer rules (e.g. types → utils → domain), app-to-app deps
- **Orphan modules**: Files with no imports and no importers
- **devDependency leaks**: Dev packages imported in production code
- **Test code in production**: Test file imports in non-test code

## Output Interpretation

```
error no-circular: src/a.ts →
    src/b.ts →
    src/a.ts
```
- `error` / `warn` / `info`: Severity level
- `no-circular`: Rule name from `.dependency-cruiser.cjs`
- Path shows the full violation chain

The exit code is the number of `error`-level violations modulo 256, so exactly 256 errors exit 0. Read the summary line (`x N dependency violations` or `✔ no dependency violations found`) before you treat 0 as clean. A failed run, such as a missing folder, exits 1.

## Architecture Rules

Define rules in `.dependency-cruiser.cjs`:

```javascript
module.exports = {
  options: { tsPreCompilationDeps: true }, // without it, type-only imports are not checked; with it, type-only cycles are errors too
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    // Group 1 is the app name captured in `from`, so imports inside the same app are allowed.
    // The dollar sign is separate because Claude Code replaces a dollar sign plus a digit in a skill. Joining them in your config is fine.
    { name: 'no-app-to-app', severity: 'error',
      from: { path: '^apps/([^/]+)/' }, to: { path: '^apps/', pathNot: '^apps/' + '$' + '1/' } },
  ],
}
```

### Common Layer Patterns

```
types-* packages  →  No internal package dependencies
utils-* packages  →  No domain package dependencies
apps/*            →  No direct dependencies on other apps
```

## Usage Patterns

**Full project health check:**
```bash
pnpm deps:check
pnpm deps:graph:archi
```

**Pre-refactoring impact analysis:**
```bash
pnpm deps:focus packages/utils/src/format.ts
pnpm deps:check
```

**CI pipeline:**
```bash
pnpm deps:check:ci   # Fails build on violations (exception: see Output Interpretation)
```

## Performance

A cache makes repeated runs faster. Enable it in `.dependency-cruiser.cjs`:

```javascript
options: {
  cache: {
    folder: 'node_modules/.cache/dependency-cruiser',
    strategy: 'content'
  }
}
```

If `deps:check` is slow, verify caching is configured.

## Troubleshooting

**"no dependency violations found" but build fails:**
```bash
# A dynamic import with a computed path is not detected. Find the ones that are not a plain string:
grep -rnE "import\(([^'\")]|\"[^\"]*\"[^)]|'[^']*'[^)])" apps/ packages/ --include='*.ts' --include='*.tsx'
```

## Integration

After running, use the `refactor-cleaner` agent to safely fix violations. Immediately before the delegation, run `node .harness/scripts/lang.js resolve --kind=conversation`, `--kind=docs`, and `--kind=commit`; for each dimension, if the resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en`. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt.
For unused files and exports, use `stack-knip`.
The `adapter-dependency-analysis` skill orchestrates both tools for full project analysis.

## References

- [dependency-cruiser docs](https://github.com/sverweij/dependency-cruiser)
- Project config: `.dependency-cruiser.cjs`

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | dependency-cruiser | 18.9.1 | 2026-12-30 | https://github.com/sverweij/dependency-cruiser |

Not verified: the graph scripts with Graphviz (only the `dot` text output was checked).
