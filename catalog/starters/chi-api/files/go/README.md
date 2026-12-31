# {{ kebab .Name }}

{{ option "starter.summary" }}

## Run the API

[mise](https://mise.jdx.dev/) installs Go and the tools that the tasks use.

```sh
mise install
task api:run
```

The API listens on port 3333. `task api:run` passes the variables of the shell to the API, so you give the API a
setting before the command:

```sh
PORT=8080 task api:run
```

The example routes:

| Route | Kind | Answer |
| --- | --- | --- |
| `GET /api/` | public | The version of the API |
| `POST /api/users` | protected | 400 with the validation errors of the body, or 200 for a valid user |

A request to a public route goes to its handler. A request to a protected route first goes through the middleware
of the protected routes, which a feature can add. With no such middleware, the API gives each request to its
handler.

```sh
curl -s http://127.0.0.1:3333/api/
curl -s -X POST http://127.0.0.1:3333/api/users -d '{"name": "example-user", "email": "user@example.com", "age": 30}'
```
{{- range items "readme.programs" }}

## Install the CLI

```sh
sh <(curl -fsSL https://raw.githubusercontent.com/{{ githubRepository (option "starter.module") }}/main/{{ .script }})
```

The script needs `curl` and `jq`. It asks for the release channel and the directory. To install a later release, run
`{{ kebab $.Name }} update`.
{{- end }}

## Documents

| Document | Tells |
| --- | --- |
{{- range items "readme.documents" }}
| [{{ .path }}]({{ .path }}) | {{ .tells }} |
{{- end }}
| [docs/development.md](docs/development.md) | How to install the tools, build, run the tests, set up the hook and add a route, and where each part of the code is. |
