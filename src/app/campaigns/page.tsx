"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Filter,
  RefreshCw,
  History,
  Link2,
  Video,
  Sparkles,
  ExternalLink,
  MessageSquare,
  X,
} from "lucide-react";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

interface RecipientPreview {
  contactId: string;
  contactName: string;
  contactHandle: string;
  channel: string;
  status: string;
  tags: string[];
  eligible: boolean;
  reason: string | null;
  reasonLabel: string;
  lastInboundAt: string | null;
  lastInboundSource: string | null;
  remainingMinutes: number;
  cooldownSkipped?: boolean;
}

interface PreviewResponse {
  totalMatched: number;
  eligibleCount: number;
  ineligibleCount: number;
  cooldownSkippedCount: number;
  reasonBreakdown: Record<string, number>;
  recipients: RecipientPreview[];
  availableTags: string[];
  zernioConfigured: boolean;
  safeWindowHours: number;
  maxPerRun: number;
}

interface CampaignHistoryItem {
  id: string;
  channel: string;
  createdAt: string;
  name: string;
  messagePreview: string;
  totalMatched: number;
  eligibleCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
}

type LinkMode = "both" | "button" | "text" | "none";

interface CampaignPreset {
  id: string;
  label: string;
  campaignName: string;
  message: string;
  buttonLabel: string;
  linkMode: LinkMode;
}

const CAMPAIGN_PRESETS: CampaignPreset[] = [
  {
    id: "meet",
    label: "Aula ao Vivo (Google Meet)",
    campaignName: "Convite Aula ao Vivo (Meet)",
    message:
      "Oi {{contact.name}}! Nossa aula ao vivo já vai começar. Toque no link abaixo para entrar na sala do Google Meet 👇",
    buttonLabel: "Entrar na Aula",
    linkMode: "both",
  },
  {
    id: "followup",
    label: "Follow-up 24h",
    campaignName: "Follow-up 24h",
    message:
      "Oi {{contact.name}}! Vi que você interagiu com a gente recentemente. Posso te ajudar com mais alguma informação?",
    buttonLabel: "",
    linkMode: "none",
  },
  {
    id: "offer",
    label: "Oferta / Checkout",
    campaignName: "Oferta Especial 24h",
    message:
      "Oi {{contact.name}}! Separei uma condição especial para você garantir sua vaga hoje. Confira no botão abaixo 👇",
    buttonLabel: "Ver Oferta",
    linkMode: "button",
  },
];

const LINK_MODE_OPTIONS: Array<{
  value: LinkMode;
  label: string;
  hint: string;
  recommended?: boolean;
}> = [
  {
    value: "both",
    label: "Botão + Link no texto",
    hint: "Envia botão rastreado e inclui o link no texto como backup (ideal para Google Meet).",
    recommended: true,
  },
  {
    value: "button",
    label: "Apenas Botão rastreado",
    hint: "Exibe um botão clicável abaixo da mensagem com rastreamento de cliques.",
  },
  {
    value: "text",
    label: "Link direto no texto",
    hint: "Adiciona a URL diretamente no final da mensagem sem botão.",
  },
  {
    value: "none",
    label: "Sem link",
    hint: "Envia apenas a mensagem de texto na DM.",
  },
];

const SOURCE_LABELS: Record<string, string> = {
  dm: "DM",
  story_reply: "Resposta ao Story",
  story_mention: "Menção no Story",
  comment: "Comentário",
  live_comment: "Comentário em Live",
};

const BROADCAST_DELAY_MS = 1000;
const META_BUTTON_LABEL_LIMIT = 20;

interface UrlValidationResult {
  isEmpty: boolean;
  isValid: boolean;
  normalized: string;
  isGoogleMeet: boolean;
  error: string | null;
}

function validateDestinationUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      isEmpty: true,
      isValid: false,
      normalized: "",
      isGoogleMeet: false,
      error: null,
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      isEmpty: false,
      isValid: false,
      normalized: "",
      isGoogleMeet: false,
      error: "O link não pode conter espaços.",
    };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/^http:\/\//i, "https://")
    : `https://${trimmed.replace(/^\/+/, "")}`;

  try {
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    const hasValidDomain =
      host.includes(".") &&
      !host.startsWith(".") &&
      !host.endsWith(".") &&
      host.split(".").every((part) => part.length > 0);

    if (!hasValidDomain) {
      return {
        isEmpty: false,
        isValid: false,
        normalized: "",
        isGoogleMeet: false,
        error: "Informe um domínio válido (ex: https://meet.google.com/abc-defg-hij).",
      };
    }

    return {
      isEmpty: false,
      isValid: true,
      normalized: withProtocol,
      isGoogleMeet: host === "meet.google.com" || host.endsWith(".meet.google.com"),
      error: null,
    };
  } catch {
    return {
      isEmpty: false,
      isValid: false,
      normalized: "",
      isGoogleMeet: false,
      error: "Formato de link inválido (ex: https://meet.google.com/abc-defg-hij).",
    };
  }
}

function appendUrlToText(baseText: string, url: string): string {
  const cleanText = baseText.trim();
  if (!url) return cleanText;
  if (cleanText.includes(url)) return cleanText;
  return cleanText ? `${cleanText}\n\n${url}` : url;
}

function formatHistoryDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function CampaignsPage() {
  const [channel, setChannel] = useState<string>("instagram");
  const [status, setStatus] = useState<string>("all");
  const [tag, setTag] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [cooldownHours, setCooldownHours] = useState<number>(12);

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(true);
  const [viewTab, setViewTab] = useState<"eligible" | "blocked">("eligible");

  const [activePresetId, setActivePresetId] = useState<string>("followup");
  const [campaignName, setCampaignName] = useState<string>("Follow-up 24h");
  const [message, setMessage] = useState<string>(
    "Oi {{contact.name}}! Vi que você interagiu com a gente recentemente. Posso te ajudar com mais alguma informação?"
  );
  const [linkMode, setLinkMode] = useState<LinkMode>("none");
  const [buttonLabel, setButtonLabel] = useState<string>("");
  const [buttonUrl, setButtonUrl] = useState<string>("");

  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [sendingProgress, setSendingProgress] = useState<string>("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [history, setHistory] = useState<CampaignHistoryItem[]>([]);

  const loadPreview = useCallback(async () => {
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/campaigns/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          status,
          tag,
          search,
          cooldownHours,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as PreviewResponse;
        setPreview(data);
      }
    } catch (err) {
      console.error("Erro ao carregar prévia:", err);
    } finally {
      setLoadingPreview(false);
    }
  }, [channel, status, tag, search, cooldownHours]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/campaigns/broadcast");
      if (res.ok) {
        const data = (await res.json()) as { campaigns?: CampaignHistoryItem[] };
        setHistory(data.campaigns ?? []);
      }
    } catch (err) {
      console.error("Erro ao carregar histórico:", err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/campaigns/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel,
        status,
        tag,
        search,
        cooldownHours,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PreviewResponse | null) => {
        if (active && data) setPreview(data);
      })
      .catch((err) => console.error("Erro ao carregar prévia:", err))
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [channel, status, tag, search, cooldownHours]);

  useEffect(() => {
    let active = true;
    fetch("/api/campaigns/broadcast")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaigns?: CampaignHistoryItem[] } | null) => {
        if (active && data?.campaigns) setHistory(data.campaigns);
      })
      .catch((err) => console.error("Erro ao carregar histórico:", err));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen, sending]);

  const eligibleList = useMemo(
    () => (preview?.recipients ?? []).filter((r) => r.eligible),
    [preview]
  );

  const blockedList = useMemo(
    () => (preview?.recipients ?? []).filter((r) => !r.eligible),
    [preview]
  );

  const urlValidation = useMemo(() => validateDestinationUrl(buttonUrl), [buttonUrl]);

  const usesButton = linkMode === "button" || linkMode === "both";
  const usesTextLink = linkMode === "text" || linkMode === "both";
  const usesLink = linkMode !== "none";

  const trimmedButtonLabel = buttonLabel.trim();
  const buttonLabelLength = trimmedButtonLabel.length;
  const buttonLabelTooLong = buttonLabelLength > META_BUTTON_LABEL_LIMIT;
  const buttonLabelMissing = usesButton && buttonLabelLength === 0;

  const sampleRecipient = eligibleList[0];
  const sampleName = sampleRecipient?.contactName || "Maria Silva";
  const sampleHandle = sampleRecipient?.contactHandle || "@mariasilva";
  const sampleChannel = sampleRecipient?.channel || (channel !== "all" ? channel : "instagram");

  const finalMessagePayload = useMemo(() => {
    const trimmed = message.trim();
    if (usesTextLink && urlValidation.isValid) {
      return appendUrlToText(trimmed, urlValidation.normalized);
    }
    return trimmed;
  }, [message, usesTextLink, urlValidation]);

  const renderedPreviewText = useMemo(() => {
    const base = message
      .replace(/\{\{\s*contact\.name\s*\}\}/gi, sampleName)
      .replace(/\{\{\s*contact\.handle\s*\}\}/gi, sampleHandle)
      .replace(/\{\{\s*contact\.channel\s*\}\}/gi, sampleChannel)
      .trim();
    return base;
  }, [message, sampleName, sampleHandle, sampleChannel]);

  const previewCharLimit = usesButton ? 640 : 1000;
  const previewFullLength = useMemo(() => {
    if (usesTextLink && urlValidation.isValid && !renderedPreviewText.includes(urlValidation.normalized)) {
      return renderedPreviewText
        ? `${renderedPreviewText}\n\n${urlValidation.normalized}`.length
        : urlValidation.normalized.length;
    }
    return renderedPreviewText.length;
  }, [renderedPreviewText, usesTextLink, urlValidation]);

  const eligibleCount = preview?.eligibleCount ?? 0;
  const maxPerRun = preview?.maxPerRun ?? 15;
  const batchCount = Math.min(eligibleCount, maxPerRun);
  const estimatedSeconds = Math.max(1, Math.round((batchCount * BROADCAST_DELAY_MS) / 1000));
  const hasMultipleBatches = eligibleCount > maxPerRun;

  const hasInvalidLinkState =
    usesLink && ((!urlValidation.isEmpty && !urlValidation.isValid) || urlValidation.isEmpty);

  const canSubmit =
    !sending &&
    Boolean(preview) &&
    eligibleCount > 0 &&
    Boolean(preview?.zernioConfigured) &&
    Boolean(message.trim()) &&
    !hasInvalidLinkState &&
    !buttonLabelTooLong &&
    !buttonLabelMissing;

  const applyPreset = (preset: CampaignPreset) => {
    setActivePresetId(preset.id);
    setCampaignName(preset.campaignName);
    setMessage(preset.message);
    setButtonLabel(preset.buttonLabel);
    setLinkMode(preset.linkMode);
  };

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setConfirmOpen(true);
  };

  const executeBroadcast = async () => {
    if (!canSubmit) return;

    setSending(true);
    setSendingProgress("Iniciando disparo...");
    setFeedback(null);

    const payloadButtonLabel = usesButton ? trimmedButtonLabel : undefined;
    const payloadButtonUrl =
      usesLink && urlValidation.isValid ? urlValidation.normalized : undefined;
    const resolvedName = campaignName.trim() || "Campanha 24h";

    let totalSent = 0;
    let totalFailed = 0;
    let lastSkipped = 0;
    const attemptedContactIds: string[] = [];
    let batchNumber = 1;
    let remaining = eligibleCount;

    try {
      while (remaining > 0) {
        setSendingProgress(
          `Disparando lote ${batchNumber}${totalSent > 0 ? ` (${totalSent} enviadas)` : ""}...`
        );

        const res = await fetch("/api/campaigns/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: resolvedName,
            message: finalMessagePayload,
            channel,
            status,
            tag,
            search,
            cooldownHours,
            buttonLabel: payloadButtonLabel,
            buttonUrl: payloadButtonUrl,
            linkMode,
            excludeContactIds: attemptedContactIds,
          }),
        });

        const rawText = await res.text();
        let data: {
          error?: string;
          name?: string;
          sentCount?: number;
          skippedCount?: number;
          failedCount?: number;
          remainingEligibleCount?: number;
          processedContactIds?: string[];
          rateLimited?: boolean;
          retryAfterSeconds?: number;
        } = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = {};
        }

        if (!res.ok) {
          if (totalSent > 0) {
            setFeedback({
              type: "error",
              text: `${totalSent} enviada(s) antes da falha no lote ${batchNumber}: ${
                data.error || `Erro HTTP ${res.status}`
              }`,
            });
            await Promise.all([loadPreview(), loadHistory()]);
          } else {
            setFeedback({
              type: "error",
              text:
                data.error ||
                (res.status === 504
                  ? "Tempo limite excedido no servidor ao disparar campanha."
                  : `Não foi possível enviar a campanha (HTTP ${res.status}).`),
            });
          }
          return;
        }

        totalSent += data.sentCount ?? 0;
        totalFailed += data.failedCount ?? 0;
        lastSkipped = data.skippedCount ?? lastSkipped;
        if (Array.isArray(data.processedContactIds)) {
          for (const id of data.processedContactIds) {
            if (!attemptedContactIds.includes(id)) {
              attemptedContactIds.push(id);
            }
          }
        }

        remaining = data.remainingEligibleCount ?? 0;
        if (remaining <= 0) {
          break;
        }

        if (data.rateLimited) {
          const waitSeconds = Math.min(Math.max(data.retryAfterSeconds ?? 15, 5), 65);
          setSendingProgress(
            `Limite da Zernio atingido (${totalSent} enviadas). Aguardando ${waitSeconds}s para continuar...`
          );
          await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
        } else {
          await new Promise((resolve) => setTimeout(resolve, 800));
        }

        batchNumber++;
      }

      setFeedback({
        type: "success",
        text: `Campanha "${resolvedName}" concluída: ${totalSent} enviada(s), ${lastSkipped} bloqueada(s) pela regra da Meta, ${totalFailed} erro(s).`,
      });
      await Promise.all([loadPreview(), loadHistory()]);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "falha de conexão";
      setFeedback({
        type: "error",
        text:
          totalSent > 0
            ? `Erro de rede após ${totalSent} envio(s) (${detail}). Recarregue para verificar o histórico.`
            : `Erro de rede ao disparar campanha (${detail}).`,
      });
    } finally {
      setSending(false);
      setSendingProgress("");
      setConfirmOpen(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-12 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-white/[0.07]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Campanhas 24h (Compliance Meta)
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Envie mensagens em lote apenas para quem cumpriu as regras da Meta/Instagram, evitando bloqueio de conta.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPreview()}
          disabled={loadingPreview}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loadingPreview && "animate-spin")} />
          Reavaliar elegibilidade
        </button>
      </div>

      {/* Strict Meta Rules Banner */}
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 dark:bg-emerald-500/[0.08]">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              Trava estrita anti-banimento ativada
            </p>
            <ul className="list-disc space-y-0.5 pl-4">
              <li>
                <strong>Janela segura de {preview?.safeWindowHours ?? 23}h:</strong> apenas contatos com mensagem recebida (DM, Resposta ou Menção de Story) nas últimas {preview?.safeWindowHours ?? 23}h recebem o disparo (margem de 1h antes das 24h da Meta).
              </li>
              <li>
                <strong>Comentários não liberam disparo:</strong> quem apenas comentou em post/Reel/Live é bloqueado automaticamente até responder no Direct.
              </li>
              <li>
                <strong>Opt-out e pausa:</strong> contatos com automação pausada ou que enviaram &quot;parar&quot;, &quot;sair&quot;, &quot;stop&quot; ou &quot;cancelar&quot; são ignorados.
              </li>
              <li>
                <strong>Cadência segura:</strong> envio sequencial com intervalo entre mensagens e máximo de {maxPerRun} contatos por lote.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {preview && !preview.zernioConfigured && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            <strong>ZERNIO_API_KEY não configurada:</strong> você pode simular e auditar quem está elegível, mas o disparo real exige a conexão ativa da Zernio.
          </span>
        </div>
      )}

      {/* Audience Filters */}
      <div className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-white/[0.07] dark:bg-[#111216]">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Filter className="h-3.5 w-3.5" />
          Segmentação do Público
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Canal
            </label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            >
              <option value="instagram">Instagram</option>
              <option value="messenger">Messenger</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="all">Todos os canais</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Estágio CRM
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            >
              <option value="all">Todos</option>
              <option value="lead">Novo Contato</option>
              <option value="qualified">Qualificado</option>
              <option value="customer">Cliente</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Etiqueta
            </label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            >
              <option value="all">Todas as etiquetas</option>
              {(preview?.availableTags ?? []).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Proteção anti-spam
            </label>
            <select
              value={cooldownHours}
              onChange={(e) => setCooldownHours(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            >
              <option value={12}>Ignorar quem recebeu nas últimas 12h</option>
              <option value={24}>Ignorar quem recebeu nas últimas 24h</option>
              <option value={0}>Sem cooldown (apenas regra 23h Meta)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Buscar
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome ou @handle..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Metrics Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-white/[0.07] dark:bg-[#111216]">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Contatos no filtro</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-white">
            {preview?.totalMatched ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 dark:bg-emerald-500/[0.07]">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Elegíveis agora (Janela 23h aberta)
          </p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
            {eligibleCount}
          </p>
          {hasMultipleBatches && (
            <p className="mt-1 text-[11px] font-medium text-emerald-700/90 dark:text-emerald-300/90">
              {maxPerRun} por lote — os demais serão liberados no próximo disparo
            </p>
          )}
        </div>
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.03] p-4 dark:bg-rose-500/[0.06]">
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
            Bloqueados pela regra da Meta
          </p>
          <p className="mt-1 text-2xl font-semibold text-rose-700 dark:text-rose-300">
            {preview?.ineligibleCount ?? 0}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Composer */}
        <form
          onSubmit={handleOpenConfirm}
          className="space-y-4 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-white/[0.07] dark:bg-[#111216] lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
              Mensagem da Campanha
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-3 w-3" />
              Modelos rápidos
            </span>
          </div>

          {/* 1. Quick Campaign Presets */}
          <div className="flex flex-wrap gap-1.5">
            {CAMPAIGN_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                    isActive
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:bg-white/[0.07]"
                  )}
                >
                  {preset.id === "meet" && <Video className="h-3.5 w-3.5" />}
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Nome interno da campanha
            </label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              required
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Texto da DM
              </label>
              <div className="flex gap-1">
                {["{{contact.name}}", "{{contact.handle}}"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setMessage((prev) => `${prev} ${v}`.trim())}
                    className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 hover:bg-zinc-200 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Escreva a mensagem que será enviada na DM..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              required
            />
          </div>

          {/* 2. Dedicated, Error-Proof Link Section */}
          <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Link2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Link da Aula / Destino (opcional)
              </div>
              {usesLink && urlValidation.isGoogleMeet && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Google Meet detectado ✓
                </span>
              )}
            </div>

            {/* Mode selector pills */}
            <div className="grid grid-cols-2 gap-1.5">
              {LINK_MODE_OPTIONS.map((opt) => {
                const selected = linkMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLinkMode(opt.value)}
                    className={cn(
                      "flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition",
                      selected
                        ? "border-indigo-600 bg-indigo-600/10 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:bg-white/[0.06]"
                    )}
                  >
                    <span className="text-[11px] font-semibold leading-tight">
                      {opt.label}
                    </span>
                    {opt.recommended && (
                      <span className="mt-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        Recomendado p/ Meet
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {LINK_MODE_OPTIONS.find((o) => o.value === linkMode)?.hint}
            </p>

            {usesLink && (
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    URL de destino
                  </label>
                  <input
                    type="text"
                    value={buttonUrl}
                    onChange={(e) => setButtonUrl(e.target.value)}
                    placeholder="https://meet.google.com/abc-defg-hij"
                    className={cn(
                      "w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 dark:bg-white/[0.04] dark:text-white",
                      urlValidation.error
                        ? "border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                        : urlValidation.isValid
                        ? "border-emerald-500/60"
                        : "border-zinc-200 dark:border-white/10"
                    )}
                  />
                  {urlValidation.error && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {urlValidation.error}
                    </p>
                  )}
                  {urlValidation.isEmpty && (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                      Cole o link de destino acima para liberar o disparo, ou mude para &quot;Sem link&quot;.
                    </p>
                  )}
                </div>

                {usesButton && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Texto do botão
                      </label>
                      <span
                        className={cn(
                          "font-mono text-[11px] font-semibold",
                          buttonLabelTooLong
                            ? "text-rose-600 dark:text-rose-400"
                            : buttonLabelLength >= 17
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        {buttonLabelLength}/{META_BUTTON_LABEL_LIMIT}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={buttonLabel}
                      onChange={(e) => setButtonLabel(e.target.value)}
                      placeholder="Ex: Entrar na Aula"
                      className={cn(
                        "w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 dark:bg-white/[0.04] dark:text-white",
                        buttonLabelTooLong || buttonLabelMissing
                          ? "border-rose-500/70"
                          : "border-zinc-200 dark:border-white/10"
                      )}
                    />
                    <p
                      className={cn(
                        "mt-1 text-[11px]",
                        buttonLabelTooLong
                          ? "font-medium text-rose-600 dark:text-rose-400"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      {buttonLabelTooLong
                        ? `Excedeu ${META_BUTTON_LABEL_LIMIT} caracteres! A Meta rejeita botões maiores que 20 caracteres.`
                        : "Máx. 20 caracteres (regra da Meta)"}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Live Instagram DM Preview */}
          <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <MessageSquare className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Prévia no Direct (Instagram)
              </div>
              <span
                className={cn(
                  "font-mono text-[11px] font-medium",
                  previewFullLength > previewCharLimit
                    ? "text-rose-600 dark:text-rose-400"
                    : previewFullLength > previewCharLimit * 0.85
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-zinc-500 dark:text-zinc-400"
                )}
              >
                {previewFullLength}/{previewCharLimit}
              </span>
            </div>

            {previewFullLength > previewCharLimit && (
              <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                {usesButton
                  ? "Mensagens com botão têm limite de 640 caracteres na Meta."
                  : "Mensagem excedeu o limite de 1000 caracteres."}
              </p>
            )}

            <div className="rounded-xl border border-zinc-200/80 bg-white p-3 dark:border-white/10 dark:bg-[#17191f]">
              <div className="mb-2 flex items-center gap-2 border-b border-zinc-100 pb-2 dark:border-white/[0.06]">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">
                  {sampleName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                    {sampleName}
                  </p>
                  <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                    {sampleHandle}
                  </p>
                </div>
              </div>

              <div className="ml-auto max-w-[92%] overflow-hidden rounded-2xl rounded-br-sm border border-indigo-500/20 bg-indigo-600/[0.08] dark:bg-indigo-500/[0.14]">
                <div className="space-y-1.5 px-3 py-2.5 text-xs leading-relaxed text-zinc-800 dark:text-zinc-100">
                  <p className="whitespace-pre-wrap break-words">
                    {renderedPreviewText || "Sua mensagem aparecerá aqui..."}
                  </p>
                  {usesTextLink && urlValidation.isValid && !renderedPreviewText.includes(urlValidation.normalized) && (
                    <p className="break-all font-medium text-indigo-600 underline dark:text-indigo-400">
                      {urlValidation.normalized}
                    </p>
                  )}
                </div>

                {usesButton && (
                  <div className="flex items-center justify-center gap-1.5 border-t border-indigo-500/20 bg-white/80 px-3 py-2 text-xs font-semibold text-indigo-600 dark:bg-white/[0.04] dark:text-indigo-400">
                    <span>{trimmedButtonLabel || "Abrir link"}</span>
                    <ExternalLink className="h-3 w-3" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={cn(
                "rounded-lg border p-3 text-xs",
                feedback.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              )}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending
              ? "Enviando com cadência segura..."
              : `Disparar para ${batchCount} elegíveis`}
          </button>

          {hasMultipleBatches && (
            <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
              Lote limitado a {maxPerRun} por disparo — os demais serão liberados no próximo disparo.
            </p>
          )}
        </form>

        {/* Compliance Audit Table */}
        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-white/[0.07] dark:bg-[#111216] lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
              Auditoria de Elegibilidade
            </h2>
            <div className="flex rounded-lg border border-zinc-200 p-0.5 dark:border-white/10">
              <button
                type="button"
                onClick={() => setViewTab("eligible")}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition",
                  viewTab === "eligible"
                    ? "bg-emerald-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                )}
              >
                Elegíveis ({eligibleList.length})
              </button>
              <button
                type="button"
                onClick={() => setViewTab("blocked")}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition",
                  viewTab === "blocked"
                    ? "bg-rose-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                )}
              >
                Bloqueados ({blockedList.length})
              </button>
            </div>
          </div>

          <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {(viewTab === "eligible" ? eligibleList : blockedList).length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                {viewTab === "eligible"
                  ? "Nenhum contato dentro da janela segura de 23h com os filtros atuais."
                  : "Nenhum contato bloqueado neste filtro."}
              </p>
            ) : (
              (viewTab === "eligible" ? eligibleList : blockedList).map((r) => (
                <div
                  key={r.contactId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/70 bg-zinc-50/70 px-3 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {r.eligible ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      )}
                      <span className="truncate text-sm font-medium text-zinc-900 dark:text-white">
                        {r.contactName}
                      </span>
                      <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {r.contactHandle}
                      </span>
                      <ChannelBadge channel={r.channel as ChannelType} />
                    </div>
                    <p className="mt-0.5 pl-6 text-xs text-zinc-600 dark:text-zinc-400">
                      {r.reasonLabel}
                      {r.lastInboundSource
                        ? ` • Origem: ${SOURCE_LABELS[r.lastInboundSource] || r.lastInboundSource}`
                        : ""}
                    </p>
                  </div>

                  {r.eligible && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      <Clock className="h-3 w-3" />
                      {Math.floor(r.remainingMinutes / 60)}h
                      {String(r.remainingMinutes % 60).padStart(2, "0")}m
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Campaign History */}
      <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-white/[0.07] dark:bg-[#111216]">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-zinc-500" />
          <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
            Histórico de Disparos
          </h2>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Nenhuma campanha em massa disparada ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200/70 px-3 py-2.5 text-xs dark:border-white/[0.06]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-zinc-900 dark:text-white">
                      {item.name}
                    </p>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {formatHistoryDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-zinc-500 dark:text-zinc-400">
                    {item.messagePreview}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                    {item.sentCount} enviadas
                  </span>
                  <span className="rounded bg-zinc-500/10 px-2 py-0.5 text-zinc-600 dark:text-zinc-300">
                    {item.skippedCount} bloqueadas
                  </span>
                  {item.failedCount > 0 && (
                    <span className="rounded bg-rose-500/10 px-2 py-0.5 text-rose-600 dark:text-rose-300">
                      {item.failedCount} erros
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Pre-flight Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!sending) setConfirmOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111216]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="confirm-modal-title"
                  className="text-base font-semibold text-zinc-900 dark:text-white"
                >
                  Confirmar Disparo em Lote
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Revise os detalhes antes de iniciar o envio na API oficial.
                </p>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 disabled:opacity-50 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400">Campanha</span>
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {campaignName.trim() || "Campanha 24h"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400">Destinatários</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {hasMultipleBatches
                    ? `${batchCount} de ${eligibleCount} elegíveis — Lote 1`
                    : `${batchCount} contato${batchCount === 1 ? "" : "s"}`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400">Duração estimada</span>
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  ~{estimatedSeconds}s (cadência segura)
                </span>
              </div>
              {usesLink && urlValidation.isValid && (
                <div className="flex items-start justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-white/[0.06]">
                  <span className="shrink-0 text-zinc-500 dark:text-zinc-400">Link</span>
                  <span className="truncate font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                    {urlValidation.normalized}
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3 text-xs text-zinc-700 dark:text-zinc-300">
              <p className="mb-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                Resumo de Compliance Meta
              </p>
              <ul className="space-y-1 text-[11px]">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  Janela segura de {preview?.safeWindowHours ?? 23}h revalidada antes de cada envio
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  Comentários públicos não liberam envio na DM
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  Opt-outs e automações pausadas bloqueados
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void executeBroadcast()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? sendingProgress || "Disparando lote..." : "Confirmar e Disparar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
