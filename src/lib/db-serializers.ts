import type { Models } from '@/prisma/contract';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export type FlowRow = Scalars<Models.public_AutomationFlow>;
export type ContactRow = Scalars<Models.public_Contact>;
export type MessageRow = Scalars<Models.public_Message>;
export type ConversationRow = Scalars<Models.public_Conversation>;

export function serializeFlow(flow: FlowRow) {
  return {
    id: flow.id,
    name: flow.name,
    description: flow.description ?? '',
    channel: flow.channel,
    triggerType: flow.triggerType,
    keywords: flow.keywords,
    active: flow.active,
    executions: flow.executions,
    linkClicks: flow.linkClicks,
    leadsCaptured: flow.leadsCaptured,
    nodes: safeJsonParse<unknown[]>(flow.nodesJson, []),
    edges: safeJsonParse<unknown[]>(flow.edgesJson, []),
    createdAt: flow.createdAt.toISOString(),
    updatedAt: flow.updatedAt.toISOString(),
  };
}

export function serializeContact(contact: ContactRow) {
  return {
    id: contact.id,
    name: contact.name,
    handle: contact.handle,
    phone: contact.phone ?? undefined,
    email: contact.email ?? undefined,
    channel: contact.channel,
    externalId: contact.externalId ?? undefined,
    status: contact.status,
    tags: contact.tags,
    customFields: safeJsonParse<Record<string, string>>(contact.customFieldsJson, {}),
    automationPaused: contact.automationPaused,
    leadScore: contact.leadScore,
    notes: contact.notes ?? undefined,
    lastInteractionAt: contact.lastInteraction.toISOString(),
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

export function serializeMessage(msg: MessageRow) {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    sender: msg.sender,
    content: msg.content,
    type: msg.type,
    timestamp: msg.createdAt.toISOString(),
    metadata: safeJsonParse<Record<string, unknown>>(msg.metadataJson, {}),
  };
}

export function serializeConversation(
  conv: ConversationRow & {
    contact?: ContactRow | null;
    messages?: MessageRow[];
  }
) {
  const messages = (conv.messages ?? []).map(serializeMessage);
  const lastMsg = messages[messages.length - 1];

  return {
    id: conv.id,
    contactId: conv.contactId,
    channel: conv.channel,
    unreadCount: conv.unreadCount,
    automationPaused: conv.automationPaused,
    window24hOpen: conv.window24hOpen,
    lastMessagePreview: lastMsg?.content ?? '',
    updatedAt: conv.updatedAt.toISOString(),
    createdAt: conv.createdAt.toISOString(),
    contact: conv.contact ? serializeContact(conv.contact) : undefined,
    messages,
  };
}
