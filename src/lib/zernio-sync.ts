import { db } from "@/prisma/db";
import {
  isZernioConfigured,
  listZernioAccounts,
  listZernioConversationMessages,
  listZernioConversations,
} from "@/lib/zernio";

interface ZernioAccount {
  id: string;
  platform: string;
  username?: string;
  displayName?: string;
  status?: string;
}

interface ZernioConversation {
  id: string;
  accountId?: string;
  platform?: string;
  participantId?: string;
  participantName?: string;
  participantUsername?: string;
  participantPicture?: string;
  lastMessage?: string;
  updatedTime?: string;
  instagramProfile?: {
    isFollower?: boolean;
    followerCount?: number;
  };
}

interface ZernioMessage {
  id: string;
  message?: string;
  direction?: "incoming" | "outgoing";
  createdAt?: string;
  sentAt?: string;
  attachments?: Array<Record<string, unknown>>;
  storyReply?: {
    storyId?: string;
    storyUrl?: string;
  };
  isStoryMention?: boolean;
}

function isSupportedMessagingPlatform(platform?: string): boolean {
  const p = (platform || "instagram").toLowerCase();
  return (
    p.includes("instagram") ||
    p.includes("whatsapp") ||
    p.includes("facebook") ||
    p.includes("messenger")
  );
}

function normalizePlatform(platform?: string): "instagram" | "whatsapp" | "messenger" {
  const p = (platform || "instagram").toLowerCase();
  if (p.includes("whatsapp")) return "whatsapp";
  if (p.includes("facebook") || p.includes("messenger")) return "messenger";
  return "instagram";
}

function formatLastMessagePreview(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "[attachment]") {
    return "Você enviou um anexo";
  }
  return trimmed;
}

export async function syncZernioMessagesForConversation(
  localConversationId: string,
  externalConversationId: string
): Promise<number> {
  if (!isZernioConfigured() || !externalConversationId) return 0;

  const res = await listZernioConversationMessages(externalConversationId, 50, "sent-asc");
  const rawMessages: ZernioMessage[] = Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res?.messages)
    ? res.messages
    : [];

  let createdCount = 0;

  for (const m of rawMessages) {
    if (!m.id) continue;
    const sentAt = m.sentAt
      ? new Date(m.sentAt)
      : m.createdAt
      ? new Date(m.createdAt)
      : new Date();

    const existing = await db.orm.public.Message.where({ externalId: m.id }).first();
    if (existing) {
      if (!existing.sentAt) {
        await db.orm.public.Message.where({ id: existing.id }).update({ sentAt });
      }
      continue;
    }

    const hasAttachments = Array.isArray(m.attachments) && m.attachments.length > 0;
    const isStoryMention =
      Boolean(m.isStoryMention) ||
      (Array.isArray(m.attachments) &&
        m.attachments.some(
          (a) => a?.originalType === "story_mention" || a?.type === "story_mention"
        ));
    const content =
      m.message?.trim() ||
      (isStoryMention
        ? "[Menção no Story]"
        : m.storyReply
        ? "[Resposta ao Story]"
        : hasAttachments
        ? "Você enviou um anexo"
        : "[Mensagem]");

    await db.orm.public.Message.create({
      conversationId: localConversationId,
      externalId: m.id,
      sender: m.direction === "outgoing" ? "agent" : "contact",
      content,
      type: !isStoryMention && hasAttachments ? "image" : "text",
      sentAt,
      metadataJson: JSON.stringify({
        sentAt: m.sentAt || m.createdAt,
        sourceType: isStoryMention ? "story_mention" : m.storyReply ? "story_reply" : undefined,
        storyReply: m.storyReply,
        storyMention: isStoryMention ? { isStoryMention: true } : undefined,
        attachments: m.attachments,
      }),
    });
    createdCount++;
  }

  return createdCount;
}

