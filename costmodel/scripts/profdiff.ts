// Compares self time per function between two configs of a --cpuprofile run.
//   tsx costmodel/scripts/profdiff.ts <run name or dir> <configA> <configB> [--arm rr-scan] [--top 25]
// Self time is summed per function (name + file + line) over every round's profile, divided
// by the dispatches on the page (warmup + timed), and reported in µs per dispatch for A, B
// and B − A, sorted by the difference.
import fs from 'fs-extra'
import path from 'path'
import { resolveRunDir } from './paths'

interface CallFrame {
  functionName: string
  url: string
  lineNumber: number
}
interface ProfileNode {
  id: number
  callFrame: CallFrame
}
interface Profile {
  nodes: ProfileNode[]
  samples: number[]
  timeDeltas: number[]
}
interface TimeRecord {
  config: string
  label: string
  round: number
  times: number[]
  params?: { warm?: number }
}

const [runArg, cfgA, cfgB] = process.argv.slice(2)
const runDir = resolveRunDir(runArg)
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}
const arm = arg('arm', 'rr-scan')
const top = Number(arg('top', '25'))

const records: TimeRecord[] = fs
  .readFileSync(path.join(runDir, 'time.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l))

function selfPerDispatch(config: string) {
  const totals = new Map<string, number>()
  let dispatches = 0
  for (const rec of records.filter(
    (r) => r.config === config && r.label === arm,
  )) {
    const file = path.join(
      runDir,
      'profiles',
      `${config}~${arm}~r${rec.round}.cpuprofile`,
    )
    if (!fs.existsSync(file)) continue
    const prof: Profile = fs.readJsonSync(file)
    const keyOf = new Map<number, string>()
    for (const n of prof.nodes) {
      const { functionName, url, lineNumber } = n.callFrame
      keyOf.set(
        n.id,
        `${functionName || '(anonymous)'} ${path.basename(url)}:${lineNumber + 1}`,
      )
    }
    // timeDeltas[i] is the time before sample i, so sample i covers timeDeltas[i + 1].
    for (let i = 0; i < prof.samples.length - 1; i++) {
      const key = keyOf.get(prof.samples[i])!
      totals.set(key, (totals.get(key) ?? 0) + prof.timeDeltas[i + 1])
    }
    dispatches += (rec.params?.warm ?? 0) + rec.times.length
  }
  const out = new Map<string, number>()
  for (const [k, v] of totals) out.set(k, v / dispatches)
  return { out, dispatches }
}

const a = selfPerDispatch(cfgA)
const b = selfPerDispatch(cfgB)
const keys = new Set([...a.out.keys(), ...b.out.keys()])
const rows = [...keys].map((k) => {
  const x = a.out.get(k) ?? 0
  const y = b.out.get(k) ?? 0
  return { k, x, y, d: y - x }
})
const sum = (m: Map<string, number>) =>
  [...m.values()].reduce((s, v) => s + v, 0)
console.log(
  `arm ${arm}: ${cfgA} ${a.dispatches} dispatches, ${cfgB} ${b.dispatches} dispatches`,
)
console.log(
  `total self µs/dispatch: ${sum(a.out).toFixed(1)} -> ${sum(b.out).toFixed(1)}`,
)
console.log('| function | ' + cfgA + ' | ' + cfgB + ' | diff |')
console.log('|---|---|---|---|')
for (const r of rows.sort((p, q) => q.d - p.d).slice(0, top)) {
  console.log(
    `| ${r.k} | ${r.x.toFixed(1)} | ${r.y.toFixed(1)} | ${r.d.toFixed(1)} |`,
  )
}
