import { after, NextRequest, NextResponse } from "next/server";
import {
  handleScheduledFlowRelay,
  processDueScheduledFlowSteps,
} from "@/lib/flow-engine";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      stepId?: string;
    };

    if (body.stepId) {
      const stepId = body.stepId;
      after(async () => {
        try {
          await handleScheduledFlowRelay(stepId);
        } catch (err) {
          console.error("[ScheduledFlows] Relay error:", err);
        }
      });
      return NextResponse.json({ accepted: true, stepId });
    }

    const result = await processDueScheduledFlowSteps();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[ScheduledFlows] POST error:", err);
    return NextResponse.json(
      { error: "Failed to process scheduled flows" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const result = await processDueScheduledFlowSteps();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[ScheduledFlows] GET error:", err);
    return NextResponse.json(
      { error: "Failed to process scheduled flows" },
      { status: 500 }
    );
  }
}
