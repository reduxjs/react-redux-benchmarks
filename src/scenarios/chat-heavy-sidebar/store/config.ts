// Copied from ../run.tsx, which can't be imported here: it pulls in
// src/common/index.tsx (the Redux harness), which resets window.renderResults.
import { defaultConfig, type ChatConfig } from '../../chat-channel-switch/config'
import type { MentionCountMode } from '../state'

export interface HeavySidebarConfig extends ChatConfig {
  initialMentions: number
  mentionRate: number
  sidebarRemountEvery: number
  mentionCounts: MentionCountMode
}

export const defaultHeavySidebarConfig: HeavySidebarConfig = {
  ...defaultConfig,
  channels: 3000,
  minMessagesPerChannel: 10,
  maxMessagesPerChannel: 30,
  switchPool: 3000,
  initialMentions: 60,
  mentionRate: 0.3,
  sidebarRemountEvery: 4,
  mentionCounts: 'enumerate',
}
