import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import { isZernioConfigured, sendZernioMessage } from "@/lib/zernio";
import { syncZernioMessagesForConversation } from "@/lib/zernio-sync";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const conv = await db.orm.public.Conversation.where({ id }).first();
    if (!conv) {
      return NextResponse.json(
        { error: "Conversa não encontrada" },
        { status: 404 }
      );
    }

    if (conv.externalId && isZernioConfigured()) {
      try {
        await syncZernioMessagesForConversation(conv.id, conv.externalId);
      } catch (err) {
        console.error("[Messages GET] Zernio sync failed:", err);
      }
    }

    const rawMessages = await db.orm.public.Message
      .where({ conversationId: id })
      .orderBy((m) => m.createdAt.asc())
      .all();

    const messages = [...rawMessages].sort((a, b) => {
      const tA = new Date(a.sentAt ?? a.createdAt).getTime();
      const tB = new Date(b.sentAt ?? b.createdAt).getTime();
      return tA - tB;
    });

    return NextResponse.json({ messages });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao buscar mensagens",
      },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const content = String(body.content || "").trim();
    const sender = (body.sender === "bot" ? "bot" : "agent") as "agent" | "bot";
    const type = String(body.type || "text");

    if (!content) {
      return NextResponse.json(
        { error: "Conteúdo da mensagem é obrigatório" },
        { status: 400 }
      );
    }

    const conv = await db.orm.public.Conversation.where({ id }).first();
    if (!conv) {
      return NextResponse.json(
        { error: "Conversa não encontrada" },
        { status: 404 }
      );
    }

    let zernioSent = false;
    let zernioMessageId: string | undefined;
    let zernioError: string | undefined;

    if (conv.externalId && isZernioConfigured()) {
      try {
        const zRes = await sendZernioMessage({
          conversationId: conv.externalId,
          message: content,
        });
        zernioSent = true;
        zernioMessageId = zRes?.data?.id || zRes?.id;
      } catch (err) {
        zernioError =
          err instanceof Error ? err.message : "Falha ao enviar via Zernio";
        console.error("[Messages POST] Zernio send error:", zernioError);
      }
    }

    const now = new Date();
    const savedMessage = await db.orm.public.Message.create({
      conversationId: id,
      externalId: zernioMessageId || null,
      sender,
      content,
      type,
      sentAt: now,
      metadataJson: JSON.stringify({
        sentAt: now.toISOString(),
        zernioSent,
        ...(zernioError ? { zernioError } : {}),
      }),
    });

    await db.orm.public.Conversation.where({ id }).update({
      unreadCount: 0,
      lastMessagePreview: content,
      lastMessageAt: now,
      ...(sender === "agent" ? { automationPaused: true } : {}),
    });

    if (sender === "agent") {
      await db.orm.public.Contact.where({ id: conv.contactId }).update({
        automationPaused: true,
        lastInteraction: new Date(),
      });
    }

    return NextResponse.json(
      {
        message: savedMessage,
        zernioSent,
        ...(zernioError ? { zernioError } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao enviar mensagem",
      },
      { status: 500 }
    );
  }
}
