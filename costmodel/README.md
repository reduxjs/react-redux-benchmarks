# React State Update Cost Model

This folder holds a harness that measures what one state update costs in a React app. It splits that cost into counts of work and a price for each unit of work.

## Overview

When a store changes, several things happen before the screen updates. Subscribers get checked, selectors run, some components re-render, React walks past the components that didn't change, and the DOM gets patched. Each of these steps does an amount of work you can count exactly, such as "2,000 selector calls" or "20 rows rendered". Each unit of work has a cost in time that depends on the machine and on the library.

The harness builds one small page per **arm**. An arm is one way of wiring state to components: React-Redux `useSelector`, a store per entity, a coarse context, Zustand, Jotai, TanStack Store, React-Redux on a signals build, and React Compiler variants. Every arm renders the same list of rows, applies the same updates and produces the same DOM. For each arm and each **config** (rows mounted, rows changed, row width and so on), the harness:

1. **Counts** the work for each dispatch: selector checks, rows rendered, fibers bailed out, host fibers visited and DOM mutations. These counts are exact. They don't depend on the machine.
2. **Checks counter laws.** These are exact equations each arm must satisfy, such as "rr-scan runs N selector checks per dispatch". Deliberately broken **mutant** builds must violate at least one law. This shows the counts measure what we think they measure.
3. **Times** each dispatch in headless Chromium, in alternating rounds with a duplicate (A/A) arm that gives the noise floor.
4. **Fits** a unit cost to each count with weighted least squares, then checks the fit against held-out configs it never saw.

## Motivation

Most "library X is faster than library Y" claims mix up two questions:

- How much work does each library do for this app shape? Which counts grow, and with what?
- What does each unit of that work cost?

A signals library avoids running every selector but pays more per changed component. A per-entity store skips selectors entirely but still pays for React's walk past unchanged rows. Which one wins depends on how many components are mounted, how many change per update and how much work each selector does. A single benchmark scenario hides all of that.

Splitting cost into counts and prices lets us:

- predict the cost of a design before building it, from counts alone;
- explain a benchmark result term by term, for example "60% of this is selector checks, 25% is the bail walk";
- compare libraries on the same footing, and tell whether a difference comes from doing less work or from cheaper work;
- decide where optimizing React-Redux would pay off and where it can't.

## The formula

Cost per dispatch, in microseconds, grouped by the phase of an update:

```
T = c0[arm]                   fixed cost per dispatch for this arm

  + W                         state update: producing the new state

  + c_check     × Q           notify: selector or equality checks
  + c_unit      × Q × s       notify: derivation work inside those checks

  + c_row[arm]  × K           render: components that re-rendered
  + c_bail      × B × L       reconcile: unchanged components React walked past
  + c_host      × Hv          reconcile: host (DOM element and text) fibers visited
  + c_dom       × D           commit: DOM mutations
```

**State update (W)** is the library's own work to apply the update: running store or signal machinery, changing values, copying objects. Every library does this differently, so W varies per library. For now we treat it as one term and haven't broken it down. This model focuses on what happens after the update is done, when the library notifies React. We'll characterize W per library later.

| Symbol | Meaning                                                                                                                                                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q      | Selector checks. For a `useSelector` scan, every mounted row's selector runs, so Q = N. For a per-entity store, Q = 0.                                                                        |
| s      | Work units per selector call, a knob in the harness that stands in for a heavier selector.                                                                                                    |
| K      | Components that re-rendered. Usually the M changed rows. With a coarse context, every consumer (N + 1).                                                                                       |
| B      | Component fibers React visited and bailed out of, roughly the N − M unchanged rows.                                                                                                           |
| L      | Locality factor: 1 when fibers sit in memory in tree order, up to about 2 after many random updates have scattered them. Random updates are the common case, so expect L near 1.8 at large N. |
| Hv     | Host fibers visited during reconcile, about 6 per re-rendered row in this harness.                                                                                                            |
| D      | DOM mutations, about 5.5 per changed row here.                                                                                                                                                |

