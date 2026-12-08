"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  MousePointerClick,
  Users,
  Zap,
  Target,
  Filter,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Hash,
} from "lucide-react";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

interface AnalyticsData {
  summary: {
    totalExecutions: number;
    uniqueUsers: number;
    totalClicks: number;
    ctr: number;
    totalLeads: number;
    conversionRate: number;
  };
  flows: {
    id: string;
    name: string;
    channel: string;
    triggerType: string;
  }[];
  flowAnalytics: {
    id: string;
    name: string;
    channel: string;
    triggerType: string;
    active: boolean;
    executions: number;
    uniqueUsers: number;
    clicks: number;
    ctr: number;
    leads: number;
    conversionRate: number;
    keywords: string[];
  }[];
  originBreakdown: {
    triggerType: string;
    count: number;
    percent: number;
  }[];
  channelBreakdown: {
    channel: string;
    count: number;
    percent: number;
  }[];
  keywordBreakdown: {
    keyword: string;
    count: number;
  }[];
  participants: {
    contactId: string | null;
    contactName: string;
    contactHandle: string;
    channel: string;
    triggerType: string;
    flowId: string;
    flowName: string;
    keyword: string | null;
    clicked: boolean;
    timestamp: string;
  }[];
}

const TRIGGER_LABELS: Record<string, string> = {
  ig_story_reply: "Resposta de Story (IG)",
  ig_comment: "Comentário em Post/Reel (IG)",
  ig_dm: "Direct Recebido (IG)",
  ig_story_mention: "Menção em Story (IG)",
  ig_live_comment: "Comentário em Live (IG)",
  wa_message: "Mensagem Recebida (WhatsApp)",
  wa_template: "Template (WhatsApp)",
  msg_keyword: "Palavra-chave (Messenger)",
};

