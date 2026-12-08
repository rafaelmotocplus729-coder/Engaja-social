import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import { runMatchingAutomationFlows } from "@/lib/flow-engine";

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
    const event = JSON.parse(rawBody);
    const eventType = String(event.type || event.event || "unknown");
    const data = event.data || event;
    const channel = normalizePlatform(event.platform || data?.platform);

    const log = await db.orm.public.WebhookLog.create({
      channel,
      eventType,
      payloadJson: rawBody,
      processed: false,
    });

    const isOutgoing =
      data?.direction === "outgoing" ||
      eventType.includes("sent") ||
      data?.isEcho === true;

    const incomingText = String(
      data?.message || data?.text || data?.comment?.text || ""
    ).trim();

    let flowResult: { matchedFlowId: string | null; actionsExecuted: number } = {
      matchedFlowId: null,
      actionsExecuted: 0,
    };

    if (!isOutgoing && (incomingText || data?.conversationId)) {
      const participantId = String(
        data?.senderId ||
          data?.participantId ||
          data?.from?.id ||
          data?.authorId ||
          `ext-${Date.now()}`
      );
      const handleRaw = String(
        data?.senderUsername ||
          data?.participantUsername ||
          data?.from?.username ||
          participantId
      );
      const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
      const name = String(
        data?.senderName ||
          data?.participantName ||
          data?.from?.name ||
          handleRaw
      );

      let contact = await db.orm.public.Contact.where({
        externalId: participantId,
      }).first();

      if (!contact) {
        contact = await db.orm.public.Contact.create({
          name,
          handle,
          channel,
          externalId: participantId,
          status: "lead",
          tags: [channel],
          customFieldsJson: "{}",
          automationPaused: false,
          leadScore: 60,
          lastInteraction: new Date(),
        });
      } else {
        contact =
          (await db.orm.public.Contact.where({ id: contact.id }).update({
            lastInteraction: new Date(),
          })) || contact;
      }

      const extConvId = data?.conversationId ? String(data.conversationId) : null;
      let conv = extConvId
        ? await db.orm.public.Conversation.where({ externalId: extConvId }).first()
        : await db.orm.public.Conversation.where({ contactId: contact.id }).first();

      const eventTimestamp = data?.sentAt || data?.createdAt
        ? new Date(String(data.sentAt || data.createdAt))
        : new Date();

      if (!conv) {
        conv = await db.orm.public.Conversation.create({
          contactId: contact.id,
          externalId: extConvId,
          accountId: data?.accountId ? String(data.accountId) : null,
          channel,
          unreadCount: 1,
          automationPaused: false,
          window24hOpen: true,
          lastMessagePreview: incomingText || "[Nova mensagem]",
          lastMessageAt: eventTimestamp,
        });
      } else {
        conv =
          (await db.orm.public.Conversation.where({ id: conv.id }).update({
            unreadCount: conv.unreadCount + 1,
            lastMessagePreview: incomingText || conv.lastMessagePreview,
            lastMessageAt: eventTimestamp,
          })) || conv;
      }

      const extMsgId = data?.id || data?.messageId ? String(data.id || data.messageId) : null;
      const existingMsg = extMsgId
        ? await db.orm.public.Message.where({ externalId: extMsgId }).first()
        : null;

      if (!existingMsg && incomingText) {
        await db.orm.public.Message.create({
          conversationId: conv.id,
          externalId: extMsgId,
          sender: "contact",
          content: incomingText,
          type: "text",
          sentAt: eventTimestamp,
          metadataJson: JSON.stringify({
            sentAt: eventTimestamp.toISOString(),
            storyReply: data?.storyReply,
          }),
        });
      }

      const eventLower = eventType.toLowerCase();
      const isLiveComment =
        eventLower.includes("live_comment") ||
        (eventLower.includes("live") && eventLower.includes("comment"));
      const isComment = !isLiveComment && eventLower.includes("comment");
      const isStoryMention =
        eventLower.includes("story_mention") ||
        eventLower.includes("mention") ||
        Boolean(data?.storyMention);
      const isStoryReply =
        !isStoryMention &&
        (Boolean(data?.storyReply) ||
          eventLower.includes("story_reply") ||
          eventLower.includes("story"));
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

      flowResult = await runMatchingAutomationFlows({
        channel,
        triggerType,
        incomingText,
        conversationId: conv.id,
        externalConversationId: extConvId,
        contactId: contact.id,
        commentId: data?.commentId ? String(data.commentId) : undefined,
      });
    }

    await db.orm.public.WebhookLog.where({ id: log.id }).update({
      processed: true,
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