Unit costs from the main space-filling fit (`results/lhs1-fit.md`; Ryzen 7 5800H, Windows Performance power mode, Playwright Chromium, React with the `createStore` PR):

| Term                                            | Unit cost               |
| ----------------------------------------------- | ----------------------- |
| c_check (React-Redux 9.3.0)                     | 0.13 µs                 |
| c_unit                                          | 0.04 µs                 |
| c_bail                                          | 0.125 µs                |
| c_host                                          | 0.41 µs                 |
| c_dom                                           | 1.0 µs                  |
| c_row: scan, signals, per-entity store, context | 5.3, 17.4, 1.7, 0.76 µs |

The terms split into two groups:

- **Shared terms** are React's own costs: bail, host and DOM. They hold across libraries.
- **Library-specific terms** are the per-check and per-row costs. Each library sets its own price, and they shouldn't be borrowed from React-Redux. See "What we've learned".

**Scope.** The aim is a general formula: one set of terms, with unit costs that hold for any React app with an external store. So far it has been checked against one app structure, a flat list of identical rows that each run the same one-entity selector and render a few spans. The terms count mechanisms every such app has. The unit costs, and especially `c_row`, are measured on that list: `c_row` is the cost of this harness's row component, not a constant to reuse for other components. We'll refine the formula as we test more app structures (mixed selector costs, render subtrees, deeper trees with memo boundaries, other state shapes and update patterns, and the existing benchmark scenarios).

The fit predicts held-out configs within about 10–14% median error, with a worst case of 40–85% depending on the fit. Absolute times drift 15–25% between sessions on the same machine. Compare arms within one run, as ratios, rather than across runs.

A worked example: at N = 2,000 rows mounted and M = 20 changed, a React-Redux scan spends about 266 µs checking 2,000 selectors, about 248 µs walking past 1,983 unchanged rows, and only about 105 µs rendering the 20 rows that changed. The cost is dominated by the rows that didn't change.

## What we've learned

1. **Counts transfer across libraries. Prices don't.** We predicted each new arm before timing it, using counts and borrowed React-Redux prices. The counts were right everywhere. The React Compiler arms matched: compiling the coarse-context arm cut it to 0.33× of the uncompiled arm against 0.37× predicted, and the scan and per-entity arms didn't change. The prices missed. Zustand came in at 0.74× React-Redux where we predicted 1.0×. Jotai and TanStack Store missed by 30–40% in the other direction. The mechanism decides which counts grow. The library decides what each count costs.

2. **Per-library prices (libs1 refit).**

   | Library                                 | Per check | Per rendered row |
   | --------------------------------------- | --------- | ---------------- |
   | React-Redux 9.3.0 `useSelector`         | 0.20 µs   | 5.5 µs           |
   | Zustand `useStoreWithEqualityFn`        | 0.10 µs   | 3.5 µs           |
   | Zustand `useStore` (runs N + 2M checks) | 0.045 µs  | 3.6 µs           |
   | TanStack Store `useSelector`            | 0.34 µs   | 5.2 µs           |
   | Per-entity `createStore` (exact index)  | none      | 2.4 µs           |
   | Jotai, atom per row (exact index)       | none      | 8.4 µs           |
   | Coarse context, every consumer renders  | none      | 0.75 µs          |

   On the bail ladder, the total cost per mounted subscriber is about 280 ns for React-Redux 9.3.0, 253 ns for 9.3.2, 210 ns for Zustand's equality hook or a bare Redux store with `useSyncExternalStoreWithSelector`, and 161 ns for Zustand's plain `useStore`.

3. **React's shared costs mostly hold.** The bail cost per fiber came out the same in the libs refit (0.131 µs against 0.125 µs). Host and DOM came out 26% and 46% higher. Part of that is session drift, which moved every arm 17–26% between sessions. The rule is to time a base arm in the same run and report ratios.

