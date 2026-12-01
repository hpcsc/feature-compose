# Extensions of the CLI

An extension is a program named `{{ kebab .Name }}-<name>`. After you install it, `{{ kebab .Name }} <name>` runs it. `gh`
has extensions of the same kind: `gh <name>` runs `gh-<name>`. With extensions, a team can add a command to
`{{ kebab .Name }}` in a repo of its own, and release it on its own schedule.

## Use Extensions

```shell
{{ kebab .Name }} extension install octo-org/{{ kebab .Name }}-hello                # the latest release of a GitHub repository
{{ kebab .Name }} extension install octo-org/{{ kebab .Name }}-hello --pin v0.1.0   # one release, which an upgrade keeps
{{ kebab .Name }} extension install ./{{ kebab .Name }}-hello                       # a folder, for the development of an extension
{{ kebab .Name }} extension list
{{ kebab .Name }} extension upgrade hello                                 # or --all; --dry-run only reports
{{ kebab .Name }} extension remove hello
{{ kebab .Name }} hello Ada                                               # runs {{ kebab .Name }}-hello Ada
```

- The name of the repository or of the folder must be `{{ kebab .Name }}-<name>`. `<name>` cannot be a command of
  `{{ kebab .Name }}`, so an extension cannot take the place of a command such as `update`.
- An argument that starts with `.`, `/` or `~` is a folder. Any other argument is `OWNER/REPO`.
- An install from a repository downloads the archive `{{ kebab .Name }}-<name>-<os>-<arch>.tar.gz` of the release,
  and checks it against the `checksums.txt` of the release, as `{{ kebab .Name }} update` does.
- An install from a folder makes a link to the folder. An upgrade does not change it: build the extension again.
- A pinned extension stays at its release. To take another release, remove it and install it again.
- `{{ kebab .Name }} <name> <args>` exits with the exit code of the extension.
- `GITHUB_API_URL` sets the GitHub API of an install, for example the API of a GitHub Enterprise server.
  `{{ kebab .Name }}` keeps that API in `manifest.json`, and each later upgrade and update notice of the extension uses it.
- `GITHUB_TOKEN` or `GH_TOKEN` gives access to a private repository. `{{ kebab .Name }}` sends the token only to the API
  that `GITHUB_API_URL` names, so a token of one host never goes to another host. To upgrade a private extension
  from another API, set `GITHUB_API_URL` to that API and `GITHUB_TOKEN` to a token of that API.

When you run an extension from a release in a terminal, `{{ kebab .Name }}` asks GitHub for its latest release at most
one time in 24 hours. If that release is newer, `{{ kebab .Name }}` writes a notice to stderr after the extension ends:

```text
A new release of {{ kebab .Name }}-hello is available: v0.1.0 → v0.2.0
Run {{ kebab .Name }} extension upgrade hello to install it.
```

A pinned extension, an extension from a folder, the variable `CI` and the variable
`{{ upper (snake .Name) }}_NO_EXTENSION_UPDATE_NOTIFIER` turn the check off.

## Make an Extension

An extension is any program with the right name. The fastest way to make one is a repo from the same catalog:

```shell
feature-compose new go {{ kebab .Name }}-hello --feature cli
```

- The GoReleaser config of that repo names its archives `{{ kebab .Name }}-hello-<os>-<arch>.tar.gz` and writes
  `checksums.txt`, so a release of it is a release that `{{ kebab .Name }} extension install` can install.
- To try a change before a release, build the binary into the root of the repo, and install the folder:

  ```shell
  go build -o {{ kebab .Name }}-hello ./cmd/{{ kebab .Name }}-hello
  {{ kebab .Name }} extension install .
  ```

- When `{{ kebab .Name }}` runs an extension, it sets `{{ upper (snake .Name) }}_EXTENSION=1`, and it sets
  `{{ upper (snake .Name) }}_PATH` to the path of `{{ kebab .Name }}`. An extension can run `{{ kebab .Name }}` again
  through `{{ upper (snake .Name) }}_PATH`, for example to use the same login.

## How It Works

### The Parts

```mermaid
flowchart LR
    main["cmd/{{ kebab .Name }}/main.go<br/>main"] --> run["internal/cli/root.go<br/>Run"]
    run -->|"1. cli.handlers"| handler["internal/cli/extension.go<br/>runExtension"]
    run -->|"2. command.Run"| commands["internal/cli/extension.go<br/>install, list, upgrade, remove"]
    handler --> manager["internal/cli/extension/manager.go<br/>Manager"]
    commands --> manager
    manager --> release["internal/cli/release<br/>Client, Updater"]
    release --> github[("GitHub releases")]
    manager --> disk[("extensions folder<br/>and state folder")]
```

