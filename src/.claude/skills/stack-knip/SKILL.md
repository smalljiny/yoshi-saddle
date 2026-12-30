---
version: 6
name: stack-knip
description: Dead code analysis for JavaScript/TypeScript projects using knip. Detects unused files, exports, and npm dependencies. Activate when package.json exists and unused code or dependency cleanup is needed.
origin: SCE
capabilities: [analysis, typescript, knip]
---

# knip — Dead Code Analysis

Find unused files, exports, and npm dependencies in JS/TS projects.

## When to Activate

- `package.json` exists in the project root
- Need to find unused files or exports before refactoring
- Cleaning up unused npm dependencies
- Pre-commit dead code check

## Commands

```bash
pnpm knip                      # Default output
pnpm knip --reporter compact   # Compact format
pnpm knip --reporter json      # JSON for programmatic use
pnpm knip --no-exit-code       # CI warning-only mode
```

Generate report for refactor-cleaner agent:
```bash
pnpm exec knip --reporter json > .knip-report.json   # `pnpm knip` can add a header line
```

## What knip Detects

- **Unused files**: Files not imported anywhere in the project
- **Unused exports**: Exported functions/types not consumed by other modules
- **Unused dependencies**: npm packages in `package.json` but never imported
- **Unused devDependencies**: Dev packages not referenced in config or code

## Output Interpretation

```
Unused files (1)
src/old-helper.ts
Unused dependencies (1)
lodash  package.json:15:5
Unused exports (1)
unusedFunction  src/utils.ts:2:14
Unused exported types (1)
OldType  type  src/utils.ts:7:13
```

Each line is a removal candidate — verify before deleting. knip exits with 1 when it reports an issue.

## Configuration

Default behavior works for most projects. Customize in `package.json` as below. In `knip.json`, write the same keys at the top level, without the outer `knip` key:

```json
{
  "knip": {
    "ignore": ["**/generated/**"],
    "ignoreDependencies": ["@types/*"]
  }
}
```

## Troubleshooting False Positives

Common causes:
- Dynamic imports with a computed path (knip follows `import("./page.ts")`)
- Dependency injection containers
- Config files that load modules at runtime

Fix:
- A file that a framework or a config loads at runtime: add it to `entry` in the knip config, so that its imports count too. `entry` replaces the default entry files, so also list the existing ones, for example `"entry": ["src/index.ts", "src/runtime.ts"]`.
- An export that code outside the project uses: put a `/** @public */` JSDoc tag on it.
- Generated files: add them to `ignore`.

```typescript
/** @public Used by the plugin host. */
export const activate = () => {}
```

## Usage Patterns

**Project health check:**
```bash
pnpm knip
```

**Pre-refactoring cleanup:**
```bash
pnpm knip --reporter compact
```

**CI pipeline (warning only):**
```bash
pnpm knip --no-exit-code
```

## Integration

After running knip, use the `refactor-cleaner` agent to safely remove identified dead code. Immediately before the delegation, run `node .harness/scripts/lang.js resolve --kind=conversation`, `--kind=docs`, and `--kind=commit`; for each dimension, if the resolve exits non-zero or its stdout is not exactly `ko` or `en`, use `en`. Put `Language: conversation=<ko|en> docs=<ko|en> commit=<ko|en>` as the first line of the delegation prompt.
For circular dependency and architecture violations, use `stack-dependency-cruiser`.
The `adapter-dependency-analysis` skill orchestrates both tools for full project analysis.

## References

- [knip docs](https://knip.dev/)

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | knip | 6.59.0 | 2026-12-30 | https://knip.dev/ |

Not verified: runs on a real project (tested on small fixtures only).
