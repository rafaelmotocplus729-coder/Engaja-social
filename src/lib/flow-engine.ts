import { db } from "@/prisma/db";
import { replyZernioComment, sendZernioMessage, isZernioConfigured } from "@/lib/zernio";
import type { FlowNodeData } from "@/types/engaja";

interface FlowNode {
  id: string;
  data: FlowNodeData;
}

interface FlowEdge {
  id: string;
  source: string;
  target: string;
}

export interface RunFlowInput {
  channel: string;
  triggerType: string;
  incomingText: string;
  conversationId: string;
  externalConversationId?: string | null;
  contactId: string;
  commentId?: string;
}

function safeParseArray<T>(json: string): T[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function runMatchingAutomationFlows(input: RunFlowInput): Promise<{
  matchedFlowId: string | null;
  actionsExecuted: number;
}> {
  const conv = await db.orm.public.Conversation.where({ id: input.conversationId }).first();
  const contact = await db.orm.public.Contact.where({ id: input.contactId }).first();

  if (!conv || !contact || conv.automationPaused || contact.automationPaused) {
    return { matchedFlowId: null, actionsExecuted: 0 };
  }

  const activeFlows = await db.orm.public.AutomationFlow.where({ active: true }).all();
  const textLower = input.incomingText.toLowerCase().trim();

  const matched = activeFlows.find((flow) => {
    const channelOk = flow.channel === input.channel || flow.channel === "multichannel";
    if (!channelOk) return false;

    const triggerOk =
      flow.triggerType === input.triggerType ||
      (input.triggerType === "ig_story_reply" && flow.triggerType === "ig_dm") ||
      (input.triggerType === "ig_dm" && flow.triggerType === "ig_story_reply");

    if (!triggerOk) return false;

    if (!flow.keywords || flow.keywords.length === 0) return true;
    return flow.keywords.some((kw) => kw.trim() && textLower.includes(kw.toLowerCase().trim()));
  });

  if (!matched) {
    return { matchedFlowId: null, actionsExecuted: 0 };
  }

  const nodes = safeParseArray<FlowNode>(matched.nodesJson);
  const edges = safeParseArray<FlowEdge>(matched.edgesJson);

  let actionsExecuted = 0;
  let capturedLead = false;

  // Walk the flow graph BFS starting from trigger node (or first node)
  const triggerNode = nodes.find((n) => n.data?.kind === "trigger") || nodes[0];
  if (!triggerNode) {
    return { matchedFlowId: matched.id, actionsExecuted: 0 };
  }

  const visited = new Set<string>();
  const queue: FlowNode[] = [triggerNode];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    const data = current.data;

    if (data.kind === "trigger" && data.publicReply && input.commentId && isZernioConfigured()) {
      try {
        await replyZernioComment(input.commentId, data.publicReply);
        actionsExecuted++;
      } catch (err) {
        console.error("[FlowEngine] Failed public comment reply:", err);
      }
    }

    if (
      (data.kind === "message" || data.kind === "buttons" || data.kind === "collect") &&
      data.messageText
    ) {
      let sentViaZernio = false;
      if (input.externalConversationId && isZernioConfigured()) {
        try {
          const zernioButtons =
            data.kind === "buttons" && Array.isArray(data.buttons)
              ? data.buttons.map((b) =>
                  b.action === "url"
                    ? { type: "web_url", title: b.label, url: b.value }
                    : { type: "postback", title: b.label, payload: b.value }
                )
              : undefined;

          await sendZernioMessage({
            conversationId: input.externalConversationId,
            message: data.messageText,
            ...(zernioButtons && zernioButtons.length > 0 ? { buttons: zernioButtons } : {}),
          });
          sentViaZernio = true;
        } catch (err) {
          console.error("[FlowEngine] Zernio send failed:", err);
        }
      }

      await db.orm.public.Message.create({
        conversationId: input.conversationId,
        sender: "bot",
        content: data.messageText,
        type: data.kind === "buttons" ? "card" : "text",
        metadataJson: JSON.stringify({
          flowId: matched.id,
          sentViaZernio,
          buttons: data.buttons?.map((b) => ({ label: b.label, url: b.action === "url" ? b.value : undefined })),
        }),
      });

      await db.orm.public.Conversation.where({ id: input.conversationId }).update({
        lastMessagePreview: data.messageText,
      });

      actionsExecuted++;
      if (data.kind === "collect") {
        capturedLead = true;
      }
    }

    if (data.kind === "tag" && data.tagName) {
      const cleanTag = data.tagName.trim().toLowerCase();
      if (cleanTag && !contact.tags.includes(cleanTag)) {
        const nextTags = [...contact.tags, cleanTag];
        await db.orm.public.Contact.where({ id: contact.id }).update({
          tags: nextTags,
        });
        contact.tags = nextTags;
        actionsExecuted++;
      }
    }

    // Enqueue connected next nodes (stop at delay to avoid blocking webhook)
    if (data.kind !== "delay") {
      const nextEdges = edges.filter((e) => e.source === current.id);
      for (const edge of nextEdges) {
        const nextNode = nodes.find((n) => n.id === edge.target);
        if (nextNode && !visited.has(nextNode.id)) {
          queue.push(nextNode);
        }
      }
    }
  }

  await db.orm.public.AutomationFlow.where({ id: matched.id }).update({
    executions: matched.executions + 1,
    leadsCaptured: matched.leadsCaptured + (capturedLead ? 1 : 0),
  });

  return { matchedFlowId: matched.id, actionsExecuted };
}
