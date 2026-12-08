import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await db.orm.public.Conversation.where({ id }).first();
    if (!existing) {
      return NextResponse.json(
        { error: "Conversa não encontrada" },
        { status: 404 }
      );
    }

    const updated = await db.orm.public.Conversation.where({ id }).update({
      ...(body.automationPaused !== undefined
        ? { automationPaused: Boolean(body.automationPaused) }
        : {}),
      ...(body.unreadCount !== undefined
        ? { unreadCount: Number(body.unreadCount) }
        : {}),
    });

    if (body.automationPaused !== undefined) {
      await db.orm.public.Contact.where({ id: existing.contactId }).update({
        automationPaused: Boolean(body.automationPaused),
      });
    }

    return NextResponse.json({ conversation: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao atualizar conversa",
      },
      { status: 500 }
    );
  }
}
