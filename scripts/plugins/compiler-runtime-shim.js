// Same as packages/react/src/ReactCompilerRuntime.js (useMemoCache as c),
// for a local React build that didn't produce react/compiler-runtime.
import * as React from 'react'
const internals =
  React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
export function c(size) {
  return internals.H.useMemoCache(size)
}
