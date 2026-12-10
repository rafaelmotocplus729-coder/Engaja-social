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
  sourceHandle?: string | null;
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
  startNodeIds?: string[];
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
    phone?: string | null;
    email?: string | null;
    customFields?: Record<string, unknown>;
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
  let awaitingCollectNodeId: string | null = null;
  let conditionPassedForNode: boolean | null = null;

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
  const startNodeIds = params.options?.startNodeIds;
  const queue: FlowNode[] =
    Array.isArray(startNodeIds) && startNodeIds.length > 0
      ? nodes.filter((n) => startNodeIds.includes(n.id))
      : [triggerNode];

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
          if (kind === "collect" && conversationId && contact.id) {
            const nextCollectEdges = edges.filter((e) => e.source === current.id);
            const nextCollectNodeIds = nextCollectEdges
              .map((e) => e.target)
              .filter((id) => nodes.some((n) => n.id === id));

            await db.orm.public.WebhookLog.create({
              channel,
              eventType: "flow.awaiting_input",
              payloadJson: JSON.stringify({
                flowId: flow.id,
                flowName: flow.name,
                nodeId: current.id,
                label,
                messageText,
                collectField: data.collectField || "custom",
                customFieldKey: data.customFieldKey || label || "custom",
                contactId: contact.id,
                conversationId,
                externalConversationId: externalConversationId || null,
                channel,
                triggerType: resolvedTriggerType,
                nextNodeIds: nextCollectNodeIds,
                createdAt: new Date().toISOString(),
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
              }),
              processed: false,
            });
            awaitingCollectNodeId = current.id;
          } else if (kind === "collect") {
            capturedLead = true;
          }
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail:
              kind === "collect" && awaitingCollectNodeId === current.id
                ? `Pergunta enviada via ${sentViaZernio ? "Zernio" : "chat local"} — aguardando resposta do contato (${data.collectField || "custom"})`
                : sentViaZernio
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
        const cleanTag = data.tagName.trim().replace(/^#+/, "").toLowerCase();
        if (cleanTag) {
          const alreadyHasTag = contact.tags.some((t) => t.toLowerCase() === cleanTag);
          if (!dryRun && contact.id && !alreadyHasTag) {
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
      const val = (data.conditionValue || "").trim().replace(/^#+/, "").toLowerCase();
      let passed = true;
      if (field === "has_tag" && val) {
        passed = contact.tags.some((t) => t.toLowerCase().replace(/^#+/, "") === val);
      } else if (field === "not_has_tag" && val) {
        passed = !contact.tags.some((t) => t.toLowerCase().replace(/^#+/, "") === val);
      } else if (field === "channel_equals" && val) {
        passed = channel.toLowerCase() === val;
      } else if (field === "message_contains" && val) {
        passed = incomingText.toLowerCase().includes(val);
      } else if (field === "has_phone") {
        passed = Boolean(contact.phone && contact.phone.trim().length > 0) ||
          Boolean(contact.customFields?.whatsapp);
      } else if (field === "has_email") {
        passed = Boolean(contact.email && contact.email.trim().length > 0) ||
          Boolean(contact.customFields?.email);
      } else if (field === "is_follower") {
        passed =
          contact.customFields?.isFollower === true ||
          contact.tags.some((t) => t.toLowerCase() === "seguidor");
      }

      conditionPassedForNode = passed;
      const hasFalseBranch = edges.some(
        (e) => e.source === current.id && e.sourceHandle === "false"
      );
      trace.push({
        nodeId: current.id,
        label,
        kind,
        status: passed || hasFalseBranch ? "ok" : "skipped",
        detail: passed
          ? `Condição atendida (${field}${val ? ` = "${val}"` : ""}) — seguindo ramo Sim`
          : hasFalseBranch
          ? `Condição não atendida (${field}${val ? ` = "${val}"` : ""}) — seguindo ramo Não`
          : `Condição não atendida (${field}${val ? ` = "${val}"` : ""}) — fluxo encerrado neste ramo`,
      });
    } else if (kind === "delay") {
      const secs = typeof data.delaySeconds === "number" ? data.delaySeconds : 0;
      const mins = typeof data.delayMinutes === "number" ? data.delayMinutes : 0;
      const totalDelayMs = Math.max(0, mins * 60_000 + secs * 1000);

      if (totalDelayMs > 0 && totalDelayMs <= 15_000) {
        if (!dryRun) {
          await new Promise((resolve) => setTimeout(resolve, totalDelayMs));
        }
        actionsExecuted++;
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: dryRun
            ? `[Dry-run] Aguardaria ${Math.round(totalDelayMs / 1000)}s (simulação de digitação)`
            : `Aguardou ${Math.round(totalDelayMs / 1000)}s antes da próxima mensagem`,
        });
      } else if (totalDelayMs > 15_000) {
        const nextEdges = edges.filter((e) => e.source === current.id);
        const nextNodeIds = nextEdges
          .map((e) => e.target)
          .filter((id) => nodes.some((n) => n.id === id));

        if (dryRun) {
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "ok",
            detail: `[Dry-run] Aguardaria ${mins > 0 ? `${mins} min` : `${secs}s`}`,
          });
        } else if (nextNodeIds.length > 0) {
          const executeAt = new Date(Date.now() + totalDelayMs);
          try {
            const scheduledLog = await db.orm.public.WebhookLog.create({
              channel,
              eventType: "flow.scheduled_step",
              payloadJson: JSON.stringify({
                flowId: flow.id,
                flowName: flow.name,
                channel,
                triggerType: resolvedTriggerType,
                matchedKeyword: matchedKeyword || null,
                incomingText,
                conversationId: conversationId || null,
                externalConversationId: externalConversationId || null,
                commentId: commentId || null,
                contactId: contact.id || null,
                startNodeIds: nextNodeIds,
                executeAt: executeAt.toISOString(),
                scheduledAt: new Date().toISOString(),
              }),
              processed: false,
            });
            await triggerScheduledStepRelay(scheduledLog.id);
            actionsExecuted++;
            trace.push({
              nodeId: current.id,
              label,
              kind,
              status: "ok",
              detail: `Aguardando ${mins > 0 ? `${mins} min` : `${secs}s`} — continuação agendada para ${executeAt.toISOString()}`,
            });
          } catch (err) {
            console.error("[FlowEngine] Failed to schedule delayed step:", err);
            trace.push({
              nodeId: current.id,
              label,
              kind,
              status: "error",
              detail: "Falha ao agendar continuação após espera",
            });
          }
        } else {
          trace.push({
            nodeId: current.id,
            label,
            kind,
            status: "skipped",
            detail: "Nó de espera sem próximo passo conectado",
          });
        }
      } else {
        trace.push({
          nodeId: current.id,
          label,
          kind,
          status: "ok",
          detail: "Espera de 0s — continuando imediatamente",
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

    // Enqueue connected next nodes (stop at long delays or live collect nodes awaiting reply)
    const delayMsForNode =
      kind === "delay"
        ? (typeof data.delayMinutes === "number" ? data.delayMinutes : 0) * 60_000 +
          (typeof data.delaySeconds === "number" ? data.delaySeconds : 0) * 1000
        : 0;
    const isLongDelay = kind === "delay" && delayMsForNode > 15_000;
    const isPausedForCollect = kind === "collect" && awaitingCollectNodeId === current.id;

    if ((!isLongDelay && !isPausedForCollect) || dryRun) {
      let nextEdges = edges.filter((e) => e.source === current.id);
      if (kind === "condition" && conditionPassedForNode !== null) {
        const expectedHandle = conditionPassedForNode ? "true" : "false";
        nextEdges = nextEdges.filter((e) => {
          if (e.sourceHandle === "true" || e.sourceHandle === "false") {
            return e.sourceHandle === expectedHandle;
          }
          // Backward compatibility: edges without sourceHandle only run when condition is true
          return conditionPassedForNode === true;
        });
        conditionPassedForNode = null;
      }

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

  let parsedCustomFields: Record<string, unknown> = {};
  try {
    parsedCustomFields = JSON.parse(contact.customFieldsJson || "{}") as Record<string, unknown>;
  } catch {
    parsedCustomFields = {};
  }

  // 0. Check if this contact/conversation is awaiting input from a "collect" node
  if (input.incomingText.trim()) {
    const pendingCollects = await db.orm.public.WebhookLog.where({
      eventType: "flow.awaiting_input",
      processed: false,
    })
      .orderBy((l) => l.createdAt.desc())
      .limit(20)
      .all();

    const nowMs = Date.now();
    for (const pending of pendingCollects) {
      let p: {
        flowId?: string;
        nodeId?: string;
        label?: string;
        messageText?: string;
        collectField?: string;
        customFieldKey?: string;
        contactId?: string;
        conversationId?: string;
        externalConversationId?: string | null;
        channel?: string;
        triggerType?: string;
        nextNodeIds?: string[];
        expiresAt?: string;
      };
      try {
        p = JSON.parse(pending.payloadJson);
      } catch {
        continue;
      }

      const expMs = p.expiresAt ? new Date(p.expiresAt).getTime() : 0;
      if (expMs && expMs < nowMs) {
        await db.orm.public.WebhookLog.where({ id: pending.id }).update({ processed: true });
        continue;
      }

      if (p.conversationId !== input.conversationId && p.contactId !== contact.id) {
        continue;
      }

      // Mark awaiting input as processed
      await db.orm.public.WebhookLog.where({ id: pending.id }).update({ processed: true });

      const capturedValue = input.incomingText.trim();
      const field = p.collectField || "custom";
      const nextCustom = { ...parsedCustomFields };
      const updatePatch: {
        phone?: string;
        email?: string;
        name?: string;
        customFieldsJson?: string;
      } = {};

      if (field === "whatsapp") {
        updatePatch.phone = capturedValue;
        nextCustom.whatsapp = capturedValue;
      } else if (field === "email") {
        updatePatch.email = capturedValue;
        nextCustom.email = capturedValue;
      } else if (field === "name") {
        updatePatch.name = capturedValue;
      } else {
        const key = (p.customFieldKey || p.label || "custom").trim();
        nextCustom[key] = capturedValue;
        const looksLikeWhatsappPrompt =
          /whatsapp|telefone|celular|fone/i.test(`${p.label || ""} ${p.messageText || ""}`);
        const digitsCount = capturedValue.replace(/\D/g, "").length;
        if (looksLikeWhatsappPrompt && digitsCount >= 8 && !contact.phone) {
          updatePatch.phone = capturedValue;
          nextCustom.whatsapp = capturedValue;
        }
      }
      updatePatch.customFieldsJson = JSON.stringify(nextCustom);
      await db.orm.public.Contact.where({ id: contact.id }).update(updatePatch);

      if (p.flowId) {
        const collectFlow = await db.orm.public.AutomationFlow.where({ id: p.flowId }).first();
        if (collectFlow) {
          await db.orm.public.AutomationFlow.where({ id: collectFlow.id }).update({
            leadsCaptured: collectFlow.leadsCaptured + 1,
          });

          if (collectFlow.active && Array.isArray(p.nextNodeIds) && p.nextNodeIds.length > 0) {
            const resumed = await executeFlowGraph({
              flow: collectFlow,
              channel: p.channel || input.channel,
              triggerType: p.triggerType || input.triggerType,
              incomingText: capturedValue,
              conversationId: input.conversationId,
              externalConversationId: input.externalConversationId ?? p.externalConversationId ?? null,
              contact: {
                id: contact.id,
                name: updatePatch.name || contact.name,
                handle: contact.handle,
                tags: [...contact.tags],
                phone: updatePatch.phone ?? contact.phone,
                email: updatePatch.email ?? contact.email,
                customFields: nextCustom,
              },
              options: {
                dryRun: false,
                incrementMetrics: false,
                startNodeIds: p.nextNodeIds,
              },
            });
            return {
              matchedFlowId: collectFlow.id,
              actionsExecuted: 1 + resumed.actionsExecuted,
              trace: [
                {
                  nodeId: p.nodeId || "collect",
                  label: p.label || "Capturar Dados",
                  kind: "collect",
                  status: "ok",
                  detail: `Dado capturado (${field}): "${capturedValue}"`,
                },
                ...resumed.trace,
              ],
            };
          }
        }
      }

      return {
        matchedFlowId: p.flowId || null,
        actionsExecuted: 1,
        trace: [
          {
            nodeId: p.nodeId || "collect",
            label: p.label || "Capturar Dados",
            kind: "collect",
            status: "ok",
            detail: `Dado capturado (${field}): "${capturedValue}"`,
          },
        ],
      };
    }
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
    // Story mentions on Instagram arrive without text, so always match regardless of leftover keywords
    if (flow.triggerType === "ig_story_mention" && input.triggerType === "ig_story_mention") {
      return true;
    }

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
      phone: contact.phone,
      email: contact.email,
      customFields: parsedCustomFields,
    },
    options: { dryRun: false, incrementMetrics: true },
  });

  return {
    matchedFlowId: result.matchedFlowId,
    actionsExecuted: result.actionsExecuted,
    trace: result.trace,
  };
}

export interface ScheduledFlowPayload {
  flowId: string;
  flowName?: string;
  channel: string;
  triggerType: string;
  matchedKeyword?: string | null;
  incomingText: string;
  conversationId?: string | null;
  externalConversationId?: string | null;
  commentId?: string | null;
  contactId?: string | null;
  startNodeIds: string[];
  executeAt: string;
  scheduledAt: string;
}

export async function triggerScheduledStepRelay(stepId: string): Promise<void> {
  const baseUrl = getPublicHttpsBaseUrl();
  const url = `${baseUrl}/api/flows/scheduled`;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stepId }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (err) {
    console.error("[FlowEngine] Relay trigger failed (will be picked up by sweep):", err);
  }
}

async function executeScheduledStep(
  stepId: string,
  payload: ScheduledFlowPayload
): Promise<boolean> {
  const currentLog = await db.orm.public.WebhookLog.where({ id: stepId }).first();
  if (!currentLog || currentLog.processed || currentLog.eventType !== "flow.scheduled_step") {
    return false;
  }

  // Mark processed before executing to prevent duplicate runs across concurrent sweeps
  await db.orm.public.WebhookLog.where({ id: stepId }).update({ processed: true });

  const flow = await db.orm.public.AutomationFlow.where({ id: payload.flowId }).first();
  if (!flow || !flow.active) {
    return false;
  }

  const conv = payload.conversationId
    ? await db.orm.public.Conversation.where({ id: payload.conversationId }).first()
    : null;
  const contact = payload.contactId
    ? await db.orm.public.Contact.where({ id: payload.contactId }).first()
    : null;

  if (conv?.automationPaused || contact?.automationPaused) {
    return false;
  }

  let scheduledCustomFields: Record<string, unknown> = {};
  if (contact?.customFieldsJson) {
    try {
      scheduledCustomFields = JSON.parse(contact.customFieldsJson) as Record<string, unknown>;
    } catch {
      scheduledCustomFields = {};
    }
  }

  await executeFlowGraph({
    flow,
    channel: payload.channel,
    triggerType: payload.triggerType,
    matchedKeyword: payload.matchedKeyword ?? null,
    incomingText: payload.incomingText || "",
    conversationId: payload.conversationId ?? null,
    externalConversationId: payload.externalConversationId ?? null,
    commentId: payload.commentId ?? undefined,
    contact: {
      id: contact?.id || payload.contactId || undefined,
      name: contact?.name || "Contato",
      handle: contact?.handle || "@contato",
      tags: contact ? [...contact.tags] : [],
      phone: contact?.phone ?? null,
      email: contact?.email ?? null,
      customFields: scheduledCustomFields,
    },
    options: {
      dryRun: false,
      incrementMetrics: false,
      startNodeIds: payload.startNodeIds,
    },
  });

  return true;
}

export async function handleScheduledFlowRelay(stepId: string): Promise<{
  executed: boolean;
  requeued: boolean;
}> {
  const log = await db.orm.public.WebhookLog.where({ id: stepId }).first();
  if (!log || log.processed || log.eventType !== "flow.scheduled_step") {
    return { executed: false, requeued: false };
  }

  let payload: ScheduledFlowPayload;
  try {
    payload = JSON.parse(log.payloadJson) as ScheduledFlowPayload;
  } catch {
    await db.orm.public.WebhookLog.where({ id: stepId }).update({ processed: true });
    return { executed: false, requeued: false };
  }

  const executeAtMs = new Date(payload.executeAt).getTime();
  if (Number.isNaN(executeAtMs)) {
    await db.orm.public.WebhookLog.where({ id: stepId }).update({ processed: true });
    return { executed: false, requeued: false };
  }

  const remainingMs = executeAtMs - Date.now();
  if (remainingMs > 500) {
    // Sleep up to 45s per serverless hop (safe within maxDuration=60s)
    const chunkMs = Math.min(remainingMs, 45_000);
    await new Promise((resolve) => setTimeout(resolve, chunkMs));

    if (executeAtMs - Date.now() > 500) {
      await triggerScheduledStepRelay(stepId);
      return { executed: false, requeued: true };
    }
  }

  const executed = await executeScheduledStep(stepId, payload);
  return { executed, requeued: false };
}

export async function processDueScheduledFlowSteps(): Promise<{
  checked: number;
  executed: number;
}> {
  const pendingLogs = await db.orm.public.WebhookLog.where({
    eventType: "flow.scheduled_step",
    processed: false,
  })
    .orderBy((l) => l.createdAt.asc())
    .limit(50)
    .all();

  let executed = 0;
  const nowMs = Date.now();

  for (const log of pendingLogs) {
    let payload: ScheduledFlowPayload;
    try {
      payload = JSON.parse(log.payloadJson) as ScheduledFlowPayload;
    } catch {
      await db.orm.public.WebhookLog.where({ id: log.id }).update({ processed: true });
      continue;
    }

    const executeAtMs = new Date(payload.executeAt).getTime();
    if (Number.isNaN(executeAtMs)) {
      await db.orm.public.WebhookLog.where({ id: log.id }).update({ processed: true });
      continue;
    }

    if (executeAtMs <= nowMs + 500) {
      const ok = await executeScheduledStep(log.id, payload);
      if (ok) executed++;
    }
  }

  return { checked: pendingLogs.length, executed };
}
