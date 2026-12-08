import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await db.orm.public.AutomationFlow.where({ id }).first();
    if (!existing) {
      return NextResponse.json({ error: "Fluxo não encontrado" }, { status: 404 });
    }

    const updated = await db.orm.public.AutomationFlow.where({ id }).update({
      ...(body.name !== undefined ? { name: String(body.name) } : {}),
      ...(body.description !== undefined
        ? { description: body.description ? String(body.description) : null }
        : {}),
      ...(body.channel !== undefined ? { channel: String(body.channel) } : {}),
      ...(body.triggerType !== undefined
        ? { triggerType: String(body.triggerType) }
        : {}),
      ...(Array.isArray(body.keywords)
        ? { keywords: body.keywords.map(String) }
        : {}),
      ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
      ...(body.nodes !== undefined
        ? { nodesJson: JSON.stringify(body.nodes) }
        : {}),
      ...(body.edges !== undefined
        ? { edgesJson: JSON.stringify(body.edges) }
        : {}),
    });

    return NextResponse.json({ flow: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao atualizar fluxo" },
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
    await db.orm.public.AutomationFlow.where({ id }).delete();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao excluir fluxo" },
      { status: 500 }
    );
  }
}
