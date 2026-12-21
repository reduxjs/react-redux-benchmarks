// Usage: bun pr44attrib.ts <timeDir> <countsJsonl[,more]> <scenario,...|all> [versions]
// Per-dispatch exclusive buckets from CPU profiles, joined with count-pass results.
import { Glob } from 'bun'
const [dir, countArg, scenArg, verArg] = process.argv.slice(2)
type Node = {
  id: number
  callFrame: { functionName: string; url: string; lineNumber: number }
  children?: number[]
}
const SETS: Record<string, string[]> = {
  notify: ['notifyNestedSubs'],
  immer: ['produce'],
  render: [
    'performWorkOnRoot',
    'performWorkOnRootViaSchedulerTask',
    'renderRootSync',
    'renderRootConcurrent',
    'performSyncWorkOnRoot',
    'flushSyncWorkAcrossRoots_impl',
  ],
  rwh: [
    'renderWithHooks',
    'renderWithHooksAgain',
    'updateFunctionComponent',
    'mountIndeterminateComponent',
    'updateSimpleMemoComponent',
  ],
  hook: [
    'useSelector',
    'useSyncExternalStoreWithSelector',
    'useSyncExternalStore',
    'mountSyncExternalStore',
    'updateSyncExternalStore',
    'useStore',
    'useStoreValue',
    'readStore',
    'use',
    'useReduxContext',
    'useContext',
    'useCallback',
    'useDebugValue',
  ],
  selector: ['memoizedSelector', 'checkIfSnapshotChanged'],
  tick: ['tick'],
  reducer: ['reducer', 'applyCaseReducer', 'combination'],
  commit: [
    'commitRoot',
    'commitRootImpl',
    'flushPassiveEffects',
    'commitMutationEffects',
    'commitLayoutEffects',
    'flushLayoutEffects',
    'flushMutationEffects',
    'flushPassiveEffectsImpl',
  ],
  storeUpd: ['updateStore', 'subscribeStore', 'scheduleUpdateOnFiber'],
}
const CAT = [
  'checks',
  'immer',
  'hook',
  'renderBodies',
  'walk',
  'commit',
  'gc',
  'other',
] as const
function classify(flags: Set<string>, isGc: boolean): string {
  if (isGc) return 'gc'
  if (flags.has('render') || flags.has('rwh')) {
    if (flags.has('commit')) return 'commit'
    if (flags.has('hook')) return 'hook'
    if (flags.has('rwh')) return 'renderBodies'
    return 'walk'
  }
  if (flags.has('commit')) return 'commit'
  if (flags.has('notify')) return 'checks'
  if (flags.has('immer') || flags.has('reducer')) return 'write'
  return 'other'
}
export async function buckets(scenario: string, version: string) {
  const out: Record<string, number> = {}
  let n = 0,
    pj = 0,
    disp = 0
  for await (const f of new Glob(`${scenario}_${version}_r*.cpuprofile`).scan(
    dir,
  )) {
    const p = JSON.parse(await Bun.file(`${dir}/${f}`).text())
    const j = JSON.parse(
      await Bun.file(`${dir}/${f.replace('.cpuprofile', '.json')}`).text(),
    )
    const d = j.dispatch.count
    n++
    pj += j.profiledJs / d
    disp += d
    const nodes = new Map<number, Node>(p.nodes.map((x: Node) => [x.id, x]))
    const parent = new Map<number, number>()
    for (const x of p.nodes)
      for (const c of x.children ?? []) parent.set(c, x.id)
    const self = new Map<number, number>()
    p.samples.forEach((id: number, i: number) =>
      self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i + 1] ?? 0) / 1000),
    )
    const memo = new Map<number, string>()
    for (const [id, ms] of self) {
      const name = nodes.get(id)!.callFrame.functionName
      if (name === '(idle)' || name === '(program)' || name === '(root)')
        continue
      let cat = memo.get(id)
      if (!cat) {
        const flags = new Set<string>()
        let cur: number | undefined = id
        while (cur !== undefined) {
          const fn = nodes
            .get(cur)!
            .callFrame.functionName.replace(/^(exports|import_react)\./, '')
            .replace(/\d+$/, '')
            .replace(/^Immer\./, '')
          for (const [b, names] of Object.entries(SETS))
            if (names.includes(fn)) flags.add(b)
          cur = parent.get(cur)
        }
        cat = classify(flags, name === '(garbage collector)')
        memo.set(id, cat)
      }
      out[cat] = (out[cat] ?? 0) + ms / d
      out.total = (out.total ?? 0) + ms / d
    }
  }
  const res: Record<string, number> = {
    runs: n,
    dispatchesPerRun: Math.round(disp / Math.max(n, 1)),
    profiledJs: pj / Math.max(n, 1),
  }
  for (const [k, v] of Object.entries(out)) res[k] = v / n
  return res
}
const counts: Record<string, Record<string, Record<string, number>>> = {}
for (const cf of countArg.split(','))
  for (const l of (await Bun.file(cf).text()).trim().split('\n')) {
    const r = JSON.parse(l)
    ;(counts[r.scenario] ??= {})[r.version] = r.perDispatch
  }
const versions = (verArg ?? '9.3.0,9.3.0-tuned,use-store,use-store-sync').split(
  ',',
)
const scen =
  scenArg === 'all'
    ? [
        ...new Set(
          [...new Glob('*_r1.json').scanSync(dir)].map((f) => f.split('_')[0]),
        ),
      ].sort()
    : scenArg.split(',')
for (const s of scen)
  for (const v of versions) {
    const b = await buckets(s, v)
    if (!b.runs) continue
    console.log(
      JSON.stringify({ scenario: s, version: v, b, c: counts[s]?.[v] ?? null }),
    )
  }
