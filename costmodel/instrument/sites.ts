// React DOM functions the cost-model instrumentation inserts code into.
// Each site names a function declaration in the CJS react-dom client build;
// the plugin requires exactly one declaration per name and, for `after`
// sites, exactly one match of the statement pattern inside it, so a renamed
// or restructured React build fails the build instead of counting nothing.
//
// The site list is adapted from Replay's own React analysis setup. `id` is a
// descriptive name for the site.
//
// Code templates:
//   #name   counter slot `name` (an Int32Array element)
//   %N      the function's Nth parameter name (1-based)
//   $X      the text an ast-grep metavariable matched (`after` sites)
// An `after` site's code goes after the statement that contains the match.
// `wrap` sites rename the function to `<fn>$cm` and add a wrapper that runs
// `enter`, calls the original, and runs `exit` in a finally block with the
// return value in `__r`; locals declared in `enter` are visible in `exit`.

export type Mode = 'counts' | 'phases'

interface SiteBase {
  id: string
  fn: string
  modes: Mode[]
}
export interface EntrySite extends SiteBase {
  kind: 'entry'
  code: string
}
export interface AfterSite extends SiteBase {
  kind: 'after'
  pattern: string
  code: string
}
export interface WrapSite extends SiteBase {
  kind: 'wrap'
  enter: string
  exit: string
}
export type Site = EntrySite | AfterSite | WrapSite

// Counters that only move during a render. Work counted in a render that
// never commits (prepareFreshStack restarted it) moves to the discarded bank.
export const RENDER_COUNTERS = [
  'beginWork',
  'createWorkInProgress',
  'renderWithHooks',
  'componentReturned',
  'renderAgain',
  'bailoutHooks',
  'bailoutFinished',
  'syncExternalStore',
  'renderChecks',
  'contextChanged',
  'readContext',
  'completed',
  'rendered',
  'bailed',
  'mounted',
  'componentCompleted',
  'hostCompleted',
  'hostUpdates',
  'otherCompleted',
] as const

export const COUNTERS = [
  ...RENDER_COUNTERS,
  'setState',
  'forceStoreRerender',
  'scheduleUpdate',
  'notifyChecks',
  'commitChecks',
  'commits',
  'mutationFibers',
  'mutationHostUpdates',
  'mutationPlacements',
  'commitHostUpdate',
  'renders',
  'freshStacks',
] as const

export type Counter = (typeof COUNTERS)[number]

const both: Mode[] = ['counts', 'phases']
const counts: Mode[] = ['counts']

export const SITES: Site[] = [
  // Store-driven updates.
  {
    id: 'dispatch-set-state',
    fn: 'dispatchSetStateInternal',
    kind: 'entry',
    modes: counts,
    code: '#setState++',
  },
  {
    id: 'force-store-rerender',
    fn: 'forceStoreRerender',
    kind: 'entry',
    modes: counts,
    code: '#forceStoreRerender++',
  },
  {
    id: 'schedule-update-on-fiber',
    fn: 'scheduleUpdateOnFiber',
    kind: 'entry',
    modes: counts,
    code: '#scheduleUpdate++',
  },
  // useSyncExternalStore snapshot checks, split by where they run: outside
  // React (the store subscription's change handler), during render, or in
  // commit and passive effects.
  {
    id: 'check-if-snapshot-changed',
    fn: 'checkIfSnapshotChanged',
    kind: 'entry',
    modes: counts,
    code: 'executionContext & 2 ? #renderChecks++ : executionContext & 4 ? #commitChecks++ : #notifyChecks++',
  },
  {
    id: 'update-sync-external-store',
    fn: 'updateSyncExternalStore',
    kind: 'entry',
    modes: counts,
    code: '#syncExternalStore++',
  },
  // Render phase.
  {
    id: 'render-root-sync',
    fn: 'renderRootSync',
    kind: 'wrap',
    modes: both,
    enter: '__cm.renderEnter(0, arguments[1])',
    exit: '__cm.renderExit()',
  },
  {
    id: 'render-root-concurrent',
    fn: 'renderRootConcurrent',
    kind: 'wrap',
    modes: both,
    enter: '__cm.renderEnter(1, arguments[1])',
    exit: '__cm.renderExit()',
  },
  {
    id: 'prepare-fresh-stack',
    fn: 'prepareFreshStack',
    kind: 'entry',
    modes: both,
    code: '__cm.freshStack(%2, %1)',
  },
  {
    id: 'begin-work',
    fn: 'beginWork',
    kind: 'entry',
    modes: counts,
    code: '#beginWork++',
  },
  {
    id: 'create-work-in-progress',
    fn: 'createWorkInProgress',
    kind: 'entry',
    modes: counts,
    code: '#createWorkInProgress++',
  },
  {
    id: 'render-with-hooks',
    fn: 'renderWithHooks',
    kind: 'entry',
    modes: counts,
    code: '#renderWithHooks++',
  },
  {
    id: 'render-with-hooks-component',
    fn: 'renderWithHooks',
    kind: 'after',
    modes: counts,
    pattern: '%3(%4, %5)',
    code: '#componentReturned++',
  },
  {
    id: 'render-with-hooks-again',
    fn: 'renderWithHooksAgain',
    kind: 'entry',
    modes: counts,
    code: '#renderAgain++',
  },
  {
    id: 'bailout-hooks',
    fn: 'bailoutHooks',
    kind: 'entry',
    modes: counts,
    code: '#bailoutHooks++',
  },
  {
    id: 'bailout-on-already-finished-work',
    fn: 'bailoutOnAlreadyFinishedWork',
    kind: 'entry',
    modes: counts,
    code: '#bailoutFinished++',
  },
  {
    id: 'context-changed',
    fn: 'checkIfContextChanged',
    kind: 'entry',
    modes: counts,
    code: '#contextChanged++',
  },
  {
    id: 'context-render',
    fn: 'readContextForConsumer',
    kind: 'entry',
    modes: counts,
    code: '#readContext++',
  },
  // Classify each fiber after completeWork has set its flags: the same rules
  // as the DevTools-hook meter's commit walk.
  {
    id: 'complete-work',
    fn: 'completeUnitOfWork',
    kind: 'after',
    modes: counts,
    pattern: 'completeWork($A, $B, $C)',
    code: '__cmFiber($B)',
  },
  // Commit phase.
  {
    id: 'commit-root',
    fn: 'commitRoot',
    kind: 'entry',
    modes: both,
    code: '__cm.commitEnter(%3, %1)',
  },
  {
    id: 'flush-mutation-effects',
    fn: 'flushMutationEffects',
    kind: 'entry',
    modes: both,
    code: '1 === pendingEffectsStatus && __cm.commitStart()',
  },
  {
    id: 'flush-layout-effects',
    fn: 'flushLayoutEffects',
    kind: 'wrap',
    modes: both,
    enter: 'var __s = pendingEffectsStatus',
    exit: '2 === __s && __cm.commitDone()',
  },
  {
    id: 'flush-passive-effects',
    fn: 'flushPassiveEffects',
    kind: 'wrap',
    modes: both,
    enter: 'var __t0 = performance.now()',
    exit: '__r && __cm.passiveDone(__t0)',
  },
  {
    id: 'commit-mutation-effects',
    fn: 'commitMutationEffectsOnFiber',
    kind: 'entry',
    modes: counts,
    code: '__cmMutation(%1)',
  },
  {
    id: 'commit-host-update',
    fn: 'commitHostUpdate',
    kind: 'entry',
    modes: counts,
    code: '#commitHostUpdate++',
  },
]
