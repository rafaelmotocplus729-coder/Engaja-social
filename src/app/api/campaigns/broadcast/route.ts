import { NextRequest, NextResponse } from "next/server";
import { db } from "@/prisma/db";
import { safeJsonParse } from "@/lib/db-serializers";
import { evaluateCampaignAudience } from "@/lib/campaign-service";
import { isZernioConfigured, sendZernioMessage } from "@/lib/zernio";
import {
  BROADCAST_SEND_DELAY_MS,
  MAX_BROADCAST_EXECUTION_MS,
  MAX_BROADCAST_RECIPIENTS_PER_RUN,
  SAFE_WINDOW_MS,
} from "@/lib/meta-compliance";

function extractZernioErrorInfo(err: unknown): {
  isRateLimit: boolean;
  retryAfterSeconds: number;
  isNotThreadOwner: boolean;
  message: string;
} {
  const message = err instanceof Error ? err.message : String(err ?? "Falha ao enviar via Zernio");
  const isRateLimit =
    /\(429\)/.test(message) || /rate_limited|rate_limit_error/i.test(message);
  let retryAfterSeconds = 30;
  if (isRateLimit) {
    const match = message.match(/"retryAfterSeconds"\s*:\s*(\d+)/i);
    if (match) {
      retryAfterSeconds = Math.max(1, Math.min(Number(match[1]), 60));
    }
  }
  const isNotThreadOwner =
    /\(409\)/.test(message) || /not_thread_owner|2534037/i.test(message);
  return { isRateLimit, retryAfterSeconds, isNotThreadOwner, message };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getPublicBaseUrl(): string {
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

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\//i.test(trimmed)) return trimmed.replace(/^http:\/\//i, "https://");
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

export async function GET() {
  try {
    const logs = await db.orm.public.WebhookLog.where({
      eventType: "campaign_broadcast",
    })
      .orderBy((l) => l.createdAt.desc())
      .limit(20)
      .all();

    const campaigns = logs.map((log) => {
      const data = safeJsonParse<Record<string, unknown>>(log.payloadJson, {});
      return {
        id: log.id,
        channel: log.channel,
        createdAt: log.createdAt.toISOString(),
        name: String(data.name || "Campanha sem nome"),
        messagePreview: String(data.messagePreview || ""),
        totalMatched: Number(data.totalMatched ?? 0),
        eligibleCount: Number(data.eligibleCount ?? 0),
        sentCount: Number(data.sentCount ?? 0),
        skippedCount: Number(data.skippedCount ?? 0),
        failedCount: Number(data.failedCount ?? 0),
        linkUrl: data.linkUrl ? String(data.linkUrl) : null,
        linkMode: data.linkMode ? String(data.linkMode) : null,
        results: Array.isArray(data.results) ? data.results : [],
      };
    });

    return NextResponse.json({ campaigns });
  } catch (err) {
    console.error("[GET /api/campaigns/broadcast]", err);
    return NextResponse.json(
      { error: "Erro ao listar histórico de campanhas" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    if (!isZernioConfigured()) {
      return NextResponse.json(
        {
          error:
            "ZERNIO_API_KEY não configurada. Conecte sua conta na Zernio antes de disparar campanhas reais.",
        },
        { status: 400 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      message?: string;
      channel?: string;
      status?: string;
      tag?: string;
      search?: string;
      contactIds?: string[];
      excludeContactIds?: string[];
      cooldownHours?: number;
      buttonLabel?: string;
      buttonUrl?: string;
      linkMode?: "button" | "text" | "both" | "none";
    };

    const campaignName = String(body.name || "Campanha 24h").trim();
    const messageTemplate = String(body.message || "").trim();
    if (!messageTemplate) {
      return NextResponse.json(
        { error: "A mensagem da campanha é obrigatória." },
        { status: 400 }
      );
    }

    const linkMode: "button" | "text" | "both" | "none" =
      body.linkMode === "button" ||
      body.linkMode === "text" ||
      body.linkMode === "both" ||
      body.linkMode === "none"
        ? body.linkMode
        : body.buttonUrl?.trim()
          ? "button"
          : "none";

    let buttonTargetUrl = "";
    if (linkMode !== "none" && body.buttonUrl && body.buttonUrl.trim()) {
      const normalized = normalizeUrl(body.buttonUrl);
      let isValidUrl = false;
      if (!/\s/.test(normalized)) {
        try {
          const parsed = new URL(normalized);
          isValidUrl =
            (parsed.protocol === "https:" || parsed.protocol === "http:") &&
            parsed.hostname.includes(".") &&
            !parsed.hostname.startsWith(".") &&
            !parsed.hostname.endsWith(".");
        } catch {
          isValidUrl = false;
        }
      }
      if (!isValidUrl) {
        return NextResponse.json(
          {
            error:
              "URL do link inválida. Verifique se o link está completo (ex: https://meet.google.com/xxx-yyyy-zzz).",
          },
          { status: 400 }
        );
      }
      buttonTargetUrl = normalized;
    }

    const usesButton = linkMode === "button" || linkMode === "both";
    const usesTextLink = linkMode === "text" || linkMode === "both";
    const buttonLabel = body.buttonLabel?.trim() || (usesButton && buttonTargetUrl ? "Acessar Link" : "");
    const buttonTitle = (buttonLabel || "Acessar Link").trim().slice(0, 20);

    const evaluation = await evaluateCampaignAudience({
      channel: body.channel,
      status: body.status,
      tag: body.tag,
      search: body.search,
      contactIds: body.contactIds,
      excludeContactIds: body.excludeContactIds,
      cooldownHours:
        typeof body.cooldownHours === "number" ? body.cooldownHours : 12,
    });

    const eligibleAll = evaluation.recipients.filter((r) => r.eligible);
    if (eligibleAll.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nenhum contato elegível dentro da janela segura de 23h da Meta. Nenhuma mensagem foi enviada.",
          evaluation,
        },
        { status: 422 }
      );
    }

    const batch = eligibleAll.slice(0, MAX_BROADCAST_RECIPIENTS_PER_RUN);

    const sentContactIds: string[] = [];
    const processedContactIds: string[] = [];
    const results: Array<{
      contactId: string;
      contactHandle: string;
      status: "sent" | "skipped_expired" | "error";
      detail: string;
    }> = [];

    let sentCount = 0;
    let skippedCount = evaluation.ineligibleCount;
    let failedCount = 0;
    let processedInBatch = 0;
    let rateLimited = false;
    let retryAfterSeconds = 0;
    let stoppedReason: "completed" | "time_budget" | "rate_limited" = "completed";

    for (let i = 0; i < batch.length; i++) {
      if (i > 0 && Date.now() - startedAt >= MAX_BROADCAST_EXECUTION_MS) {
        stoppedReason = "time_budget";
        break;
      }

      const recipient = batch[i];

      // Live re-verification right before calling Zernio API (strict Meta 23h cutoff)
      const lastInboundMs = recipient.lastInboundAt
        ? new Date(recipient.lastInboundAt).getTime()
        : 0;
      const elapsedNow = Date.now() - lastInboundMs;

      if (
        !recipient.externalConversationId ||
        !recipient.conversationId ||
        !lastInboundMs ||
        elapsedNow < 0 ||
        elapsedNow >= SAFE_WINDOW_MS
      ) {
        skippedCount++;
        processedInBatch++;
        processedContactIds.push(recipient.contactId);
        results.push({
          contactId: recipient.contactId,
          contactHandle: recipient.contactHandle,
          status: "skipped_expired",
          detail: "Janela segura de 23h expirou antes do envio",
        });
        continue;
      }

      let personalizedText = messageTemplate
        .replace(/\{\{\s*contact\.name\s*\}\}/gi, recipient.contactName)
        .replace(/\{\{\s*contact\.handle\s*\}\}/gi, recipient.contactHandle)
        .replace(/\{\{\s*contact\.channel\s*\}\}/gi, recipient.channel);

      if (usesTextLink && buttonTargetUrl && !personalizedText.includes(buttonTargetUrl)) {
        personalizedText = `${personalizedText}\n\n${buttonTargetUrl}`;
      }

      let buttonsPayload: Array<Record<string, unknown>> | undefined;
      let trackedUrl = "";
      if (usesButton && buttonTargetUrl) {
        const qs = new URLSearchParams({
          u: buttonTargetUrl,
          ch: recipient.channel,
          c: recipient.contactId,
          v: recipient.conversationId,
          t: "campaign_broadcast",
        });
        trackedUrl = `${getPublicBaseUrl()}/api/track/click?${qs.toString()}`;
        buttonsPayload = [
          {
            type: "url",
            title: buttonTitle,
            url: trackedUrl,
          },
        ];
      }

      const zernioMessageText = buttonsPayload
        ? personalizedText.slice(0, 640)
        : personalizedText;

      try {
        let zRes: { data?: { id?: string }; id?: string } | undefined;
        let sentWithButtons = Boolean(buttonsPayload);
        let persistedContent = zernioMessageText;

        try {
          zRes = await sendZernioMessage({
            conversationId: recipient.externalConversationId,
            message: zernioMessageText,
            ...(buttonsPayload ? { buttons: buttonsPayload } : {}),
          });
        } catch (buttonErr) {
          const info = extractZernioErrorInfo(buttonErr);
          if (info.isRateLimit) {
            rateLimited = true;
            retryAfterSeconds = info.retryAfterSeconds;
            stoppedReason = "rate_limited";
            console.warn(
              `[Broadcast] Zernio rate limit hit at ${recipient.contactHandle}, pausing batch (retryAfter=${info.retryAfterSeconds}s)`
            );
            break;
          }
          if (info.isNotThreadOwner) {
            throw new Error(
              "Conversa controlada por outro app na Meta (roteamento de conversa)."
            );
          }
          if (!buttonsPayload) {
            throw buttonErr;
          }
          console.warn(
            `[Broadcast] Zernio button send failed for ${recipient.contactHandle}, retrying as plain text:`,
            buttonErr
          );
          const fallbackMessage = personalizedText.includes(buttonTargetUrl)
            ? personalizedText
            : `${personalizedText}\n\n${buttonTitle}: ${trackedUrl}`;
          try {
            zRes = await sendZernioMessage({
              conversationId: recipient.externalConversationId,
              message: fallbackMessage,
            });
          } catch (fallbackErr) {
            const fbInfo = extractZernioErrorInfo(fallbackErr);
            if (fbInfo.isRateLimit) {
              rateLimited = true;
              retryAfterSeconds = fbInfo.retryAfterSeconds;
              stoppedReason = "rate_limited";
              console.warn(
                `[Broadcast] Zernio rate limit hit on fallback at ${recipient.contactHandle}, pausing batch (retryAfter=${fbInfo.retryAfterSeconds}s)`
              );
              break;
            }
            throw fallbackErr;
          }
          sentWithButtons = false;
          persistedContent = fallbackMessage;
        }

        const zMsgId: string | undefined = zRes?.data?.id || zRes?.id;
        const now = new Date();

        await db.orm.public.Message.create({
          conversationId: recipient.conversationId,
          externalId: zMsgId || null,
          sender: "bot",
          content: persistedContent,
          type: sentWithButtons ? "card" : "text",
          sentAt: now,
          metadataJson: JSON.stringify({
            sentAt: now.toISOString(),
            campaignName,
            sourceType: "campaign_broadcast",
            linkMode,
            ...(sentWithButtons
              ? { buttons: [{ label: buttonTitle, url: buttonTargetUrl }] }
              : {}),
          }),
        });

        await db.orm.public.Conversation.where({
          id: recipient.conversationId,
        }).update({
          lastMessagePreview: persistedContent,
          lastMessageAt: now,
        });

        sentCount++;
        processedInBatch++;
        sentContactIds.push(recipient.contactId);
        processedContactIds.push(recipient.contactId);
        results.push({
          contactId: recipient.contactId,
          contactHandle: recipient.contactHandle,
          status: "sent",
          detail: "Enviado dentro da janela segura de 23h",
        });
      } catch (err) {
        failedCount++;
        processedInBatch++;
        processedContactIds.push(recipient.contactId);
        results.push({
          contactId: recipient.contactId,
          contactHandle: recipient.contactHandle,
          status: "error",
          detail:
            err instanceof Error ? err.message : "Falha ao enviar via Zernio",
        });
      }

      if (i < batch.length - 1) {
        await sleep(BROADCAST_SEND_DELAY_MS);
      }
    }

    const remainingEligibleCount = Math.max(0, eligibleAll.length - processedInBatch);

    const logChannel =
      body.channel && body.channel !== "all" ? body.channel : "instagram";

    const logEntry =
      results.length > 0
        ? await db.orm.public.WebhookLog.create({
            channel: logChannel,
            eventType: "campaign_broadcast",
            payloadJson: JSON.stringify({
              name: campaignName,
              messagePreview: messageTemplate.slice(0, 140),
              totalMatched: evaluation.totalMatched,
              eligibleCount: eligibleAll.length,
              sentCount,
              skippedCount,
              failedCount,
              remainingEligibleCount,
              sentContactIds,
              linkUrl: buttonTargetUrl || null,
              linkMode,
              results,
              stoppedReason,
              executedAt: new Date().toISOString(),
            }),
            processed: true,
          })
        : null;

    return NextResponse.json({
      campaignId: logEntry?.id ?? null,
      name: campaignName,
      totalMatched: evaluation.totalMatched,
      eligibleCount: eligibleAll.length,
      sentCount,
      skippedCount,
      failedCount,
      remainingEligibleCount,
      sentContactIds,
      processedContactIds,
      rateLimited,
      retryAfterSeconds,
      stoppedReason,
      results,
    });
  } catch (err) {
    console.error("[POST /api/campaigns/broadcast]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao executar disparo de campanha",
      },
      { status: 500 }
    );
  }
}