4. **Why React-Redux costs more per subscriber than Zustand.** We added one React-Redux layer at a time on top of a bare Redux store with `useSyncExternalStoreWithSelector`. Two layers explain the whole gap:
   - **About 45 ns per row from `useContext`.** Every row that reads the store from context has a context dependency, so React runs `checkIfContextChanged` on each such fiber it bails out of. This cost scales with siblings visited on bailout. It shows up in flat lists and nearly disappears with fan-out (G32000: 241 ms of profiled time at 1 group, 44 ms at 10, 8 ms at 100).
   - **About 35 ns per subscriber from the `useSelector` wrapper** (the `useCallback`-wrapped selector and the extra hooks).

   Both numbers come from flat lists of thousands of rows. With a few hundred subscribers the whole scan costs tens of microseconds, and render and DOM work dominate.

   The Redux store itself and the `Subscription` listener collection cost nothing measurable. React-Redux 9.3.2 (the lean `useSelector`) removed about 23 ns, roughly the wrapper's share. The context cost stays as long as rows read the store through context.

Other findings:

- Zustand's `useStore` runs the selector N + 2M times per update, not N + M. It passes a new `getSnapshot` closure every render, so React's passive effect calls it once more for each rendered row.
- The React Compiler (via `oxc-transform-react`) doesn't detect hooks called as member expressions (`lib.useSelector`) or `use(store)`. Those components need a `'use memo'` directive to be compiled.
- Random updates scatter fibers in memory, which makes the bail walk 1.8–2.1× slower than in tree order. That's the L factor above.

## Layout

| Path          | What                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`        | The page. `driver.ts` runs updates and collects counts; `state.ts` holds the row state and reducer; `tree.tsx` holds the row and group components; `arms/<arm>.tsx` holds one file per arm, with shared wiring in `reduxArm.tsx`, `singleStoreArm.tsx` and `reduxUsesArm.tsx`. `countHook.js` is a DevTools-hook shim that counts fibers per commit. |
| `scripts/`    | `cm.ts` (the `pnpm costmodel` entry point), `build.ts`, `run.ts`, `laws.ts`, `fit.ts`, `predict.ts`, `profdiff.ts`, `lhs.ts`, `libs.ts`, `paths.ts`, plus the React Compiler plugin and runtime shim.                                                                                                                                                |
| `meter/`      | Scenario cost meter: `meter.js` (in-page) and `run.ts` (Playwright runner). See "Scenario cost meter".                                                                                                                                                                                                                                               |
| `instrument/` | Build transform that adds counters and phase timestamps to React DOM, plus its checks and the cost fit. See "React build instrumentation".                                                                                                                                                                                                           |
| `pr44/`       | Count, timing and profile-attribution tools for react-redux-benchmarks PR #44's scenarios, plus the review worktree's edits as a patch. Run against a PR #44 checkout. See `pr44/README.md`.                                                                                                                                                         |
| `plans/`      | Committed run plans (JSON): arms, configs, held-out configs, mutants and timing settings.                                                                                                                                                                                                                                                            |
| `results/`    | Committed fit reports, copied from runs with `pnpm costmodel save <run>`.                                                                                                                                                                                                                                                                            |
| `libs.json`   | Manifest of library builds that don't come from npm through `package.json`.                                                                                                                                                                                                                                                                          |
| `runs/`       | Generated run data (gitignored).                                                                                                                                                                                                                                                                                                                     |
| `libs/`       | Fetched or imported library builds (gitignored).                                                                                                                                                                                                                                                                                                     |
| `dist/`       | Built arm bundles (gitignored, per checkout).                                                                                                                                                                                                                                                                                                        |

`runs/` and `libs/` always live in the **main checkout** of this repo, found through `git rev-parse --git-common-dir`, the same way `scripts/bench-lock` finds `.bench-lock/`. Every worktree reads and writes the same data, and removing a worktree can't delete it. `COSTMODEL_RUNS_DIR` and `COSTMODEL_LIBS_DIR` override the locations. `dist/` is per checkout, because each checkout may have different arm code.

## Quick start

```bash
pnpm install
pnpm costmodel libs status          # which library builds are present
pnpm costmodel libs fetch           # install the npm-sourced ones
pnpm costmodel run smoke            # build, count, laws, time, fit
pnpm costmodel list                 # plans and existing runs
```

`run` writes everything to `costmodel/runs/<plan>/` in the main checkout:

| File                  | What                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `plan.json`           | The plan as run.                                                                           |
| `meta.json`           | Git commit, branch and dirty flag, library hashes, and each step's exit code and duration. |
| `counts.jsonl`        | One record per arm × config, plus mutants.                                                 |
| `laws.log`            | Counter-law results.                                                                       |
| `time.jsonl`          | One record per timed page.                                                                 |
| `fit.md`, `coef.json` | The fit report and the coefficients in ms (`coef.json` is input to `predict.ts`).          |
| `<step>.log`          | Full output of each step.                                                                  |
| `profiles/`           | CPU profiles, with `--cpuprofile`.                                                         |

## Commands

```
pnpm costmodel run <plan> [--steps build,count,laws,time,fit] [--rounds 3]
                          [--only cfgA,cfgB] [--cpuprofile] [--trace] [--out name] [--keep-going]
