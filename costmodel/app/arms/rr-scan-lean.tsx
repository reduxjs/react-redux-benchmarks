import { Provider, useSelector } from 'rr-stock-lean'
import { runArm } from '../driver'
import { reduxArm } from '../reduxArm'

void runArm(
  reduxArm({ Provider, useSelector } as never, {
    activation: () => ({
      library: 'react-redux lean useSelector (RR_LEAN_DIR build)',
      useSelectorName: useSelector.name,
    }),
  }),
)
