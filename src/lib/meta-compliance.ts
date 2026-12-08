import type { ContactRow, ConversationRow, MessageRow } from "@/lib/db-serializers";
import { safeJsonParse } from "@/lib/db-serializers";

/**
 * Meta / Instagram Messaging Policy constants.
 * We enforce a 23-hour hard cutoff (1h safety margin before Meta's 24h limit)
 * so queued or slightly delayed sends never cross the 24h boundary.
 */
export const META_WINDOW_HOURS = 24;
export const SAFE_WINDOW_HOURS = 23;
export const SAFE_WINDOW_MS = SAFE_WINDOW_HOURS * 60 * 60 * 1000;
export const MAX_BROADCAST_RECIPIENTS_PER_RUN = 15;
export const BROADCAST_SEND_DELAY_MS = 1000;
export const MAX_BROADCAST_EXECUTION_MS = 38_000;

export type IneligibilityReason =
  | "no_conversation"
  | "missing_external_id"
  | "automation_paused"
  | "no_inbound_message"
  | "only_comment_interaction"
  | "window_24h_expired"
  | "opt_out_detected";

export const INELIGIBILITY_LABELS: Record<IneligibilityReason, string> = {
  no_conversation: "Sem conversa ativa registrada",
  missing_external_id: "Conversa sem ID externo (Zernio/Meta)",
  automation_paused: "Automação pausada para este contato",
  no_inbound_message: "Nenhuma mensagem recebida do contato",
  only_comment_interaction:
    "Apenas comentou em post/live (não abre janela de 24h na DM)",
  window_24h_expired: `Fora da janela segura de ${SAFE_WINDOW_HOURS}h da Meta`,
  opt_out_detected: "Contato solicitou parar/sair (opt-out)",
};

export interface BroadcastEligibilityResult {
  contactId: string;
  contactName: string;
  contactHandle: string;
  channel: string;
  status: string;
  tags: string[];
  eligible: boolean;
  reason: IneligibilityReason | null;
  reasonLabel: string;
  conversationId: string | null;
  externalConversationId: string | null;
  lastInboundAt: string | null;
  lastInboundSource: string | null;
  remainingMinutes: number;
}

const OPT_OUT_REGEX =
  /\b(parar|pare|stop|sair|cancelar|descadastrar|unsubscribe|remover)\b|não quero mais|nao quero mais/i;

function getMessageTimestamp(msg: MessageRow): Date {
  return new Date(msg.sentAt ?? msg.createdAt);
}

export function isCommentSource(metadataJson: string): boolean {
  const meta = safeJsonParse<Record<string, unknown>>(metadataJson, {});
  const src = typeof meta.sourceType === "string" ? meta.sourceType : "";
  return src === "comment" || src === "live_comment";
}

export function getInboundSourceLabel(metadataJson: string): string {
  const meta = safeJsonParse<Record<string, unknown>>(metadataJson, {});
  if (typeof meta.sourceType === "string" && meta.sourceType) {
    return meta.sourceType;
  }
  if (meta.storyReply) return "story_reply";
  if (meta.storyMention) return "story_mention";
  return "dm";
}

/**
 * Evaluates whether a contact strictly satisfies Meta's 24h messaging window
 * (using a 23h safety cutoff). Fail-closed: if we cannot prove a valid inbound
 * DM/Story interaction within 23h, the contact is marked ineligible.
 */
