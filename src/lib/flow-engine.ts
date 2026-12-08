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

export interface FlowTraceEntry {
  nodeId: string;
  label: string;
  kind: string;
  status: "ok" | "skipped" | "error";
  detail: string;
}

export interface RunFlowInput {
  channel: string;
  triggerType: string;
  incomingText: string;
  conversationId: string;
  externalConversationId?: string | null;
  contactId: string;
  commentId?: string;
  postId?: string;
}

export interface ExecuteFlowOptions {
  dryRun?: boolean;
  executeWebhooksInDryRun?: boolean;
  incrementMetrics?: boolean;
}

function safeParseArray<T>(json: string): T[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface TemplateVars {
  contactName: string;
  contactHandle: string;
  contactChannel: string;
  message: string;
}

function normalizeButtonUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, "https://");
  }
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

function getPublicHttpsBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit && explicit.startsWith("https://") && !explicit.includes("localhost")) {
    return explicit.replace(/\/+$/, "");
  }
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodHost && !prodHost.includes("localhost")) {
    return `https://${prodHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }
  const vercelHost = process.env.VERCEL_URL?.trim();
  if (vercelHost && !vercelHost.includes("localhost")) {
    return `https://${vercelHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }
  return "https://engaja-social-sigma.vercel.app";
}

function buildTrackedButtonUrl(params: {
  rawUrl: string;
  flowId: string;
  contactId?: string;
  conversationId?: string | null;
  triggerType?: string;
  channel: string;
}): string {
  const targetUrl = normalizeButtonUrl(params.rawUrl);
  if (!targetUrl) return "";
  const base = getPublicHttpsBaseUrl();
  const qs = new URLSearchParams({
    f: params.flowId,
    u: targetUrl,
    ch: params.channel,
  });
  if (params.contactId) qs.set("c", params.contactId);
  if (params.conversationId) qs.set("v", params.conversationId);
  if (params.triggerType) qs.set("t", params.triggerType);
  return `${base}/api/track/click?${qs.toString()}`;
}

function interpolateTemplate(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{\{\s*contact\.name\s*\}\}/gi, vars.contactName)
    .replace(/\{\{\s*contact\.handle\s*\}\}/gi, vars.contactHandle)
    .replace(/\{\{\s*contact\.channel\s*\}\}/gi, vars.contactChannel)
    .replace(/\{\{\s*message\s*\}\}/gi, vars.message);
}

