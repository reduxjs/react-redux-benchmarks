/**
 * Predicts per-dispatch time for each arm from fitted terms (fit.ts --json) and a count run,
 * and compares against time.jsonl when the run has one.
 *
 * Usage: tsx costmodel/scripts/predict.ts <run name or dir> --coef coef.json [--as zustand=rr-scan,jotai=store-exact]
 *   [--plan plan.json] [--breakdown config]
 * --as maps an arm with no fitted terms of its own to the arm whose c0, render and check terms it borrows.
 * Shared terms (unit, copy, bail, host, dom) apply to every arm.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { resolvePlan, resolveRunDir } from './paths'

type Summary = { mean: number }
type CountRecord = {
  config: string
  arm: string
  mutant?: boolean
  counts: Record<string, Summary>
}
type TimeRecord = { config: string; label: string; times: number[] }

const args = process.argv.slice(2)
const runDir = resolveRunDir(args[0])
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const coef: Record<string, number> = JSON.parse(
  readFileSync(flag('coef', ''), 'utf8'),
)
const analog = Object.fromEntries(
  flag('as', '')
    .split(',')
    .filter(Boolean)
    .map((p) => p.split('=')),
)
const planFlag = flag('plan', '')
const planPath = planFlag
  ? resolvePlan(planFlag).file
  : existsSync(path.join(runDir, 'plan.json'))
    ? path.join(runDir, 'plan.json')
    : ''
const heldOut = new Set<string>(
  planPath ? (JSON.parse(readFileSync(planPath, 'utf8')).heldOut ?? []) : [],
)
const breakdown = flag('breakdown', '')

const readJsonl = <T>(file: string): T[] =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T)
const counts = readJsonl<CountRecord>(path.join(runDir, 'counts.jsonl')).filter(
  (r) => !r.mutant,
)
const timeFile = path.join(runDir, 'time.jsonl')
const times = existsSync(timeFile) ? readJsonl<TimeRecord>(timeFile) : []

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const h = Math.floor(s.length / 2)
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}
const armTerm = (kind: string, arm: string) =>
  coef[`${kind}[${arm}]`] ??
  (analog[arm] ? coef[`${kind}[${analog[arm]}]`] : undefined)

function contributions(rec: CountRecord): Record<string, number> {
  const c = (k: string) => rec.counts[k]?.mean ?? 0
  const c0 = armTerm('c0', rec.arm)
  const render = armTerm('render', rec.arm)
  if (c0 === undefined || render === undefined)
    throw new Error(
      `no fitted terms for ${rec.arm}; pass --as ${rec.arm}=<arm>`,
    )
  return {
    c0,
    check: (armTerm('check', rec.arm) ?? 0) * c('checks'),
    render: render * c('rendered'),
    unit: coef['unit (derive)'] * c('deriveUnits'),
    copy: coef['copy (slot)'] * c('slotsCopied'),
    bail: coef['bail (fiber)'] * c('bailed'),
    host: coef['host (fiber)'] * c('hostVisited'),
    dom: coef['dom (mutation)'] * c('domMutations'),
  }
}
const total = (x: Record<string, number>) =>
  Object.values(x).reduce((a, b) => a + b, 0)

const arms = [...new Set(counts.map((r) => r.arm))]
const configs = [...new Set(counts.map((r) => r.config))]
const lines: string[] = []
const errs: Record<string, number[]> = {}
lines.push(
  '| config | arm | predicted ms | observed ms | error |',
  '|---|---|---|---|---|',
)
for (const config of configs) {
  for (const arm of arms) {
    const rec = counts.find((r) => r.config === config && r.arm === arm)
    if (!rec) continue
    const pred = total(contributions(rec))
    const pages = times
      .filter((t) => t.config === config && t.label === arm)
      .map((t) => mean(t.times))
    const obs = pages.length ? mean(pages) : NaN
    const err = pred / obs - 1
    if (pages.length) (errs[arm] ??= []).push(err)
    lines.push(
      `| ${config}${heldOut.has(config) ? ' (HO)' : ''} | ${arm} | ${pred.toFixed(3)} | ${pages.length ? obs.toFixed(3) : '-'} | ${pages.length ? (err * 100).toFixed(1) + '%' : '-'} |`,
    )
  }
}
if (Object.keys(errs).length) {
  lines.push(
    '',
    '| arm | cells | median error | median abs error | worst abs error |',
    '|---|---|---|---|---|',
  )
  for (const [arm, es] of Object.entries(errs))
    lines.push(
      `| ${arm} | ${es.length} | ${(median(es) * 100).toFixed(1)}% | ${(median(es.map(Math.abs)) * 100).toFixed(1)}% | ${(Math.max(...es.map(Math.abs)) * 100).toFixed(1)}% |`,
    )
}
if (breakdown) {
  lines.push(
    '',
    `Breakdown for ${breakdown} (µs):`,
    '',
    '| arm | c0 | check | render | unit | copy | bail | host | dom | total |',
    '|---|---|---|---|---|---|---|---|---|---|',
  )
  for (const arm of arms) {
    const rec = counts.find((r) => r.config === breakdown && r.arm === arm)
    if (!rec) continue
    const x = contributions(rec)
    lines.push(
      `| ${arm} | ${Object.values(x)
        .map((v) => (v * 1000).toFixed(0))
        .join(' | ')} | ${(total(x) * 1000).toFixed(0)} |`,
    )
  }
}
console.log(lines.join('\n'))
