import { NextResponse } from "next/server";
import { db } from "@/prisma/db";

function toTimestampMs(primary?: Date | string | null, fallback?: Date | string | null): number {
  const val = primary ?? fallback;
  if (!val) return 0;
  const ms = new Date(val).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export async function GET() {
  try {
    const rawConversations = await db.orm.public.Conversation
      .include("contact")
      .include("messages", (m) => m.orderBy((msg) => msg.createdAt.asc()))
      .all();

    const conversations = rawConversations
      .map((conv) => ({
        ...conv,
        lastMessageAt: conv.lastMessageAt ?? conv.updatedAt,
        messages: [...(conv.messages ?? [])].sort(
          (a, b) =>
            toTimestampMs(a.sentAt, a.createdAt) -
            toTimestampMs(b.sentAt, b.createdAt)
        ),
      }))
      .sort(
        (a, b) =>
          toTimestampMs(b.lastMessageAt, b.updatedAt) -
          toTimestampMs(a.lastMessageAt, a.updatedAt)
      );

    return NextResponse.json({ conversations });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao listar conversas",
      },
      { status: 500 }
    );
  }
}