async function generateAiAgentReply(
  aiPrompt: string,
  incomingText: string,
  contactName: string
): Promise<{ reply: string; provider: string }> {
  const systemPrompt = aiPrompt.trim() || "Você é um assistente prestativo de atendimento.";
  const userMessage = incomingText.trim() || "Olá!";

  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: `${systemPrompt}\nContato: ${contactName}` },
            { role: "user", content: userMessage },
          ],
          max_tokens: 300,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content?.trim();
        if (content) return { reply: content, provider: "openai" };
      }
    } catch (err) {
      console.error("[FlowEngine] OpenAI error:", err);
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Instruções do agente: ${systemPrompt}\nNome do contato: ${contactName}\nMensagem recebida: ${userMessage}\nResponda de forma natural, curta e objetiva em português:`,
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const content = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (content) return { reply: content, provider: "gemini" };
      }
    } catch (err) {
      console.error("[FlowEngine] Gemini error:", err);
    }
  }

  // Fallback contextual estruturado quando não há chave de LLM configurada
  const shortPrompt = systemPrompt.length > 90 ? `${systemPrompt.slice(0, 90)}...` : systemPrompt;
  return {
    reply: `Olá, ${contactName}! Recebi sua mensagem ("${userMessage.slice(0, 60)}"). Com base no nosso atendimento (${shortPrompt}), já vou te ajudar com os próximos passos!`,
    provider: "structured-fallback",
  };
}

export async function executeFlowGraph(params: {
  flow: {
    id: string;
    name: string;
    triggerType?: string;
    nodesJson: string;
    edgesJson: string;
    executions: number;
    leadsCaptured: number;
  };
  channel: string;
  triggerType?: string;
  matchedKeyword?: string | null;
  incomingText: string;
  conversationId?: string | null;
  externalConversationId?: string | null;
  commentId?: string;
  contact: {
    id?: string;
    name: string;
    handle: string;
    tags: string[];
  };
  options?: ExecuteFlowOptions;
}): Promise<{
  matchedFlowId: string;
  flowName: string;
  actionsExecuted: number;
  trace: FlowTraceEntry[];
}> {
  const {
    flow,
    channel,
    triggerType,
    matchedKeyword,
    incomingText,
    conversationId,
    externalConversationId,
    commentId,
    contact,
  } = params;
  const resolvedTriggerType = triggerType || flow.triggerType || "ig_dm";
  const dryRun = params.options?.dryRun ?? false;
  const executeWebhooksInDryRun = params.options?.executeWebhooksInDryRun ?? true;
  const incrementMetrics = params.options?.incrementMetrics ?? !dryRun;

  const nodes = safeParseArray<FlowNode>(flow.nodesJson);
  const edges = safeParseArray<FlowEdge>(flow.edgesJson);
  const trace: FlowTraceEntry[] = [];

  let actionsExecuted = 0;
  let capturedLead = false;

  const triggerNode = nodes.find((n) => n.data?.kind === "trigger") || nodes[0];
  if (!triggerNode) {
    return { matchedFlowId: flow.id, flowName: flow.name, actionsExecuted: 0, trace };
  }

  const vars: TemplateVars = {
    contactName: contact.name,
    contactHandle: contact.handle,
    contactChannel: channel,
    message: incomingText,
  };

  const visited = new Set<string>();
  const queue: FlowNode[] = [triggerNode];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    const data = current.data;
    const label = data?.label || current.id;
    const kind = data?.kind || "unknown";

    if (kind === "trigger") {
      const variations = Array.isArray(data.publicReplies)
        ? data.publicReplies.map((s) => s.trim()).filter(Boolean)
        : [];
      const chosenReplyTemplate =
        variations.length > 0
          ? variations[Math.floor(Math.random() * variations.length)]
          : data.publicReply;

      if (chosenReplyTemplate && commentId) {
        const replyText = interpolateTemplate(chosenReplyTemplate, vars);
        if (dryRun) {
          actionsExecuted++;
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail: `[Dry-run] Responderia comentário público: "${replyText}"`,
          });
        } else if (isZernioConfigured()) {
          try {
            await replyZernioComment(commentId, replyText);
            actionsExecuted++;
            trace.push({
              nodeId: current.id,
              label,
              kind,
              status: "ok",
              detail: `Comentário público respondido: "${replyText}"`,
            });
          } catch (err) {
            console.error("[FlowEngine] Failed public comment reply:", err);
            trace.push({
              nodeId: current.id,
              label,
              kind,
              status: "error",
              detail: err instanceof Error ? err.message : "Erro ao responder comentário",
            });
          }
        } else {
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "skipped",
            detail: "Zernio não configurado para resposta pública",
          });
        }
      } else {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: `Gatilho acionado (${channel})`,
        });
      }
    } else if (kind === "message" || kind === "buttons" || kind === "collect") {
      if (!data.messageText) {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "skipped",
          detail: "Nó sem texto de mensagem configurado",
        });
      } else {
        const messageText = interpolateTemplate(data.messageText, vars);
        const resolvedButtons =
          kind === "buttons" && Array.isArray(data.buttons)
            ? data.buttons.slice(0, 3).map((b) => {
                const interpolated =
                  b.action === "url" ? interpolateTemplate(b.value || "", vars) : b.value;
                return {
                  ...b,
                  value:
                    b.action === "url" && !dryRun
                      ? buildTrackedButtonUrl({
                          rawUrl: interpolated,
                          flowId: flow.id,
                          contactId: contact.id,
                          conversationId,
                          triggerType: resolvedTriggerType,
                          channel,
                        })
                      : b.action === "url"
                      ? normalizeButtonUrl(interpolated)
                      : interpolated,
                  rawTargetUrl:
                    b.action === "url" ? normalizeButtonUrl(interpolated) : undefined,
                };
              })
            : [];

        if (dryRun) {
          actionsExecuted++;
          if (kind === "collect") capturedLead = true;
          const btnSummary =
            resolvedButtons.length > 0
              ? ` | Botões: ${resolvedButtons.map((b) => `${b.label} (${b.action === "url" ? b.value : "reply"})`).join(", ")}`
              : "";
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail: `[Dry-run] Enviaria: "${messageText}"${btnSummary}`,
          });
        } else {
          let sentViaZernio = false;
          if (externalConversationId && isZernioConfigured()) {
            const validZernioButtons = resolvedButtons.filter((b) =>
              b.action === "url" ? Boolean(b.value) : Boolean(b.label || b.value)
            );
            const zernioButtons =
              validZernioButtons.length > 0
                ? validZernioButtons.map((b) =>
                    b.action === "url"
                      ? {
                          type: "url",
                          title: (b.label || "Ver Detalhes").trim().slice(0, 20),
                          url: b.value,
                        }
                      : {
                          type: "postback",
                          title: (b.label || "Responder").trim().slice(0, 20),
                          payload: b.value || b.label || "REPLY",
                        }
                  )
                : undefined;

            const zernioMessageText =
              zernioButtons && zernioButtons.length > 0
                ? messageText.slice(0, 640)
                : messageText;

            try {
              await sendZernioMessage({
                conversationId: externalConversationId,
                message: zernioMessageText,
                ...(zernioButtons && zernioButtons.length > 0 ? { buttons: zernioButtons } : {}),
              });
              sentViaZernio = true;
            } catch (err) {
              console.error("[FlowEngine] Zernio send failed:", err);
              if (resolvedButtons.length > 0) {
                const fallbackLines = resolvedButtons
                  .map((b) =>
                    b.action === "url" && b.value
                      ? `${b.label}: ${b.value}`
                      : b.label
                  )
                  .join("\n");
                try {
                  await sendZernioMessage({
                    conversationId: externalConversationId,
                    message: `${messageText}\n\n${fallbackLines}`,
                  });
                  sentViaZernio = true;
                } catch (fallbackErr) {
                  console.error("[FlowEngine] Zernio fallback send failed:", fallbackErr);
                }
              }
            }
          }

          if (conversationId) {
            const now = new Date();
            await db.orm.public.Message.create({
              conversationId,
              sender: "bot",
              content: messageText,
              type: kind === "buttons" ? "card" : "text",
              sentAt: now,
              metadataJson: JSON.stringify({
                flowId: flow.id,
                flowName: flow.name,
                triggerType: resolvedTriggerType,
                channel,
                sentViaZernio,
                buttons: resolvedButtons.map((b) => ({
                  label: b.label,
                  url: b.action === "url" ? b.rawTargetUrl || b.value : undefined,
                })),
              }),
            });

            await db.orm.public.Conversation.where({ id: conversationId }).update({
              lastMessagePreview: messageText,
              lastMessageAt: now,
            });
          }

          actionsExecuted++;
          if (kind === "collect") capturedLead = true;
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail: sentViaZernio
              ? `Enviado via Zernio e salvo: "${messageText}"`
              : `Salvo na conversa local: "${messageText}"`,
          });
        }
      }
    } else if (kind === "ai_agent") {
      const prompt = interpolateTemplate(data.aiPrompt || "", vars);
      const { reply, provider } = await generateAiAgentReply(prompt, incomingText, contact.name);

      if (dryRun) {
        actionsExecuted++;
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: `[Dry-run | ${provider}] Resposta IA: "${reply}"`,
        });
      } else {
        let sentViaZernio = false;
        if (externalConversationId && isZernioConfigured()) {
          try {
            await sendZernioMessage({
              conversationId: externalConversationId,
              message: reply,
            });
            sentViaZernio = true;
          } catch (err) {
            console.error("[FlowEngine] Zernio AI reply send failed:", err);
          }
        }

        if (conversationId) {
          const now = new Date();
          await db.orm.public.Message.create({
            conversationId,
            sender: "bot",
            content: reply,
            type: "text",
            sentAt: now,
            metadataJson: JSON.stringify({
              flowId: flow.id,
              aiProvider: provider,
              sentViaZernio,
            }),
          });

          await db.orm.public.Conversation.where({ id: conversationId }).update({
            lastMessagePreview: reply,
            lastMessageAt: now,
          });
        }

        actionsExecuted++;
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: `Resposta IA (${provider}): "${reply}"`,
        });
      }
    } else if (kind === "webhook") {
      const rawUrl = typeof data.webhookUrl === "string" ? data.webhookUrl.trim() : "";
      if (!rawUrl) {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "skipped",
          detail: "URL do webhook não configurada",
        });
      } else if (dryRun && !executeWebhooksInDryRun) {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "skipped",
          detail: `[Dry-run] Chamaria webhook ${rawUrl}`,
        });
      } else {
        const targetUrl = interpolateTemplate(rawUrl, vars);
        const method = String(data.webhookMethod || "POST").toUpperCase();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };

        if (typeof data.webhookHeaders === "string" && data.webhookHeaders.trim()) {
          try {
            const parsedHeaders = JSON.parse(data.webhookHeaders) as Record<string, unknown>;
            for (const [k, v] of Object.entries(parsedHeaders)) {
              if (typeof v === "string") {
                headers[k] = interpolateTemplate(v, vars);
              }
            }
          } catch {
            // ignore invalid custom headers JSON
          }
        } else if (data.webhookHeaders && typeof data.webhookHeaders === "object") {
          for (const [k, v] of Object.entries(data.webhookHeaders as Record<string, unknown>)) {
            if (typeof v === "string") {
              headers[k] = interpolateTemplate(v, vars);
            }
          }
        }

        let bodyStr: string | undefined;
        if (method !== "GET" && method !== "HEAD") {
          const customBody =
            typeof data.webhookBody === "string" && data.webhookBody.trim()
              ? data.webhookBody
              : typeof data.webhookPayload === "string" && data.webhookPayload.trim()
              ? data.webhookPayload
              : null;
          if (customBody) {
            bodyStr = interpolateTemplate(customBody, vars);
          } else {
            bodyStr = JSON.stringify({
              event: "engaja_flow_webhook",
              flowId: flow.id,
              flowName: flow.name,
              contact: {
                id: contact.id ?? null,
                name: contact.name,
                handle: contact.handle,
                channel,
              },
              message: incomingText,
              timestamp: new Date().toISOString(),
            });
          }
        }

        try {
          const res = await fetch(targetUrl, {
            method,
            headers,
            ...(bodyStr !== undefined ? { body: bodyStr } : {}),
            signal: AbortSignal.timeout(10000),
          });
          actionsExecuted++;
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: res.ok ? "ok" : "error",
            detail: `${method} ${targetUrl} -> HTTP ${res.status}`,
          });
        } catch (err) {
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "error",
            detail: `${method} ${targetUrl} falhou: ${err instanceof Error ? err.message : "Erro de rede"}`,
          });
        }
      }
    } else if (kind === "tag") {
      if (data.tagName) {
        const cleanTag = data.tagName.trim().toLowerCase();
        if (cleanTag) {
          if (!dryRun && contact.id && !contact.tags.includes(cleanTag)) {
            const nextTags = [...contact.tags, cleanTag];
            await db.orm.public.Contact.where({ id: contact.id }).update({
              tags: nextTags,
            });
            contact.tags = nextTags;
          }
          actionsExecuted++;
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail: dryRun
              ? `[Dry-run] Aplicaria tag "${cleanTag}"`
              : `Tag "${cleanTag}" aplicada ao contato`,
          });
        }
      } else {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "skipped",
          detail: "Nenhuma tag configurada",
        });
      }
    } else if (kind === "condition") {
      const field = data.conditionField || "has_tag";
      const val = (data.conditionValue || "").trim().toLowerCase();
      let passed = true;
      if (field === "has_tag" && val) {
        passed = contact.tags.some((t) => t.toLowerCase() === val);
      } else if (field === "channel_equals" && val) {
        passed = channel.toLowerCase() === val;
      } else if (field === "message_contains" && val) {
        passed = incomingText.toLowerCase().includes(val);
      }
      trace.push({
        nodeId: current.id,
        label,
        kind,
        status: passed ? "ok" : "skipped",
        detail: passed
          ? `Condição atendida (${field} = "${val}")`
          : `Condição não atendida (${field} = "${val}") — fluxo encerrado neste ramo`,
      });
      if (!passed) {
        continue;
      }
    } else if (kind === "delay") {
      const secs = typeof data.delaySeconds === "number" ? data.delaySeconds : 0;
      const mins = data.delayMinutes ?? 1;
      if (secs > 0 && secs <= 15) {
        if (!dryRun) {
          await new Promise((resolve) => setTimeout(resolve, secs * 1000));
        }
        actionsExecuted++;
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: dryRun
            ? `[Dry-run] Aguardaria ${secs}s (simulação de digitação)`
            : `Aguardou ${secs}s antes da próxima mensagem`,
        });
      } else {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: dryRun ? "ok" : "skipped",
          detail: dryRun
            ? `[Dry-run] Aguardaria ${mins} min`
            : `Pausa de ${mins} min (execução assíncrona encerrada neste ponto)`,
        });
      }
    } else {
      trace.push({
        nodeId: current.id,
        label,
        kind,
        status: "ok",
        detail: `Nó ${kind} processado`,
      });
    }

    // Enqueue connected next nodes (in live mode, stop only at long minute-based delay)
    const isLongDelay = kind === "delay" && !(typeof data.delaySeconds === "number" && data.delaySeconds > 0 && data.delaySeconds <= 15);
    if (!isLongDelay || dryRun) {
      const nextEdges = edges.filter((e) => e.source === current.id);
      for (const edge of nextEdges) {
        const nextNode = nodes.find((n) => n.id === edge.target);
        if (nextNode && !visited.has(nextNode.id)) {
          queue.push(nextNode);
        }
      }
    }
  }

  if (incrementMetrics) {
    await db.orm.public.AutomationFlow.where({ id: flow.id }).update({
      executions: flow.executions + 1,
      leadsCaptured: flow.leadsCaptured + (capturedLead ? 1 : 0),
    });
  }

  if (!dryRun) {
    try {
      await db.orm.public.WebhookLog.create({
        channel,
        eventType: "flow.execution",
        payloadJson: JSON.stringify({
          flowId: flow.id,
          flowName: flow.name,
          triggerType: resolvedTriggerType,
          matchedKeyword: matchedKeyword || null,
          channel,
          contactId: contact.id || null,
          contactName: contact.name,
          contactHandle: contact.handle,
          conversationId: conversationId || null,
          incomingText: incomingText.slice(0, 200),
          actionsExecuted,
          capturedLead,
          executedAt: new Date().toISOString(),
        }),
        processed: true,
      });
    } catch (err) {
      console.error("[FlowEngine] Failed to log flow execution:", err);
    }
  }

  return {
    matchedFlowId: flow.id,
    flowName: flow.name,
    actionsExecuted,
    trace,
  };
}

export async function runMatchingAutomationFlows(input: RunFlowInput): Promise<{
  matchedFlowId: string | null;
  actionsExecuted: number;
  trace: FlowTraceEntry[];
}> {
  const conv = await db.orm.public.Conversation.where({ id: input.conversationId }).first();
  const contact = await db.orm.public.Contact.where({ id: input.contactId }).first();

  if (!conv || !contact || conv.automationPaused || contact.automationPaused) {
    return { matchedFlowId: null, actionsExecuted: 0, trace: [] };
  }

  const activeFlows = await db.orm.public.AutomationFlow.where({ active: true }).all();
  const textLower = input.incomingText.toLowerCase().trim();

  const matchesFlowRules = (flow: (typeof activeFlows)[number]) => {
    const channelOk = flow.channel === input.channel || flow.channel === "multichannel";
    if (!channelOk) return false;

    const nodes = safeParseArray<FlowNode>(flow.nodesJson);
    const triggerNode = nodes.find((n) => n.data?.kind === "trigger") || nodes[0];
    const tData = triggerNode?.data;

    // 1. Specific Post / Video targeting for comments
    if (tData?.targetMode === "specific" && tData.targetPostId) {
      if (!input.postId || input.postId !== tData.targetPostId) {
        return false;
      }
    }

    // 2. Negative / exclude keywords (ManyChat style)
    const excludeList = Array.isArray(tData?.excludeKeywords)
      ? tData.excludeKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean)
      : [];
    if (excludeList.some((ex) => textLower.includes(ex))) {
      return false;
    }

    // 3. Keyword match mode ("any" | "contains" | "exact" | "starts_with")
    const matchMode = tData?.matchMode || "contains";
    if (matchMode === "any") return true;

    const kws = (
      Array.isArray(tData?.keywords) && tData.keywords.length > 0
        ? tData.keywords
        : flow.keywords || []
    )
      .map((kw) => kw.trim().toLowerCase())
      .filter(Boolean);

    if (kws.length === 0) return true;

    if (matchMode === "exact") {
      return kws.some((kw) => textLower === kw);
    }
    if (matchMode === "starts_with") {
      return kws.some((kw) => textLower.startsWith(kw));
    }
    return kws.some((kw) => textLower.includes(kw));
  };

  // Prioritize specific-post flows over "all posts" flows
  const orderedFlows = [...activeFlows].sort((a, b) => {
    const aNodes = safeParseArray<FlowNode>(a.nodesJson);
    const bNodes = safeParseArray<FlowNode>(b.nodesJson);
    const aSpec = (aNodes.find((n) => n.data?.kind === "trigger")?.data?.targetMode === "specific") ? 1 : 0;
    const bSpec = (bNodes.find((n) => n.data?.kind === "trigger")?.data?.targetMode === "specific") ? 1 : 0;
    return bSpec - aSpec;
  });

  const matched =
    orderedFlows.find(
      (flow) => flow.triggerType === input.triggerType && matchesFlowRules(flow)
    ) ||
    orderedFlows.find((flow) => {
      const fallbackTriggerOk =
        (input.triggerType === "ig_story_reply" && flow.triggerType === "ig_dm") ||
        (input.triggerType === "ig_dm" && flow.triggerType === "ig_story_reply");
      return fallbackTriggerOk && matchesFlowRules(flow);
    });

  if (!matched) {
    return { matchedFlowId: null, actionsExecuted: 0, trace: [] };
  }

  // 4. Optional "oncePerContact" check (ManyChat style)
  const matchedTriggerNode = safeParseArray<FlowNode>(matched.nodesJson).find(
    (n) => n.data?.kind === "trigger"
  );
  if (matchedTriggerNode?.data?.oncePerContact) {
    const recentLogs = await db.orm.public.WebhookLog.where({
      eventType: "flow.execution",
    })
      .orderBy((l) => l.createdAt.desc())
      .limit(100)
      .all();
    const alreadyRanForContact = recentLogs.some((log) => {
      try {
        const p = JSON.parse(log.payloadJson) as { flowId?: string; contactId?: string };
        return p.flowId === matched.id && p.contactId === contact.id;
      } catch {
        return false;
      }
    });
    if (alreadyRanForContact) {
      return { matchedFlowId: null, actionsExecuted: 0, trace: [] };
    }
  }

  const findMatchedKeyword = (flow: (typeof activeFlows)[number]): string | null => {
    if (!flow.keywords || flow.keywords.length === 0) return null;
    const hit = flow.keywords.find(
      (kw) => kw.trim() && textLower.includes(kw.toLowerCase().trim())
    );
    return hit ? hit.trim() : null;
  };

  const result = await executeFlowGraph({
    flow: matched,
    channel: input.channel,
    triggerType: input.triggerType,
    matchedKeyword: findMatchedKeyword(matched),
    incomingText: input.incomingText,
    conversationId: input.conversationId,
    externalConversationId: input.externalConversationId,
    commentId: input.commentId,
    contact: {
      id: contact.id,
      name: contact.name,
      handle: contact.handle,
      tags: [...contact.tags],
    },
    options: { dryRun: false, incrementMetrics: true },
  });

  return {
    matchedFlowId: result.matchedFlowId,
    actionsExecuted: result.actionsExecuted,
    trace: result.trace,
  };
}
