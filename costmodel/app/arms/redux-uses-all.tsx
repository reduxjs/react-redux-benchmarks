import { runArm } from '../driver'
import { reduxUsesArm } from '../reduxUsesArm'

void runArm(
  reduxUsesArm(
    { ctx: true, wrap: true, sub: true },
    'redux store + uSES-with-selector under Provider: all useSelector layers',
  ),
)
