import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { prompt } = (await request.json()) as { prompt?: string };
    if (!prompt?.trim()) {
      return NextResponse.json(
        { error: "Prompt obrigatório" },
        { status: 400 }
      );
    }

    const lower = prompt.toLowerCase();
    const channel =
      lower.includes("whatsapp") || lower.includes("zap")
        ? "whatsapp"
        : "instagram";

    return NextResponse.json({
      name: prompt.slice(0, 48),
      channel,
      triggerType: channel === "whatsapp" ? "wa_message" : "ig_comment",
      keywords: ["EU QUERO", "LINK"],
    });
  } catch {
    return NextResponse.json(
      { error: "Erro ao processar prompt" },
      { status: 500 }
    );
  }
}
