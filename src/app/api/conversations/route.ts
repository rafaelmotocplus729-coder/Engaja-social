import { NextResponse } from "next/server";
import { db } from "@/prisma/db";

export async function GET() {
  try {
    const conversations = await db.orm.public.Conversation
      .include("messages", (m) => m.orderBy((msg) => msg.createdAt.asc()))
      .orderBy((c) => c.updatedAt.desc())
      .all();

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