function formatOriginLabel(triggerType: string): string {
  return TRIGGER_LABELS[triggerType] || triggerType;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [flowId, setFlowId] = useState("all");
  const [channel, setChannel] = useState("all");
  const [triggerType, setTriggerType] = useState("all");
  const [period, setPeriod] = useState("30d");

  const fetchAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      const qs = new URLSearchParams({
        flowId,
        channel,
        triggerType,
        period,
      });
      const res = await fetch(`/api/analytics?${qs.toString()}`, {
        cache: "no-store",
        signal,
      });
      if (res.ok) {
        return (await res.json()) as AnalyticsData;
      }
      return null;
    },
    [flowId, channel, triggerType, period]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAnalytics(controller.signal)
      .then((json) => {
        if (json) setData(json);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[Analytics] Failed to load:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchAnalytics]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const json = await fetchAnalytics();
      if (json) setData(json);
    } catch (err) {
      console.error("[Analytics] Failed to load:", err);
    } finally {
      setLoading(false);
    }
  };

  const summary = data?.summary ?? {
    totalExecutions: 0,
    uniqueUsers: 0,
    totalClicks: 0,
    ctr: 0,
    totalLeads: 0,
    conversionRate: 0,
  };

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-6 dark:bg-[#09090b]">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h1 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Análises por Fluxos (Campanhas)
              </h1>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Acompanhe de onde vieram os usuários, taxa de clique (CTR), palavras-chave e desempenho de cada automação.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Atualizar
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-white/[0.08] dark:bg-[#0e0e12]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <Filter className="h-3.5 w-3.5" />
            Filtros:
          </div>

          <select
            value={flowId}
            onChange={(e) => setFlowId(e.target.value)}
            aria-label="Filtrar por fluxo ou campanha"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          >
            <option value="all">Todas as Campanhas / Fluxos</option>
            {(data?.flows || []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            aria-label="Filtrar por canal"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          >
            <option value="all">Todos os Canais</option>
            <option value="instagram">Instagram</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="messenger">Messenger</option>
          </select>

          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value)}
            aria-label="Filtrar por origem"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          >
            <option value="all">Todas as Origens (Gatilhos)</option>
            {Object.entries(TRIGGER_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Filtrar por período"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          >
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="90d">Últimos 90 dias</option>
            <option value="all">Todo o período</option>
          </select>

          {(flowId !== "all" || channel !== "all" || triggerType !== "all") && (
            <button
              type="button"
              onClick={() => {
                setFlowId("all");
                setChannel("all");
                setTriggerType("all");
              }}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Limpar filtros
            </button>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Disparos (Execuções)</span>
              <Zap className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
              {summary.totalExecutions}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {summary.uniqueUsers} usuários únicos alcançados
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Cliques em Links</span>
              <MousePointerClick className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
              {summary.totalClicks}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Rastreamento automático nos botões
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Taxa de Clique (CTR)</span>
              <Target className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.ctr}%
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Cliques divididos por disparos
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Leads Capturados</span>
              <Users className="h-4 w-4 text-violet-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
              {summary.totalLeads}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Conversão de {summary.conversionRate}%
            </p>
          </div>
        </div>

        {/* Origin & Channel & Keywords Breakdown */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Origem dos Usuários */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              De onde vieram os usuários (Origem)
            </h2>
            <div className="mt-4 space-y-3">
              {data?.originBreakdown && data.originBreakdown.length > 0 ? (
                data.originBreakdown.map((item) => (
                  <div key={item.triggerType} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {formatOriginLabel(item.triggerType)}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {item.count} ({item.percent}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${Math.min(100, item.percent)}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-zinc-500">
                  Nenhum dado de origem registrado no período.
                </p>
              )}
            </div>
          </div>

          {/* Canais */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Distribuição por Canal
            </h2>
            <div className="mt-4 space-y-3">
              {data?.channelBreakdown && data.channelBreakdown.length > 0 ? (
                data.channelBreakdown.map((item) => (
                  <div key={item.channel} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <ChannelBadge channel={item.channel as ChannelType} />
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {item.count} ({item.percent}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-pink-500"
                        style={{ width: `${Math.min(100, item.percent)}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-zinc-500">
                  Nenhum dado de canal registrado no período.
                </p>
              )}
            </div>
          </div>

          {/* Palavras-chave */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Palavras-chave que mais ativaram
            </h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {data?.keywordBreakdown && data.keywordBreakdown.length > 0 ? (
                data.keywordBreakdown.map((kw) => (
                  <span
                    key={kw.keyword}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-800 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200"
                  >
                    <Hash className="h-3 w-3 text-indigo-500" />
                    {kw.keyword}
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {kw.count}
                    </span>
                  </span>
                ))
              ) : (
                <p className="text-xs text-zinc-500">
                  As próximas ativações registrarão a palavra-chave exata aqui.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Campaigns Table */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-[#0e0e12]">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-white/[0.08]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Desempenho por Campanha (Fluxo)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase text-zinc-500 dark:border-white/[0.08] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-4 py-2.5">Fluxo / Campanha</th>
                  <th className="px-4 py-2.5">Canal</th>
                  <th className="px-4 py-2.5">Origem (Gatilho)</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Disparos</th>
                  <th className="px-4 py-2.5 text-right">Cliques</th>
                  <th className="px-4 py-2.5 text-right">CTR</th>
                  <th className="px-4 py-2.5 text-right">Leads</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                {(data?.flowAnalytics || []).map((f) => (
                  <tr
                    key={f.id}
                    className="transition hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3 font-medium text-zinc-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => setFlowId(f.id)}
                        className="text-left hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                      >
                        {f.name}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <ChannelBadge channel={f.channel as ChannelType} />
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {formatOriginLabel(f.triggerType)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
                          f.active
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-400"
                        )}
                      >
                        {f.active ? "Ativa" : "Pausada"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-zinc-900 dark:text-white">
                      {f.executions}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-700 dark:text-zinc-300">
                      {f.clicks}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {f.ctr}%
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-700 dark:text-zinc-300">
                      {f.leads}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/automations?flow=${f.id}`}
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Editar <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {(!data?.flowAnalytics || data.flowAnalytics.length === 0) && (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-6 text-center text-xs text-zinc-500"
                    >
                      Nenhum fluxo encontrado para os filtros selecionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Participants / Users in Campaign */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-[#0e0e12]">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-white/[0.08]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Usuários que entraram na campanha ({data?.participants.length || 0})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase text-zinc-500 dark:border-white/[0.08] dark:bg-white/[0.02]">
                <tr>
                  <th className="px-4 py-2.5">Usuário</th>
                  <th className="px-4 py-2.5">Canal</th>
                  <th className="px-4 py-2.5">Origem</th>
                  <th className="px-4 py-2.5">Campanha / Fluxo</th>
                  <th className="px-4 py-2.5">Palavra-chave</th>
                  <th className="px-4 py-2.5">Clicou no link?</th>
                  <th className="px-4 py-2.5 text-right">Data / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                {(data?.participants || []).map((p, idx) => (
                  <tr
                    key={`${p.flowId}-${p.contactHandle}-${idx}`}
                    className="transition hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900 dark:text-white">
                        {p.contactName}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {p.contactHandle}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ChannelBadge channel={p.channel as ChannelType} />
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {formatOriginLabel(p.triggerType)}
                    </td>
                    <td className="px-4 py-3 text-zinc-800 dark:text-zinc-200">
                      {p.flowName}
                    </td>
                    <td className="px-4 py-3">
                      {p.keyword ? (
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                          {p.keyword}
                        </span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {p.clicked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Sim
                        </span>
                      ) : (
                        <span className="text-[11px] text-zinc-400">Não</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-500">
                      {new Date(p.timestamp).toLocaleString("pt-BR")}
                    </td>
                  </tr>
                ))}
                {(!data?.participants || data.participants.length === 0) && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-6 text-center text-xs text-zinc-500"
                    >
                      Nenhum usuário registrado para os filtros selecionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
