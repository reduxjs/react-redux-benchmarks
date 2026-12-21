// Vite plugin that inserts cost-model counters and phase timestamps into the
// CJS react-dom client build. See sites.ts for the site list and runtime.js
// for the page-side recorder (`globalThis.__CM__`), which must load as a
// classic script before React.
//
// COSTMODEL_INSTRUMENT: unset or `off` = no plugin; `1` or `counts` = every
// site; `phases` = only the phase timestamp sites.
import fs from 'fs'
import path from 'path'
import { parse, Lang, type SgNode } from '@ast-grep/napi'
import type { Plugin } from 'vite'
import {
  COUNTERS,
  RENDER_COUNTERS,
  SITES,
  type Counter,
  type Mode,
  type Site,
} from './sites'

const REACT_DOM_FILE =
  /\/react-dom\/cjs\/react-dom-(client\.production|profiling\.profiling)\.js$/

export function instrumentMode(): Mode | null {
  const v = process.env.COSTMODEL_INSTRUMENT
  if (!v || v === 'off' || v === '0') return null
  if (v === '1' || v === 'counts') return 'counts'
  if (v === 'phases') return 'phases'
  throw new Error(`COSTMODEL_INSTRUMENT=${v}: expected counts, phases or off`)
}

export const runtimeSource = (): string =>
  fs.readFileSync(path.join(__dirname, 'runtime.js'), 'utf8')

interface Splice {
  at: number
  remove: number
  text: string
}

const slot = (name: string): string => {
  const i = COUNTERS.indexOf(name as Counter)
  if (i < 0) throw new Error(`[costmodel-instrument] unknown counter #${name}`)
  return `__cmC[${i}]`
}

