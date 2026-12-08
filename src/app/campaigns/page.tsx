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

const SOURCE_LABELS: Record<string, string> = {
  dm: "DM",
  story_reply: "Resposta ao Story",
  story_mention: "Menção no Story",
  comment: "Comentário",
  live_comment: "Comentário em Live",
};

export default function CampaignsPage() {
  const [channel, setChannel] = useState<string>("instagram");
  const [status, setStatus] = useState<string>("all");
  const [tag, setTag] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [cooldownHours, setCooldownHours] = useState<number>(12);

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(true);
  const [viewTab, setViewTab] = useState<"eligible" | "blocked">("eligible");

  const [campaignName, setCampaignName] = useState<string>("Follow-up 24h");
  const [message, setMessage] = useState<string>(
    "Oi {{contact.name}}! Vi que você interagiu com a gente recentemente. Posso te ajudar com mais alguma informação?"
  );
  const [buttonLabel, setButtonLabel] = useState<string>("");
  const [buttonUrl, setButtonUrl] = useState<string>("");

  const [sending, setSending] = useState<boolean>(false);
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

  const eligibleList = useMemo(
    () => (preview?.recipients ?? []).filter((r) => r.eligible),
    [preview]
  );

  const blockedList = useMemo(
    () => (preview?.recipients ?? []).filter((r) => !r.eligible),
    [preview]
  );

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || preview.eligibleCount === 0 || !message.trim()) return;

    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/campaigns/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: campaignName.trim() || "Campanha 24h",
          message: message.trim(),
          channel,
          status,
          tag,
          search,
          cooldownHours,
          buttonLabel: buttonLabel.trim() || undefined,
          buttonUrl: buttonUrl.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Não foi possível enviar a campanha.",
        });
      } else {
        setFeedback({
          type: "success",
          text: `Campanha "${data.name}" concluída: ${data.sentCount} enviada(s), ${data.skippedCount} bloqueada(s) pela regra da Meta, ${data.failedCount} erro(s).${
            data.remainingEligibleCount > 0
              ? ` Ainda restam ${data.remainingEligibleCount} elegíveis para o próximo lote.`
              : ""
          }`,
        });
        await Promise.all([loadPreview(), loadHistory()]);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de rede ao disparar campanha.",
      });
    } finally {
      setSending(false);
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
                <strong>Cadência segura:</strong> envio sequencial com intervalo entre mensagens e máximo de {preview?.maxPerRun ?? 50} contatos por lote.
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
            {preview?.eligibleCount ?? 0}
          </p>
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
          onSubmit={handleBroadcast}
          className="space-y-4 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-white/[0.07] dark:bg-[#111216] lg:col-span-5"
        >
          <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
            Mensagem da Campanha
          </h2>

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
                    className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-zinc-200 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Escreva a mensagem que será enviada na DM..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              required
            />
          </div>

          <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <Link2 className="h-3.5 w-3.5" />
              Botão com link rastreado (opcional)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={buttonLabel}
                onChange={(e) => setButtonLabel(e.target.value)}
                placeholder="Texto do botão (ex: Ver oferta)"
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              />
              <input
                type="text"
                value={buttonUrl}
                onChange={(e) => setButtonUrl(e.target.value)}
                placeholder="https://seusite.com"
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              />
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
            disabled={
              sending ||
              !preview ||
              preview.eligibleCount === 0 ||
              !preview.zernioConfigured ||
              !message.trim()
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending
              ? "Enviando com cadência segura..."
              : `Disparar para ${Math.min(
                  preview?.eligibleCount ?? 0,
                  preview?.maxPerRun ?? 50
                )} elegíveis`}
          </button>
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

          <div className="max-h-[400px] space-y-2 overflow-y-auto pr-1">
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
                <div>
                  <p className="font-semibold text-zinc-900 dark:text-white">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">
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
    </div>
  );
}
