import { Provider, useSelector, SignalProvider } from 'rr-signals'
import { runArm } from '../driver'
import { reduxArm } from '../reduxArm'

void runArm(
  reduxArm({ Provider, useSelector } as never, {
    libraryCounts() {
      const c = window.__REACT_REDUX_SIGNALS_COUNTERS__ ?? {}
      const out: Record<string, number> = {}
      for (const [k, v] of Object.entries(c))
        if (typeof v === 'number') out[`sig_${k}`] = v
      return out
    },
    activation: () => ({
      library: 'react-redux signals 363e722 (local dist)',
      providerIsSignalProvider: Provider === SignalProvider,
      useSelectorName: useSelector.name,
    }),
  }),
)
