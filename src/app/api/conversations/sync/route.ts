import { NextRequest, NextResponse } from "next/server";
import { syncZernioConversationsToNeon } from "@/lib/zernio-sync";

async function handleSync() {
  try {
    const result = await syncZernioConversationsToNeon(30);
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao sincronizar conversas do Zernio",
      },
      { status: 502 }
    );
  }
}

export async function POST() {
  return handleSync();
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  return handleSync();
}
