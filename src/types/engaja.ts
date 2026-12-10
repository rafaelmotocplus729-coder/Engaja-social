export type ChannelType = "instagram" | "whatsapp" | "messenger";

export type TriggerType =
  | "ig_comment"
  | "ig_story_reply"
  | "ig_story_mention"
  | "ig_live_comment"
  | "ig_dm"
  | "wa_message"
  | "wa_template"
  | "msg_keyword";

export type ContactStatus = "lead" | "qualified" | "customer";

export interface Contact {
  id: string;
  name: string;
  handle: string;
  phone?: string;
  email?: string;
  channel: ChannelType;
  status: ContactStatus;
  tags: string[];
  customFields: Record<string, string>;
  automationPaused: boolean;
  leadScore: number;
  lastInteractionAt: string;
  createdAt: string;
  notes?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: "contact" | "bot" | "agent";
  content: string;
  type: "text" | "image" | "audio" | "card" | "button_reply";
  timestamp: string;
  metadata?: {
    buttons?: { label: string; url?: string }[];
    mediaUrl?: string;
  };
}

export interface Conversation {
  id: string;
  contactId: string;
  channel: ChannelType;
  unreadCount: number;
  automationPaused: boolean;
  window24hOpen: boolean;
  lastMessagePreview: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type FlowNodeKind =
  | "trigger"
  | "message"
  | "buttons"
  | "collect"
  | "condition"
  | "delay"
  | "ai_agent"
  | "webhook"
  | "tag";

export type KeywordMatchMode = "contains" | "exact" | "starts_with" | "any";

export interface FlowNodeData {
  label: string;
  kind: FlowNodeKind;
  channel?: ChannelType;
  triggerType?: TriggerType;
  keywords?: string[];
  matchMode?: KeywordMatchMode;
  excludeKeywords?: string[];
  targetMode?: "all" | "specific";
  targetPostId?: string;
  targetPostLabel?: string;
  publicReply?: string;
  publicReplies?: string[];
  oncePerContact?: boolean;
  messageText?: string;
  buttons?: { id: string; label: string; action: "reply" | "url"; value: string }[];
  collectField?: "whatsapp" | "email" | "name" | "custom";
  customFieldKey?: string;
  delayMinutes?: number;
  delaySeconds?: number;
  tagName?: string;
  conditionField?:
    | "has_tag"
    | "not_has_tag"
    | "channel_equals"
    | "message_contains"
    | "has_phone"
    | "has_email"
    | "is_follower";
  conditionValue?: string;
  aiPrompt?: string;
  webhookUrl?: string;
  [key: string]: unknown;
}

export interface AutomationFlow {
  id: string;
  name: string;
  description: string;
  channel: ChannelType | "multichannel";
  triggerType: TriggerType;
  keywords: string[];
  active: boolean;
  executions: number;
  linkClicks: number;
  leadsCaptured: number;
  updatedAt: string;
  nodes: {
    id: string;
    type: string;
    position: { x: number; y: number };
    data: FlowNodeData;
  }[];
  edges: {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
    label?: string;
    style?: Record<string, string | number>;
    animated?: boolean;
  }[];
}

export interface ChannelConnection {
  channel: ChannelType;
  connected: boolean;
  accountName?: string;
  accountId?: string;
  webhookActive: boolean;
  lastSyncAt?: string;
}

export interface OnboardingMission {
  id: string;
  title: string;
  reward: string;
  progress: number;
  target: number;
  completed: boolean;
  href: string;
}
