export interface ChatConfig {
  channels: number
  users: number
  membersPerChannel: number
  minMessagesPerChannel: number
  maxMessagesPerChannel: number
  reactionRate: number
  // Channel switches cycle through this many channels. Smaller than
  // `channels` means later passes revisit channels that were already shown.
  switchPool: number
  // Pause after each measured interaction, so mount and steady-state work
  // do not overlap.
  gapMs: number
  // Background messages delivered between switches; most go to other
  // channels and only bump the unread badge.
  backgroundMessagesPerCycle: number
  // Messages delivered to the newly opened channel right after a switch.
  messagesAfterSwitch: number
  // Presence changes per cycle. A presence change re-runs every hook that
  // reads users, so set it to 0 to isolate the switch-then-messages cost.
  presencePerCycle: number
  // Stop driving after this many switches. `switchPool - 1` keeps every
  // switch a first visit.
  maxSwitches: number
  // Key the message list by channel id, which remounts the whole list on a
  // switch even when message ids repeat across channels.
  keyListByChannel: boolean
}

export const defaultConfig: ChatConfig = {
  channels: 80,
  users: 300,
  membersPerChannel: 40,
  minMessagesPerChannel: 100,
  maxMessagesPerChannel: 300,
  reactionRate: 0.3,
  switchPool: 80,
  gapMs: 30,
  backgroundMessagesPerCycle: 3,
  messagesAfterSwitch: 2,
  presencePerCycle: 1,
  maxSwitches: Infinity,
  keyListByChannel: true,
}
