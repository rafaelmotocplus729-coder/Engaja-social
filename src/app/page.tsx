"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  MousePointerClick,
  UserPlus,
  ArrowRight,
  CheckCircle2,
  Circle,
  Link2,
  AtSign,
  Radio,
  MessageCircleHeart,
  ShoppingBag,
  Plus,
  Play,
  Pause,
  Workflow,
  RefreshCw,
  MessageSquareText,
  Sparkles,
  Camera,
  Check,
  AlertCircle,
} from "lucide-react";

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3v6Z" />
    </svg>
  );
}
import { useEngaja } from "@/context/engaja-context";
import { QUICK_GOAL_TEMPLATES } from "@/lib/mock-data";
import { ChannelBadge } from "@/components/channel-badge";
import { cn } from "@/lib/utils";
import { TriggerType } from "@/types/engaja";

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

  const handleSyncInstagram = async () => {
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
        text: result.error || "Não foi possível sincronizar com o Zernio.",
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
      icon: MessageSquare,
      accent: "text-indigo-600 dark:text-indigo-400",
      iconBg: "bg-indigo-50 dark:bg-indigo-500/10",
    },
    {
      label: "Comentários (Feed/Reels)",
      ...sumByTriggers(["ig_comment"]),
      icon: MessageCircleHeart,
      accent: "text-pink-600 dark:text-pink-400",
      iconBg: "bg-pink-50 dark:bg-pink-500/10",
    },
    {
      label: "Comentários em Lives",
      ...sumByTriggers(["ig_live_comment"]),
      icon: Radio,
      accent: "text-rose-600 dark:text-rose-400",
      iconBg: "bg-rose-50 dark:bg-rose-500/10",
    },
    {
      label: "Respostas a Stories",
      ...sumByTriggers(["ig_story_reply"]),
      icon: MessageSquare,
      accent: "text-violet-600 dark:text-violet-400",
      iconBg: "bg-violet-50 dark:bg-violet-500/10",
    },
    {
      label: "Menções em Stories",
      ...sumByTriggers(["ig_story_mention"]),
      icon: AtSign,
      accent: "text-emerald-600 dark:text-emerald-400",
      iconBg: "bg-emerald-50 dark:bg-emerald-500/10",
    },
  ];

  const handleTemplateClick = (tpl: (typeof QUICK_GOAL_TEMPLATES)[number]) => {
    const flow = createFlowFromTemplate(tpl.title, tpl.channel, tpl.triggerType);
    router.push(`/automations?flow=${flow.id}`);
  };

  const completedMissions = missions.filter((m) => m.completed).length;
  const missionProgressPct =
    missions.length > 0 ? Math.round((completedMissions / missions.length) * 100) : 0;
  const maxChannelExecutions = Math.max(
    1,
    ...interactionStats.map((s) => s.executions)
  );

  const connectedPlatformsSummary =
    activeZernioAccounts.length > 0
      ? Array.from(
          new Set(
            activeZernioAccounts.map((a) =>
              a.platform.charAt(0).toUpperCase() + a.platform.slice(1)
            )
          )
        ).join(", ")
      : channels
          .filter((c) => c.connected)
          .map((c) => c.channel.charAt(0).toUpperCase() + c.channel.slice(1))
          .join(", ") || "Nenhum canal ativo";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-12 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-white/[0.07]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Olá, Raphael!
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {primaryAccount?.username || "@resumeai.raphael"}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Acompanhe em tempo real suas conversas no Neon, automações e canais Zernio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-[#0f1117] dark:text-zinc-300 dark:shadow-none dark:hover:border-white/[0.16] dark:hover:bg-[#161922]"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                connectedChannelsCount > 0
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                  : "bg-zinc-400 dark:bg-zinc-600"
              )}
            />
            <span className="tabular-nums">
              {connectedChannelsCount}{" "}
              {connectedChannelsCount === 1 ? "canal conectado" : "canais conectados"}
            </span>
          </Link>

          <Link
            href="/automations"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Automação
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Conversas & Contatos reais do Neon */}
        <Link
          href="/chat"
          className="group rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs transition hover:border-pink-300/80 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] dark:hover:border-pink-500/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Conversas & Contatos
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-pink-50 text-pink-600 transition group-hover:scale-105 dark:bg-pink-500/10 dark:text-pink-400">
              <UserPlus className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-white">
              {isLoading ? "—" : conversations.length}
            </p>
            <span className="text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
              conversas · {isLoading ? "—" : contacts.length} contatos
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs">
            <span
              className={cn(
                "font-medium",
                unreadMessagesCount > 0
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-zinc-500 dark:text-zinc-400"
              )}
            >
              {unreadMessagesCount > 0
                ? `${unreadMessagesCount} ${
                    unreadMessagesCount === 1 ? "não lida" : "não lidas"
                  }`
                : `${totalLeadsCaptured} leads capturados`}
            </span>
            <span className="text-[11px] text-zinc-400 transition group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300">
              Abrir chat →
            </span>
          </div>
        </Link>

        {/* Card 2: Fluxos Ativos vs Pausados */}
        <Link
          href="/automations"
          className="group rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs transition hover:border-indigo-300/80 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] dark:hover:border-indigo-500/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Fluxos de Automação
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:scale-105 dark:bg-indigo-500/10 dark:text-indigo-400">
              <Workflow className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-white">
              {isLoading ? "—" : activeFlowsCount}
            </p>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              ativos
            </span>
            <span className="text-xs text-zinc-400 dark:text-zinc-600">/</span>
            <span className="text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
              {isLoading ? "—" : pausedFlowsCount} pausados
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span className="tabular-nums">{totalExecutions} execuções totais</span>
            <span className="text-[11px] text-zinc-400 transition group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300">
              Gerenciar →
            </span>
          </div>
        </Link>

        {/* Card 3: Canais Conectados */}
        <Link
          href="/settings"
          className="group rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs transition hover:border-emerald-300/80 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] dark:hover:border-emerald-500/30"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Canais Conectados
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition group-hover:scale-105 dark:bg-emerald-500/10 dark:text-emerald-400">
              <Radio className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-white">
            {accountsLoading ? "—" : connectedChannelsCount}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="truncate">
              {accountsLoading ? "Verificando Zernio..." : connectedPlatformsSummary}
            </span>
            <span className="shrink-0 text-[11px] text-zinc-400 transition group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300">
              Configurar →
            </span>
          </div>
        </Link>

        {/* Card 4: Cliques & Tempo Economizado */}
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Cliques & Tempo Ganho
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
              <MousePointerClick className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-white">
              {totalClicks}
            </p>
            <span className="text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
              cliques ({ctr}% CTR)
            </span>
          </div>
          <p className="mt-2.5 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
            {savedHours}h {savedRemainingMinutes}m economizados em atendimento
          </p>
        </div>
      </div>

      {/* Ações Rápidas & Status Zernio */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Ações Rápidas & Status Zernio
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {accountsLoading
                  ? "Sincronizando..."
                  : `${activeZernioAccounts.length || 1} conta(s) ativa(s)`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Sincronize mensagens do Instagram, responda no Live Chat ou otimize vídeos no YouTube Studio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeZernioAccounts.length > 0 ? (
              activeZernioAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-1.5 text-xs dark:border-white/[0.07] dark:bg-[#161922]"
                >
                  {acc.platform.includes("youtube") ? (
                    <YoutubeIcon className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  ) : (
                    <Camera className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                  )}
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {acc.username}
                  </span>
                  <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {acc.statusLabel}
                  </span>
                </div>
              ))
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-1.5 text-xs dark:border-white/[0.07] dark:bg-[#161922]">
                <Camera className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  @resumeai.raphael
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  Zernio Bridge
                </span>
              </div>
            )}
          </div>
        </div>

        {syncFeedback && (
          <div
            role="status"
            className={cn(
              "mt-3 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium",
              syncFeedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            )}
          >
            {syncFeedback.type === "success" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" />
            )}
            <span>{syncFeedback.text}</span>
          </div>
        )}

        {/* Action Buttons Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={handleSyncInstagram}
            disabled={syncing}
            className="group flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 text-left transition hover:border-pink-300 hover:bg-pink-50/50 disabled:cursor-wait disabled:opacity-60 dark:border-white/[0.07] dark:bg-[#161922]/70 dark:hover:border-pink-500/30 dark:hover:bg-pink-500/10"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400">
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                {syncing ? "Sincronizando..." : "Sincronizar Instagram"}
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Puxar DMs via Zernio
              </p>
            </div>
          </button>

          <Link
            href="/chat"
            className="group flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-white/[0.07] dark:bg-[#161922]/70 dark:hover:border-indigo-500/30 dark:hover:bg-indigo-500/10"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <MessageSquareText className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                  Abrir Live Chat
                </p>
                {unreadMessagesCount > 0 && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                    {unreadMessagesCount}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Responder clientes agora
              </p>
            </div>
          </Link>

          <Link
            href="/automations"
            className="group flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 text-left transition hover:border-violet-300 hover:bg-violet-50/50 dark:border-white/[0.07] dark:bg-[#161922]/70 dark:hover:border-violet-500/30 dark:hover:bg-violet-500/10"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                Criar Automação
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Editor visual de fluxos
              </p>
            </div>
          </Link>

          <Link
            href="/youtube"
            className="group flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 text-left transition hover:border-red-300 hover:bg-red-50/50 dark:border-white/[0.07] dark:bg-[#161922]/70 dark:hover:border-red-500/30 dark:hover:bg-red-500/10"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <YoutubeIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                YouTube & vidIQ Studio
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                SEO Score & comentários
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Interações por tipo de gatilho */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Interações por canal de entrada
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Total de disparos realizados por cada tipo de gatilho
            </p>
          </div>
          <Link
            href="/crm"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            Ver contatos →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {interactionStats.map((stat) => {
            const Icon = stat.icon;
            const sharePct = Math.round(
              (stat.executions / maxChannelExecutions) * 100
            );
            return (
              <div
                key={stat.label}
                className="flex flex-col justify-between rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3.5 dark:border-white/[0.06] dark:bg-[#161922]/60"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg",
                      stat.iconBg
                    )}
                  >
                    <Icon className={cn("h-3.5 w-3.5", stat.accent)} />
                  </div>
                  <span className="text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                    {stat.flowCount} {stat.flowCount === 1 ? "fluxo" : "fluxos"}
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {stat.executions}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                    {stat.label}
                  </p>
                </div>
                <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-indigo-500/80 transition-all"
                    style={{ width: `${Math.max(stat.executions > 0 ? 12 : 0, sharePct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Column: Primeiros Passos + Automações Recentes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Missions */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-2 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                Primeiros passos
              </span>
              <h2 className="mt-2 text-base font-semibold text-zinc-950 dark:text-white">
                Complete sua configuração
              </h2>
            </div>
            <span className="text-xs font-mono font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {completedMissions}/{missions.length}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${missionProgressPct}%` }}
            />
          </div>

          <div className="mt-4 space-y-2.5">
            {missions.map((mission) => (
              <Link
                key={mission.id}
                href={mission.href}
                className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3.5 py-2.5 transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-white/[0.06] dark:bg-[#161922]/60 dark:hover:border-indigo-500/30 dark:hover:bg-[#161922]"
              >
                <div className="flex items-center gap-2.5">
                  {mission.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-zinc-300 dark:text-zinc-600" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-200">
                      {mission.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Benefício: {mission.reward}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {mission.progress}/{mission.target}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Recent Automations */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-3 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Automações recentes
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ative, pause ou edite seus fluxos de atendimento
              </p>
            </div>
            <Link
              href="/automations"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Todas automações <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {flows.length === 0 ? (
            <div
              role="status"
              className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-4 py-10 text-center dark:border-white/[0.08] dark:bg-white/[0.01]"
            >
              <Workflow className="h-8 w-8 text-zinc-400 dark:text-zinc-600" />
              <p className="mt-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-200">
                Nenhuma automação criada ainda
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Escolha um modelo abaixo ou crie um novo fluxo do zero.
              </p>
              <Link
                href="/automations"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Criar primeira automação
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {flows.slice(0, 4).map((flow) => (
                <div
                  key={flow.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-4 py-3 transition hover:border-zinc-300 dark:border-white/[0.06] dark:bg-[#161922]/60 dark:hover:border-white/[0.12]"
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
                    <p className="mt-0.5 truncate text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {flow.executions} execuções · {flow.leadsCaptured} leads capturados
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFlowActive(flow.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                      flow.active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-400 dark:hover:text-white"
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
      </div>

      {/* Quick Goal Templates */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
            Escolha um objetivo e comece em minutos
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Clique para abrir no editor de automações
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_GOAL_TEMPLATES.map((tpl, idx) => {
            const Icons = [
              Link2,
              MessageSquare,
              UserPlus,
              UserPlus,
              ShoppingBag,
            ];
            const Icon = Icons[idx % Icons.length];
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleTemplateClick(tpl)}
                className="group flex flex-col items-start rounded-2xl border border-zinc-200/80 bg-white p-4 text-left shadow-xs transition hover:border-indigo-300 hover:shadow-md dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] dark:hover:border-indigo-500/40 dark:hover:bg-[#161922]"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-indigo-600 transition group-hover:bg-indigo-50 dark:bg-white/[0.05] dark:text-indigo-400 dark:group-hover:bg-indigo-500/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <ChannelBadge channel={tpl.channel} />
                </div>
                <p className="mt-3 text-sm font-medium text-zinc-950 dark:text-white">
                  {tpl.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {tpl.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
