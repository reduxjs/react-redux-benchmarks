import { runArm } from '../driver'
import { reduxUsesArm } from '../reduxUsesArm'

void runArm(
  reduxUsesArm(
    { ctx: false, wrap: false, sub: true },
    'redux store + uSES-with-selector under Provider: + Provider Subscription (addNestedSub)',
  ),
)
