# Fixes and helpers for the use(store) benchmark runs

These are the changes made, beyond the original ports in `STORE-PORTING.md`, to get
`use(store)` ahead of react-redux 9.3.0 on every scenario. Each one is either a bug fix
(in the compiler or the harness), a userland helper, or a port change that follows the PR's
own guidance. Nothing here changes React itself.

With `pnpm build --use-store`, both versions (`9.3.0` and `use-store`) build with the same
compiler and settings: the fixed compiler below, `enableJsxOutlining: true`, `target: '19'`,
and React from react/react#38728 (`.react-builds/`, see its README).

## 1. React Compiler fixes

The source diff is `.react-builds/compiler-fixes.patch`, against react/react at `7e52f52e80`.
All 1865 snap fixtures pass with it, including five new ones. Lint and prettier are clean.
The vendored compiler in `.react-builds/babel-plugin-react-compiler` was committed as built
from `7e52f52e80` first, then rebuilt with the patch, so `git log -p` on that folder shows the
fixes in the built output. Set `BENCH_COMPILER=<path to a plugin build>` to compare another
compiler, and `BENCH_JSX_OUTLINING=0` to turn outlining off.

### 1a. JSX outlining dropped the rewrite after any branch (bug)

`OutlineJsx.ts` matched the instructions to rewrite by array position
(`const id = i + 1`), but instruction ids are numbered across the whole function. That only
lines up in the entry block. JSX after any control flow, for example an optional chain in a
`.map()` callback (`messages[i - 1]?.authorId`), got an outlined `_temp` component
emitted as dead code, and the call site was never rewritten. The fix matches on
`block.instructions[i].id`.

Fixture: `jsx-outlining-after-optional-chain.js`.

### 1b. JSX outlining skipped single component elements (gap)

The pass returned early for `state.jsx.length <= 1`. That rules out the most common list shape,
`items.map(item => <Row key={item.id} item={item} />)`, even though the pass docs use that
shape as their example. Now a lone element is outlined when its tag is a component. A lone
host element (`<div>`) stays in place, because a wrapper component for it would only add
overhead.

Why it matters: the compiler memoizes a `.map()` result as one cache entry. When the list
changes, every row element is new, and a compiled child that isn't `React.memo` re-renders
even if its props are equal. With outlining, each item gets its own memoized component, so
unchanged items return the same element and the row bails out. This is what closed most of the
chat message-list gap without adding `React.memo` by hand.

Fixtures: `jsx-outlining-single-component-element.js`, `jsx-outlining-single-host-element.js`.

### 1c. Outlining moved code out of the scope it depends on (bug, also in 1.0.0)

`HIRBuilder.resolveIdentifier` decides a binding is module-level by comparing it with
`parentFunction.scope.parent.getBinding(name)`. For a component declared inside another
function, that parent scope belongs to the enclosing function, so that function's bindings are
classified as `ModuleLocal`. A callback that uses them then has `context.length === 0`, and
`outlineFunctions` moves it to module scope, where the binding is undefined. JSX outlining has
the same problem with component tags.

In the benchmark this broke every chat scenario, Redux included: `useLayoutEffect(() => drive())`
in a `RootApp` declared inside `runChatScenario()` threw "drive is not defined". It was worked
around with `'use no memo'`; that workaround is now removed.

The fix adds `Environment.isModuleScopeGlobal(name)` (bound at program scope, or not bound at
all), and both outliners only outline when every global they load passes it.

