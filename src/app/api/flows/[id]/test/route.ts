import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import { executeFlowGraph } from "@/lib/flow-engine";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const flow = await db.orm.public.AutomationFlow.where({ id }).first();
    if (!flow) {
      return NextResponse.json(
        { ok: false, error: "Fluxo não encontrado" },
        { status: 404 }
      );
    }

    const nodesJson = Array.isArray(body.nodes)
      ? JSON.stringify(body.nodes)
      : flow.nodesJson;
    const edgesJson = Array.isArray(body.edges)
      ? JSON.stringify(body.edges)
      : flow.edgesJson;

    const messageText =
      typeof body.messageText === "string" && body.messageText.trim()
        ? body.messageText.trim()
        : flow.keywords?.[0] || "Olá, quero saber mais!";
    const contactName =
      typeof body.contactName === "string" && body.contactName.trim()
        ? body.contactName.trim()
        : "Lead Teste";
    const dryRun = body.dryRun !== false;
    const incrementMetrics = body.incrementMetrics === true;
    const executeWebhooks = body.executeWebhooks !== false;

    const handle = `@${contactName.toLowerCase().replace(/\s+/g, "_")}`;

    const result = await executeFlowGraph({
      flow: {
        ...flow,
        nodesJson,
        edgesJson,
      },
      channel: flow.channel === "multichannel" ? "instagram" : flow.channel,
      incomingText: messageText,
      contact: {
        name: contactName,
        handle,
        tags: [flow.channel === "multichannel" ? "instagram" : flow.channel],
        phone: null,
        email: null,
        customFields: {},
      },
      options: {
        dryRun,
        executeWebhooksInDryRun: executeWebhooks,
        incrementMetrics,
      },
    });

    return NextResponse.json({
      ok: true,
      flowName: result.flowName,
      actionsExecuted: result.actionsExecuted,
      dryRun,
      trace: result.trace,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao testar fluxo",
      },
      { status: 500 }
    );
  }
}
