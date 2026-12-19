// Same as packages/react/src/ReactCompilerRuntime.js (useMemoCache as c), for
// a vendored React build that has no cjs/react-compiler-runtime file.
import * as React from 'react'
const internals =
  React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
export function c(size) {
  return internals.H.useMemoCache(size)
}
