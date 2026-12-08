import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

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

/**
 * Zernio Unified Webhook Receiver
 * Recebe eventos normalizados de Instagram (DM/Comentários), WhatsApp e Messenger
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
    const eventType = event.type || event.event || "unknown";
    const platform = event.platform || event.data?.platform || "unknown";

    console.info(
      `[Zernio Webhook] event=${eventType} platform=${platform}`
    );

    return NextResponse.json({
      received: true,
      event: eventType,
      platform,
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    provider: "zernio",
    endpoint: "/api/webhooks/zernio",
  });
}
