import { runArm } from '../driver'
import { reduxUsesArm } from '../reduxUsesArm'

void runArm(
  reduxUsesArm(
    { ctx: true, wrap: false, sub: false },
    'redux store + uSES-with-selector under Provider: + useContext(ReactReduxContext)',
  ),
)
