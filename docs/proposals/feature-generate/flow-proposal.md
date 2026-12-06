# A Generate Command in a Feature

A feature runs a generator in the folder of a starter, for example `mix phx.gen.auth`, so that the repo gets the
output of the generator of the version that the user selects, and not an old copy of that output.

## The Problem

A feature now has only files and items. It has no command. A folder of a starter has two commands: `generate`,
which writes the first files, and `after_render`, which runs after all files.

Most libraries need no command. A feature writes their setup as files and items, as `oban` and `commanded` do.
Then the feature decides the structure, and the structure follows the layers of the starter.

Some generators write output that must follow a version that the user selects. `mix phx.gen.auth` is an example:

- Its output depends on the version of Phoenix, and the starter `phoenix` takes that version from the option
  `phx-new-version`.
- A copy of its output in a feature fits one version. The copy breaks when the user selects `latest`, and the
  weekly workflow `generator-catalog.yml` uses `latest`.
- With Phoenix 1.8.17, it writes 20 files and changes 7 files of `mix phx.new`, for example `router.ex` and
  `config/test.exs`. Each new version of Phoenix needs a new copy.

## Goals

- **G1:** A feature runs a generator in a folder of its target, and the repo gets the output of the version that
  the options select.
- **G2:** Each file that the generator writes has one owner. `new` stops when two owners write one path, as it
  does for files of the catalog.
- **G3:** A starter and other features add items to the output of the generator, through extension points in
  generated files.
- **G4:** The preview shows the command before `new` runs it.
- **G5:** `check --build` runs the command in each combination of the feature.

## The Flow Now

`new` makes a repo in these steps:

1. It runs the `generate` command of each folder of the starter that has one, in a temporary folder, and moves
   the output into the folder of the repo.
2. It removes the files and the code that `remove` of the starter names.
3. It writes the files of the starter and of the features. A file of a feature at the path of a generated file
   stops `new`.
4. It adds the items of each extension point in a generated file.
5. It runs the `after_render` commands of each folder, and then writes `.feature-compose.yml`.

## The Proposed Flow

A feature gets the field `generate`. It maps the name of a folder to one command:

```yaml
summary: Accounts with a password and a session, from mix phx.gen.auth of the Phoenix version of the starter.
targets: [phoenix]

generate:
  app: >-
    mix local.hex --force --if-missing &&
    mix deps.get &&
    mix phx.gen.auth Accounts User users --live

add_to:
  layers.contexts:
    - module: Accounts
```

`new` runs the command after step 1, in the folder of the repo:

1. It runs the `generate` command of each folder of the starter.
2. **It runs the `generate` command of each selected feature, in the folder that the command names.**
3. It removes the files and the code that `remove` of the starter names.
4. It writes the files of the starter and of the features.
5. It adds the items of each extension point in a generated file.
6. It runs the `after_render` commands, and then writes `.feature-compose.yml`.

### The Order of the Commands

The commands of the features run in the order of their items: a feature comes after the features that it needs,
and other features come in the order of their names. So the order of the `--feature` flags does not change the
repo.

### The Owner of Each File

The tool compares the files of the folder before and after each command of a feature:

| The command | The result |
| --- | --- |
| Writes a new file | The feature owns the file. A file of a template at that path stops `new` in step 4, and the message names both owners. |
| Changes a file of the generator of the starter | The tool accepts the change, as it accepts an item of an extension point in that file. |
| Changes a file that the command of another feature wrote | `new` stops, and the message names both features. |
| Removes a file | `new` stops. Only `remove` of the starter removes a generated file. |

The comparison skips the paths that the `.gitignore` of the folder ignores, for example `deps/` and `_build/`.

### What the Command Gets

The command follows the rules of the `generate` command of a starter:

- It is a template. It reads the options that its feature can read, for example `starter.phx-new-version`.
- It gets no input. It must give the flags that stop each question, for example `--live`.
- With `pinned_tools`, it runs with the tools of the `mise.toml` of the folder.

It differs in one point. It runs in the folder of the repo, and not in a temporary folder, because it changes the
output of the generator of the starter.

The folder holds only the output of the generator of the starter at that time. The files of the catalog and the
items of the features come later. So the command sees the same folder as a developer who runs `mix phx.new` and
then the next generator, which is the order that the docs of these generators assume.

### The Preview and the Checks

- **The preview** gives each command of a feature after the `generate` command of its folder, with the name of the
  feature, for example `app (auth): mix phx.gen.auth Accounts User users --live`. It cannot give the files of the
  command, because `--dry-run` runs no command. The `generate` command of a starter has the same limit.
- **`check`** finds a `generate` of a feature for a folder that the target does not have, or for a folder with no
  `generate` command of the starter. It also finds a command that does not parse, or that reads an option that the
  feature cannot read.
- **`check --build`** runs the command in each combination of the feature. It is the only check of the output.
  The combinations do not change.

