---
version: 5
---
# Command Safety

This rule applies to every agent in `.claude/agents/` that uses Bash. It does not apply to the main session.

- **Review agents**: `code-reviewer` and `security-reviewer` only.
- **Other agents**: every other agent that uses Bash, including `database-reviewer`.

Do not change anything outside the repository. "Outside the repository" is everything except the current working tree and the temporary files and folders that you, or a program you ran, newly created. A temporary file that already existed is outside the repository. The only exception is a tool's own shared cache and logs, as described under the table.

## Allowed Commands

| Command | Review agents | Other agents |
|---|---|---|
| Read commands (`git diff`, `grep`) | Allowed | Allowed |
| The project's existing check commands (tests, type check, lint), run as documented | Allowed in the original working tree when they write only git-ignored output (caches, coverage). Commands that change tracked files, files that git does not ignore, or git state (for example `lint --fix`) run only in an isolated copy. Add `--no-sync` to `uv run` | Allowed |
| The project's existing build command, run as documented | Only in an isolated copy | Allowed |
| Dependency audit (`npm audit`, `pnpm audit`) that only reports, without `fix` or `--fix` | Allowed | Allowed |
| Editing repository files, committing, changing branches | Prohibited | Allowed within the assigned task |
| Installing dependencies inside the project (`pnpm install`, `.venv`) | Only in an isolated copy | Allowed |
| Running a one-off package with `pnpm dlx` | Only in an isolated copy | Allowed |
| Installing, removing, or updating packages in a global or shared environment; clearing a shared store or cache | Prohibited | Prohibited |
| Changing user configuration (`git config --global`, shell configuration, configuration files in the home folder) | Prohibited | Prohibited |
| Running deploy or install scripts | Only in an isolated copy | Only in an isolated copy |

- A tool may add or update files in its own shared cache and logs (for example `~/.npm`) during a project install, `pnpm dlx`, or an existing check command, build command, or dependency audit that the table allows. This does not allow clearing a cache, installing into a global or shared environment, or changing user configuration. No other command may write to a shared cache: run it in an isolated copy, or report it as not run.
- Read a script before you run it. When a script calls a command from the table, apply that command's row to the script.
- Review agents: before running a check command in the original working tree, read its definition (for example the script in `package.json`) and confirm that it writes only the allowed git-ignored output and the tool's own shared cache and logs. When you cannot confirm this, use the isolation method below.
- Review agents: compare `git status --short`, `git diff HEAD`, and `git rev-parse HEAD` from before and after each check command run in the original working tree. When any of the three differs, do not revert it; report the difference.
- A project test that creates its own temporary folder and calls a deploy or install script or uses git there counts as an existing check command.

## Isolation Method

1. Create a temporary folder with `mktemp -d` and stop if the value is empty. Create `project` (the copy), `home`, and `tmp` side by side in it, and print its real path. When finished, delete only this temporary folder, as described after the block.
2. Copy only the files you need into `project`. Do not copy `.git`, `node_modules`, `.venv`, or links that point outside the copy. When the command needs git, run `git init` in the copy:
   - First, in the same Bash call, clear inherited variables such as `GIT_DIR` and `GIT_WORK_TREE` listed by `git rev-parse --local-env-vars`, and stop when that list is empty.
   - Confirm that the results of `git rev-parse --absolute-git-dir` and `git rev-parse --show-toplevel` are both inside the real path of the temporary folder.
3. In the same Bash call, point `HOME`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, and `XDG_STATE_HOME` into `home`, point `TMPDIR` to `tmp`, and unset `VIRTUAL_ENV`, `PYTHONPATH`, and `PYTHONHOME`. Environment variables do not carry over to the next Bash call.
4. For uv, first unset every inherited `UV_*` variable, because one such as `UV_PROJECT` moves writes outside the copy without failing the path checks. Then point `UV_PYTHON_INSTALL_DIR` and `UV_CACHE_DIR` into the temporary folder. For every other tool the command uses, find the variables or options that set where it writes, including inherited ones (for example `npm_config_*`, `PIP_*`, `PNPM_HOME`), and point them into the temporary folder the same way. An inherited `PATH` can still contain the original repository's `.venv/bin` or `node_modules/.bin`: confirm that `command -v <tool>` does not point into the original repository. When it does, remove that folder from `PATH` in the block and confirm again; this counts as correcting the isolation setup.
5. Before running the command, confirm that the paths the tool reports (for example `uv python dir` and `uv cache dir`) are inside the temporary folder. Read the script to check whether it writes to a fixed path instead of `TMPDIR`. `.harness/runtime/setup.sh` uses `/tmp` only when `TMPDIR` is inside the project or cannot be entered, so with this layout its helper copy also stays in `tmp`.

