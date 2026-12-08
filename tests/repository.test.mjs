// Guards the repository invariants an OSS reviewer would otherwise check by hand:
// manifest consistency, the required governance files, and the absence of
// internal-only references in a public repository.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, relative, resolve } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseVersion } from '../scripts/release-version.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const readJson = (...parts) => JSON.parse(readFileSync(join(repoRoot, ...parts), 'utf8'))
const marketplace = readJson('.claude-plugin', 'marketplace.json')
const codexMarketplace = readJson('.agents', 'plugins', 'marketplace.json')

const pluginDirs = readdirSync(join(repoRoot, 'plugins'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

// A Claude-only plugin (jira) ships no Codex manifest; every other check below covers the hosts it does ship.
const hasCodexManifest = (name) => existsSync(join(repoRoot, 'plugins', name, '.codex-plugin', 'plugin.json'))
const hostsOf = (name) => (hasCodexManifest(name) ? ['.claude-plugin', '.codex-plugin'] : ['.claude-plugin'])

describe('marketplace manifest', () => {
  test('lists every plugin directory, and only those', () => {
    assert.deepEqual(
      marketplace.plugins.map((plugin) => plugin.name).sort(),
      [...pluginDirs].sort(),
      'plugins/ and marketplace.json have drifted — an unlisted plugin is not installable',
    )
  })

  test('points each entry at its own directory', () => {
    for (const plugin of marketplace.plugins) {
      assert.equal(plugin.source, `./plugins/${plugin.name}`, `${plugin.name}: source does not match its name`)
    }
  })

  test('declares an owner and a description', () => {
    assert.ok(marketplace.owner?.name, 'marketplace.owner.name is required')
    assert.ok(marketplace.description?.length > 20, 'marketplace.description is too thin to be useful')
  })

  test('Codex manifest shares the marketplace name and lists only plugins that ship a Codex manifest', () => {
    // `<plugin>@<marketplace>` has to be the same string on both hosts.
    assert.equal(codexMarketplace.name, marketplace.name, 'Codex and Claude marketplace names have drifted')
    for (const plugin of codexMarketplace.plugins) {
      assert.ok(pluginDirs.includes(plugin.name), `${plugin.name}: listed for Codex but has no plugins/${plugin.name}/`)
      assert.ok(hasCodexManifest(plugin.name), `${plugin.name}: listed for Codex but ships no .codex-plugin/plugin.json`)
    }
    for (const plugin of codexMarketplace.plugins) {
      assert.deepEqual(
        plugin.source,
        { source: 'local', path: `./plugins/${plugin.name}` },
        `${plugin.name}: Codex source does not match its name`,
      )
      assert.ok(
        plugin.policy?.installation && plugin.policy?.authentication && plugin.category,
        `${plugin.name}: a Codex entry needs policy.installation, policy.authentication, and category`,
      )
    }
  })
})

describe('plugin manifests', () => {
  for (const name of pluginDirs) {
    describe(name, () => {
      const manifest = readJson('plugins', name, '.claude-plugin', 'plugin.json')

      test('manifest name matches its directory', () => {
        assert.equal(manifest.name, name)
      })

      test('version is semver', () => {
        assert.doesNotThrow(() => parseVersion(manifest.version), 'version must be semver')
      })

      // `plugins/<name>/` is written by the internal release tooling, so these two are fixed
      // there, not here. They report as todo until the tooling emits public manifests.
      const releaseToolingTodo = { todo: 'fix in the release tooling that writes plugins/<name>/' }

      test('points at this public repository, not the internal source', releaseToolingTodo, () => {
        for (const host of hostsOf(name)) {
          const { repository } = readJson('plugins', name, host, 'plugin.json')
          assert.equal(repository, 'https://github.com/atlassian-labs/atlassian-agent-plugins-beta', `${name}/${host}: repository`)
        }
      })

      test('carries no internal release naming', releaseToolingTodo, () => {
        for (const host of hostsOf(name)) {
          const text = JSON.stringify(readJson('plugins', name, host, 'plugin.json'))
          assert.doesNotMatch(text, /dogfood/i, `${name}/${host}: published manifests must not use internal release names`)
        }
      })

      test('Claude and Codex manifests have the same version', { skip: !hasCodexManifest(name) && 'Claude-only plugin' }, () => {
        const codex = readJson('plugins', name, '.codex-plugin', 'plugin.json')
        assert.equal(codex.name, manifest.name)
        assert.equal(codex.version, manifest.version)
      })
    })
  }
})

describe('open source governance files', () => {
  // Required by the Atlassian OSS (Credo) checklist for a Labs project.
  for (const file of ['LICENSE', 'CODE_OF_CONDUCT.md', 'CONTRIBUTING.md', 'README.md', 'SECURITY.md', '.atlassian/OWNER']) {
    test(`${file} exists and is not empty`, () => {
      const path = join(repoRoot, file)
      assert.ok(existsSync(path), `${file} is required`)
      assert.ok(readFileSync(path, 'utf8').trim().length > 0, `${file} is empty`)
    })
  }

  // LICENSE, CODE_OF_CONDUCT.md and CONTRIBUTING.md are kept byte-identical to
  // bitbucket.org/atlassian/oss-templates. Assert the shape of the licence text rather
  // than any Atlassian-specific header: the template ships the unmodified Apache 2.0
  // text, and editing a legal file to satisfy a test is the wrong way round.
  test('LICENSE is the unmodified Apache 2.0 text', () => {
    const license = readFileSync(join(repoRoot, 'LICENSE'), 'utf8')
    assert.match(license, /^\s+Apache License\n\s+Version 2\.0, January 2004/, 'LICENSE must be the Apache 2.0 template text')
    assert.match(license, /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/)
  })

  test('README has no unreplaced template placeholders', () => {
    const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8')
    assert.doesNotMatch(readme, /\[YYYY\]|\[Project name\]|\[<something>\]/, 'replace the OSS template placeholders')
    assert.doesNotMatch(readme, /^> (Provide|Please remove|Pick one|Other recommended)/m, 'replace the OSS template guidance quote blocks')
    assert.match(readme, /Copyright \(c\) \d{4} Atlassian US\., Inc\./, 'README needs the template copyright line with a real year')
  })

  test('CONTRIBUTING.md names this project', () => {
    const contributing = readFileSync(join(repoRoot, 'CONTRIBUTING.md'), 'utf8')
    assert.match(contributing, /# Contributing to atlassian-agent-plugins-beta/)
  })

  test('.atlassian/OWNER names a staff ID, not the template placeholder', () => {
    const owner = readFileSync(join(repoRoot, '.atlassian', 'OWNER'), 'utf8').trim()
    assert.doesNotMatch(owner, /\[Staff ID/, 'replace the OWNER placeholder')
    assert.match(owner, /^[a-z0-9][a-z0-9._-]*$/, 'OWNER should be a bare staff ID on one line')
  })

  test('CODEOWNERS assigns a default owner for every path', () => {
    const codeowners = readFileSync(join(repoRoot, '.github', 'CODEOWNERS'), 'utf8')
    const rules = codeowners
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'))
    assert.ok(
      rules.some((rule) => rule.startsWith('* ')),
      'CODEOWNERS needs a `*` catch-all rule, or unmatched paths have no reviewer',
    )
    for (const rule of rules) {
      assert.match(rule, /@[\w-]+/, `CODEOWNERS rule has no owner: ${rule}`)
    }
  })
})

describe('no internal-only references', () => {
  // Credo: a public repository must not depend on, or point at, internal Atlassian
  // resources. Checked here because it is far cheaper than catching it after publication.
  const FORBIDDEN = [
    /hello\.atlassian\.net/i,
    /\bgo\/[a-z0-9-]/i,
    /\.internal\.atlassian\.com/i,
    /enterprise\.slack\.com/i,
    /\.stg\.atlassian\.com/i,
    /jplat\.atlassian\.net/i,
    /bitbucket\.org\/atlassian\//i,
  ]

  // The cheers banner is part of the sanctioned Atlassian OSS README template and is
  // served publicly, despite the organisation name.
  // The OSS templates are cited so a Credo reviewer can diff the governance files.
  const ALLOWED = [/atlassian-internal\/oss-assets/, /bitbucket\.org\/atlassian\/oss-templates/]

  const SKIP_DIRS = new Set(['node_modules', '.git'])
  const SCANNED = /\.(md|json|ya?ml|mjs|js|ts)$/

  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : walk(path)
      return SCANNED.test(entry.name) ? [path] : []
    })

  for (const path of walk(repoRoot)) {
    const relativePath = relative(repoRoot, path)
    if (relativePath === 'package-lock.json') continue

    test(relativePath, () => {
      const lines = readFileSync(path, 'utf8').split('\n')
      lines.forEach((line, index) => {
        if (ALLOWED.some((allowed) => allowed.test(line))) return
        // Covered by the plugin manifest `repository` test, which tracks the release-tooling fix.
        if (/^plugins\/[^/]+\/\.(claude|codex)-plugin\/plugin\.json$/.test(relativePath) && /"repository":/.test(line)) return
        for (const pattern of FORBIDDEN) {
          assert.doesNotMatch(line, pattern, `${relativePath}:${index + 1} references an internal-only resource`)
        }
      })
    })
  }
})

describe('dependency licences', () => {
  // Credo: dependencies only with permissive licences. Checked against the lockfile, which
  // records every installed package, so a transitive dependency cannot slip through.
  const PERMISSIVE = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense'])
  const lock = readJson('package-lock.json')
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === '') continue
    test(path, () => {
      assert.ok(
        PERMISSIVE.has(entry.license),
        `${path} is licensed ${entry.license ?? 'without a licence field'}, which is not on the permissive list`,
      )
    })
  }
})
