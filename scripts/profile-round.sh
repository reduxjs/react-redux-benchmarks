#!/usr/bin/env bash
# One profiling round for one library commit: an instrumented bench.ts run,
# then a plain (uninstrumented) build and REPS profiled runs.
#
# Usage: scripts/profile-round.sh <out-dir> <tag> <sha|HEAD> <comma-scenarios> [reps]
#   out-dir   e.g. bench-results/2026-11-22-sigprof (created if missing)
#   tag       round name, e.g. A1-1527a65; becomes <out-dir>/<tag>/
#   sha       library commit to build, or HEAD for the current checkout
# Env: RR_DIR (default ../markerikson-react-redux), LENGTH (default 10),
#      SIGNALS_VERSION (default 9.2.0-signals-selectors), STOCK_VERSION (default 9.3.0)
set -euo pipefail
OUT_ROOT="$1"
TAG="$2"
SHA="$3"
SCEN="$4"
REPS="${5:-2}"
RR_DIR="${RR_DIR:-../markerikson-react-redux}"
LENGTH="${LENGTH:-10}"
SIG="${SIGNALS_VERSION:-9.2.0-signals-selectors}"
STOCK="${STOCK_VERSION:-9.3.0}"
SCEN_SP="${SCEN//,/ }"

cd "$(dirname "$0")/.."
OUT="$OUT_ROOT/$TAG"
LABEL="$(basename "$OUT_ROOT")-$TAG-${LENGTH}s"
mkdir -p "$OUT"

echo "=== $TAG instrumented run ($SHA) $(date)"
SHA_ARGS=()
if [ "$SHA" != "HEAD" ]; then SHA_ARGS=(--sha "$SHA"); fi
bun bench.ts run --rr-dir "$RR_DIR" "${SHA_ARGS[@]}" --label "$LABEL" -l "$LENGTH" -s "$SCEN"
cp "bench-results/$LABEL.json" "$OUT/instrumented.json"

# bench.ts restored the library branch, but the yalc copy still holds the
# requested commit's build, so the plain build below uses the same code.
echo "=== $TAG plain build + profiled runs $(date)"
pnpm build > "$OUT/build.log" 2>&1
for rep in $(seq 1 "$REPS"); do
  pnpm start --json --profile --save-profiles -l "$LENGTH" -s $SCEN_SP > "$OUT/profiled-run-$rep.txt" 2>&1
  for s in $SCEN_SP; do
    mv "profiles/${s}_${SIG}.cpuprofile" "$OUT/${s}_signals_r$rep.cpuprofile"
    mv "profiles/${s}_${STOCK}.cpuprofile" "$OUT/${s}_stock_r$rep.cpuprofile"
  done
done
for s in $SCEN_SP; do
  cp "dist/$SIG/$s/react-redux.js" "$OUT/$s.signals.react-redux.js"
done
echo "=== $TAG done $(date)"
