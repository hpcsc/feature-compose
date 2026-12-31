# {{ kebab .Name }}

{{ option "starter.summary" }}
{{- range items "readme.programs" }}

## Install

```sh
sh <(curl -fsSL https://raw.githubusercontent.com/{{ githubRepository (option "starter.module") }}/main/{{ .script }})
```

The script needs `curl` and `jq`. It asks for the release channel and the directory. To install a later release, run
`{{ kebab $.Name }} update`.

## Quick Start

<!-- Replace this with the first task that a person does with {{ kebab $.Name }}. -->

```sh
{{ kebab $.Name }} --help
```
{{- else }}

<!-- Tell here how to get and use {{ kebab .Name }}. -->
{{- end }}

## Documents

| Document | Tells |
| --- | --- |
{{- range items "readme.documents" }}
| [{{ .path }}]({{ .path }}) | {{ .tells }} |
{{- end }}
| [docs/development.md](docs/development.md) | How to install the tools, run the tests and set up the hook, and where each part of the code is. |
