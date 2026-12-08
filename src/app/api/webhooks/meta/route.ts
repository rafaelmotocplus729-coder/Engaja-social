import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const VERIFY_TOKEN =
  process.env.META_WEBHOOK_VERIFY_TOKEN || "engaja_social_verify_token_2026";

function verifySignature(rawBody: string, signatureHeader: string | null) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) return true; // Skip if not configured yet in dev
  if (!signatureHeader?.startsWith("sha256=")) return false;

  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");

  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Meta Webhook Verification (Instagram, WhatsApp Cloud API, Messenger)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * Meta Webhook Event Receiver
 * Handles:
 * - object === "instagram" (comments, story_replies, story_mentions, messages)
 * - object === "whatsapp_business_account" (messages, statuses)
 * - object === "page" (Messenger messages & feed comments)
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifySignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const payload = JSON.parse(rawBody);
    const objectType: string = payload.object || "unknown";

    // Log event for debugging & future queue dispatch (BullMQ / QStash)
    console.info(`[Meta Webhook] Received event for object=${objectType}`);

    return NextResponse.json({ received: true, object: objectType });
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
}
