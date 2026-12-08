import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await db.orm.public.Contact.where({ id }).first();
    if (!existing) {
      return NextResponse.json({ error: "Contato não encontrado" }, { status: 404 });
    }

    const updated = await db.orm.public.Contact.where({ id }).update({
      ...(body.name !== undefined ? { name: String(body.name) } : {}),
      ...(body.status !== undefined ? { status: String(body.status) } : {}),
      ...(Array.isArray(body.tags) ? { tags: body.tags.map(String) } : {}),
      ...(body.phone !== undefined
        ? { phone: body.phone ? String(body.phone) : null }
        : {}),
      ...(body.email !== undefined
        ? { email: body.email ? String(body.email) : null }
        : {}),
      ...(body.notes !== undefined
        ? { notes: body.notes ? String(body.notes) : null }
        : {}),
      ...(body.automationPaused !== undefined
        ? { automationPaused: Boolean(body.automationPaused) }
        : {}),
      ...(body.leadScore !== undefined
        ? { leadScore: Number(body.leadScore) }
        : {}),
    });

    return NextResponse.json({ contact: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao atualizar contato" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await db.orm.public.Contact.where({ id }).delete();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao excluir contato" },
      { status: 500 }
    );
  }
}
