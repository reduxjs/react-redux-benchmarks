# Is the `use(store)` comparison apples to apples?

Before sharing results, five reviewers were asked to break this claim:

> For each scenario the react-redux 9.3.0 version and the `use(store)` port do the same user-visible work, so CPU-profile JS+GC time per dispatch is a fair measure of the cost of that work.

The reviewers got the code and the claim, not our results or explanations. Each covered one area:
- workload parity across the 31 scenarios, split between two reviewers
- the measurement harness
- build parity
- statistics and reporting

This file lists every finding, the check that answers it, and what was done about it.

## Summary

- **Builds:** identical. Every arm bundles byte-identical React, react-dom and scheduler from react/react#38728, in the production build. Every arm runs through the same React Compiler build with the same options.
- **Measurement:** sound apart from one window mismatch, now fixed. Dispatches outside the profile window were counted.
- **Workload:** the claim did not hold as stated. Several ports win partly through optimisations react-redux could also use. The response is a third arm, `9.3.0-tuned`: react-redux 9.3.0 given the same optimisation budget. Results are grouped by what each ratio is evidence for.
- **Output:** every arm draws the same DOM at the same dispatch counts in 30 of 31 scenarios. The exception is `forms`, where the check itself races with the typing driver (W12).
- **Mechanism:** `use(store)` does not render less. Commits and component renders per dispatch are about equal, and higher for `use(store)` in two scenarios. The saving is in the work react-redux does around rendering: running every subscriber's selector on every dispatch, reducers through Immer, and subscription bookkeeping (see "Where the difference comes from").

## Results

4 rounds × 30 s per scenario and arm, version order rotated per round. CPU-profile JS+GC per dispatch, geometric mean of the per-scenario ratios (lower is less work):

| Group | `use-store` / `9.3.0-tuned` | `use-store-sync` / `9.3.0-tuned` | `use-store` / `9.3.0` |
| --- | --- | --- | --- |
| same work (22) | 0.575× | 0.479× | 0.399× |
| fan-out (7) | 0.319× | 0.206× | 0.319× |
| both groups (29) | 0.498× | 0.390× | 0.378× |
| lower in every round | 30/31 | 31/31 | 31/31 |

The one scenario that isn't lower in every round is `derived-selectors` against `9.3.0-tuned`: 1.03× (0.97×–1.10× per round), a tie. `use-store-sync` is 0.85× there.

Tuning react-redux mattered where the reviewers said it would: `9.3.0-tuned` / `9.3.0` is 0.694× for "same work" and 1.00× for "fan-out", where the tuned arm falls back to the stock scenario.

Comparing total JS+GC over the window instead of per dispatch gives the same picture (`use-store` / `9.3.0-tuned` 0.507×), so the arms completing different numbers of dispatches doesn't drive the result.

## Where the difference comes from

Profile samples split by bundle chunk, averaged over the 29 comparable scenarios, as a share of `9.3.0-tuned`'s JS+GC per dispatch:

| Where | `9.3.0-tuned` | `use-store` |
| --- | --- | --- |
| react-redux (`useSelector`, subscriptions) | 15% | 0 |
| redux core, RTK and Immer (dispatch, reducers) | 10% | 0 |
| reselect | 6% | 0 |
| React plus scenario code, including selector functions | 50% | 36% |
| GC | 9% | 5% |
| Browser natives (DOM, timers) | 10% | 12% |