## When a Feature Uses a Command

| The output | Where it goes |
| --- | --- |
| The feature decides the structure: Commanded, Oban, most libraries | Files and items of the feature |
| The output must follow a version that the user selects: `mix phx.gen.auth` | The `generate` of the feature |
| Get the dependencies, compile, format | The `after_render` of the folder of the starter |

A generator of a library writes the layout of the author of the library. It does not put a module in the layers of
the starter, and it does not add the module to the layer list. So a feature with a command also adds the items
that place its output in the structure, for example `layers.contexts`.

## Why Not a Command After the Render

A feature can also run a command after the render, as `after_render` of a folder does. Then the library of the
feature is in `deps/` when the command runs. But the command loses the guarantees that a feature has now:

| Guarantee | A file of a feature | A command after the render | A command after the generator of the starter |
| --- | --- | --- | --- |
| `new` stops when two owners write one path | Yes | No. The tool writes all files before the command. | Yes |
| Other features add items to the file | Yes | No. The items go in before the command. | Yes |
| The removals of the starter apply to the output | Not needed | No | Yes |
| `mix format` formats the output | Yes | Only when the command runs before `mix format`, and the starter gives one fixed list | Yes |
| The output follows the version that the user selects | No | Yes | Yes |

A command after the render also sees the files of all features. A file of a feature can use a dependency that only
step 5 adds to `mix.exs`. A generator that compiles the project then fails on a file that has no part in its job.

## Edge Cases

- **A command changes the code that a removal of the starter names.** The removal then matches no place, and `new`
  stops in step 3. Only `check --build` finds this.
- **A command adds a dependency to `mix.exs`,** as `mix phx.gen.auth` adds `bcrypt_elixir`. The extension point
  `mix.deps` still matches one place, and `mix deps.get` in `after_render` gets the new dependency.
- **A command fails.** `new` stops, and the message names the feature, the folder, the command and its output.
- **Two features change one file of the generator of the starter.** The tool accepts both changes. The second
  command sees the change of the first.
- **A command asks a question.** It gets no input, so it fails or waits until the tool stops it. `check --build`
  finds this.

## Decisions

| ID | Decision | Reason |
| --- | --- | --- |
| F1 | The field is `generate`, a map from the name of a folder to one command. | Decision D5 of `PROPOSAL.md` puts commands on folders. `PROPOSAL.md` keeps the field `folders` of a feature for new folders that a feature adds. |
| F2 | The command runs after the generator of the starter, and before the removals. | The folder then holds only the output of the generator, as the docs of the next generator assume. The removals, the owner check and the extension points apply to the output. |
| F3 | Only a folder with a `generate` command of the starter accepts a command of a feature. | In a folder with no generator, the folder is empty at that step. |
| F4 | The tool finds the owner of each file from a comparison of the folder before and after each command. | A generator does not say which files it writes. |
| F5 | The commands run in the order of the items. | The repo does not depend on the order of the flags. |

## Open Questions

1. **Must the starter give the commands that each command of a feature needs first?** The example installs Hex
   and gets the dependencies itself. A list `prepare` in the folder of the starter can hold these steps one time.
2. **How does the tool read `.gitignore`?** The repo is not a git repo at that step, so `git check-ignore` does not
   work. A Go package that reads `.gitignore` files can do it.
3. **Is a command for a folder with no generator useful?** A Go starter has no generator, but a feature can need
   `buf generate` or `sqlc generate`. Such a command needs the files of the catalog, so it runs after step 4. That
   is a second position with its own rules, and this proposal leaves it out.

## Changes in the Code

| Place | Change |
| --- | --- |
| `internal/catalog/feature_yml.go` | Read `generate` into the definition of the feature. |
| `internal/catalog/selection.go`, `Selection.generate` | After the generator of each folder, run the command of each selected feature in the folder of the repo, and compare the files before and after it. |
| `internal/catalog/selection.go`, `writeGeneratedRepo` | Keep the owner of each generated path, so that the message of a file at that path names the feature. |
| `internal/catalog/selection.go`, `commandLines` | Give the command of each feature after the `generate` command of its folder. |
| `internal/catalog/feature.go` | Find the mistakes of F3 and the template mistakes of the command. |
| `docs/catalog.md`, `docs/commands.md` | Describe the field, the order of the steps and the new mistakes. |

## Definition of Done

- A feature with `generate` makes a repo with the output of its command, and `.feature-compose.yml` records the
  feature.
- `new` stops when a template writes a path that the command of a feature wrote, and when a command changes a file
  that the command of another feature wrote.
- An extension point in a file that a command wrote gets its items.
- The preview gives each command of a feature in the order in which `new` runs it.
- `check` finds each mistake of F3 and each template mistake of a command.
- A feature `auth` in `catalog/`, from `mix phx.gen.auth`, passes `check --build`, and the weekly workflow makes
  it with `phx-new-version=latest`.
