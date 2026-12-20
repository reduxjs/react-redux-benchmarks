#!/usr/bin/env bash
# PR #44 timing pass, one phase per call: main | chat | rest
# Usage: bash costmodel/pr44/timechain.sh <phase> <pr44 checkout> <output prefix>
# Each phase runs under bench-lock's "bench" kind, which refuses to start unless
# the machine is in a Performance power scheme on AC.
set -eu
PHASE=$1
CHECKOUT=$2
O=$3
LOCK="$(cd "$(dirname "$0")/../.." && pwd)/scripts/bench-lock/index.ts"
cd "$CHECKOUT"
case "$PHASE" in
main) ARGS="4 15 --versions 9.3.0,9.3.0-tuned,use-store,use-store-sync price-ticker derived-selectors entity-list-array chat-heavy-sidebar tree-view many-components-same-slice selective-update deeptree-nested-hooks" ;;
chat) ARGS="3 10 --versions 9.3.0,9.3.0-tuned,use-store chat-channel-switch chat-heavy-sidebar-memo chat-heavy-sidebar-split chat-sweep-m0 chat-sweep-m1 chat-sweep-m10 chat-sweep-m2 chat-sweep-m25 chat-sweep-m5 chat-sweep-m50 chat-switch-large chat-switch-revisit chat-switch-sequence chat-switch-unkeyed" ;;
rest) ARGS="2 10 --versions 9.3.0,use-store entity-list forms many-components-many-slices many-components-many-slices-bugged multi-selector-component one-component-many-slices rapid-dispatch realistic-slice-count rtkq-separate-queries" ;;
*) echo "unknown phase: $PHASE"; exit 2 ;;
esac
# shellcheck disable=SC2086
bun "$LOCK" bench --label "pr44-time-$PHASE" -- bun scripts/run-rounds.ts "$O-$PHASE" $ARGS
echo "$PHASE PHASE DONE"
