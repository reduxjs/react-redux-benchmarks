# react-redux-benchmarks

Performance benchmark harness for React-Redux. Renders real scenarios in headless Chrome, drives them for a fixed wall-clock window, and collects CDP timings, React profiler data, and optional in-library instrumentation.

Every run measures two builds side by side:

| version key | what it is |
|---|---|
| `9.3.0` | react-redux 9.3.0 stock, from npm |
| `9.2.0-signals-selectors` | your local build, aliased under this name, built against its `react-redux/signals` entry |

The second one is the local build under test. It gets that name via a package alias, regardless of what your working tree actually is. Build arms (see [Build options](#build-options)) add more version keys built from the same local package.

Requires [Bun](https://bun.sh) for `bench.ts` and pnpm for the benchmark app itself.

## The one command you usually want

```bash
bun bench.ts run --rr-dir ../markerikson-react-redux --label my-change -l 30
```

That does the whole cycle — 7 stages, all automatic:

1. Check out `--sha` if given, otherwise use the working tree as-is
2. Copy `--exports` over `src/exports.ts` if given
3. `pnpm build` in the react-redux repo
4. `yalc publish`
5. Remove and re-add both the `react-redux` dependency and the `9.2.0-signals-selectors` alias, then `pnpm install`
6. `pnpm build --instrument`
7. `pnpm start --json --instrument --profile -l <length>`

Results land in `bench-results/<label>.json`. Without `--label` the label is generated from git: `<shortsha>[-dirty]-<branch>`.

### Benchmarking the signal selectors

The scenarios import plain `Provider` / `useSelector`. Any version key containing `signals` is bundled against the package's `exports['./signals']` entry, which re-exports the stock API with `Provider` and `useSelector` pointed at `SignalProvider` and `useSignalSelector`. No exports override is needed; the react-redux build must include the signals entry (9.4.0-alpha.0 or later).

### Benchmarking `use(store)`

Every scenario also has a port to React's experimental `use(store)` API ([react/react#38728](https://github.com/react/react/pull/38728)) in `src/scenarios/<name>/store/`. `pnpm build --use-store` adds three versions:

- `use-store`: the port. Store updates are transitions.
- `use-store-sync`: the same port with every update wrapped in `flushSync`, so it renders synchronously in the same task, like a react-redux dispatch.
- `9.3.0-tuned`: react-redux 9.3.0 with the optimisations the ports use where react-redux can use them too: memoized or shared selectors, derived state kept in the store, props instead of per-row subscriptions. It builds `src/scenarios/<name>/tuned/index.tsx` where a scenario has one, and the stock scenario otherwise.

In that build every version, react-redux included, uses the PR's React from `.react-builds/`, is compiled with React Compiler, and gets the same seeded `Math.random`, so only the state library differs. Without the flag the build is unchanged.

```bash
pnpm build --use-store
bun scripts/run-rounds.ts bench-results/rounds 4 30 --versions 9.3.0,9.3.0-tuned,use-store,use-store-sync $(ls src/scenarios)
bun scripts/store-report.ts bench-results/rounds 9.3.0                       # every version against stock
bun scripts/store-report.ts bench-results/rounds 9.3.0-tuned use-store,use-store-sync
```

`run-rounds.ts` rotates the version order per round; use as many rounds as versions so each version runs in each position once.

Compare per dispatch, not per run. `store-report.ts` reports CPU-profile JS+GC time (`profiledJs` in the JSON, the same total as `profile-diff.ts`) per dispatch and in total over the window, Task per dispatch, and the dispatch count. Dispatches are counted only inside the profiler window. `Blocked` covers different work in each version: the reducer and selectors for react-redux (its SyncLane render runs in a microtask after `dispatch` returns), the reducer and render for `use-store-sync`, and only the reducer for `use-store`.

Two checks back the comparison:

- `scripts/same-dom.ts` drives each version to the same dispatch counts and compares the `#root` HTML and form values. Run with `STEP=1` (not for the chat scenarios), which stubs the page's timers and steps them one at a time, so every version reaches exactly the same count.
- `scripts/count-work.ts` counts commits and component renders per dispatch for each version.

Porting rules are in `STORE-PORTING.md`. The compiler fixes, helpers and harness changes are in `STORE-FIXES.md`. `FAIRNESS.md` lists what a review of the comparison found and what was done about each finding.

If Playwright's bundled browser isn't installed, `BENCH_CHROME_CHANNEL=chrome` uses the installed Chrome.

### Timing and background execution

A full 30-second run is **31 scenarios × 2 versions ≈ 31 minutes**, plus build and page-load time, and each build arm adds another pass. `-l 10` (the default) is about 11 minutes. Use `-s` to run a subset.

`bench.ts` buffers the runner's stdout instead of streaming it. The log sits at `[7/7] Running benchmarks` printing nothing until the whole run finishes. **That silence is not a hang.**

Because of the runtime, run it detached:

```bash
(nohup bun bench.ts run --rr-dir ../markerikson-react-redux --label my-change -l 30 > bench-run.log 2>&1 &)
# then poll
tasklist //FI "IMAGENAME eq bun.exe"     # Git Bash on Windows
pgrep -f bench.ts                         # Linux / WSL
```

## Reading results

Two different questions, two different commands. Mixing them up produces nonsense.

```bash
# Stock vs signals WITHIN one run — this is the primary comparison
bun bench.ts report bench-results/my-change.json

# The signals build ACROSS two runs — for before/after of your own change
bun bench.ts compare bench-results/before.json bench-results/after.json

bun bench.ts list    # saved runs with git metadata
```

`compare` across runs with different `-l` values is meaningless. Totals scale with the window.

### Establish the noise floor before believing any delta

The stock `9.3.0` build is byte-identical between any two runs, so its cross-run delta is pure machine noise. Measure it, and treat it as the bar every other delta has to clear.

On this hardware that floor is large: **median |Δ| 2.9%, p90 |Δ| 20.9%, max +166%** on script duration over 16 scenarios. That swallows nearly every per-scenario timing number `compare` prints. A single run pair cannot resolve a 5% change.

Practical consequences:

- Prefer **per-event averages over totals**. `reconcileTime / reconcileCount` averages over 1000–2400 events per scenario and is far steadier than either number alone.
- **Normalize counts by `dispatch.count`** before reading anything into them. A scenario showing "27% fewer reconciles" usually just completed fewer dispatches in the fixed window — reconciles-per-dispatch is 1.00 in practically every scenario.
- Repeat a run before reporting a scenario-level result. Two runs agreeing in direction and rough magnitude is the minimum evidence.

### Instrumented dispatch timings are inflated

The instrumentation window around `reconcileState` encloses the alien-signals batch flush. Do not quote `Blocked` or `Dispatch avg` from an instrumented run as absolute numbers — read them only as stock-vs-signals ratios within the same run.

### `Blocked` — total time inside `dispatch()`

`Blocked` is the sum of every `dispatch()` call's duration over the run, measured by `dispatchTimingMiddleware` (`src/common/dispatch-timing.ts`) around `next(action)`. It is the time the main thread spent unable to paint or handle input because a dispatch was in progress — the quantity [INP](https://web.dev/articles/inp) penalizes.

**It measures where work runs, not how much there is.** react-redux notifies every subscriber synchronously inside `dispatch`, so on `master` this number tracks the real cost. But any change that moves the notification pass out of the synchronous window — deferring it to a macrotask, time-slicing it — makes `Blocked` collapse toward zero *without removing a single unit of work*.

A drop from `8704 ms` to `4 ms` is therefore not a 2000× speedup, and reporting it as one will not survive review. Always read `Blocked` alongside `Script` and `Task` from the CDP table, which do account for total work:

| what changed | `Blocked` | `Script` / `Task` |
|---|---|---|
| work genuinely eliminated | down | down |
| work relocated off the dispatch path | **down hard** | flat (or slightly up) |
| work added | up | up |

Both are worth optimizing — responsiveness and throughput are different goals — but they are different claims and the table should make that visible.

### What's in the JSON

```
meta: { label, timestamp, git: {sha, shortSha, branch, dirty, message},
        benchmarkArgs: {length, scenarios} }
results: { <scenario>: { <version>: {
  cdp:        { scriptDuration, taskDuration, layoutDuration, styleDuration }
  react:      { mountTime, avgUpdateTime, p50UpdateTime, p95UpdateTime,
                totalRenderTime, renderCount }
  dispatch:   { count, nestedCount, totalTime, avgTime }
  wallTime
  moduleBreakdown: { react-dom, react, react-redux, redux/toolkit, app,
                     other, idle, gc, browser }
  instrumentation: { reducerTime, reducerCount, notifyTime, callbackCount,
                     selectorTime, selectorCount, equalityCheckTime,
                     equalityCheckCount, reconcileTime, reconcileCount,
                     signalSelectorTime, signalSelectorCount }
  interactions:   { <name>: { count, mean, p50, p95, max, commitMean, commitP50 } }
  signalCounters: { <counter>: number }     // counters arm only
} } }
```

`interactions` is filled by scenarios that time discrete user actions (the chat scenarios) through `src/common/interaction-timing.ts`, and the runner prints it as an extra table. `signalCounters` holds the signals library's operation counters and is only present for a `counters` build arm.

Set `BENCH_HEAP_SAMPLING=1` to record a sampling heap profile per scenario and version; with `--save-profiles` it is written next to the CPU profile as `<scenario>_<version>.heapprofile`.

## Run options

| Flag | Description |
|------|-------------|
| `--rr-dir <path>` | Path to the react-redux repo (required) |
| `--label <name>` | Label for this run. Defaults to `<shortsha>[-dirty]-<branch>` |
| `--sha <commit>` | Check out this commit before building. Restores your branch afterwards |
| `--exports <file>` | Copy this file over `src/exports.ts` before building, restoring the original afterwards. Works with or without `--sha` |
| `-l, --length <sec>` | Seconds per scenario (default: 10) |
| `-s, --scenarios <list>` | Comma-separated scenario names |

`report` also takes `--base <version>` (default `9.3.0`) and `--target <version>` (default `9.2.0-signals-selectors`).

### Bisecting

`--sha` and `--exports` combine. This is what the flags were originally built for:

```bash
bun bench.ts run --rr-dir ../markerikson-react-redux \
  --sha 471666e --exports bisect-results/exports-471666e.ts
```

An old commit may need a different exports file than today's, which is why the override is a separate argument. Git state and `src/exports.ts` are both restored in a `finally`, including on failure.

## Scenarios

The original fixed-rate scenarios (`deeptree-nested-hooks`, `forms`, `tree-view`, `entity-list`, `price-ticker`, ...) dispatch in a loop for the whole window. The `chat-*` scenarios instead drive discrete interactions in a chat app (80 channels, 300 users, 100–300 messages per channel) and report per-interaction timings:

| scenario | what it varies |
|---|---|
| `chat-channel-switch` | baseline: switch channel, a few messages into the open channel, background messages and a presence change between switches |
| `chat-switch-large` | 400–600 messages and 100 members per channel |
| `chat-switch-revisit` | cycles through 6 channels, so most switches revisit a channel |
| `chat-switch-unkeyed` | message list not keyed by channel, so a switch reconciles instead of remounting |
| `chat-switch-sequence` | each switch is select, load a history page, mark read, reported per step and as `seq:total` |
| `chat-sweep-m0` … `chat-sweep-m50` | 0–50 messages into the open channel after each switch, no background traffic, 79 first-visit switches; shows how switch cost amortizes over later updates |
| `chat-heavy-sidebar` | sidebar rows with a deliberately heavy unmemoized selector that walks the mentions map per row |
| `chat-heavy-sidebar-memo` | same rows reading a shared `createSelector` mention count |
| `chat-heavy-sidebar-split` | same rows with the mention count read by a separate hook |

Chat interaction names include `switch:first`, `switch:revisit`, `message:current:1st` and `message:current:later`.

## Build options

`pnpm build` (`scripts/build.ts`) takes:

| Flag | Description |
|------|-------------|
| `--instrument` | Dispatch-cycle instrumentation, read by `pnpm start --instrument` |
| `--scenarios=a,b` | Build only these scenarios |
| `--no-react-profiling` | Use the normal react-dom build. The profiling build logs every component render to the performance timeline, which inflates script time for render-heavy versions |
| `--arms=<list>` | Add one `<signals version>-<arm>` version key per name, built from the same package with tuning globals set before the app loads |
| `--coarse-arm` | Same as including `coarse` in `--arms` |

Arm names are `-`-joined tokens: `coarse` keeps every signals hook on coarse re-runs, `k<N>` promotes a hook to path signals after N unchanged coarse hits, `m<N>` caps promotions per dispatch at N, and `counters` turns on the library's operation counters. For example `--arms=coarse,k2m50,k1-counters`. `bench.ts run` does not pass arms; build them by hand and run with `pnpm start`.

## Repeated runs and profile analysis

For results that need more than one run pair:

| Script | Use |
|------|-------------|
| `bun scripts/run-rounds.ts <outDir> <rounds> <sec> [--versions a,b] <scenario[:sec]...>` | Runs each scenario and version for N rounds, alternating version order per round, and saves per-round JSON and `.cpuprofile` files |
| `bun scripts/summarize.ts <dir> [version...]` | Averages `run-rounds` output per scenario and version, with ratios against the first version and per-switch cycle time for chat scenarios |
| `bun scripts/store-report.ts <dir> [base] [target]` | Markdown table of `run-rounds` output for two versions, per dispatch, in `bench.ts report`'s `a → b (±%)` format |
| `scripts/profile-round.sh <out-dir> <tag> <sha\|HEAD> <scenarios> [reps]` | One instrumented `bench.ts` run for a library commit, then a plain build and REPS profiled runs |
| `bun scripts/profile-diff.ts --a f1.cpuprofile --b g1.cpuprofile` | Per-function self and inclusive time diff between two sets of profiles |
| `bun scripts/inclusive.ts <fn1,fn2> <profile...>` | Inclusive time for named functions |
| `npx tsx scripts/analyze-profile.ts <profile>` | Line-level breakdown against the unminified dist bundles |
| `bun scripts/run-summary.ts <profiled-run.txt>...` | Script time and dispatch count from saved `pnpm start --json` output |
| `bun scripts/bundle-size.ts <react-redux dist dir>` | Minified and gzipped size of the stock and signals browser bundles |

## Manual usage

Only needed when debugging the harness itself. `bench.ts run` does all of this.

```bash
pnpm build                  # standard build
pnpm build --instrument     # with dispatch-cycle instrumentation

pnpm start                  # all scenarios, 30s each
pnpm start -l 5             # 5s per scenario
pnpm start -s deeptree forms
pnpm start -v 8.1.1         # one version only
pnpm start --json
pnpm start --profile        # V8 CPU profiling with module attribution
pnpm start --instrument     # requires an instrumented build
pnpm start --save-profiles  # write .cpuprofile files to ./profiles/
```

### Installing a local react-redux build by hand

```bash
# In the react-redux repo:
pnpm build && yalc publish

# In this repo:
yalc remove react-redux && yalc add react-redux && pnpm install
```

**Do not use `yalc push` plus `pnpm install --force`.** pnpm reports "Already up to date" and leaves the aliased copy under `node_modules/.pnpm` stale, so you benchmark an old bundle and get plausible-looking wrong numbers. `bench.ts` does a full remove-then-add for exactly this reason.

## Adding a benchmark

Scenarios live in `src/scenarios/`. Create a directory there; `scripts/build.ts` auto-discovers it, and no registration step is needed.

Each scenario renders a React component:

```js
import { renderApp } from '../../common'

renderApp(<App />, store)
```

Where `App` is your benchmark component and `store` is your Redux store.

### Gaps worth filling

Current scenarios all run for a fixed short window, which makes them blind to costs that accumulate over a session. Two things are not measured today:

- **Long-session behavior.** Anything that ratchets up as state and component churn accumulate stays invisible at 30 seconds.
- **Large teardowns under deep paths.** No scenario unmounts a big list nested several levels down, which is where per-unmount work in the signal path would show.
