# PR #44 scenario tools

Count and profile tools used to attribute the stock React-Redux vs `use(store)` gap in react-redux-benchmarks PR #44. Results from the 2026-12-18 run are in `costmodel/runs/pr44attr/` of the main checkout.

All of these run against a checkout of PR #44's branch built with `pnpm build --use-store` (arms `9.3.0`, `9.3.0-tuned`, `use-store`, `use-store-sync`), not against master.

| File                      | What it does                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pr44count.ts`            | Work counts per dispatch, no timing. Injects a fake DevTools hook that walks each commit (visited, rendered, bailed, host fibers, hooks), wraps every `useSyncExternalStore` hook's `getSnapshot` on each commit to count subscriber checks, wraps React store `update` (through `Function.prototype.bind`) to count updates and readers notified, and counts DOM mutations. Run under `bench-lock count`. |
| `timechain.sh`            | The three timing phases (main, chat, rest) with `run-rounds.ts`, each under `bench-lock bench`.                                                                                                                                                                                                                                                                                                            |
| `pr44attrib.ts`           | Splits CPU-profile time per dispatch into buckets (subscriber checks, Immer write, hook, render bodies, React walk, commit, GC, other) and prints them with the counts.                                                                                                                                                                                                                                    |
| `inclfn.ts`               | Inclusive ms per dispatch for named functions, from the `.cpuprofile` files.                                                                                                                                                                                                                                                                                                                               |
| `topchains.ts`            | Top self-time call chains for one run.                                                                                                                                                                                                                                                                                                                                                                     |
| `pr44-review-edits.patch` | Uncommitted edits from the review worktree, on top of `review/pr44` at b321d85 (local branch only, not pushed): library upgrades, a `--no-compiler` build flag, a price-ticker sized from `ladderN.json`, and `price-ticker-coarse` (one `useSelector` for the whole list plus 10,000 `React.memo` rows). Apply with `git apply`.                                                                          |

Examples, from the PR #44 checkout:

```sh
bun <benchmarks>/scripts/bench-lock/index.ts count -- env VERSIONS=9.3.0,9.3.0-tuned,use-store SECONDS=5 OUT=count.jsonl bun <benchmarks>/costmodel/pr44/pr44count.ts tree-view price-ticker
bash <benchmarks>/costmodel/pr44/timechain.sh main . <out>/time
bun <benchmarks>/costmodel/pr44/pr44attrib.ts <out>/time-main count.jsonl all
```

Caveats: the profiler is on for every timed run, so per-call costs are inflated. The DevTools hook can't see render-time snapshot checks or React's own bail decisions, which is what the build-time instrumentation design replaces.
