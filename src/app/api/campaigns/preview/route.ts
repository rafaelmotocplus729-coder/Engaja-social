import { NextRequest, NextResponse } from "next/server";
import { evaluateCampaignAudience } from "@/lib/campaign-service";
import { isZernioConfigured } from "@/lib/zernio";
import {
  MAX_BROADCAST_RECIPIENTS_PER_RUN,
  SAFE_WINDOW_HOURS,
} from "@/lib/meta-compliance";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      channel?: string;
      status?: string;
      tag?: string;
      search?: string;
      contactIds?: string[];
      cooldownHours?: number;
    };

    const report = await evaluateCampaignAudience({
      channel: body.channel,
      status: body.status,
      tag: body.tag,
      search: body.search,
      contactIds: body.contactIds,
      cooldownHours:
        typeof body.cooldownHours === "number" ? body.cooldownHours : 12,
    });

    return NextResponse.json({
      ...report,
      zernioConfigured: isZernioConfigured(),
      safeWindowHours: SAFE_WINDOW_HOURS,
      maxPerRun: MAX_BROADCAST_RECIPIENTS_PER_RUN,
    });
  } catch (err) {
    console.error("[POST /api/campaigns/preview]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao avaliar elegibilidade da campanha",
      },
      { status: 500 }
    );
  }
}
