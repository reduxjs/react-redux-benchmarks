import { Provider, useSelector } from 'rr-stock'
import { runArm } from '../driver'
import { reduxArm } from '../reduxArm'

void runArm(
  reduxArm({ Provider, useSelector } as never, {
    activation: () => ({
      library: 'react-redux 9.3.0 (npm)',
      useSelectorName: useSelector.name,
    }),
  }),
)
