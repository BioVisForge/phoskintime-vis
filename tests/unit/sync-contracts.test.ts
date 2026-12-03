import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

// A throw-away "upstream" git repository with PhosKinTime's 0.7.0 layout, synced into a throw-away
// copy of the two files the script reads here.
const root = mkdtempSync(join(tmpdir(), 'pkv-sync-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const put = (base: string, path: string, text: string) => {
  mkdirSync(dirname(join(base, path)), { recursive: true })
  writeFileSync(join(base, path), text)
}

describe('sync-contracts', () => {
  it('vendors every published version from the phoskintime/ package layout', () => {
    const up = join(root, 'up'), here = join(root, 'here')
    for (const v of ['1.0', '1.1']) {
      put(up, `phoskintime/common/bundle/schema/manifest-${v}.schema.json`, `{"title":"schema ${v}"}`)
      put(up, `contracts/phoskintime/${v}/tables.json`, `{"title":"tables ${v}"}`)
    }
    const git = (...a: string[]) => execFileSync('git', ['-C', up, '-c', 'user.email=t@example.invalid', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...a])
    execFileSync('git', ['init', '-q', up])
    git('add', '-A')
    git('commit', '-qm', 'synthetic')
    cpSync('src/lib/contracts/adapters', join(here, 'src/lib/contracts/adapters'), { recursive: true })
    const r = spawnSync(resolve('node_modules/.bin/tsx'), [resolve('scripts/sync-contracts.ts'), up], { cwd: here, encoding: 'utf8' })
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
    for (const v of ['1.0', '1.1']) {
      const dir = join(here, 'contracts/phoskintime', v)
      expect(existsSync(join(dir, 'manifest.schema.json')), r.stdout).toBe(true)
      expect(readFileSync(join(dir, 'tables.json'), 'utf8')).toBe(`{"title":"tables ${v}"}`)
      expect(readFileSync(join(dir, 'SOURCE.md'), 'utf8')).toMatch(/phoskintime\/common\/bundle\/schema\/manifest-/)
    }
  })
})
