import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

export async function GET() {
  try {
    const contacts = await db.orm.public.Contact
      .orderBy((c) => c.lastInteraction.desc())
      .all();
    return NextResponse.json({ contacts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao listar contatos" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const created = await db.orm.public.Contact.create({
      name: String(body.name || "Sem nome"),
      handle: String(body.handle || "@contato"),
      avatarUrl: body.avatarUrl ? String(body.avatarUrl) : null,
      phone: body.phone ? String(body.phone) : null,
      email: body.email ? String(body.email) : null,
      channel: String(body.channel || "instagram"),
      externalId: body.externalId ? String(body.externalId) : null,
      status: String(body.status || "lead"),
      tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
      customFieldsJson: body.customFields
        ? JSON.stringify(body.customFields)
        : "{}",
      automationPaused: Boolean(body.automationPaused),
      leadScore: Number(body.leadScore ?? 50),
      notes: body.notes ? String(body.notes) : null,
    });
    return NextResponse.json({ contact: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao criar contato" },
      { status: 500 }
    );
  }
}