Fixtures: `outline-function-nested-component-outer-binding.js` ("format is not defined"
before the fix) and `jsx-outlining-nested-component-outer-tag.js` ("RowComponent is not
defined" before the fix).

## 2. Harness fixes

### 2a. CDP ScriptDuration undercounts react-redux in the chat scenarios

react-redux's `useSyncExternalStore` update is scheduled on SyncLane, and React renders
SyncLane work in a microtask right after `dispatch` returns. The chat drivers also dispatch
from `await` continuations, which are microtasks too. Chrome's `ScriptDuration` metric misses
30–50% of that microtask work compared with the CPU profiler. For example, in `chat-channel-switch` Redux shows
238 ms of CDP script time vs 351 ms in the profiler. `use-store` renders in Scheduler tasks,
which the metric counts fully (193 vs 186 ms). The Script column was therefore biased against
`use-store` in every chat scenario.

The fix: the runner now records `profiledJs`, the CPU-profile JS+GC time: every V8 CPU
profiler sample except `(idle)`, `(program)` and `(root)`, the same total as
`scripts/profile-diff.ts`. The profiler starts and stops with the measurement
window, so it covers the same span as the CDP metrics. This is the primary metric (per dispatch),
with CDP script and task time reported next to it. Both versions carry the same profiler
overhead.

### 2b. Profiling react-dom build hangs scenarios with many re-renders

The default profiling react-dom build, combined with the CDP `Performance` domain, stops
responding within seconds when about 5000 components re-render every 13 ms. That happens to
both versions. Its per-component overhead also grows with the number of cheap re-renders, which
penalizes `use-store`. `--use-store` therefore implies `--no-react-profiling`, which leaves the React render
columns empty ("Error during component mounting" in stderr is that, not a crash). The
`use-store` interaction timing doesn't depend on `<Profiler>`.

### 2c. Smaller harness additions

- Everything is behind `pnpm build --use-store`. Without the flag the build is unchanged:
  npm React, no compiler, no `use-store` version.
- With it, React Compiler runs on every version (`scripts/plugins/reactCompilerPlugin.ts`),
  and `react`, `react-dom` and `scheduler` resolve to `.react-builds/` for every version. A
  `react/compiler-runtime` shim (`scripts/plugins/compiler-runtime-shim.js`) is identical to
  `ReactCompilerRuntime.js` and is used because the PR build doesn't include that bundle.
- The CPU profiler now starts and stops with the measurement window instead of at page load,
  for every version. This also changes what `moduleBreakdown` covers: it no longer includes
  page load and the initial mount.
- `BENCH_DIST`, `BENCH_PORT` and `BENCH_CHROME_CHANNEL` (installed Chrome) let builds and runs
  happen in parallel without colliding.
- `store.update` calls are timed through `timed()` (`src/common/store-harness.tsx`), so
  Dispatches means the same thing in both versions. Blocked does not: a store update returns
  before its transition renders.
- `use-store` interactions wait for the transition's commit, or Scheduler idle in the chat
  driver, before closing a sample, so render work that comes later isn't undercounted.

### 2d. A forced-sync version: `use-store-sync`

`--use-store` also builds `use-store-sync`: the same ports, with every timed update wrapped in
`flushSync` by `timed()` (`src/common/store-harness.tsx`). Updates get SyncLane and render
before `timed()` returns, in the same task, like a react-redux dispatch, instead of as a
transition. Comparing it with `use-store` shows what transitions contribute: deferring the
render, merging pending updates into one render, and yielding. Comparing it with 9.3.0 shows
what's left without them.

`Blocked` covers different work in each version:
- 9.3.0: the reducer and every subscriber's selector. The SyncLane render runs in a microtask
  after `dispatch` returns, still in the same task but outside the timer.
- `use-store-sync`: the reducer and the render.
- `use-store`: the reducer only. The transition renders later, in Scheduler tasks.

## 3. Userland helpers (`src/common/store-helpers.ts`)

None of this is React API.

- `weakMemo(fn)`: one cached result per input object, shared by every caller. The store analog
  of a shared `createSelector`. Used by `derived-selectors` and `chat-heavy-sidebar-memo`.
- `createKeyedDerived(keys, compute)`: one store per key holding `compute(key)`. Components
  read it with `use(derived.get(key))`, a single subscription instead of one per input.
  After a write, the writer calls `refresh(affectedKeys)`, and only keys whose value
  changed (`Object.is`) notify their readers. It's the store analog of a per-row selector plus
  an equality check, but the work runs once per write for the affected keys, instead of for
  every subscriber on every dispatch.

## 4. Port changes

- **`forms`**: `store.update` is wrapped in `flushSync`. The textareas are controlled, and as a
  transition each keystroke wrote the DOM twice: React restored the old value, then the
  transition committed the new one (1.37× Redux task time). The PR's guidance for updates that
  must reach the DOM synchronously is `flushSync`, and react-redux renders this change on
  SyncLane in the same task too.
- **`chat-heavy-sidebar`** (all three modes): before the change, each of 3000 rows read 40
  member presence stores to count who's online (120,000 subscriptions). Any mention changed the
  mentions store that every row read, so all 3000 rows re-rendered.
  - Online count is now a `createKeyedDerived` per channel, refreshed for the user's channels
    on a presence change.
  - In `enumerate` and `memo`, the mention count is a `createKeyedDerived` per channel,
    recomputed for every channel on each mentions write. `enumerate` still walks the whole
    mentions map per channel, unmemoized, like the Redux selector. `memo` reads the shared
    `weakMemo` count map.
  - `split` keeps its per-channel count store.
  - The rendered DOM is identical to Redux at equal dispatch counts (`scripts/same-dom.ts`).

## 5. Found but not changed: a runtime cost in the PR

`commitStoreReads` (`packages/react-reconciler/src/ReactFiberStore.js`) unsubscribes every
store in the previous reads list and subscribes every store in the new one on each commit of a
component that read stores, even when the list hasn't changed. A row that reads N stores pays
N `Set.delete` plus N `Set.add` (and `trackStore` when a reader set empties) on every
re-render. In the original heavy-sidebar port (44 reads per row), `subscribeStore`,
`unsubscribeStore` and `commitStoreReads` took about 160–300 ms of about 1200 ms of store
JS. Diffing the two lists (skipping stores present in both, since `readers` holds one fiber
of the pair) would remove most of it. That is a change to the PR's runtime, so it's left out of
these runs.

## 6. Results

The results are in the PR description and come from section 7's commands: 30 s per scenario,
3 rounds, with version order alternated per round and the CPU profiler on for both versions.

To check that turning JSX outlining on for both versions doesn't favor the store, react-redux
was also run with outlining off (`BENCH_JSX_OUTLINING=0`, one 15 s round). For react-redux,
outlining is within a few percent in most scenarios, about 10% faster in the chat switch
scenarios, and 13–23% slower in three (`entity-list-array`, `forms`,
`many-components-same-slice`). Against whichever react-redux build was faster per scenario,
`use-store` still had lower JS per dispatch in all 31.

Caveats that still apply:

- `rtkq-separate-queries`: RTK batches its query notifications, while store transitions only
  merge if they're pending at the same moment, so render counts differ.
- `entity-list` and `entity-list-array` shrink from 2000 items to about 100 within a second in
  both versions (unseeded `Math.random` in the scenario), so they say little about large lists.
- `one-component-many-slices` (about 0×) measures `combineReducers` walking 20,000 slices per
  dispatch in Redux, which has no store counterpart.

## 7. Reproducing

```bash
pnpm install
pnpm build --use-store
bun scripts/run-rounds.ts bench-results/rounds 3 30 --versions 9.3.0,use-store \
  $(ls src/scenarios)
bun scripts/store-report.ts bench-results/rounds            # the PR table
bun scripts/summarize.ts bench-results/rounds 9.3.0 use-store  # every metric per scenario

# Port checks: errors and DOM activity, and DOM parity at equal dispatch counts
pnpm tsx scripts/verify-store.ts chat-heavy-sidebar
pnpm tsx scripts/same-dom.ts chat-heavy-sidebar 5 20 40
```
