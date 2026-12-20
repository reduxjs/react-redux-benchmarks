import 'react'

// The store API from react/react#38728, not in @types/react.
declare module 'react' {
  export const unstable_createStore: unknown
}
