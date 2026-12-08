import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";

interface ExecutionEvent {
  flowId: string;
  flowName: string;
  triggerType: string;
  matchedKeyword: string | null;
  channel: string;
  contactId: string | null;
  contactName: string;
  contactHandle: string;
  conversationId: string | null;
  incomingText: string;
  capturedLead: boolean;
  timestamp: string;
}

interface ClickEvent {
  flowId: string;
  contactId: string | null;
  conversationId: string | null;
  triggerType: string | null;
  url: string;
  timestamp: string;
}

function getPeriodCutoff(period: string | null): Date | null {
  const now = Date.now();
  if (period === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (period === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (period === "90d") return new Date(now - 90 * 24 * 60 * 60 * 1000);
  return null;
}

function safeJsonParse(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filterFlowId = searchParams.get("flowId") || "all";
    const filterChannel = searchParams.get("channel") || "all";
    const filterTrigger = searchParams.get("triggerType") || "all";
    const period = searchParams.get("period") || "30d";
    const cutoff = getPeriodCutoff(period);

    const [flows, webhookLogs, botMessages, conversations, contacts] = await Promise.all([
      db.orm.public.AutomationFlow.orderBy((f) => f.executions.desc()).all(),
      db.orm.public.WebhookLog.orderBy((w) => w.createdAt.desc()).all(),
      db.orm.public.Message.where({ sender: "bot" }).orderBy((m) => m.createdAt.desc()).all(),
      db.orm.public.Conversation.all(),
      db.orm.public.Contact.all(),
    ]);

    const flowMap = new Map(flows.map((f) => [f.id, f]));
    const convMap = new Map(conversations.map((c) => [c.id, c]));
    const contactMap = new Map(contacts.map((c) => [c.id, c]));

    const executions: ExecutionEvent[] = [];
    const clicks: ClickEvent[] = [];

    for (const log of webhookLogs) {
      if (cutoff && log.createdAt < cutoff) continue;
      if (log.eventType === "flow.execution") {
        const p = safeJsonParse(log.payloadJson);
        if (!p || typeof p.flowId !== "string") continue;
        executions.push({
          flowId: p.flowId,
          flowName: typeof p.flowName === "string" ? p.flowName : flowMap.get(p.flowId)?.name || "Fluxo",
          triggerType:
            typeof p.triggerType === "string"
              ? p.triggerType
              : flowMap.get(p.flowId)?.triggerType || "ig_dm",
          matchedKeyword: typeof p.matchedKeyword === "string" ? p.matchedKeyword : null,
          channel: typeof p.channel === "string" ? p.channel : log.channel,
          contactId: typeof p.contactId === "string" ? p.contactId : null,
          contactName: typeof p.contactName === "string" ? p.contactName : "Contato",
          contactHandle: typeof p.contactHandle === "string" ? p.contactHandle : "@contato",
          conversationId: typeof p.conversationId === "string" ? p.conversationId : null,
          incomingText: typeof p.incomingText === "string" ? p.incomingText : "",
          capturedLead: Boolean(p.capturedLead),
          timestamp:
            typeof p.executedAt === "string" ? p.executedAt : log.createdAt.toISOString(),
        });
      } else if (log.eventType === "flow.link_click") {
        const p = safeJsonParse(log.payloadJson);
        if (!p || typeof p.flowId !== "string") continue;
        clicks.push({
          flowId: p.flowId,
          contactId: typeof p.contactId === "string" ? p.contactId : null,
          conversationId: typeof p.conversationId === "string" ? p.conversationId : null,
          triggerType: typeof p.triggerType === "string" ? p.triggerType : null,
          url: typeof p.url === "string" ? p.url : "",
          timestamp:
            typeof p.clickedAt === "string" ? p.clickedAt : log.createdAt.toISOString(),
        });
      }
    }

    // Backfill historical executions from bot messages with metadataJson.flowId if not already logged
    const loggedKeys = new Set(
      executions.map((e) => `${e.flowId}:${e.conversationId || ""}:${e.timestamp.slice(0, 16)}`)
    );

    for (const msg of botMessages) {
      const msgDate = msg.sentAt ?? msg.createdAt;
      if (cutoff && msgDate < cutoff) continue;
      const meta = safeJsonParse(msg.metadataJson);
      if (!meta || typeof meta.flowId !== "string") continue;

      const flow = flowMap.get(meta.flowId);
      const conv = convMap.get(msg.conversationId);
      const contact = conv ? contactMap.get(conv.contactId) : undefined;
      const ts = msgDate.toISOString();
      const key = `${meta.flowId}:${msg.conversationId}:${ts.slice(0, 16)}`;
      if (loggedKeys.has(key)) continue;
      loggedKeys.add(key);

      executions.push({
        flowId: meta.flowId,
        flowName:
          typeof meta.flowName === "string"
            ? meta.flowName
            : flow?.name || "Fluxo",
        triggerType:
          typeof meta.triggerType === "string"
            ? meta.triggerType
            : flow?.triggerType || "ig_dm",
        matchedKeyword: null,
        channel:
          typeof meta.channel === "string"
            ? meta.channel
            : conv?.channel || flow?.channel || "instagram",
        contactId: contact?.id || null,
        contactName: contact?.name || "Contato",
        contactHandle: contact?.handle || "@contato",
        conversationId: msg.conversationId,
        incomingText: "",
        capturedLead: false,
        timestamp: ts,
      });
    }

    const matchesFilters = (item: {
      flowId: string;
      channel?: string;
      triggerType?: string | null;
    }) => {
      if (filterFlowId !== "all" && item.flowId !== filterFlowId) return false;
      const flow = flowMap.get(item.flowId);
      const ch = item.channel || flow?.channel || "instagram";
      const trig = item.triggerType || flow?.triggerType || "ig_dm";
      if (filterChannel !== "all" && ch !== filterChannel) return false;
      if (filterTrigger !== "all" && trig !== filterTrigger) return false;
      return true;
    };

    const filteredExecutions = executions.filter(matchesFilters);
    const filteredClicks = clicks.filter((c) => {
      const flow = flowMap.get(c.flowId);
      return matchesFilters({
        flowId: c.flowId,
        channel: flow?.channel,
        triggerType: c.triggerType || flow?.triggerType,
      });
    });

    // Aggregate per flow (campaign)
    const flowAnalytics = flows
      .filter((f) => {
        if (filterFlowId !== "all" && f.id !== filterFlowId) return false;
        if (filterChannel !== "all" && f.channel !== filterChannel) return false;
        if (filterTrigger !== "all" && f.triggerType !== filterTrigger) return false;
        return true;
      })
      .map((f) => {
        const flowExecs = filteredExecutions.filter((e) => e.flowId === f.id);
        const flowClicks = filteredClicks.filter((c) => c.flowId === f.id);
        const execCount = Math.max(flowExecs.length, period === "all" ? f.executions : flowExecs.length);
        const clickCount = Math.max(flowClicks.length, period === "all" ? f.linkClicks : flowClicks.length);
        const ctr = execCount > 0 ? Number(((clickCount / execCount) * 100).toFixed(1)) : 0;
        const leadsCount = f.leadsCaptured;
        const conversionRate =
          execCount > 0 ? Number(((leadsCount / execCount) * 100).toFixed(1)) : 0;
        const uniqueContacts = new Set(
          flowExecs.map((e) => e.contactId || e.contactHandle).filter(Boolean)
        ).size;

        return {
          id: f.id,
          name: f.name,
          channel: f.channel,
          triggerType: f.triggerType,
          active: f.active,
          executions: execCount,
          uniqueUsers: uniqueContacts || execCount,
          clicks: clickCount,
          ctr,
          leads: leadsCount,
          conversionRate,
          keywords: f.keywords,
        };
      });

    // Summary totals
    const totalExecutions = flowAnalytics.reduce((s, f) => s + f.executions, 0);
    const totalClicks = flowAnalytics.reduce((s, f) => s + f.clicks, 0);
    const totalLeads = flowAnalytics.reduce((s, f) => s + f.leads, 0);
    const uniqueUsers = new Set(
      filteredExecutions.map((e) => e.contactId || e.contactHandle).filter(Boolean)
    ).size;
    const overallCtr =
      totalExecutions > 0 ? Number(((totalClicks / totalExecutions) * 100).toFixed(1)) : 0;
    const overallConversion =
      totalExecutions > 0 ? Number(((totalLeads / totalExecutions) * 100).toFixed(1)) : 0;

    // Breakdown by origin (triggerType)
    const originCounts = new Map<string, number>();
    for (const ex of filteredExecutions) {
      originCounts.set(ex.triggerType, (originCounts.get(ex.triggerType) || 0) + 1);
    }
    if (originCounts.size === 0) {
      for (const fa of flowAnalytics) {
        if (fa.executions > 0) {
          originCounts.set(
            fa.triggerType,
            (originCounts.get(fa.triggerType) || 0) + fa.executions
          );
        }
      }
    }
    const originTotal = Array.from(originCounts.values()).reduce((a, b) => a + b, 0) || 1;
    const originBreakdown = Array.from(originCounts.entries())
      .map(([triggerType, count]) => ({
        triggerType,
        count,
        percent: Number(((count / originTotal) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count);

    // Breakdown by channel
    const channelCounts = new Map<string, number>();
    for (const ex of filteredExecutions) {
      channelCounts.set(ex.channel, (channelCounts.get(ex.channel) || 0) + 1);
    }
    if (channelCounts.size === 0) {
      for (const fa of flowAnalytics) {
        if (fa.executions > 0) {
          channelCounts.set(fa.channel, (channelCounts.get(fa.channel) || 0) + fa.executions);
        }
      }
    }
    const channelTotal = Array.from(channelCounts.values()).reduce((a, b) => a + b, 0) || 1;
    const channelBreakdown = Array.from(channelCounts.entries())
      .map(([channel, count]) => ({
        channel,
        count,
        percent: Number(((count / channelTotal) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count);

    // Keyword breakdown
    const keywordCounts = new Map<string, number>();
    for (const ex of filteredExecutions) {
      if (ex.matchedKeyword) {
        const kw = ex.matchedKeyword.toUpperCase();
        keywordCounts.set(kw, (keywordCounts.get(kw) || 0) + 1);
      }
    }
    const keywordBreakdown = Array.from(keywordCounts.entries())
      .map(([keyword, count]) => ({ keyword, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Participants list (with click status)
    const clickedContactFlowSet = new Set(
      filteredClicks.map((c) => `${c.flowId}:${c.contactId || ""}`)
    );
    const participants = filteredExecutions.slice(0, 50).map((ex) => ({
      contactId: ex.contactId,
      contactName: ex.contactName,
      contactHandle: ex.contactHandle,
      channel: ex.channel,
      triggerType: ex.triggerType,
      flowId: ex.flowId,
      flowName: ex.flowName,
      keyword: ex.matchedKeyword,
      clicked: ex.contactId
        ? clickedContactFlowSet.has(`${ex.flowId}:${ex.contactId}`)
        : false,
      timestamp: ex.timestamp,
    }));

    return NextResponse.json({
      summary: {
        totalExecutions,
        uniqueUsers: uniqueUsers || totalExecutions,
        totalClicks,
        ctr: overallCtr,
        totalLeads,
        conversionRate: overallConversion,
      },
      flows: flows.map((f) => ({ id: f.id, name: f.name, channel: f.channel, triggerType: f.triggerType })),
      flowAnalytics,
      originBreakdown,
      channelBreakdown,
      keywordBreakdown,
      participants,
    });
  } catch (err) {
    console.error("[GET /api/analytics]", err);
    return NextResponse.json(
      { error: "Erro ao carregar análises de campanhas" },
      { status: 500 }
    );
  }
}
