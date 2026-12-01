import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import { getExecutablePath, runCli, scratchDir } from '../testUtils'

const repository = 'octo-org/{{ kebab .Name }}-hello'
const binary = '{{ kebab .Name }}-hello'

function platform(): string {
  const arch = process.arch === 'x64' ? 'amd64' : process.arch
  return `${process.platform}-${arch}`
}

function script(release: string): string {
  return [
    '#!/bin/sh',
    `echo "${release}|$*|${{ upper (snake .Name) }}_EXTENSION|${{ upper (snake .Name) }}_PATH"`,
    'case "$1" in exit=*) exit "${1#exit=}" ;; esac',
    '',
  ].join('\n')
}

interface FakeGitHub {
  api: string
  publish(tag: string): void
}

async function fakeGitHub(...tags: string[]): Promise<FakeGitHub> {
  const assets = new Map<string, Record<string, Buffer>>()
  const published: string[] = []
  const publish = (tag: string) => {
    const dir = scratchDir()
    writeFileSync(join(dir, binary), script(tag), { mode: 0o755 })
    const archive = `${binary}-${platform()}.tar.gz`
    execFileSync('tar', ['-czf', join(dir, archive), '-C', dir, binary])
    const data = readFileSync(join(dir, archive))
    assets.set(tag, {
      [archive]: data,
      'checksums.txt': Buffer.from(`${createHash('sha256').update(data).digest('hex')}  ${archive}\n`),
    })
    published.push(tag)
  }
  tags.forEach(publish)

  const server = createServer((request, response) => {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const describe = (tag: string) => ({
      tag_name: tag,
      assets: Object.keys(assets.get(tag) ?? {}).map((name) => ({ name, url: `${base}/assets/${tag}/${name}` })),
    })
    const path = new URL(request.url ?? '/', base).pathname
    const releases = `/repos/${repository}/releases`
    let tag: string | undefined
    if (path === `${releases}/latest`) tag = published.at(-1)
    if (path.startsWith(`${releases}/tags/`)) tag = published.find((t) => path === `${releases}/tags/${t}`)
    if (tag) {
      response.setHeader('content-type', 'application/json')
      response.end(JSON.stringify(describe(tag)))
      return
    }
    const [, folder, assetTag, name] = path.split('/')
    const data = assets.get(assetTag)?.[name]
    if (folder === 'assets' && request.headers.accept === 'application/octet-stream' && data) {
      response.end(data)
      return
    }
    response.statusCode = 404
    response.end()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  onTestFinished(() => new Promise<void>((done) => server.close(() => done())))
  return { api: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, publish }
}

function home(api = 'http://127.0.0.1:1'): Record<string, string> {
  const dir = scratchDir()
  return {
    XDG_DATA_HOME: join(dir, 'data'),
    XDG_STATE_HOME: join(dir, 'state'),
    GITHUB_API_URL: api,
    GITHUB_TOKEN: '',
    GH_TOKEN: '',
  }
}

function localExtension(): string {
  const folder = join(scratchDir(), binary)
  mkdirSync(folder)
  writeFileSync(join(folder, binary), script('local'), { mode: 0o755 })
  return folder
}

describe('{{ kebab .Name }} extension', () => {
  it('installs an extension from a folder, and runs it with its arguments, its environment and its exit code', async () => {
    const env = home()

    const install = await runCli(scratchDir(), ['extension', 'install', localExtension()], env)
    const run = await runCli(scratchDir(), ['hello', 'exit=3', 'Ada'], env)

    expect(install.status).toBe(0)
    expect(install.stdout).toContain('Installed the extension hello from ')
    expect(run.status).toBe(3)
    expect(run.stdout).toBe(`local|exit=3 Ada|1|${getExecutablePath()}\n`)
  })

  it('installs the latest release of a repository, and lists it with its tag', async () => {
    const gitHub = await fakeGitHub('v0.1.0', 'v0.2.0')
    const env = home(gitHub.api)

    const install = await runCli(scratchDir(), ['extension', 'install', repository], env)
    const list = await runCli(scratchDir(), ['extension', 'list'], env)
    const run = await runCli(scratchDir(), ['hello'], env)

    expect(install.status).toBe(0)
    expect(install.stdout).toBe(`Installed the extension hello v0.2.0 from ${repository}. Run {{ kebab .Name }} hello.\n`)
    expect(list.stdout).toBe(`{{ kebab .Name }} hello\t${repository}\tv0.2.0\n`)
    expect(run.stdout).toContain('v0.2.0|')
  })

  it('upgrades an extension to a newer release, and --dry-run only reports it', async () => {
    const gitHub = await fakeGitHub('v0.1.0')
    const env = home(gitHub.api)
    await runCli(scratchDir(), ['extension', 'install', repository], env)
    gitHub.publish('v0.2.0')

    const dryRun = await runCli(scratchDir(), ['extension', 'upgrade', 'hello', '--dry-run'], env)
    const before = await runCli(scratchDir(), ['hello'], env)
    const upgrade = await runCli(scratchDir(), ['extension', 'upgrade', 'hello'], env)
    const after = await runCli(scratchDir(), ['hello'], env)

    expect(dryRun.stdout).toBe('[hello]: would upgrade from v0.1.0 to v0.2.0\n')
    expect(before.stdout).toContain('v0.1.0|')
    expect(upgrade.status).toBe(0)
    expect(upgrade.stdout).toBe('[hello]: upgraded from v0.1.0 to v0.2.0\n')
    expect(after.stdout).toContain('v0.2.0|')
  })

  it('upgrades an extension against the API of its install, also when GITHUB_API_URL names another API', async () => {
    const gitHub = await fakeGitHub('v0.1.0')
    const env = home(gitHub.api)
    await runCli(scratchDir(), ['extension', 'install', repository], env)
    gitHub.publish('v0.2.0')

    const upgrade = await runCli(scratchDir(), ['extension', 'upgrade', 'hello'], { ...env, GITHUB_API_URL: 'http://127.0.0.1:1' })

    expect(upgrade.status).toBe(0)
    expect(upgrade.stdout).toBe('[hello]: upgraded from v0.1.0 to v0.2.0\n')
  })

  it('keeps a pinned extension at its release on an upgrade', async () => {
    const gitHub = await fakeGitHub('v0.1.0', 'v0.2.0')
    const env = home(gitHub.api)
    await runCli(scratchDir(), ['extension', 'install', repository, '--pin', 'v0.1.0'], env)

    const upgrade = await runCli(scratchDir(), ['extension', 'upgrade', '--all'], env)
    const run = await runCli(scratchDir(), ['hello'], env)

    expect(upgrade.stdout).toBe('[hello]: pinned to v0.1.0; remove it and install it again to take another release\n')
    expect(run.stdout).toContain('v0.1.0|')
  })

  it('keeps an extension with a broken manifest.json usable: it runs and shows in the list, its upgrade names the fix, and remove removes it', async () => {
    const gitHub = await fakeGitHub('v0.1.0')
    const env = home(gitHub.api)
    await runCli(scratchDir(), ['extension', 'install', repository], env)
    writeFileSync(join(env.XDG_DATA_HOME, '{{ kebab .Name }}', 'extensions', binary, 'manifest.json'), '{')

    const run = await runCli(scratchDir(), ['hello'], env)
    const list = await runCli(scratchDir(), ['extension', 'list'], env)
    const upgrade = await runCli(scratchDir(), ['extension', 'upgrade', 'hello'], env)
    const remove = await runCli(scratchDir(), ['extension', 'remove', 'hello'], env)

    expect(run.stdout).toContain('v0.1.0|')
    expect(list.stdout).toContain('manifest.json is broken (')
    expect(upgrade.status).toBe(1)
    expect(upgrade.stderr).toContain('[hello]: its manifest.json is broken, so remove it and install it again: ')
    expect(remove.stdout).toBe('Removed the extension hello.\n')
  })

  it('refuses an extension named after a command of {{ kebab .Name }}, so that it cannot take the place of the command', async () => {
    const result = await runCli(scratchDir(), ['extension', 'install', 'octo-org/{{ kebab .Name }}-update'], home())

    expect(result.status).toBe(1)
    expect(result.stdout + result.stderr).toContain('update is a command of {{ kebab .Name }}')
  })

  it('removes an extension, so that its name runs no extension', async () => {
    const env = home()
    await runCli(scratchDir(), ['extension', 'install', localExtension()], env)

    const remove = await runCli(scratchDir(), ['extension', 'remove', 'hello'], env)
    const run = await runCli(scratchDir(), ['hello'], env)

    expect(remove.stdout).toBe('Removed the extension hello.\n')
    expect(run.status).not.toBe(0)
    expect(run.stdout).not.toContain('local|')
  })
})