function fill(
  template: string,
  params: string[],
  vars: Record<string, string> = {},
): string {
  return template
    .replace(/#(\w+)/g, (_, name: string) => slot(name))
    .replace(/%(\d+)/g, (_, n: string) => {
      const p = params[Number(n) - 1]
      if (!p) throw new Error(`[costmodel-instrument] no parameter %${n}`)
      return p
    })
    .replace(/\$([A-Z]+)/g, (m, name: string) => vars[name] ?? m)
}

function findFunction(root: SgNode, name: string): SgNode {
  const found = root.findAll({
    rule: {
      kind: 'function_declaration',
      has: { field: 'name', regex: `^${name}$` },
    },
  })
  if (found.length !== 1)
    throw new Error(
      `[costmodel-instrument] expected one function ${name}, found ${found.length}`,
    )
  return found[0]
}

function paramNames(fn: SgNode): string[] {
  const params = fn.field('parameters')
  if (!params) return []
  return params
    .children()
    .filter((c) => c.kind() === 'identifier')
    .map((c) => c.text())
}

// The statement that contains `node` and sits directly in a block.
function enclosingStatement(node: SgNode, fnName: string): SgNode {
  let n: SgNode | null = node
  while (n) {
    const parent: SgNode | null = n.parent()
    if (parent?.kind() === 'statement_block') return n
    n = parent
  }
  throw new Error(
    `[costmodel-instrument] ${fnName}: match is not inside a block statement`,
  )
}

function siteSplices(code: string, root: SgNode, site: Site): Splice[] {
  const fn = findFunction(root, site.fn)
  const params = paramNames(fn)
  const body = fn.field('body')
  if (!body) throw new Error(`[costmodel-instrument] ${site.fn} has no body`)
  const bodyStart = body.range().start.index
  if (code[bodyStart] !== '{')
    throw new Error(`[costmodel-instrument] ${site.fn}: body offset mismatch`)

  if (site.kind === 'entry') {
    return [
      { at: bodyStart + 1, remove: 0, text: ` ${fill(site.code, params)};` },
    ]
  }

  if (site.kind === 'after') {
    const pattern = fill(site.pattern, params)
    const matches = body.findAll({ rule: { pattern } })
    if (matches.length !== 1)
      throw new Error(
        `[costmodel-instrument] ${site.fn}: expected one match of \`${pattern}\`, found ${matches.length}`,
      )
    const m = matches[0]
    const vars: Record<string, string> = {}
    for (const v of site.code.match(/\$[A-Z]+/g) ?? []) {
      const node = m.getMatch(v.slice(1))
      if (!node)
        throw new Error(
          `[costmodel-instrument] ${site.fn}: pattern has no ${v} for the code`,
        )
      vars[v.slice(1)] = node.text()
    }
    const stmt = enclosingStatement(m, site.fn)
    return [
      {
        at: stmt.range().end.index,
        remove: 0,
        text: ` ${fill(site.code, params, vars)};`,
      },
    ]
  }

  const nameNode = fn.field('name')!
  const fnEnd = fn.range().end.index
  const wrapper =
    `\nfunction ${site.fn}() { ${fill(site.enter, params)}; var __r; ` +
    `try { __r = ${site.fn}$cm.apply(this, arguments); return __r; } ` +
    `finally { ${fill(site.exit, params)}; } }`
  return [
    {
      at: nameNode.range().start.index,
      remove: nameNode.range().end.index - nameNode.range().start.index,
      text: `${site.fn}$cm`,
    },
    { at: fnEnd, remove: 0, text: wrapper },
  ]
}

function prelude(build: string, mode: Mode, sites: Site[]): string {
  const i = (name: Counter) => COUNTERS.indexOf(name)
  const meta = {
    build,
    mode,
    counters: COUNTERS,
    renderCounters: RENDER_COUNTERS.map((n) => i(n)),
    sites: sites.map((s) => `${s.kind} ${s.fn} (${s.id})`),
  }
  return `
var __cm = typeof globalThis !== 'undefined' ? globalThis.__CM__ : undefined;
if (!__cm) throw new Error('[costmodel] instrumented React needs costmodel/instrument/runtime.js loaded first');
var __cmC = __cm.attach(${JSON.stringify(meta)});
function __cmFiber(f) {
  __cmC[${i('completed')}]++;
  var t = f.tag;
  if (t === 0 || t === 1 || t === 11 || t === 14 || t === 15) {
    __cmC[${i('componentCompleted')}]++;
    if (f.flags & 1) __cmC[${i('rendered')}]++; else __cmC[${i('bailed')}]++;
    if (f.alternate === null) __cmC[${i('mounted')}]++;
  } else if (t === 5 || t === 6 || t === 26 || t === 27) {
    __cmC[${i('hostCompleted')}]++;
    if (f.flags & 4) __cmC[${i('hostUpdates')}]++;
  } else __cmC[${i('otherCompleted')}]++;
}
function __cmMutation(f) {
  __cmC[${i('mutationFibers')}]++;
  var t = f.tag;
  if (t === 5 || t === 6 || t === 26 || t === 27) {
    if (f.flags & 4) __cmC[${i('mutationHostUpdates')}]++;
    if (f.flags & 2) __cmC[${i('mutationPlacements')}]++;
  }
}
`
}

/** Instruments one react-dom build. Throws when any site is missing. */
export function instrumentReactDom(
  code: string,
  build: string,
  mode: Mode,
): { code: string; sites: number } {
  const root = parse(Lang.JavaScript, code).root()
  const sites = SITES.filter((s) => s.modes.includes(mode))
  const splices = sites.flatMap((s) => siteSplices(code, root, s))
  const strict = /(['"])use strict\1;?/.exec(code)
  splices.push({
    at: strict ? strict.index + strict[0].length : 0,
    remove: 0,
    text: prelude(build, mode, sites),
  })
  // Stable for equal offsets: keep list order, so apply from the end.
  const order = splices
    .map((s, n) => ({ s, n }))
    .sort((a, b) => b.s.at - a.s.at || b.n - a.n)
  let out = code
  for (const { s } of order)
    out = out.slice(0, s.at) + s.text + out.slice(s.at + s.remove)
  return { code: out, sites: sites.length }
}

export function reactInstrumentPlugin(mode: Mode): Plugin {
  const done: string[] = []
  return {
    name: 'costmodel-react-instrument',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replace(/\\/g, '/').split('?')[0]
      if (!REACT_DOM_FILE.test(file)) return null
      const build = file.split('/node_modules/').pop() ?? file
      const result = instrumentReactDom(code, build, mode)
      done.push(`${build} (${result.sites} sites, ${mode})`)
      return { code: result.code, map: null }
    },
    buildEnd(error) {
      if (error) return
      if (done.length === 0)
        throw new Error(
          '[costmodel-instrument] COSTMODEL_INSTRUMENT is set but no react-dom client build was transformed',
        )
    },
  }
}
