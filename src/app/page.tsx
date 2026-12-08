"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  MousePointerClick,
  Clock,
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
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { QUICK_GOAL_TEMPLATES } from "@/lib/mock-data";
import { ChannelBadge } from "@/components/channel-badge";
import { cn } from "@/lib/utils";

type Period = "day" | "week" | "month";

const PERIOD_MULTIPLIER: Record<Period, number> = {
  day: 0.15,
  week: 0.55,
  month: 1,
};

export default function DashboardPage() {
  const router = useRouter();
  const {
    flows,
    contacts,
    missions,
    toggleFlowActive,
    createFlowFromTemplate,
  } = useEngaja();
  const [period, setPeriod] = useState<Period>("month");

  const mult = PERIOD_MULTIPLIER[period];
  const totalExecutions = Math.round(
    flows.reduce((sum, f) => sum + f.executions, 0) * mult
  );
  const totalClicks = Math.round(
    flows.reduce((sum, f) => sum + f.linkClicks, 0) * mult
  );
  const totalLeads = Math.round(
    (flows.reduce((sum, f) => sum + f.leadsCaptured, 0) + contacts.length) * mult
  );
  const savedMinutes = Math.round(totalExecutions * 1.8);
  const savedHours = Math.floor(savedMinutes / 60);

  const interactionStats = [
    {
      label: "Mensagens Diretas",
      value: Math.round(312 * mult),
      icon: MessageSquare,
      accent: "text-indigo-400",
    },
    {
      label: "Comentários (Feed/Reels)",
      value: Math.round(428 * mult),
      icon: MessageCircleHeart,
      accent: "text-pink-400",
    },
    {
      label: "Comentários em Lives",
      value: Math.round(64 * mult),
      icon: Radio,
      accent: "text-rose-400",
    },
    {
      label: "Respostas a Stories",
      value: Math.round(145 * mult),
      icon: MessageSquare,
      accent: "text-violet-400",
    },
    {
      label: "Menções em Stories",
      value: Math.round(89 * mult),
      icon: AtSign,
      accent: "text-emerald-400",
    },
  ];

  const handleTemplateClick = (tpl: (typeof QUICK_GOAL_TEMPLATES)[number]) => {
    const flow = createFlowFromTemplate(tpl.title, tpl.channel, tpl.triggerType);
    router.push(`/automations?flow=${flow.id}`);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Olá, Raphael!
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Resumo das suas automações de Instagram, WhatsApp e Messenger.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#111114] p-1">
            {(
              [
                { id: "day", label: "Dia" },
                { id: "week", label: "Semana" },
                { id: "month", label: "Mês" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-medium transition",
                  period === p.id
                    ? "bg-white/[0.1] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Link
            href="/automations"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Automação
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Mensagens respondidas
            </span>
            <MessageSquare className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {totalExecutions}
          </p>
          <p className="mt-1 text-xs text-emerald-400">
            +24% vs período anterior
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Cliques em links
            </span>
            <MousePointerClick className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {totalClicks}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            CTR médio de{" "}
            {totalExecutions > 0
              ? Math.round((totalClicks / totalExecutions) * 100)
              : 0}
            %
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Economia de tempo
            </span>
            <Clock className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {savedHours}h {savedMinutes % 60}m
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Atendimento 100% automatizado
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Novos contatos (CRM)
            </span>
            <UserPlus className="h-4 w-4 text-pink-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {totalLeads}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {contacts.length} contatos salvos na base
          </p>
        </div>
      </div>

      {/* Interações Recebidas (Gaio-style breakdown) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Interações recebidas por gatilho
            </h2>
            <p className="text-xs text-zinc-400">
              Eventos capturados em tempo real pela API oficial da Meta
            </p>
          </div>
          <Link
            href="/crm"
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            Ver contatos →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {interactionStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <Icon className={cn("h-4 w-4", stat.accent)} />
                  <span className="text-[11px] text-zinc-500">Meta API</span>
                </div>
                <p className="mt-2.5 text-2xl font-semibold text-white">
                  {stat.value}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">{stat.label}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Two-Column: Onboarding Missions + Active Flows */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Missions */}
        <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-indigo-950/40 via-[#111114] to-[#111114] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                Primeiros passos
              </span>
              <h2 className="mt-2 text-base font-semibold text-white">
                Complete as missões
              </h2>
            </div>
            <span className="text-xs font-mono text-zinc-400">
              {missions.filter((m) => m.completed).length}/{missions.length}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {missions.map((mission) => (
              <Link
                key={mission.id}
                href={mission.href}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/30 px-3.5 py-2.5 transition hover:border-indigo-500/30"
              >
                <div className="flex items-center gap-2.5">
                  {mission.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-zinc-600" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-zinc-200">
                      {mission.title}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Recompensa: {mission.reward}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  {mission.progress}/{mission.target}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Active Automations */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Automações recentes
              </h2>
              <p className="text-xs text-zinc-400">
                Ative, pause ou edite seus fluxos visuais
              </p>
            </div>
            <Link
              href="/automations"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Todas automações <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {flows.slice(0, 4).map((flow) => (
              <div
                key={flow.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 transition hover:border-white/[0.12]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/automations?flow=${flow.id}`}
                      className="truncate text-sm font-medium text-white hover:text-indigo-300"
                    >
                      {flow.name}
                    </Link>
                    <ChannelBadge channel={flow.channel} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {flow.executions} execuções · {flow.leadsCaptured} leads
                    capturados
                  </p>
                </div>

                <button
                  onClick={() => toggleFlowActive(flow.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                    flow.active
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-white"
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
        </div>
      </div>

      {/* Quick Goal Templates (Gaio-inspired) */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">
            Escolha um objetivo e comece em minutos
          </h2>
          <span className="text-xs text-zinc-500">
            Clique para abrir no Flow Builder
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_GOAL_TEMPLATES.map((tpl, idx) => {
            const Icons = [Link2, MessageSquare, UserPlus, UsersIcon, ShoppingBag];
            const Icon = Icons[idx % Icons.length];
            return (
              <button
                key={tpl.id}
                onClick={() => handleTemplateClick(tpl)}
                className="group flex flex-col items-start rounded-2xl border border-white/[0.08] bg-[#111114] p-4 text-left transition hover:border-indigo-500/40 hover:bg-[#15151a]"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-indigo-400 group-hover:bg-indigo-500/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <ChannelBadge channel={tpl.channel} />
                </div>
                <p className="mt-3 text-sm font-medium text-white">
                  {tpl.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {tpl.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function UsersIcon({ className }: { className?: string }) {
  return <UserPlus className={className} />;
}
