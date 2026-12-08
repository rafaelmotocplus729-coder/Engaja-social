"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Plus,
  Play,
  Pause,
  Workflow,
  RefreshCw,
  Check,
  AlertCircle,
  MessageSquareText,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { QUICK_GOAL_TEMPLATES } from "@/lib/mock-data";
import { ChannelBadge } from "@/components/channel-badge";
import { cn } from "@/lib/utils";
import { TriggerType } from "@/types/engaja";

function sanitizePreview(text?: string | null): string {
  if (!text) return "Mensagem sem texto";
  const trimmed = text.trim();
  if (!trimmed || trimmed === "[object Object]") {
    return "Anexo ou mídia recebida";
  }
  return trimmed;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function DashboardPage() {
  const router = useRouter();
  const {
    flows,
    contacts,
    conversations,
    channels,
    connectedAccounts,
    missions,
    isLoading,
    accountsLoading,
    syncing,
    syncZernio,
    toggleFlowActive,
    createFlowFromTemplate,
  } = useEngaja();

  const [syncFeedback, setSyncFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const totalExecutions = flows.reduce((sum, f) => sum + f.executions, 0);
  const totalClicks = flows.reduce((sum, f) => sum + f.linkClicks, 0);
  const totalLeadsCaptured = flows.reduce((sum, f) => sum + f.leadsCaptured, 0);
  const activeFlowsCount = flows.filter((f) => f.active).length;
  const pausedFlowsCount = flows.length - activeFlowsCount;

  const activeZernioAccounts = connectedAccounts.filter((a) => a.connected);
  const connectedChannelsCount =
    activeZernioAccounts.length > 0
      ? activeZernioAccounts.length
      : channels.filter((c) => c.connected).length;

  const primaryAccount =
    activeZernioAccounts.find((a) => a.platform.includes("insta")) ||
    activeZernioAccounts[0];

  const unreadMessagesCount = conversations.reduce(
    (sum, c) => sum + c.unreadCount,
    0
  );

  const ctr =
    totalExecutions > 0 ? Math.round((totalClicks / totalExecutions) * 100) : 0;
  const savedMinutes = Math.round(totalExecutions * 1.5);
  const savedHours = Math.floor(savedMinutes / 60);
  const savedRemainingMinutes = savedMinutes % 60;

  const handleSync = async () => {
    setSyncFeedback(null);
    const result = await syncZernio();
    if (result.ok) {
      setSyncFeedback({
        type: "success",
        text: `Sincronizado: ${result.conversationsSynced ?? 0} conversas, ${
          result.messagesSynced ?? 0
        } msgs.`,
      });
    } else {
      setSyncFeedback({
        type: "error",
        text: result.error || "Não foi possível sincronizar os canais.",
      });
    }
  };

  const sumByTriggers = (triggers: TriggerType[]) => {
    const matching = flows.filter((f) => triggers.includes(f.triggerType));
    return {
      executions: matching.reduce((sum, f) => sum + f.executions, 0),
      flowCount: matching.length,
    };
  };

  const interactionStats = [
    {
      label: "Mensagens Diretas",
      ...sumByTriggers(["ig_dm", "wa_message", "wa_template", "msg_keyword"]),
    },
    {
      label: "Comentários (Feed/Reels)",
      ...sumByTriggers(["ig_comment"]),
    },
    {
      label: "Comentários em Lives",
      ...sumByTriggers(["ig_live_comment"]),
    },
    {
      label: "Respostas a Stories",
      ...sumByTriggers(["ig_story_reply"]),
    },
    {
      label: "Menções em Stories",
      ...sumByTriggers(["ig_story_mention"]),
    },
  ];

  const maxChannelExecutions = Math.max(
    1,
    ...interactionStats.map((s) => s.executions)
  );

  const contactsById = useMemo(() => {
    const map = new Map<string, (typeof contacts)[number]>();
    for (const contact of contacts) {
      map.set(contact.id, contact);
    }
    return map;
  }, [contacts]);

  const priorityConversations = useMemo(() => {
    return [...conversations]
      .sort((a, b) => {
        if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
        if (a.unreadCount === 0 && b.unreadCount > 0) return 1;
        return b.unreadCount - a.unreadCount;
      })
      .slice(0, 4);
  }, [conversations]);

  const handleTemplateClick = (tpl: (typeof QUICK_GOAL_TEMPLATES)[number]) => {
    const flow = createFlowFromTemplate(tpl.title, tpl.channel, tpl.triggerType);
    router.push(`/automations?flow=${flow.id}`);
  };

  const completedMissions = missions.filter((m) => m.completed).length;
  const missionProgressPct =
    missions.length > 0 ? Math.round((completedMissions / missions.length) * 100) : 0;

  const connectedPlatformsSummary =
    activeZernioAccounts.length > 0
      ? Array.from(
          new Set(
            activeZernioAccounts.map(
              (a) => a.platform.charAt(0).toUpperCase() + a.platform.slice(1)
            )
          )
        ).join(", ")
      : channels
          .filter((c) => c.connected)
          .map((c) => c.channel.charAt(0).toUpperCase() + c.channel.slice(1))
          .join(", ") || "Nenhum canal ativo";

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 pb-12 sm:px-6">
      {/* Header: Compact title, operational status & primary action */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-4 dark:border-white/[0.07]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Visão Geral
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  connectedChannelsCount > 0 ? "bg-emerald-500" : "bg-zinc-400"
                )}
              />
              {primaryAccount?.username || "@resumeai.raphael"}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {unreadMessagesCount > 0 ? (
              <>
                <span className="font-medium text-indigo-600 dark:text-indigo-400">
                  {unreadMessagesCount}{" "}
                  {unreadMessagesCount === 1
                    ? "conversa aguardando resposta"
                    : "conversas aguardando resposta"}
                </span>
                {" · "}
              </>
            ) : (
              "Caixa de entrada em dia · "
            )}
            <span className="tabular-nums">
              {activeFlowsCount}{" "}
              {activeFlowsCount === 1 ? "fluxo ativo" : "fluxos ativos"}
            </span>
            {" · "}
            {accountsLoading
              ? "verificando canais"
              : `${connectedChannelsCount} ${
                  connectedChannelsCount === 1
                    ? "canal conectado"
                    : "canais conectados"
                }`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#0f1117] dark:text-zinc-300 dark:hover:bg-[#161922]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
            <span>{syncing ? "Sincronizando..." : "Sincronizar"}</span>
          </button>

          <Link
            href="/automations"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Automação
          </Link>
        </div>
      </header>

      {syncFeedback && (
        <div
          role="status"
          className={cn(
            "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
            syncFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50/70 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          )}
        >
          {syncFeedback.type === "success" ? (
            <Check className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{syncFeedback.text}</span>
        </div>
      )}

      {/* Unified KPI Strip: Typographic metrics, flat surface, 1px dividers */}
      <section
        aria-label="Indicadores principais"
        className="grid grid-cols-1 divide-y divide-zinc-200/80 rounded-xl border border-zinc-200/80 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 dark:divide-white/[0.07] dark:border-white/[0.07] dark:bg-[#0f1117]"
      >
        <Link
          href="/chat"
          className="group flex flex-col justify-between p-4 transition hover:bg-zinc-50/80 dark:hover:bg-white/[0.02]"
        >
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Conversas</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white">
              {isLoading ? "—" : conversations.length}
            </span>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              {isLoading ? "—" : `${contacts.length} contatos`}
            </span>
          </div>
          <p
            className={cn(
              "mt-1.5 text-xs tabular-nums",
              unreadMessagesCount > 0
                ? "font-medium text-indigo-600 dark:text-indigo-400"
                : "text-zinc-500 dark:text-zinc-400"
            )}
          >
            {unreadMessagesCount > 0
              ? `${unreadMessagesCount} ${
                  unreadMessagesCount === 1 ? "não lida" : "não lidas"
                }`
              : `${totalLeadsCaptured} leads capturados`}
          </p>
        </Link>

        <Link
          href="/automations"
          className="group flex flex-col justify-between p-4 transition hover:bg-zinc-50/80 dark:hover:bg-white/[0.02]"
        >
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Automações</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white">
              {isLoading ? "—" : activeFlowsCount}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {activeFlowsCount === 1 ? "ativa" : "ativas"}
            </span>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              · {isLoading ? "—" : pausedFlowsCount} pausadas
            </span>
          </div>
          <p className="mt-1.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {totalExecutions} execuções totais
          </p>
        </Link>

        <Link
          href="/settings"
          className="group flex flex-col justify-between p-4 transition hover:bg-zinc-50/80 dark:hover:bg-white/[0.02]"
        >
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Canais Conectados</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white">
              {accountsLoading ? "—" : connectedChannelsCount}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {connectedChannelsCount === 1 ? "conta" : "contas"}
            </span>
          </div>
          <p className="mt-1.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
            {accountsLoading ? "Verificando..." : connectedPlatformsSummary}
          </p>
        </Link>

        <div className="flex flex-col justify-between p-4">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Cliques & Tempo Ganho
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white">
              {totalClicks}
            </span>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              cliques ({ctr}% CTR)
            </span>
          </div>
          <p className="mt-1.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {savedHours}h {savedRemainingMinutes}m economizados
          </p>
        </div>
      </section>

      {/* Main Workspace Grid: 7 cols (Automations + Triggers) / 5 cols (Inbox + Onboarding) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-5 lg:col-span-7">
          {/* Automações recentes */}
          <section className="rounded-xl border border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0f1117]">
            <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.07]">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Automações recentes
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Ative, pause ou abra seus fluxos no editor
                </p>
              </div>
              <Link
                href="/automations"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Ver todas <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {flows.length === 0 ? (
              <div
                role="status"
                className="flex flex-col items-center justify-center px-4 py-10 text-center"
              >
                <Workflow className="h-7 w-7 text-zinc-400 dark:text-zinc-600" />
                <p className="mt-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-200">
                  Nenhuma automação criada ainda
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Escolha um modelo abaixo ou crie um novo fluxo do zero.
                </p>
                <Link
                  href="/automations"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Criar primeira automação
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
                {flows.slice(0, 5).map((flow) => (
                  <div
                    key={flow.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/automations?flow=${flow.id}`}
                          className="truncate text-sm font-medium text-zinc-950 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-300"
                        >
                          {flow.name}
                        </Link>
                        <ChannelBadge channel={flow.channel} />
                      </div>
                      <p className="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {flow.executions}{" "}
                        {flow.executions === 1 ? "execução" : "execuções"} ·{" "}
                        {flow.leadsCaptured} leads capturados
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFlowActive(flow.id)}
                      className={cn(
                        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
                        flow.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-white"
                      )}
                    >
                      {flow.active ? (
                        <>
                          <Pause className="h-3 w-3" /> Ativa
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3" /> Pausada
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Disparos por gatilho: Compact horizontal bar list */}
          <section className="rounded-xl border border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0f1117]">
            <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.07]">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Disparos por gatilho
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Distribuição das execuções por ponto de entrada
                </p>
              </div>
              <Link
                href="/analytics"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Análises →
              </Link>
            </div>

            <div className="divide-y divide-zinc-200/60 px-4 dark:divide-white/[0.05]">
              {interactionStats.map((stat) => {
                const sharePct = Math.round(
                  (stat.executions / maxChannelExecutions) * 100
                );
                return (
                  <div
                    key={stat.label}
                    className="grid grid-cols-12 items-center gap-3 py-2.5 text-xs"
                  >
                    <span className="col-span-5 truncate font-medium text-zinc-700 dark:text-zinc-300">
                      {stat.label}
                    </span>
                    <div className="col-span-4 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{
                          width: `${
                            stat.executions > 0 ? Math.max(8, sharePct) : 0
                          }%`,
                        }}
                      />
                    </div>
                    <span className="col-span-1 text-right font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {stat.executions}
                    </span>
                    <span className="col-span-2 text-right tabular-nums text-zinc-500 dark:text-zinc-400">
                      {stat.flowCount}{" "}
                      {stat.flowCount === 1 ? "fluxo" : "fluxos"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="space-y-5 lg:col-span-5">
          {/* Atendimento recente: Immediate inbox visibility */}
          <section className="rounded-xl border border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0f1117]">
            <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.07]">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Atendimento recente
                </h2>
                {unreadMessagesCount > 0 && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                    {unreadMessagesCount}
                  </span>
                )}
              </div>
              <Link
                href="/chat"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Abrir chat <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {priorityConversations.length === 0 ? (
              <div
                role="status"
                className="flex flex-col items-center justify-center px-4 py-8 text-center"
              >
                <MessageSquareText className="h-6 w-6 text-zinc-400 dark:text-zinc-600" />
                <p className="mt-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma conversa sincronizada ainda
                </p>
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="mt-3 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                >
                  Sincronizar mensagens agora →
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
                {priorityConversations.map((conv) => {
                  const contact = contactsById.get(conv.contactId);
                  const displayName = contact?.name || "Contato";
                  return (
                    <Link
                      key={conv.id}
                      href="/chat"
                      className="flex items-center gap-3 px-4 py-3 transition hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-700 dark:bg-white/[0.07] dark:text-zinc-200">
                        {getInitials(displayName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-zinc-950 dark:text-white">
                            {displayName}
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                            {conv.updatedAt}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {sanitizePreview(conv.lastMessagePreview)}
                        </p>
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[10px] font-semibold tabular-nums text-white">
                          {conv.unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Configuração inicial: Compact checklist */}
          <section className="rounded-xl border border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0f1117]">
            <div className="border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.07]">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Configuração inicial
                </h2>
                <span className="font-mono text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                  {completedMissions}/{missions.length}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${missionProgressPct}%` }}
                />
              </div>
            </div>

            <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
              {missions.map((mission) => (
                <Link
                  key={mission.id}
                  href={mission.href}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {mission.completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-zinc-300 dark:text-zinc-600" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate text-xs font-medium",
                          mission.completed
                            ? "text-zinc-500 line-through dark:text-zinc-400"
                            : "text-zinc-900 dark:text-zinc-200"
                        )}
                      >
                        {mission.title}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {mission.reward}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {mission.progress}/{mission.target}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Quick-Start Strip: Clean, low-chrome templates */}
      <section aria-label="Modelos rápidos de automação">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Começar com um modelo
          </h2>
          <Link
            href="/automations"
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
          >
            Abrir editor →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_GOAL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleTemplateClick(tpl)}
              className="group flex flex-col justify-between rounded-xl border border-zinc-200/80 bg-white p-3.5 text-left transition hover:border-indigo-300 hover:bg-zinc-50/50 dark:border-white/[0.07] dark:bg-[#0f1117] dark:hover:border-indigo-500/40 dark:hover:bg-[#161922]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <ChannelBadge channel={tpl.channel} />
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 opacity-0 transition group-hover:opacity-100 dark:text-zinc-500" />
              </div>
              <div className="mt-2.5">
                <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                  {tpl.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {tpl.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