export async function syncZernioConversationsToNeon(limit = 30): Promise<{
  accountsSynced: number;
  conversationsSynced: number;
  messagesSynced: number;
}> {
  if (!isZernioConfigured()) {
    throw new Error("ZERNIO_API_KEY não configurada.");
  }

  let accountsSynced = 0;
  let conversationsSynced = 0;
  let messagesSynced = 0;

  // 1. Sync accounts
  const accountsRes = await listZernioAccounts();
  const accounts: ZernioAccount[] = Array.isArray(accountsRes?.data)
    ? accountsRes.data
    : Array.isArray(accountsRes?.accounts)
    ? accountsRes.accounts
    : [];

  for (const acc of accounts) {
    if (!acc.id || !isSupportedMessagingPlatform(acc.platform)) continue;
    const channel = normalizePlatform(acc.platform);
    const accountName = acc.username ? `@${acc.username.replace(/^@/, "")}` : acc.displayName || acc.id;
    const existingAcc = await db.orm.public.ChannelAccount.where({ accountId: acc.id }).first();
    if (existingAcc) {
      await db.orm.public.ChannelAccount.where({ id: existingAcc.id }).update({
        channel,
        accountName,
        webhookActive: acc.status === "connected",
      });
    } else {
      await db.orm.public.ChannelAccount.create({
        channel,
        accountName,
        accountId: acc.id,
        webhookActive: acc.status === "connected",
      });
    }
    accountsSynced++;
  }

  // 2. Sync conversations & contacts
  const convRes = await listZernioConversations(undefined, limit);
  const rawConvs: ZernioConversation[] = (
    Array.isArray(convRes?.data)
      ? convRes.data
      : Array.isArray(convRes?.conversations)
      ? convRes.conversations
      : []
  ).sort((a: ZernioConversation, b: ZernioConversation) => {
    const tA = a.updatedTime ? new Date(a.updatedTime).getTime() : 0;
    const tB = b.updatedTime ? new Date(b.updatedTime).getTime() : 0;
    return tB - tA;
  });

  const syncedConvs: { localId: string; externalId: string; updatedTimeMs: number }[] = [];

  for (const zConv of rawConvs) {
    if (!zConv.id || !isSupportedMessagingPlatform(zConv.platform)) continue;
    const channel = normalizePlatform(zConv.platform);
    const participantExtId = String(zConv.participantId || zConv.id);
    const handle = zConv.participantUsername
      ? `@${zConv.participantUsername.replace(/^@/, "")}`
      : `@${participantExtId}`;
    const name = zConv.participantName || zConv.participantUsername || "Contato Instagram";
    const avatarUrl = zConv.participantPicture || null;
    const lastInteraction = zConv.updatedTime ? new Date(zConv.updatedTime) : new Date();
    const isFollower = Boolean(zConv.instagramProfile?.isFollower);

    let contact = await db.orm.public.Contact.where({ externalId: participantExtId }).first();
    if (contact) {
      let nextCustomFieldsJson = contact.customFieldsJson;
      if (zConv.instagramProfile) {
        try {
          const prevFields = JSON.parse(contact.customFieldsJson || "{}") as Record<string, unknown>;
          nextCustomFieldsJson = JSON.stringify({
            ...prevFields,
            ...(typeof zConv.instagramProfile.followerCount === "number"
              ? { followerCount: zConv.instagramProfile.followerCount }
              : {}),
            ...(typeof zConv.instagramProfile.isFollower === "boolean"
              ? { isFollower: zConv.instagramProfile.isFollower }
              : {}),
          });
        } catch {
          // keep existing customFieldsJson
        }
      }
      contact =
        (await db.orm.public.Contact.where({ id: contact.id }).update({
          name,
          handle,
          avatarUrl,
          customFieldsJson: nextCustomFieldsJson,
          lastInteraction,
        })) || contact;
    } else {
      const tags: string[] = [channel];
      if (isFollower) tags.push("seguidor");
      contact = await db.orm.public.Contact.create({
        name,
        handle,
        avatarUrl,
        channel,
        externalId: participantExtId,
        status: "lead",
        tags,
        customFieldsJson: JSON.stringify({
          followerCount: zConv.instagramProfile?.followerCount,
          isFollower,
        }),
        automationPaused: false,
        leadScore: isFollower ? 75 : 50,
        lastInteraction,
      });
    }

    const lastMessageAt = zConv.updatedTime ? new Date(zConv.updatedTime) : new Date();
    const preview = formatLastMessagePreview(zConv.lastMessage);

    let localConv = await db.orm.public.Conversation.where({ externalId: zConv.id }).first();
    if (localConv) {
      localConv =
        (await db.orm.public.Conversation.where({ id: localConv.id }).update({
          accountId: zConv.accountId || localConv.accountId,
          lastMessagePreview: preview || localConv.lastMessagePreview,
          lastMessageAt,
        })) || localConv;
    } else {
      localConv = await db.orm.public.Conversation.create({
        contactId: contact.id,
        externalId: zConv.id,
        accountId: zConv.accountId || null,
        channel,
        unreadCount: 0,
        automationPaused: false,
        window24hOpen: true,
        lastMessagePreview: preview || "Sem mensagens",
        lastMessageAt,
      });
    }

    syncedConvs.push({
      localId: localConv.id,
      externalId: zConv.id,
      updatedTimeMs: lastMessageAt.getTime(),
    });
    conversationsSynced++;
  }

  // 3. Sync messages for the 15 most recent conversations (ordered by updatedTime desc)
  const topRecent = [...syncedConvs]
    .sort((a, b) => b.updatedTimeMs - a.updatedTimeMs)
    .slice(0, 15);

  for (const item of topRecent) {
    try {
      const count = await syncZernioMessagesForConversation(item.localId, item.externalId);
      messagesSynced += count;
    } catch (err) {
      console.error(`[ZernioSync] Failed messages for ${item.externalId}:`, err);
      if (err instanceof Error && err.message.includes("(429)")) {
        break;
      }
    }
  }

  return { accountsSynced, conversationsSynced, messagesSynced };
}
