import { db } from "@/prisma/db";
import type { ConversationRow, MessageRow } from "@/lib/db-serializers";
import { safeJsonParse } from "@/lib/db-serializers";
import {
  evaluateContactBroadcastEligibility,
  type BroadcastEligibilityResult,
  type IneligibilityReason,
} from "@/lib/meta-compliance";

export interface CampaignAudienceFilter {
  channel?: string;
  status?: string;
  tag?: string;
  search?: string;
  contactIds?: string[];
  excludeContactIds?: string[];
  cooldownHours?: number;
}

export interface CampaignEvaluationReport {
  totalMatched: number;
  eligibleCount: number;
  ineligibleCount: number;
  cooldownSkippedCount: number;
  reasonBreakdown: Partial<Record<IneligibilityReason | "recent_broadcast_cooldown", number>>;
  recipients: Array<
    BroadcastEligibilityResult & {
      cooldownSkipped?: boolean;
    }
  >;
  availableTags: string[];
}

export async function getRecentBroadcastContactIds(
  cooldownHours: number
): Promise<Set<string>> {
  const result = new Set<string>();
  if (cooldownHours <= 0) return result;

  const cutoffMs = Date.now() - cooldownHours * 60 * 60 * 1000;
  const logs = await db.orm.public.WebhookLog.where({
    eventType: "campaign_broadcast",
  })
    .orderBy((l) => l.createdAt.desc())
    .limit(50)
    .all();

  for (const log of logs) {
    if (log.createdAt.getTime() < cutoffMs) continue;
    const payload = safeJsonParse<{
      sentContactIds?: string[];
    }>(log.payloadJson, {});
    if (Array.isArray(payload.sentContactIds)) {
      for (const id of payload.sentContactIds) {
        result.add(id);
      }
    }
  }
  return result;
}

export async function evaluateCampaignAudience(
  filter: CampaignAudienceFilter
): Promise<CampaignEvaluationReport> {
  const [allContacts, allConversations, allMessages] = await Promise.all([
    db.orm.public.Contact.orderBy((c) => c.lastInteraction.desc()).all(),
    db.orm.public.Conversation.all(),
    db.orm.public.Message.orderBy((m) => m.createdAt.desc()).all(),
  ]);

  const tagSet = new Set<string>();
  for (const c of allContacts) {
    for (const t of c.tags) {
      if (t.trim()) tagSet.add(t.trim());
    }
  }

  const channelFilter = filter.channel && filter.channel !== "all" ? filter.channel : null;
  const statusFilter = filter.status && filter.status !== "all" ? filter.status : null;
  const tagFilter = filter.tag && filter.tag !== "all" ? filter.tag.toLowerCase() : null;
  const searchFilter = filter.search?.trim().toLowerCase() || null;
  const idSet =
    Array.isArray(filter.contactIds) && filter.contactIds.length > 0
      ? new Set(filter.contactIds)
      : null;
  const excludeSet =
    Array.isArray(filter.excludeContactIds) && filter.excludeContactIds.length > 0
      ? new Set(filter.excludeContactIds)
      : null;

  const matchedContacts = allContacts.filter((c) => {
    if (idSet && !idSet.has(c.id)) return false;
    if (excludeSet && excludeSet.has(c.id)) return false;
    if (channelFilter && c.channel !== channelFilter) return false;
    if (statusFilter && c.status !== statusFilter) return false;
    if (tagFilter && !c.tags.some((t) => t.toLowerCase() === tagFilter)) return false;
    if (searchFilter) {
      const hay = `${c.name} ${c.handle} ${c.tags.join(" ")}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const convsByContact = new Map<string, ConversationRow[]>();
  for (const conv of allConversations) {
    if (channelFilter && conv.channel !== channelFilter) continue;
    const list = convsByContact.get(conv.contactId) ?? [];
    list.push(conv);
    convsByContact.set(conv.contactId, list);
  }

  const msgsByConv = new Map<string, MessageRow[]>();
  for (const msg of allMessages) {
    const list = msgsByConv.get(msg.conversationId) ?? [];
    list.push(msg);
    msgsByConv.set(msg.conversationId, list);
  }

  const cooldownHours = filter.cooldownHours ?? 12;
  const recentBroadcastIds = await getRecentBroadcastContactIds(cooldownHours);
  const nowMs = Date.now();

  const reasonBreakdown: CampaignEvaluationReport["reasonBreakdown"] = {};
  const recipients: CampaignEvaluationReport["recipients"] = [];
  let eligibleCount = 0;
  let ineligibleCount = 0;
  let cooldownSkippedCount = 0;

  for (const contact of matchedContacts) {
    const convs = convsByContact.get(contact.id) ?? [];
    const evalResult = evaluateContactBroadcastEligibility({
      contact,
      conversations: convs,
      messagesByConversation: msgsByConv,
      nowMs,
    });

    if (evalResult.eligible && recentBroadcastIds.has(contact.id)) {
      cooldownSkippedCount++;
      reasonBreakdown.recent_broadcast_cooldown =
        (reasonBreakdown.recent_broadcast_cooldown ?? 0) + 1;
      ineligibleCount++;
      recipients.push({
        ...evalResult,
        eligible: false,
        cooldownSkipped: true,
        reasonLabel: `Já recebeu disparo nas últimas ${cooldownHours}h (proteção anti-spam)`,
      });
      continue;
    }

    if (evalResult.eligible) {
      eligibleCount++;
    } else {
      ineligibleCount++;
      if (evalResult.reason) {
        reasonBreakdown[evalResult.reason] =
          (reasonBreakdown[evalResult.reason] ?? 0) + 1;
      }
    }

    recipients.push(evalResult);
  }

  return {
    totalMatched: matchedContacts.length,
    eligibleCount,
    ineligibleCount,
    cooldownSkippedCount,
    reasonBreakdown,
    recipients,
    availableTags: Array.from(tagSet).sort(),
  };
}
