import { runChatScenario } from '../../chat-channel-switch/store/run'

runChatScenario({
  minMessagesPerChannel: 400,
  maxMessagesPerChannel: 600,
  membersPerChannel: 100,
})
