import { runChatScenario } from '../../chat-channel-switch/store/run'

runChatScenario({
  messagesAfterSwitch: 50,
  backgroundMessagesPerCycle: 0,
  presencePerCycle: 0,
  maxSwitches: 40,
})
