import { runChatScenario } from '../chat-channel-switch/run'

runChatScenario({
  messagesAfterSwitch: 2,
  backgroundMessagesPerCycle: 0,
  presencePerCycle: 0,
  maxSwitches: 79,
})
