declare module 'rr-stock' {
  export * from 'react-redux-9.3.0'
}
declare module 'rr-signals' {
  import type * as React from 'react'
  export const Provider: React.ComponentType<{
    store: unknown
    children?: React.ReactNode
  }>
  export const SignalProvider: React.ComponentType<{
    store: unknown
    children?: React.ReactNode
  }>
  export function useSelector<S, R>(selector: (state: S) => R): R
}