- **Selector fan-out.** A Redux dispatch runs every mounted `useSelector`'s selector and compares the result, whether or not that component changes. In `price-ticker` that is 48% of `9.3.0-tuned`'s time, in reselect's `memoized`, checking each row's memoized selector every tick. Most store ports split state into several stores, one per counter, instrument, node or channel, so an update reaches only the components that read that store. React finds them by tracking store reads like context reads (`propagateParentContextChanges`: 6% of `use-store`'s time on average, up to 40% in `many-components-many-slices`). That split is a design choice the store makes cheap. A Redux app could split into several stores too, which wasn't benchmarked.
- **Writes.** Stock and tuned reducers use `createSlice` and Immer; the ports write immutable updates by hand. In a light run (3 rounds × 15 s) on the 7 scenarios with the most Redux core and Immer time, rewriting tuned Redux's reducers without Immer made it 0.82× of tuned, and `use-store` was still 0.55× of that (fan-out 0.35×, same work 0.77×, `entity-list-array` a tie). So Immer accounts for about a quarter of the gap there. That variant isn't part of this repo.
- **Where `use(store)` gives ground back.** In `derived-selectors` and the heavy-sidebar scenarios it renders more components per dispatch (145 vs 78, 240 vs 155), and the extra React work offsets part of the saving.

## Arms

| Arm | What it is |
| --- | --- |
| `9.3.0` | Upstream scenarios, unchanged, on react-redux 9.3.0. |
| `9.3.0-tuned` | react-redux 9.3.0 with idiomatic optimisations matching the store ports' (`src/scenarios/<s>/tuned/`). Same driver and dispatch sequence, identical DOM. Falls back to the stock scenario where there's nothing to tune. |
| `use-store` | The `use(store)` port (`src/scenarios/<s>/store/`); updates are transitions. |
| `use-store-sync` | The same port with every update in `flushSync`, so it renders synchronously in the same task like a react-redux dispatch. This is the strict like-for-like arm. |

## Groups

- **same work:** both versions render the same components and the same DOM for the same dispatches. The difference is the cost of getting there.
- **fan-out:** the same DOM, but most of react-redux's cost is O(subscribers) selector calls or O(slices) reducer work on every dispatch, which the store's data layout removes. That is a real property of `useSelector`, but it is "fan-out removed", not "the same work done faster".
- **not comparable:** the port is a different system. These are reported but left out of the headline.

## Findings

Status: **fixed** (changed in the harness or the ports), **tuned** (answered by the `9.3.0-tuned` arm), **disclosed** (a caveat in the results), **refuted** (checked, with data).

### Build parity

| # | Finding | Status |
| --- | --- | --- |
| B1 | Same React, react-dom and scheduler in every arm? | **Refuted.** Per-file SHA-1s of the bundled `.production.js` sections match across arms. There is no development code and no profiling build. |
| B2 | Same compiler, same options? | **Refuted.** One plugin instance for all of `src/`, with `target: '19'` and `enableJsxOutlining`, and no per-arm options or exclusions. |
| B3 | Stock scenarios hand-wrap rows in `React.memo`; the ports rely on compiler outlining. | **Disclosed.** The stock files are upstream's, unchanged. The tuned arm may add `React.memo` where it helps. |
| B4 | react-redux, redux and RTK in `node_modules` are not compiled. | **Disclosed.** Libraries aren't compiled in practice either. |

### Measurement

| # | Finding | Status |
| --- | --- | --- |
| M1 | Dispatches were counted over the page's lifetime, but profiled JS only over the window. Mount-time dispatches (600 of about 2450 in deeptree) were in the denominator only. | **Fixed.** The runner marks the window, and `getDispatchStats().count` counts only dispatches inside it (`lifetimeCount` keeps the old number). |
| M2 | Per-dispatch numbers credit the arm that completes more dispatches in a fixed window, by up to 1.7×. | **Fixed.** The report shows total JS+GC over the window next to per-dispatch. |
| M3 | Transitions can coalesce several updates into one render. | **Refuted.** `scripts/count-work.ts` counts commits and component renders per dispatch: they are about equal across arms, so coalescing is negligible. `use-store` renders more than react-redux in `derived-selectors` (145 vs 78) and the heavy-sidebar scenarios (about 240 vs 155). The `use-store-sync` arm, with no transitions at all, is faster still. |
| M4 | No drain before the profiler stops, so pending transition work can be missed. | **Disclosed.** At most one render per run. |
| M5 | `(program)` (layout, style, paint) is excluded, so an arm that commits less saves work the metric doesn't see. | **Disclosed.** Task time per dispatch is reported too. |
| M6 | Chat drivers loop forever, so the window cuts mid-cycle and a slower arm sees a different action mix. | **Disclosed.** Per-interaction latencies are in the JSON. |
| M7 | Profiler sampling at 100 µs costs more for deeper stacks (react-redux). | **Disclosed, not measured.** Every run profiles at the same 100 µs interval, but the per-sample cost grows with stack depth, so this may inflate react-redux somewhat. The 1000 µs rerun wasn't done. |

### Statistics

| # | Finding | Status |
| --- | --- | --- |
| S1 | Two arms over three rounds isn't order-balanced. | **Fixed.** Four arms rotate over four rounds, so each arm runs in each position once. |
| S2 | The noise floor was measured for react-redux only, in one round. | **Fixed.** A/A run, 2 rounds × 15 s, `9.3.0` and `use-store` each against a byte-identical copy of itself. Geometric mean 0.997× and 0.999×. The largest single-scenario difference among comparable scenarios was 5.1% for `9.3.0` and 9.1% for `use-store` (`entity-list`). |
| S3 | The report paired rounds by file order, dropped missing runs silently, and printed `0.00×`. | **Fixed.** Rounds pair by number, missing rounds are an error, and values print to 3 significant figures. |
| S4 | The geomean is dominated by one-component-many-slices (about 80×). | **Fixed.** The headline excludes "not comparable" scenarios. The median and per-group geomeans are reported. |

### Workload

| # | Scenario | Finding | Status |
| --- | --- | --- | --- |
| W1 | rtkq-separate-queries | The port is a hand-written cache compared with all of RTK Query, and the dispatch counts aren't of the same things. | **Not comparable.** |
| W2 | one-component-many-slices | `combineReducers` over 20,000 slices on every dispatch, against one store update. | **Not comparable.** |
| W3 | price-ticker | Stock selectors are deliberately unmemoized: a 64-iteration scan for each of 10,000 rows on every tick. | **Tuned.** |
| W4 | derived-selectors | The port builds one shared group-by Map; stock runs per-key filters. | **Tuned.** |
| W5 | entity-list-array | Stock runs an O(n) `state.find` per row selector; the port uses a store per item. | **Tuned.** |
| W6 | chat-heavy-sidebar ×3 | The port precomputes counts and an inverted index and updates only affected rows. Stock recomputes 3000 rows per dispatch, and its sidebar is built in a factory the compiler skips. | **Tuned.** |
| W7 | chat family | Stock re-sorts through the entity adapter on every insert and uses 4–5 subscriptions per message row; the port passes props. | **Tuned.** |
| W8 | rapid-dispatch | Three of the five counted updates in each burst are plain counters in the port, but in react-redux they run reducers and notify 500 subscribers. The mix is random. | **Fan-out.** Math.random is now seeded identically in every arm. |
| W9 | selective-update, multi-selector, realistic-slice-count, tree-view, many-slices ×2 | Same DOM and re-render set; react-redux's extra cost is selector or reducer fan-out. | **Fan-out.** |
| W10 | entity-list(-array) | The driver's `setAll` shrinks the list from 2000 rows to about 100 early on. | **Disclosed.** It applies to every arm. |
| W11 | all | `same-dom.ts` compared only `innerText`, and couldn't compare scenarios with unseeded randomness. | **Fixed.** It compares `innerHTML` plus form state, and Math.random is seeded identically in every arm (`--use-store` builds only). |
| W12 | all | Does every arm draw the same DOM? | **Checked.** `same-dom.ts` over all 31 scenarios × 4 arms, at 3–4 dispatch counts each (`STEP=1` outside the chat family): IDENTICAL everywhere except `forms`. There the differing textarea is a few keystrokes apart, and which arm differs changes between runs, so it's the check racing the user-event driver, not the arms. |
