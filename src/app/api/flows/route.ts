import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import { INITIAL_FLOWS } from "@/lib/mock-data";

export async function GET() {
  try {
    let flows = await db.orm.public.AutomationFlow
      .orderBy((f) => f.updatedAt.desc())
      .all();

    if (flows.length === 0) {
      for (const f of INITIAL_FLOWS) {
        await db.orm.public.AutomationFlow.create({
          name: f.name,
          description: f.description,
          channel: f.channel,
          triggerType: f.triggerType,
          keywords: f.keywords,
          active: f.active,
          executions: f.executions,
          linkClicks: f.linkClicks,
          leadsCaptured: f.leadsCaptured,
          nodesJson: JSON.stringify(f.nodes),
          edgesJson: JSON.stringify(f.edges),
        });
      }
      flows = await db.orm.public.AutomationFlow
        .orderBy((f) => f.updatedAt.desc())
        .all();
    }

    return NextResponse.json({ flows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao listar fluxos" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const created = await db.orm.public.AutomationFlow.create({
      name: String(body.name || "Novo Fluxo"),
      description: body.description ? String(body.description) : null,
      channel: String(body.channel || "instagram"),
      triggerType: String(body.triggerType || "ig_comment"),
      keywords: Array.isArray(body.keywords) ? body.keywords.map(String) : [],
      active: Boolean(body.active),
      executions: Number(body.executions || 0),
      linkClicks: Number(body.linkClicks || 0),
      leadsCaptured: Number(body.leadsCaptured || 0),
      nodesJson:
        typeof body.nodesJson === "string"
          ? body.nodesJson
          : JSON.stringify(body.nodes || []),
      edgesJson:
        typeof body.edgesJson === "string"
          ? body.edgesJson
          : JSON.stringify(body.edges || []),
    });

    return NextResponse.json({ flow: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao criar fluxo" },
      { status: 500 }
    );
  }
}
