import { NextResponse } from "next/server";
import { syncZernioConversationsToNeon } from "@/lib/zernio-sync";

export async function POST() {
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
