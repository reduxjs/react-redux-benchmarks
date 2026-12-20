// Locations shared by the cost-model scripts.
//
// Source (app/, scripts/, plans/, results/) lives in the checkout these scripts run from.
// Run data and library builds live in the main checkout (the folder that holds .git),
// so every worktree reads and writes the same runs and removing a worktree deletes no data.
// This is the same rule scripts/bench-lock uses for its lock folder.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const costmodelDir = path.join(__dirname, '..')
export const repoRoot = path.join(costmodelDir, '..')
export const appDir = path.join(costmodelDir, 'app')
export const plansDir = path.join(costmodelDir, 'plans')
export const resultsDir = path.join(costmodelDir, 'results')
export const manifestPath = path.join(costmodelDir, 'libs.json')
export const benchLockScript = path.join(
  repoRoot,
  'scripts/bench-lock/index.ts',
)

function findMainCheckout() {
  try {
    const common = execFileSync(
      'git',
      ['rev-parse', '--path-format=absolute', '--git-common-dir'],
      {
        cwd: repoRoot,
        encoding: 'utf8',
      },
    ).trim()
    return path.dirname(common)
  } catch {
    return repoRoot
  }
}

export const mainCheckout = findMainCheckout()
export const runsDir =
  process.env.COSTMODEL_RUNS_DIR || path.join(mainCheckout, 'costmodel/runs')
export const libsDir =
  process.env.COSTMODEL_LIBS_DIR || path.join(mainCheckout, 'costmodel/libs')

/** Bundles are per checkout and per plan, because arms differ between branches and plans pick their React build. */
export const distDirFor = (planName: string) =>
  process.env.COSTMODEL_DIST || path.join(costmodelDir, 'dist', planName)

const looksLikePath = (s: string) => /[\\/]/.test(s) || s.endsWith('.json')

/** A plan name (`hook2`) resolves to costmodel/plans/hook2.json; anything with a slash or `.json` is a path. */
export function resolvePlan(nameOrPath: string) {
  const file = looksLikePath(nameOrPath)
    ? path.resolve(nameOrPath)
    : path.join(plansDir, `${nameOrPath}.json`)
  if (!fs.existsSync(file)) throw new Error(`No plan at ${file}`)
  return { file, name: path.basename(file, '.json') }
}

/** A run name (`hook2`) resolves to <runsDir>/hook2; anything with a slash is a path. */
export const resolveRunDir = (nameOrPath: string) =>
  /[\\/]/.test(nameOrPath)
    ? path.resolve(nameOrPath)
    : path.join(runsDir, nameOrPath)