pnpm costmodel list
pnpm costmodel libs [status | fetch [names] | import <name> <folder> [--update]]
pnpm costmodel save <run>          copy <run>/fit.md to results/<run>-fit.md
```

`<plan>` is a name from `plans/` or a path to a plan file. `--out` defaults to the plan name. The count and time steps replace their previous output in the run folder.

Each step runs under the repo's bench lock (`scripts/bench-lock`):

| Step      | Lock kind | Why                                                                                                                                |
| --------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| build     | `count`   | Uses CPU, but its output isn't timed.                                                                                              |
| count     | `count`   | Deterministic counts, safe alongside tests. Waits only for timed runs.                                                             |
| laws, fit | none      | Reads files only.                                                                                                                  |
| time      | `bench`   | Waits for every other lock holder, and refuses to start unless the machine is on AC power in a Performance power scheme (exit 75). |

Lock labels are `costmodel:<plan>:<step>`, so `pnpm bench-lock status` and `history` show what's running.

The scripts can also run on their own. Each one accepts a plan name or path, and a run name or folder:

| Script                                 | Purpose                                                                                                                                                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build.ts --plan <p> [--out dir]`      | One bundle per arm in the plan (or `COSTMODEL_ARMS=a,b`).                                                                                                                                                                                                  |
| `run.ts --plan <p> --mode count\|time` | Runs the plan in headless Chromium. Takes `--rounds`, `--only`, `--trace` (GC time inside dispatches) and `--cpuprofile`.                                                                                                                                  |
| `laws.ts <run>`                        | Counter laws per arm, and checks that every mutant breaks one. Exits 1 on failure.                                                                                                                                                                         |
| `fit.ts <run>`                         | Weighted least-squares fit, bootstrap intervals, held-out error, A/A ratio and drift. `--extra` adds candidate terms, `--arms` limits the fit to some arms, `--check-arms a,b` gives each listed arm its own check cost, and `--json` writes coefficients. |
| `predict.ts <run> --coef coef.json`    | Predicts each arm from counts and coefficients, before or after timing. `--as arm=base` borrows per-arm terms from another arm, and `--breakdown config` prints time per term.                                                                             |
| `profdiff.ts <run> <cfgA> <cfgB>`      | Self time per function between two configs from `--cpuprofile` runs.                                                                                                                                                                                       |
| `lhs.ts --out <name>`                  | Generates a Latin hypercube plan with random held-out configs and a bail ladder.                                                                                                                                                                           |

