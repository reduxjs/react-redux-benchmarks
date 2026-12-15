# Porting a scenario to use(store)

Each scenario gets a `store/` folder next to its Redux code, with `store/index.tsx` as the
entry. `pnpm build --use-store` builds it as the `use-store` version. In that build every
version goes through React Compiler (`scripts/plugins/reactCompilerPlugin.ts`) and uses the
same React build from `.react-builds/`, so the state library is the only thing that differs.

These are the rules the existing ports follow, and what a new port should follow.

Reference port: `src/scenarios/selective-update/store/`.

## API

```ts
import { use, unstable_createStore as createStore } from 'react'
const s = createStore(initial)            // or createStore(initial, reducer)
use(s)                                    // in render: read + subscribe (may be conditional)
s.update(valueOrAction)                   // a transition by default; reducer runs synchronously
```

There is no public `getState()`. If driver code outside render needs the current value, keep it
in a module variable that the writer updates (or call the reducer yourself), like
`selective-update/store/state.ts`.

## Rules

1. **Same workload.** Keep the driver identical: the same intervals, the same RNG seeds and
   call order, the same action mix, and the same rendered DOM (element structure and text). If the
   Redux driver clicks buttons, click the same buttons. Copy the shared constants and data
   generators by importing them from the parent folder (`../constants`, `../generateTree`, and so on).
   Don't fork them.
2. **Write it the way the PR argues.** No `useSelector`, no reselect/`createSelector`, no
   `React.memo`/`useMemo`/`useCallback`: the compiler memoizes. Read stores directly in
   render with `use()`. Put a read in a conditional branch when the data is only needed there.
   Split state into stores at the granularity components need: per-field stores, or
   per-entity stores (for example `Map<id, Store>`, or a store whose value holds child stores).
   Per-entity stores are what replace per-row selectors. Expensive derived data shared by many
   components can use a userland `weakMemo(fn)` keyed by the input object (WeakMap).
3. **Updates** go through `timed(name, () => store.update(...))` from
   `src/common/store-harness.tsx`, one `timed` per Redux `dispatch` (one logical action may
   update several stores inside one `timed`). This keeps "Dispatches" comparable, so
   per-dispatch metrics line up. ("Blocked" doesn't: a store update returns before the
   transition renders.) Use immutable updates. Immer `produce` is fine where the Redux reducer
   leaned on it.
4. **Root**: `renderApp(App)` from `src/common/store-harness.tsx` (no Provider). Interaction
   timing (`startInteraction`/`finishInteraction`/`markCommit`) works unchanged. The harness
   waits for the transition's commit.
5. Don't use `flushSync`. Store updates are transitions by default, and that's what's being
   measured. The one exception is an update that must reach the DOM synchronously, which is
   what the PR says `flushSync` is for. In this suite that's only the controlled textareas in
   `forms`.
6. If the Redux scenario deliberately models an anti-pattern (for example "bugged" or "heavy"),
   write the natural store version of the same UI, and describe in a comment at the top of
   `store/index.tsx` what the analog is and why.
7. Keep port-specific code inside `store/`. Shared helpers go in
   `src/common/store-helpers.ts`; see `STORE-FIXES.md` for `weakMemo` and `createKeyedDerived`.

## Checking a port

```bash
pnpm build --use-store --scenarios=<a>,<b>
# the build output ends with "React Compiler: ... N bailouts"; store files should have none
pnpm tsx scripts/verify-store.ts <scenario> 3000
# both versions: no errors, domChanged true, similar element counts and text
pnpm tsx scripts/same-dom.ts <scenario> 5 20 40
# #root text matches at equal dispatch counts (works for the deterministic scenarios)
pnpm start -s <scenario> -v 9.3.0 use-store -l 5     # smoke run only
```

`BENCH_DIST` and `BENCH_PORT` select another dist folder and port, so builds and runs can
happen in parallel. `BENCH_CHROME_CHANNEL=chrome` uses the installed Chrome instead of a
Playwright-downloaded Chromium.
