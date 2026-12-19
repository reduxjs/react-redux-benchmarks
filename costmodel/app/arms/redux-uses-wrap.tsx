import { runArm } from '../driver'
import { reduxUsesArm } from '../reduxUsesArm'

void runArm(
  reduxUsesArm(
    { ctx: false, wrap: true, sub: false },
    'redux store + uSES-with-selector under Provider: + useSelector per-render extras and selector wrapper',
  ),
)
