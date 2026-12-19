/**
 * Counter-law check for a cost-model count run.
 *
 * Usage: tsx costmodel/scripts/laws.ts <run name or dir>
 * Every non-mutant arm must satisfy its laws on every config, and every mutant
 * must break at least one law of its arm. Exits 1 otherwise.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { resolveRunDir } from './paths'

type Summary = { mean: number; min: number; max: number }
type Params = {
  n: number
  m: number
  w: number
  s: number
  g: number
  u: number
}
type CountRecord = {
  config: string
  arm: string
  mutant?: boolean
  params: Params
  counts: Record<string, Summary>
  domHash: number
  pageErrors?: string[]
}
type Law = {
  name: string
  holds: (c: (k: string) => number, p: Params) => boolean
}

const runDir = resolveRunDir(process.argv[2])
const records = readFileSync(path.join(runDir, 'counts.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as CountRecord)

const sharedLaws: Law[] = [
  { name: 'one commit per dispatch', holds: (c) => c('commits') === 1 },
  {
    name: 'each changed row is created once',
    holds: (c, p) => c('rowsCreated') === p.m,
  },
]

const laws: Record<string, Law[]> = {
  'rr-scan': [
    { name: 'selector checks == N', holds: (c, p) => c('checks') === p.n },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    {
      name: 'slots copied == N + u',
      holds: (c, p) => c('slotsCopied') === p.n + p.u,
    },
  ],
  'rr-signals': [
    { name: 'selector checks == M', holds: (c, p) => c('checks') === p.m },
    {
      name: 'tracked evals == M',
      holds: (c, p) => c('sig_trackedEvals') === p.m,
    },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    {
      name: 'no signals created in steady state',
      holds: (c) => c('sig_signalsCreated') === 0,
    },
  ],
  'store-exact': [
    { name: 'store updates == M', holds: (c, p) => c('storeUpdates') === p.m },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    { name: 'no selector checks', holds: (c) => c('checks') === 0 },
  ],
  'context-coarse': [
    {
      name: 'rendered == N + 1 (every consumer + holder)',
      holds: (c, p) => c('rendered') === p.n + 1,
    },
    {
      name: 'derive runs once per mounted row',
      holds: (c, p) => c('deriveCalls') === p.n,
    },
  ],
  // Plain useSyncExternalStore: the selector runs in every subscriber's change
  // check, again when a changed row renders, and once more in React's passive
  // updateStoreInstance effect, because zustand passes a new getSnapshot
  // closure on every render.
  zustand: [
    {
      name: 'selector checks == N + 2M',
      holds: (c, p) => c('checks') === p.n + 2 * p.m,
    },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    {
      name: 'slots copied == N + u',
      holds: (c, p) => c('slotsCopied') === p.n + p.u,
    },
  ],
  'tanstack-store': [
    { name: 'selector checks == N', holds: (c, p) => c('checks') === p.n },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    {
      name: 'slots copied == N + u',
      holds: (c, p) => c('slotsCopied') === p.n + p.u,
    },
  ],
  jotai: [
    { name: 'store updates == M', holds: (c, p) => c('storeUpdates') === p.m },
    { name: 'rendered == M', holds: (c, p) => c('rendered') === p.m },
    { name: 'no selector checks', holds: (c) => c('checks') === 0 },
  ],
}
laws['zustand-eq'] = laws['rr-scan']
laws['rr-scan-rc'] = laws['rr-scan']
laws['redux-uses'] = laws['rr-scan']
for (const v of ['p', 'ctx', 'wrap', 'sub', 'all'])
  laws[`redux-uses-${v}`] = laws['rr-scan']
laws['rr-scan-lean'] = laws['rr-scan']
laws['store-exact-rc'] = laws['store-exact']
// Compiled rows still render on every context change, but the memoized row
// body re-derives only for changed rows.
laws['context-coarse-rc'] = [
  laws['context-coarse'][0],
  {
    name: 'derive runs once per changed row',
    holds: (c, p) => c('deriveCalls') === p.m,
  },
]

let failures = 0
const hashByConfig = new Map<string, number>()
for (const r of records) {
  const c = (k: string) => {
    const s = r.counts[k]
    if (!s) return Number.NaN
    // Laws are about exact per-dispatch counts, so every dispatch must agree.
    return s.min === s.max ? s.mean : Number.NaN
  }
  const armLaws = [...sharedLaws, ...(laws[r.arm] ?? [])]
  const broken = armLaws.filter((l) => !l.holds(c, r.params)).map((l) => l.name)
  const label = `${r.config} ${r.arm}${r.mutant ? '*' : ''}`
  if (r.pageErrors?.length) {
    failures++
    console.log(`FAIL ${label}: page errors ${r.pageErrors.join('; ')}`)
  } else if (r.mutant) {
    if (broken.length === 0) {
      failures++
      console.log(`FAIL ${label}: mutant satisfied every law`)
    } else console.log(`ok   ${label}: mutant breaks ${broken.join(', ')}`)
  } else {
    if (broken.length) {
      failures++
      console.log(`FAIL ${label}: ${broken.join(', ')}`)
    }
    const h = hashByConfig.get(r.config)
    if (h === undefined) hashByConfig.set(r.config, r.domHash)
    else if (h !== r.domHash) {
      failures++
      console.log(`FAIL ${label}: final DOM differs from other arms`)
    }
  }
}
const normal = records.filter((r) => !r.mutant).length
console.log(
  `${normal} arm×config records, ${records.length - normal} mutants, ${failures} failures`,
)
process.exit(failures ? 1 : 0)