## Scenario cost meter

`meter/meter.js` measures the same terms on the real benchmark scenarios in `src/scenarios/`, one record per update. It's a classic script with no dependencies. It chains onto `__REACT_DEVTOOLS_GLOBAL_HOOK__` and walks the fibers of each commit, the same way `app/countHook.js` does, and counts DOM mutations with a MutationObserver. `renderApp` in `src/common/index.tsx` calls `window.__COST_METER__?.attachStore(store)`, which wraps `dispatch`, `getState` and `subscribe` on the Redux store.

Each record covers all dispatches and commits before the next macrotask, keyed by action type:

| Field              | What                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------- |
| checks             | `getState` calls inside a store listener (selector runs)                               |
| listenerCalls      | store listener calls                                                                   |
| rendered, bailed   | component fibers that rendered, and that were cloned without rendering                 |
| mounted, unmounted | component fibers created and removed                                                   |
| hostVisited        | host and text fibers visited                                                           |
| domMutations       | MutationObserver records                                                               |
| reduceMs           | dispatch start to the first listener call (the state write)                            |
| notifyMs           | time inside store listeners                                                            |
| spanMs             | dispatch start to the last commit, minus the meter's own walk time                     |
| estUs              | estimate per term from the meter's default unit costs (list-harness prices, see below) |

Run it on built scenarios:

```bash
pnpm build --no-react-profiling --scenarios=price-ticker,tree-view
VERSIONS=9.3.0 SECONDS=8 OUT=<dir> pnpm exec tsx costmodel/meter/run.ts price-ticker tree-view
```

`run.ts` serves `dist/`, injects the meter with `addInitScript`, skips `SKIP` seconds (default 3), records `SECONDS` seconds, and prints one table per scenario. Other env: `LOCALITY` (multiplier on the bail term), `BENCH_PORT` (default 9331). Timed runs should go through `pnpm bench-lock` like the harness.

In the page, `window.__COST_METER__` has `summary()`, `records()`, `report()` (`console.table`), `reset()`, `configure({ costs, locality, components, maxRecords, onRecord })` and `defaultCosts`.

Limits:

- Counts are exact and repeat across runs. Times from one 8 s run vary by up to ±25%.
- The default unit costs come from the list harness. Real selectors cost 0.3–3.6 µs per check against 0.13–0.20 in the harness, so `estUs` is a reference, not a prediction.
- Only Redux stores are wrapped. Without an instrumented build, checks done inside React (`useSyncExternalStore` without a selector, context) aren't counted, and the gap before React starts rendering isn't separated from render. `use(store)` readers aren't counted in either build.
- It can't measure locality; the walk sees which fibers were visited, not where they sit in memory.

## React build instrumentation

`COSTMODEL_INSTRUMENT` makes `scripts/build.ts` and `costmodel/scripts/build.ts` insert callbacks into named functions in the React DOM build. It's off by default, and normal builds are unchanged.

| Value             | What it inserts                                                      |
| ----------------- | -------------------------------------------------------------------- |
| unset, `off`, `0` | nothing                                                              |
| `phases`          | timestamps and render pass tracking (7 sites)                        |
| `counts`, `1`     | the same, plus counters for render, check and commit work (24 sites) |

The build fails if a site is missing or matches more than once.

```bash
COSTMODEL_INSTRUMENT=counts pnpm exec tsx scripts/build.ts --no-react-profiling --scenarios=price-ticker,tree-view
ISOLATE=1 SECONDS=8 OUT=<dir> pnpm bench-lock bench -- pnpm exec tsx costmodel/meter/run.ts price-ticker tree-view
pnpm exec tsx costmodel/instrument/parity.ts <dir>/costmeter-<time>.json
pnpm exec tsx costmodel/instrument/fit.ts <dir>/costmeter-<time>.json
pnpm exec tsx costmodel/instrument/check.ts
```