| File | What it does |
| --- | --- |
| `internal/cli/root.go` | `Run` calls each handler of `cli.handlers` before the commands. `runExtension` is the handler of this feature. |
| `internal/cli/extension.go` | The command `extension` and its commands, and all the text on stdout and stderr. It builds a `Manager` from the environment: the XDG folders, the token, the URL of the API, the platform, and the path of `{{ kebab .Name }}`. |
| `internal/cli/extension/manager.go` | The folders on disk, `manifest.json`, `state.json`, the rules of names, the reads of releases, and the command that runs an extension. It gets each input through `Config`, so its tests give it temporary folders, a fixed time and a fake GitHub. |
| `internal/cli/release/` | The download, the check against `checksums.txt`, the extract from the archive, and the replace of the binary. `{{ kebab .Name }} update` uses the same code. |

### The Files on Disk

| Path | What it holds |
| --- | --- |
| `~/.local/share/{{ kebab .Name }}/extensions/{{ kebab .Name }}-hello/` | An extension from a release: the binary `{{ kebab .Name }}-hello` and `manifest.json`, with the repository, the API, the tag and the pin |
| `~/.local/share/{{ kebab .Name }}/extensions/{{ kebab .Name }}-hello` | An extension from a folder: a link to the folder |
| `~/.local/state/{{ kebab .Name }}/extensions/{{ kebab .Name }}-hello/state.json` | The time of the last check for a newer release |

`$XDG_DATA_HOME` and `$XDG_STATE_HOME` replace `~/.local/share` and `~/.local/state`. `Manager.Find` reads a link
as an extension from a folder, and any other entry as an extension from a release.

### manifest.json

`Manager.install` writes `manifest.json` after the binary is in place, at each install and at each upgrade. The
extension does not write it, and its repository holds none. It keeps what `{{ kebab .Name }}` cannot read from the binary
or from the name of the folder:

| Field | Why `{{ kebab .Name }}` needs it |
| --- | --- |
| `repository` | The name of the folder gives the name of the repository, but not its owner. |
| `api` | The GitHub API of the install, so that an upgrade asks the same server. A manifest with no `api` uses the API of `{{ kebab .Name }}`. |
| `tag` | The release that is installed. A binary has no standard way to give its version. |
| `pinned` | Whether an upgrade and the update notice leave the extension alone. |

`Manager.Find` reads the manifest, so each command that uses an installed extension reads it:

| Command | What it uses |
| --- | --- |
| `{{ kebab .Name }} hello` | The update notice uses `repository`, `api`, `tag` and `pinned`. |
| `{{ kebab .Name }} extension list` | `repository`, `tag` and `pinned` |
| `{{ kebab .Name }} extension upgrade` | `pinned`, then `repository`, `api` and `tag`. After the upgrade, it writes the new tag. |
| `{{ kebab .Name }} extension install` and `remove` | Only whether the extension is installed |

When `manifest.json` is missing or broken, or names no repository, `Manager.Find` still gives the extension, with
the error in `ManifestError`. So the extension stays usable, and a remove can clean it up:

| Command | With a broken manifest |
| --- | --- |
| `{{ kebab .Name }} hello` | Runs the binary, and gives no update notice |
| `{{ kebab .Name }} extension list` | Lists the extension with the error, and lists the other extensions as usual |
| `{{ kebab .Name }} extension upgrade` | Fails for this extension, and names the fix: remove it and install it again |
| `{{ kebab .Name }} extension remove` | Removes the extension |
| `{{ kebab .Name }} extension install` | Refuses the name until a remove, as for each installed extension |

### Run an Extension

```mermaid
sequenceDiagram
    autonumber
    participant Main as cmd/{{ kebab .Name }}/main.go
    participant Root as internal/cli/root.go
    participant Handler as internal/cli/extension.go
    participant Manager as internal/cli/extension/manager.go
    participant Ext as {{ kebab .Name }}-hello

    Main->>Root: Run(ctx)
    Root->>Handler: runExtension(ctx, command, ["hello", "Ada"])
    Handler->>Handler: commandNames(root)
    Note over Handler: hello is not a command of {{ kebab .Name }}
    Handler->>Manager: Find("hello")
    Manager-->>Handler: Extension
    par the extension runs
        Handler->>Manager: Command(extension, ["Ada"])
        Handler->>Ext: exec.Cmd.Run, with {{ upper (snake .Name) }}_EXTENSION and {{ upper (snake .Name) }}_PATH
        Ext-->>Handler: exit code
    and the check for a newer release runs
        Handler->>Handler: updateNotice
        Handler->>Manager: NewerRelease(ctx, extension)
    end
    Handler-->>Root: exit code, handled = true
    Root-->>Main: exit code
```

