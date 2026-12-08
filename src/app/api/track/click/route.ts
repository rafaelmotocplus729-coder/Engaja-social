import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

function sanitizeRedirectUrl(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const flowId = searchParams.get("f") || "";
  const contactId = searchParams.get("c") || "";
  const conversationId = searchParams.get("v") || "";
  const triggerType = searchParams.get("t") || "";
  const channel = searchParams.get("ch") || "instagram";
  const targetUrl = sanitizeRedirectUrl(searchParams.get("u"));

  if (flowId) {
    try {
      const flow = await db.orm.public.AutomationFlow.where({ id: flowId }).first();
      if (flow) {
        await db.orm.public.AutomationFlow.where({ id: flow.id }).update({
          linkClicks: flow.linkClicks + 1,
        });
      }

      await db.orm.public.WebhookLog.create({
        channel,
        eventType: "flow.link_click",
        payloadJson: JSON.stringify({
          flowId,
          contactId: contactId || null,
          conversationId: conversationId || null,
          triggerType: triggerType || null,
          url: targetUrl,
          clickedAt: new Date().toISOString(),
        }),
        processed: true,
      });
    } catch (err) {
      console.error("[TrackClick] Failed to record click:", err);
    }
  }

  return NextResponse.redirect(targetUrl, { status: 302 });
}