`ISOLATE=1` serves pages cross-origin isolated, which gives 5 µs timer steps. Rebuild without the variable before normal benchmark runs, because the instrumented files go to the same `dist/`.

Each meter record gets a `cm` field with `t` (phase marks), `ms` (phase durations), `counts`, `discarded` (render counts from passes that never committed) and `passes` (lane, slices, time and outcome of each render pass). An update with a pending transition or suspended render stays open until React is idle, for at most 1 second, so it can absorb later dispatches.

| File         | Contents                                                                             |
| ------------ | ------------------------------------------------------------------------------------ |
| `sites.ts`   | the site list and counter names                                                      |
| `plugin.ts`  | the Vite transform                                                                   |
| `runtime.js` | `globalThis.__CM__`: counters, timestamps, render passes, records                    |
| `check.ts`   | instruments the installed and vendored React DOM builds and checks that they compile |
| `parity.ts`  | compares instrumented counts with the meter's fiber walk, record by record           |
| `fit.ts`     | fits unit costs from counts-mode records                                             |

Limits:

- In a record with several dispatches, the `t` marks for write and notify cover the first write and the last listener, and `ms.gap` covers only the first render. `ms.write` and `ms.notify` are sums.
- One React root and one React DOM build per page.
- Store libraries aren't instrumented. Write and notify marks come from the meter's Redux wrapper.

## Library builds

Most libraries come from npm through `package.json`. Some arms need builds that npm doesn't have. `libs.json` lists those:

| Name                 | Kind | What                                                                                                                   |
| -------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------- |
| `react-38728`        | copy | React built from facebook/react#38728 (the `createStore` / `use(store)` PR). This is the default React for every plan. |
| `react-19.3.1`       | npm  | Stock React 19.3.1. Plans choose it with `"react": "react-19.3.1"`.                                                    |
| `rr-signals-363e722` | copy | React-Redux signals build at commit 363e722, for the `rr-signals` arm.                                                 |

A `copy` entry records a hash of the files. `pnpm costmodel libs import <name> <folder>` copies a build into `libs/` and refuses it if the hash differs from the manifest. Pass `--update` to record a new hash when you mean to change the build. A build with a missing or wrong hash fails loudly at build time, so you can't benchmark the wrong React by accident. An `npm` entry is installed into its own folder by `libs fetch`.

To add a build: put an entry in `libs.json`, run `libs import <name> <folder> --update`, and commit the manifest.

## Arms

| Arm                               | Wiring                                                                                                                                   | Mechanism                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `rr-scan`                         | React-Redux 9.3.0 `useSelector`, one selector per row                                                                                    | scan: every subscriber checked                        |
| `rr-scan-lean`                    | React-Redux 9.3.2 (lean `useSelector`)                                                                                                   | scan                                                  |
| `rr-signals`                      | React-Redux signals build                                                                                                                | tracked paths: only affected selectors re-run         |
| `store-exact`                     | `createStore` per row + `use(store)` (needs `react-38728`)                                                                               | exact index                                           |
| `context-coarse`                  | one context holding all rows                                                                                                             | every consumer renders                                |
| `zustand`                         | Zustand 5 `useStore`                                                                                                                     | scan, no memoized selector                            |
| `zustand-eq`                      | Zustand `useStoreWithEqualityFn`                                                                                                         | scan, same as `useSelector`'s mechanism               |
| `tanstack-store`                  | `@tanstack/store` + `@tanstack/react-store` `useSelector`                                                                                | scan through an alien-signals effect per subscription |
| `jotai`                           | one atom per row, `useAtomValue`                                                                                                         | exact index                                           |
| `redux-uses`                      | bare Redux store + `useSyncExternalStoreWithSelector`                                                                                    | scan, no React-Redux                                  |
| `redux-uses-{p,ctx,wrap,sub,all}` | `redux-uses` plus one React-Redux layer each (Provider, per-row `useContext`, the `useSelector` wrapper, `Subscription`, or all of them) | for isolating per-layer cost                          |
| `<arm>-rc`                        | `rr-scan`, `store-exact` or `context-coarse` compiled with the React Compiler                                                            | same as the base arm                                  |

