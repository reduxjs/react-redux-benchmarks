import { runChatScenario } from '../../chat-channel-switch/tuned/run'

runChatScenario({
  minMessagesPerChannel: 400,
  maxMessagesPerChannel: 600,
  membersPerChannel: 100,
})