- `runExtension` returns `handled = false` when the first argument is empty, starts with `-`, is a command of
  `{{ kebab .Name }}`, or names no installed extension. `Run` then runs the commands of `{{ kebab .Name }}` as before.
- `Find` refuses a name that starts with `.` or holds `/`, so `{{ kebab .Name }} ../x` cannot run a file outside the
  extensions folder.
- `{{ kebab .Name }}` starts the extension with `exec.Command` and not with `exec.CommandContext`. On Ctrl-C, the
  terminal sends `SIGINT` to the extension. `signal.NotifyContext` in `main.go` keeps `{{ kebab .Name }}` alive until
  the extension ends, so the extension can stop in its own way.
- The notice waits for the end of the extension, so it does not mix with the output of the extension.

### Install from a Release

```mermaid
sequenceDiagram
    autonumber
    participant Command as internal/cli/extension.go
    participant Manager as internal/cli/extension/manager.go
    participant Client as internal/cli/release/client.go
    participant Updater as internal/cli/release/updater.go
    participant GitHub as GitHub API

    Command->>Manager: ReleaseOf(ctx, "octo-org/{{ kebab .Name }}-hello", pin)
    Manager->>Manager: nameOf: prefix, name rule, not a command, not installed
    alt no pin
        Manager->>Client: Latest(ctx)
    else a pin
        Manager->>Client: Tagged(ctx, pin)
    end
    Client->>GitHub: GET /repos/octo-org/{{ kebab .Name }}-hello/releases/...
    Client-->>Manager: Release
    Manager-->>Command: Extension, Release
    Command->>Manager: Install(ctx, extension, release, progress)
    Manager->>Updater: Install(ctx, release, progress)
    Updater->>Client: Download(archive), Download(checksums.txt)
    Updater->>Updater: checkSum, extract, replace
    Manager->>Manager: write manifest.json
    Manager-->>Command: Extension
```

- `ReleaseOf` makes each check before the download starts, so a wrong name downloads nothing.
- `replace` writes the binary to a temporary file beside its place and renames it, so the binary is never half
  written. `Install` writes `manifest.json` only after the binary is in place.
- When the install of a new extension fails, `Install` removes its folder. When an upgrade fails, the old binary and
  the old `manifest.json` stay.

### Upgrade an Extension

```mermaid
flowchart TD
    start["upgradeExtension"] --> local{"From a folder?"}
    local -->|"yes"| skipLocal["Report: build it again"]
    local -->|"no"| pinned{"Pinned?"}
    pinned -->|"yes"| skipPinned["Report: pinned to its tag"]
    pinned -->|"no"| check["Manager.Check: the latest release and the tag of manifest.json"]
    check -->|"manifest.json is broken"| broken["Fail: remove it and install it again"]
    check --> same{"Same tag, and no --force?"}
    same -->|"yes"| upToDate["Report: the latest release"]
    same -->|"no"| dryRun{"--dry-run?"}
    dryRun -->|"yes"| wouldUpgrade["Report: would upgrade"]
    dryRun -->|"no"| install["Manager.Install with the latest release"]
```

With `--all`, an extension that fails does not stop the others. The command names each failed extension at the end,
and exits with 1.

### The Update Notice

```mermaid
flowchart TD
    notice["updateNotice"] --> off{"{{ upper (snake .Name) }}_NO_EXTENSION_UPDATE_NOTIFIER or CI set, or stderr not a terminal?"}
    off -->|"yes"| none["No notice, no request"]
    off -->|"no"| newer["Manager.NewerRelease"]
    newer --> kind{"From a folder, pinned, or with a broken manifest.json?"}
    kind -->|"yes"| none
    kind -->|"no"| recent{"state.json: a check in the last 24 hours?"}
    recent -->|"yes"| none
    recent -->|"no"| check["Manager.Check, then write state.json"]
    check --> differs{"Is the latest tag another tag?"}
    differs -->|"yes"| show["The notice, after the extension ends"]
    differs -->|"no"| quiet["No notice"]
```

`NewerRelease` writes `state.json` after each request, also when the tag is the same. So a newer release shows one
time, and the next 24 hours make no request.

## Tests

| Test | What it covers |
| --- | --- |
| `internal/cli/extension/manager_test.go` | The `Manager`, against a fake GitHub on `httptest`, real temporary folders, and small shell scripts as extensions |
| `internal/cli/release/updater_test.go` | `Client.Tagged`, and the `Updater` that installs the binary |
| `e2e/tests/extension.test.ts` | The built `{{ kebab .Name }}`: an install from a folder and from a fake release, a run with its exit code, an upgrade, a pin, and a remove |
