# Develop {{ kebab .Name }}

This document is for the people who change {{ kebab .Name }}. It is an HTTP API in the Go module
`{{ option "starter.module" }}`, with the router chi. Each route of the API is under /api. `internal/use_cases` has an
example of a public route and an example of a protected route. Replace them with your own routes.

## Requirements

[mise](https://mise.jdx.dev/) installs Go and the tools that the tasks use: Task, gotestsum, ShellCheck and
govulncheck. `mise.toml` gives their versions.

```sh
mise install
```

## Build

```sh
task api:build          # builds the API with the version in VERSION
task api:docker:build   # builds the image of the API
task api:docker:run     # builds the image and runs it on port 3333
```

## Test

```sh
task test:unit              # the unit tests, with the race detector and coverage
task test:shellcheck        # the shell scripts and the hooks
task test:vulnerabilities   # the known vulnerabilities of the module and of its dependencies
```

Most tests have the `unit` build tag. `task test:unit` passes `-tags=unit`, so it runs them with the tests that have no
build tag.

## Set Up the Hook

```sh
task hook:setup
```

Before a push, the hook `hooks/pre-push` runs `task test:shellcheck` when the push changes a shell script or a
hook, and `task hook:validate-go-changes` when the push changes a Go file. For a new branch, it compares the branch
with the main branch. Set `SKIP_PREPUSH_HOOK=true` to skip the hook for one push.

## Add a Route

1. Add a package for the use case under `internal/use_cases`, for example `internal/use_cases/user`. Give it a
   handler with a `Routes` method, which returns each route of the use case with `route.Public` or
   `route.Protected`. A pattern does not start with /api, because the API adds it.
2. Add the handler to the list in `allRoutes` of `internal/use_cases/register.go`.

## Layout

| Path | Contents |
| --- | --- |
| `cmd/api` | The program of the API. |
| `internal/config` | The settings of the API, which it reads from the environment. |
| `internal/server` | The HTTP server, and the middleware of each request. |
| `internal/use_cases` | The routes under /api, and a package for each use case. |
| `internal/middleware` | The log of each request. |
| `internal/response`, `internal/route` | The JSON body of an answer, and the kinds of route. |
| `internal/test` | The helpers of the tests of the handlers. |
| `hooks/pre-push`, `scripts/libs/git-hook-prepush.sh` | The pre-push hook. |
| `.github/workflows/ci.yml` | The CI workflow. On each push, it checks the shell scripts, builds the module, and runs the unit tests and the check for vulnerabilities. |
| `Taskfile.yml`, `Taskfile.api.yml`, `Taskfile.test.yml` | The tasks. |
| `Dockerfile` | The image of the API. |
