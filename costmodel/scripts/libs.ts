// Library builds the harness bundles against, listed in costmodel/libs.json.
//
// `copy` entries are local builds (a React PR build, an unreleased React-Redux commit).
// They are imported once from a folder and checked against a recorded tree hash, so a
// missing or different build fails before anything is timed. `npm` entries are installed
// from the registry into their own folder. Both live in libsDir (see paths.ts).
import { execSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'fs-extra'
import path from 'node:path'
import { libsDir, manifestPath } from './paths'

interface CopyLib {
  kind: 'copy'
  description: string
  /** Entries to copy from the source folder; default all. */
  include?: string[]
  /** sha256 over the copied files (see treeHash). */
  hash: string
}
interface NpmLib {
  kind: 'npm'
  description: string
  packages: Record<string, string>
}
type Lib = CopyLib | NpmLib

export const readManifest = (): Record<string, Lib> =>
  fs.readJsonSync(manifestPath)

const listFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? listFiles(full) : [full]
  })

/** sha256 over every file's forward-slash relative path and bytes, in sorted path order. */
export function treeHash(dir: string) {
  const h = crypto.createHash('sha256')
  const files = listFiles(dir)
    .map((f) => [path.relative(dir, f).split(path.sep).join('/'), f] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  for (const [rel, full] of files) {
    h.update(rel + '\0')
    h.update(fs.readFileSync(full))
    h.update('\0')
  }
  return h.digest('hex')
}

const libDir = (name: string) => path.join(libsDir, name)

function getLib(name: string) {
  const lib = readManifest()[name]
  if (!lib) throw new Error(`costmodel/libs.json has no library named ${name}`)
  return lib
}

function howToGet(name: string, lib: Lib) {
  return lib.kind === 'npm'
    ? `pnpm costmodel libs fetch ${name}`
    : `pnpm costmodel libs import ${name} <folder>   (${lib.description})`
}

/**
 * The folder holding the library's packages: the imported folder for `copy`,
 * node_modules for `npm`. Throws with the command to get it when missing or wrong.
 */
export function libRoot(name: string) {
  const lib = getLib(name)
  const dir = libDir(name)
  if (!fs.existsSync(dir))
    throw new Error(
      `Library ${name} is missing. Get it with:\n  ${howToGet(name, lib)}`,
    )
  if (lib.kind === 'npm') return path.join(dir, 'node_modules')
  const marker = path.join(dir, '.hash')
  const recorded = fs.existsSync(marker)
    ? fs.readFileSync(marker, 'utf8').trim()
    : ''
  if (recorded !== lib.hash) {
    throw new Error(
      `Library ${name} at ${dir} does not match costmodel/libs.json. Re-import it with:\n  ${howToGet(name, lib)}`,
    )
  }
  return dir
}

export function status() {
  const rows: string[] = []
  for (const [name, lib] of Object.entries(readManifest())) {
    let state: string
    try {
      libRoot(name)
      state = 'ok'
    } catch (e) {
      state = (e as Error).message.split('\n')[0]
    }
    rows.push(`${name.padEnd(22)} ${lib.kind.padEnd(5)} ${state}`)
  }
  return `libs folder: ${libsDir}\n` + rows.join('\n')
}

/** Copies a build into libsDir and checks its hash. With update, records the new hash in libs.json instead. */
export function importLib(name: string, from: string, update = false) {
  const lib = getLib(name)
  if (lib.kind !== 'copy')
    throw new Error(
      `${name} is an npm library; use: pnpm costmodel libs fetch ${name}`,
    )
  const dir = libDir(name)
  const tmp = `${dir}.tmp`
  fs.removeSync(tmp)
  for (const entry of lib.include ?? fs.readdirSync(from)) {
    const src = path.join(from, entry)
    if (!fs.existsSync(src)) throw new Error(`${src} does not exist`)
    fs.copySync(src, path.join(tmp, entry))
  }
  const hash = treeHash(tmp)
  if (hash !== lib.hash) {
    if (!update) {
      fs.removeSync(tmp)
      throw new Error(
        `${from} hashes to ${hash}, but libs.json records ${lib.hash || '(none)'} for ${name}.\n` +
          `If this is a deliberate new build, rerun with --update to record it.`,
      )
    }
    const manifest = readManifest()
    ;(manifest[name] as CopyLib).hash = hash
    fs.writeJsonSync(manifestPath, manifest, { spaces: 2 })
  }
  fs.writeFileSync(path.join(tmp, '.hash'), hash)
  fs.removeSync(dir)
  fs.moveSync(tmp, dir)
  return `${name}: imported ${from} (${hash.slice(0, 12)})`
}

export function fetchNpm(name: string) {
  const lib = getLib(name)
  if (lib.kind !== 'npm')
    return `${name}: local build; get it with ${howToGet(name, lib)}`
  const dir = libDir(name)
  fs.removeSync(dir)
  fs.ensureDirSync(dir)
  fs.writeJsonSync(
    path.join(dir, 'package.json'),
    { private: true, dependencies: lib.packages },
    { spaces: 2 },
  )
  execSync('npm install --no-audit --no-fund', { cwd: dir, stdio: 'inherit' })
  return `${name}: installed ${Object.entries(lib.packages)
    .map(([p, v]) => `${p}@${v}`)
    .join(' ')}`
}

/** Hash, kind and versions of each library a build used, for the run's meta.json. */
export function describeLibs(names: string[]) {
  const manifest = readManifest()
  return Object.fromEntries(
    names.map((n) => {
      const lib = manifest[n]
      return [
        n,
        lib.kind === 'copy'
          ? { kind: 'copy', hash: lib.hash }
          : { kind: 'npm', packages: lib.packages },
      ]
    }),
  )
}