### Adding an arm

1. Write `app/arms/<name>.tsx`. Most arms are a few lines on top of `singleStoreArm.tsx` (one store, one selector per row) or `reduxArm.tsx`.
2. Add the name to `allArms` in `scripts/build.ts`. An arm ending in `-rc` is built from the base arm's source with the React Compiler.
3. Add its counter laws to `scripts/laws.ts`, and give it a mutant: a broken variant selected with `params.mutant` that must violate at least one law.
4. Before timing, write down the counts you expect and the cost they imply from current coefficients (`predict.ts --as <name>=<similar arm>`). The prediction is what tests the model.
5. Add it to a plan, run `pnpm costmodel run <plan>`, and compare.

## Plans

| Plan       | What it varies                                                              | Notes                                                      |
| ---------- | --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `smoke`    | base config, plus a small config for mutants                                | quick end-to-end check                                     |
| `ladder`   | one knob at a time around N = 2000, M = 20, plus 4 held-out configs         | first fit                                                  |
| `r1931`    | same as ladder, without store-exact                                         | stock React 19.3.1                                         |
| `lhs1`     | 40-point Latin hypercube over N, M, w, s, g, u, plus a bail ladder at M = 1 | main fit, 10 configs held out                              |
| `libs1`    | lhs1 configs over Zustand, TanStack Store, Jotai and the Compiler arms      | library generalization test                                |
| `hook1`    | bail ladder over rr-scan, redux-uses, zustand-eq, zustand                   | where React-Redux's per-subscriber cost goes               |
| `hook2`    | bail ladder over rr-scan, rr-scan-lean and the redux-uses layer arms        | which layer adds the cost                                  |
| `hook3`    | N 8000/32000 × groups 1/10/100                                              | whether the `useContext` cost scales with siblings visited |
| `gc1`      | worst-residual configs                                                      | run with `--trace`                                         |
| `cluster1` | random vs contiguous vs sorted changed rows                                 | `cluster` knob                                             |
| `gap1`     | fixed gap between changed rows, N = 16000, M = 100                          | `cluster: 3`, `gap`                                        |
| `nspread1` | random vs contiguous at N = 1k–32k, M = 100                                 |                                                            |
| `prof1`    | N = 4000/32000, random vs contiguous                                        | run with `--cpuprofile`                                    |
| `layout1`  | re-render every row once before timing, in index or random order            | `scramble` knob                                            |
| `frac1`    | fraction of rows re-rendered out of order, N = 32000                        | `scrambleFrac`                                             |
| `prof2`    | store-exact, scrambled vs not                                               | run with `--cpuprofile`                                    |

Config knobs: `n` rows mounted, `m` rows changed per dispatch, `w` cells per row, `s` selector work units, `g` groups (one level of fan-out), `u` unrelated rows in state that no component reads, plus the layout knobs above.

## Running well

- **Power.** Time only on AC power with the Performance power scheme. A capped power mode caused up to 3× drift within a page. The bench lock checks this.
- **Compare within a run.** Absolute times drift 15–25% between sessions. Put the base arm in the same plan and compare ratios. Every timed plan has an A/A arm (`aa`), and differences smaller than its spread are noise.
- **Rounds.** Rounds alternate arm order (ABBA). Use 3 or more for a result you'll quote. A single round pair agrees with the next to about 12%.
- **Mutants grow with N².** Mutants that read every row from every selector are quadratic. Point a plan's `mutants` at small configs.
- **Profiles.** `--cpuprofile` inflates times about 3×. Compare self-time ratios between arms, not absolute times.