When you cannot confirm that every write location is inside the temporary folder, treat the command as one that cannot be isolated and follow the next section. New temporary files and folders that the command creates with `mktemp` are allowed even outside this folder, because `mktemp` on macOS does not follow `TMPDIR`.

Run this block from the repository root as one Bash call. Every failed check stops the block before the command runs.

- For a uv command, change only the two lines marked `CHANGE`: the files to copy (paths relative to the repository root) and the command to run. For any other tool, also add that tool's variables and path check next to the uv ones.
- In both lines, use the paths of the files under review, not a deployed copy of them.
- The command starts in `project`. Use only paths relative to it, never an absolute path into the original repository: a script that finds its target from its own location, such as `setup.sh`, changes the original when called by absolute path.

```bash
(
  set -o pipefail
  set -- .harness/runtime # CHANGE: files and folders to copy

  root="$(mktemp -d)" && [ -n "$root" ] && root="$(cd "$root" && pwd -P)" && [ -n "$root" ] || exit 1
  echo "Temporary folder: $root"
  mkdir "$root/project" "$root/home" "$root/tmp" || exit 1
  inside() {
    case "$1" in
      (*/../*|*/..) ;;
      ("$root"/*) return 0 ;;
    esac
    echo "STOP: not inside the temporary folder: $1" >&2
    return 1
  }

  tar --exclude='.git' --exclude='node_modules' --exclude='.venv' -cf - "$@" | tar -xf - -C "$root/project" || exit 1
  find "$root/project" -type l -exec sh -c '
    for link do
      case "$(realpath "$link" 2>/dev/null)" in ("$0"|"$0"/*) ;; (*) echo "$link" ;; esac
    done' "$root/project" {} + > "$root/links" || exit 1
  [ ! -s "$root/links" ] || { echo "STOP: links that leave the copy or are broken:" >&2; cat "$root/links" >&2; exit 1; }

  git_vars="$(git rev-parse --local-env-vars)" && [ -n "$git_vars" ] || exit 1
  unset $(echo "$git_vars") || exit 1
  unset GIT_CONFIG_GLOBAL VIRTUAL_ENV PYTHONPATH PYTHONHOME CONDA_PREFIX XDG_BIN_HOME
  for name in $(env | sed -n 's/^\(UV_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$name" || exit 1; done
  export HOME="$root/home" TMPDIR="$root/tmp"
  export XDG_CONFIG_HOME="$root/home/.config" XDG_CACHE_HOME="$root/home/.cache"
  export XDG_DATA_HOME="$root/home/.local/share" XDG_STATE_HOME="$root/home/.local/state"
  export UV_PYTHON_INSTALL_DIR="$root/home/uv-python" UV_CACHE_DIR="$root/home/uv-cache"

  cd "$root/project" && git init -q || exit 1
  git_dir="$(git rev-parse --absolute-git-dir)" && inside "$git_dir" || exit 1
  git_top="$(git rev-parse --show-toplevel)" && inside "$git_top" || exit 1
  if command -v uv >/dev/null 2>&1; then
    uv_python="$(uv python dir)" && inside "$uv_python" || exit 1
    uv_cache="$(uv cache dir)" && inside "$uv_cache" || exit 1
  fi

  bash .harness/runtime/setup.sh # CHANGE: command to run
)
```

After the block ends, even when it failed, delete the folder in a separate Bash call: write the printed path literally in the `rm -rf` command, not through a variable, and delete only that folder. When the deletion is denied, do not work around it; report the remaining path.

## When Isolation Is Not Possible

Do not run the command in any form, including a variant that gets past the failed check, such as removing the tool that failed it from `PATH` or replacing that tool with a substitute. Correcting a mistake in your isolation setup, such as a missing variable or a wrong file to copy, and running the command after it passes the same checks is allowed. The project's existing tests that the table and criteria above allow are not such a variant, even when they use fake tools; a test or fake tool that you create to get past the check is. You may still read the script and run checks that do not execute it, such as `bash -n`. Write all three of these in your report:

- the command you did not run
- the reason
- what you could not verify as a result

If you already changed something outside the repository, stop immediately and report what changed. Do not run commands that undo the change, including reinstalling a removed package.