export function evaluateContactBroadcastEligibility(params: {
  contact: ContactRow;
  conversations: ConversationRow[];
  messagesByConversation: Map<string, MessageRow[]>;
  nowMs?: number;
}): BroadcastEligibilityResult {
  const { contact, conversations, messagesByConversation } = params;
  const nowMs = params.nowMs ?? Date.now();

  const base = {
    contactId: contact.id,
    contactName: contact.name,
    contactHandle: contact.handle,
    channel: contact.channel,
    status: contact.status,
    tags: [...contact.tags],
  };

  if (contact.automationPaused) {
    return {
      ...base,
      eligible: false,
      reason: "automation_paused",
      reasonLabel: INELIGIBILITY_LABELS.automation_paused,
      conversationId: null,
      externalConversationId: null,
      lastInboundAt: null,
      lastInboundSource: null,
      remainingMinutes: 0,
    };
  }

  if (conversations.length === 0) {
    return {
      ...base,
      eligible: false,
      reason: "no_conversation",
      reasonLabel: INELIGIBILITY_LABELS.no_conversation,
      conversationId: null,
      externalConversationId: null,
      lastInboundAt: null,
      lastInboundSource: null,
      remainingMinutes: 0,
    };
  }

  // Prefer conversations with externalId, ordered by most recent activity
  const sortedConvs = [...conversations].sort((a, b) => {
    const extDiff = Number(Boolean(b.externalId)) - Number(Boolean(a.externalId));
    if (extDiff !== 0) return extDiff;
    const tA = new Date(a.lastMessageAt ?? a.updatedAt).getTime();
    const tB = new Date(b.lastMessageAt ?? b.updatedAt).getTime();
    return tB - tA;
  });

  const conv = sortedConvs[0];

  if (conv.automationPaused) {
    return {
      ...base,
      eligible: false,
      reason: "automation_paused",
      reasonLabel: INELIGIBILITY_LABELS.automation_paused,
      conversationId: conv.id,
      externalConversationId: conv.externalId ?? null,
      lastInboundAt: null,
      lastInboundSource: null,
      remainingMinutes: 0,
    };
  }

  if (!conv.externalId) {
    return {
      ...base,
      eligible: false,
      reason: "missing_external_id",
      reasonLabel: INELIGIBILITY_LABELS.missing_external_id,
      conversationId: conv.id,
      externalConversationId: null,
      lastInboundAt: null,
      lastInboundSource: null,
      remainingMinutes: 0,
    };
  }

  const msgs = messagesByConversation.get(conv.id) ?? [];
  const contactMsgs = msgs.filter((m) => m.sender === "contact");

  if (contactMsgs.length === 0) {
    return {
      ...base,
      eligible: false,
      reason: "no_inbound_message",
      reasonLabel: INELIGIBILITY_LABELS.no_inbound_message,
      conversationId: conv.id,
      externalConversationId: conv.externalId,
      lastInboundAt: null,
      lastInboundSource: null,
      remainingMinutes: 0,
    };
  }

  // Filter out public comments (comments do NOT open a 24h DM window)
  const dmInboundMsgs = contactMsgs.filter((m) => !isCommentSource(m.metadataJson));

  if (dmInboundMsgs.length === 0) {
    return {
      ...base,
      eligible: false,
      reason: "only_comment_interaction",
      reasonLabel: INELIGIBILITY_LABELS.only_comment_interaction,
      conversationId: conv.id,
      externalConversationId: conv.externalId,
      lastInboundAt: null,
      lastInboundSource: "comment",
      remainingMinutes: 0,
    };
  }

  const latestInbound = [...dmInboundMsgs].sort(
    (a, b) => getMessageTimestamp(b).getTime() - getMessageTimestamp(a).getTime()
  )[0];

  const lastInboundDate = getMessageTimestamp(latestInbound);
  const lastInboundMs = lastInboundDate.getTime();
  const elapsedMs = nowMs - lastInboundMs;
  const lastInboundSource = getInboundSourceLabel(latestInbound.metadataJson);

  if (OPT_OUT_REGEX.test(latestInbound.content)) {
    return {
      ...base,
      eligible: false,
      reason: "opt_out_detected",
      reasonLabel: INELIGIBILITY_LABELS.opt_out_detected,
      conversationId: conv.id,
      externalConversationId: conv.externalId,
      lastInboundAt: lastInboundDate.toISOString(),
      lastInboundSource,
      remainingMinutes: 0,
    };
  }

  if (Number.isNaN(lastInboundMs) || elapsedMs < 0 || elapsedMs >= SAFE_WINDOW_MS) {
    return {
      ...base,
      eligible: false,
      reason: "window_24h_expired",
      reasonLabel: INELIGIBILITY_LABELS.window_24h_expired,
      conversationId: conv.id,
      externalConversationId: conv.externalId,
      lastInboundAt: Number.isNaN(lastInboundMs) ? null : lastInboundDate.toISOString(),
      lastInboundSource,
      remainingMinutes: 0,
    };
  }

  const remainingMinutes = Math.max(1, Math.floor((SAFE_WINDOW_MS - elapsedMs) / 60000));

  return {
    ...base,
    eligible: true,
    reason: null,
    reasonLabel: `Elegível (${Math.floor(remainingMinutes / 60)}h${String(
      remainingMinutes % 60
    ).padStart(2, "0")}m restantes na janela segura)`,
    conversationId: conv.id,
    externalConversationId: conv.externalId,
    lastInboundAt: lastInboundDate.toISOString(),
    lastInboundSource,
    remainingMinutes,
  };
}
