import crypto from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import {
  processDueScheduledFlowSteps,
  runMatchingAutomationFlows,
} from "@/lib/flow-engine";

function verifyZernioSignature(rawBody: string, headerSig: string | null) {
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;
  if (!secret) return true;
  if (!headerSig) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const cleanSig = headerSig.replace(/^sha256=/, "");
  const sigBuf = Buffer.from(cleanSig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function normalizePlatform(platform?: string): "instagram" | "whatsapp" | "messenger" {
  const p = (platform || "instagram").toLowerCase();
  if (p.includes("whatsapp")) return "whatsapp";
  if (p.includes("facebook") || p.includes("messenger")) return "messenger";
  return "instagram";
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

/**
 * Zernio Unified Webhook Receiver
 * Recebe eventos normalizados de Instagram (DM/Comentários), WhatsApp e Messenger,
 * persiste no Neon e dispara fluxos de automação ativos.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature =
    request.headers.get("x-zernio-signature") ||
    request.headers.get("x-hub-signature-256");

  if (!verifyZernioSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody) as Record<string, unknown>;
    const eventType =
      asString(event.event) || asString(event.type) || "unknown";
    const eventLower = eventType.toLowerCase();

    const data = asRecord(event.data) || event;
    const msgObj = asRecord(data.message) || asRecord(event.message);
    const convObj = asRecord(data.conversation) || asRecord(event.conversation);
    const accountObj = asRecord(data.account) || asRecord(event.account);
    const metadataObj = asRecord(data.metadata) || asRecord(event.metadata);
    const commentObj = asRecord(data.comment) || asRecord(event.comment);
    const senderObj =
      asRecord(msgObj?.sender) ||
      asRecord(data.sender) ||
      asRecord(data.from);

    const channel = normalizePlatform(
      asString(msgObj?.platform) ||
        asString(accountObj?.platform) ||
        asString(event.platform) ||
        asString(data.platform) ||
        undefined
    );

    const log = await db.orm.public.WebhookLog.create({
      channel,
      eventType,
      payloadJson: rawBody,
      processed: false,
    });

    const direction =
      asString(msgObj?.direction) || asString(data.direction);
    const isOutgoing =
      direction === "outgoing" ||
      direction === "outbound" ||
      eventLower.includes("sent") ||
      data.isEcho === true ||
      msgObj?.fromMe === true ||
      data.fromMe === true;

    const isStatusEvent =
      eventLower.includes(".read") ||
      eventLower.includes(".delivered") ||
      eventLower.includes("status");

    const incomingText =
      asString(msgObj?.text) ||
      asString(msgObj?.message) ||
      asString(commentObj?.text) ||
      asString(data.text) ||
      asString(data.message) ||
      "";

    const extConvId =
      asString(msgObj?.conversationId) ||
      asString(convObj?.id) ||
      asString(data.conversationId);

    let flowResult: { matchedFlowId: string | null; actionsExecuted: number } = {
      matchedFlowId: null,
      actionsExecuted: 0,
    };

    if (!isOutgoing && !isStatusEvent && (incomingText || extConvId)) {
      const participantId =
        asString(senderObj?.id) ||
        asString(convObj?.participantId) ||
        asString(data.senderId) ||
        asString(data.participantId) ||
        asString(data.authorId) ||
        `ext-${Date.now()}`;

      const handleRaw =
        asString(senderObj?.username) ||
        asString(convObj?.participantUsername) ||
        asString(data.senderUsername) ||
        asString(data.participantUsername) ||
        participantId;
      const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
      const name =
        asString(senderObj?.name) ||
        asString(convObj?.participantName) ||
        asString(data.senderName) ||
        asString(data.participantName) ||
        handleRaw;
      const avatarUrl =
        asString(senderObj?.picture) ||
        asString(convObj?.participantPicture) ||
        null;

      const igProfile =
        asRecord(senderObj?.instagramProfile) ||
        asRecord(convObj?.instagramProfile) ||
        asRecord(data.instagramProfile);
      const isFollower =
        typeof igProfile?.isFollower === "boolean" ? igProfile.isFollower : undefined;
      const followerCount =
        typeof igProfile?.followerCount === "number" ? igProfile.followerCount : undefined;

      let contact = await db.orm.public.Contact.where({
        externalId: participantId,
      }).first();

      if (!contact) {
        const initialTags: string[] = [channel];
        if (isFollower) initialTags.push("seguidor");
        contact = await db.orm.public.Contact.create({
          name,
          handle,
          avatarUrl,
          channel,
          externalId: participantId,
          status: "lead",
          tags: initialTags,
          customFieldsJson: JSON.stringify({
            ...(isFollower !== undefined ? { isFollower } : {}),
            ...(followerCount !== undefined ? { followerCount } : {}),
          }),
          automationPaused: false,
          leadScore: isFollower ? 75 : 60,
          lastInteraction: new Date(),
        });
      } else {
        let nextCustomFieldsJson = contact.customFieldsJson;
        if (isFollower !== undefined || followerCount !== undefined) {
          try {
            const prev = JSON.parse(contact.customFieldsJson || "{}") as Record<string, unknown>;
            nextCustomFieldsJson = JSON.stringify({
              ...prev,
              ...(isFollower !== undefined ? { isFollower } : {}),
              ...(followerCount !== undefined ? { followerCount } : {}),
            });
          } catch {
            // keep existing customFieldsJson
          }
        }
        contact =
          (await db.orm.public.Contact.where({ id: contact.id }).update({
            name,
            handle,
            ...(avatarUrl ? { avatarUrl } : {}),
            customFieldsJson: nextCustomFieldsJson,
            lastInteraction: new Date(),
          })) || contact;
      }

      let conv = extConvId
        ? await db.orm.public.Conversation.where({ externalId: extConvId }).first()
        : await db.orm.public.Conversation.where({ contactId: contact.id }).first();

      const rawSentAt =
        asString(msgObj?.sentAt) ||
        asString(msgObj?.createdAt) ||
        asString(data.sentAt) ||
        asString(data.createdAt) ||
        asString(event.timestamp);
      const eventTimestamp = rawSentAt ? new Date(rawSentAt) : new Date();
      const accountId =
        asString(accountObj?.id) ||
        asString(accountObj?.accountId) ||
        asString(data.accountId);

      const attachments = Array.isArray(msgObj?.attachments)
        ? (msgObj.attachments as Array<Record<string, unknown>>)
        : Array.isArray(data.attachments)
        ? (data.attachments as Array<Record<string, unknown>>)
        : [];
      const storyMentionAttachment = attachments.find((att) => {
        const orig = asString(att?.originalType)?.toLowerCase();
        const type = asString(att?.type)?.toLowerCase();
        return orig === "story_mention" || type === "story_mention";
      });
      const hasStoryMentionAttachment = Boolean(storyMentionAttachment);

      const storyReplyData =
        metadataObj?.storyReply ?? msgObj?.storyReply ?? data.storyReply;
      const storyMentionFlag =
        metadataObj?.isStoryMention === true ||
        msgObj?.isStoryMention === true ||
        data.isStoryMention === true;
      const storyMentionData =
        metadataObj?.storyMention ??
        msgObj?.storyMention ??
        data.storyMention ??
        (storyMentionFlag || hasStoryMentionAttachment
          ? {
              isStoryMention: true,
              url: asString(storyMentionAttachment?.url) || undefined,
            }
          : undefined);

      const isLiveComment =
        eventLower.includes("live_comment") ||
        (eventLower.includes("live") && eventLower.includes("comment"));
      const isComment =
        !isLiveComment &&
        (eventLower.includes("comment") || Boolean(commentObj));
      const isStoryMention =
        eventLower.includes("story_mention") ||
        eventLower.includes("mention") ||
        storyMentionFlag ||
        hasStoryMentionAttachment ||
        Boolean(storyMentionData);
      const isStoryReply =
        !isStoryMention &&
        (Boolean(storyReplyData) ||
          eventLower.includes("story_reply") ||
          eventLower.includes("story"));

      const sourceType = isLiveComment
        ? "live_comment"
        : isComment
        ? "comment"
        : isStoryMention
        ? "story_mention"
        : isStoryReply
        ? "story_reply"
        : "dm";
      const opens24hWindow = !isComment && !isLiveComment;
      const displayText =
        incomingText ||
        (isStoryMention
          ? "[Menção no Story]"
          : isStoryReply
          ? "[Resposta ao Story]"
          : "");

      if (!conv) {
        conv = await db.orm.public.Conversation.create({
          contactId: contact.id,
          externalId: extConvId,
          accountId,
          channel,
          unreadCount: 1,
          automationPaused: false,
          window24hOpen: opens24hWindow,
          lastMessagePreview: displayText || "[Nova mensagem]",
          lastMessageAt: eventTimestamp,
        });
      } else {
        conv =
          (await db.orm.public.Conversation.where({ id: conv.id }).update({
            unreadCount: conv.unreadCount + 1,
            ...(opens24hWindow ? { window24hOpen: true } : {}),
            lastMessagePreview: displayText || conv.lastMessagePreview,
            lastMessageAt: eventTimestamp,
          })) || conv;
      }

      const extMsgId =
        asString(msgObj?.id) ||
        asString(data.messageId) ||
        (!msgObj ? asString(data.id) : null);
      const existingMsg = extMsgId
        ? await db.orm.public.Message.where({ externalId: extMsgId }).first()
        : null;

      if (!existingMsg && (incomingText || isStoryMention || attachments.length > 0)) {
        await db.orm.public.Message.create({
          conversationId: conv.id,
          externalId: extMsgId,
          sender: "contact",
          content: displayText || "[Anexo]",
          type: isStoryMention ? "text" : attachments.length > 0 ? "image" : "text",
          sentAt: eventTimestamp,
          metadataJson: JSON.stringify({
            sentAt: eventTimestamp.toISOString(),
            sourceType,
            storyReply: storyReplyData,
            storyMention: storyMentionData,
            attachments: attachments.length > 0 ? attachments : undefined,
          }),
        });
      }
      const triggerType =
        channel === "whatsapp"
          ? "wa_message"
          : channel === "messenger"
          ? "msg_keyword"
          : isLiveComment
          ? "ig_live_comment"
          : isComment
          ? "ig_comment"
          : isStoryMention
          ? "ig_story_mention"
          : isStoryReply
          ? "ig_story_reply"
          : "ig_dm";

      const commentId =
        asString(data.commentId) || asString(commentObj?.id) || undefined;
      const postObj = asRecord(data.post) || asRecord(commentObj?.post);
      const mediaObj = asRecord(data.media) || asRecord(commentObj?.media);
      const postId =
        asString(data.postId) ||
        asString(data.mediaId) ||
        asString(commentObj?.postId) ||
        asString(commentObj?.mediaId) ||
        asString(postObj?.id) ||
        asString(mediaObj?.id) ||
        undefined;

      flowResult = await runMatchingAutomationFlows({
        channel,
        triggerType,
        incomingText,
        conversationId: conv.id,
        externalConversationId: extConvId,
        contactId: contact.id,
        commentId,
        postId,
      });
    }

    await db.orm.public.WebhookLog.where({ id: log.id }).update({
      processed: true,
    });

    after(async () => {
      try {
        await processDueScheduledFlowSteps();
      } catch (err) {
        console.error("[Zernio Webhook] Scheduled sweep error:", err);
      }
    });

    return NextResponse.json({
      received: true,
      event: eventType,
      platform: channel,
      ...flowResult,
    });
  } catch (err) {
    console.error("[Zernio Webhook] Error:", err);
    return NextResponse.json({ error: "Invalid JSON or processing error" }, { status: 400 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    provider: "zernio",
    endpoint: "/api/webhooks/zernio",
  });
}
