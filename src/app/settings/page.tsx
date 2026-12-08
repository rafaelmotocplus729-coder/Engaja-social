"use client";

import React from "react";
import {
  Camera,
  MessageCircle,
  MessagesSquare,
  RefreshCw,
  CheckCircle2,
  Video,
  Globe,
  Sparkles,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

const PLATFORM_META: Record<
  string,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
    iconBg: string;
  }
> = {
  instagram: {
    label: "Instagram",
    icon: Camera,
    badgeClass:
      "border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-500/30 dark:bg-pink-500/15 dark:text-pink-300",
    iconBg: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400",
  },
  whatsapp: {
    label: "WhatsApp",
    icon: MessageCircle,
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    iconBg:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  messenger: {
    label: "Messenger",
    icon: MessagesSquare,
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300",
    iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
  },
  youtube: {
    label: "YouTube",
    icon: Video,
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
    iconBg: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
  },
};

const CONNECT_CARDS: {
  channel: ChannelType;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
}[] = [
  {
    channel: "instagram",
    title: "Instagram",
    desc: "Responda comentários em Reels e Posts, reações nos Stories e mensagens no Direct.",
    icon: Camera,
    iconColor: "text-pink-600 dark:text-pink-400",
    iconBg: "bg-pink-50 dark:bg-pink-500/15",
  },
  {
    channel: "whatsapp",
    title: "WhatsApp",
    desc: "Atenda seus clientes no WhatsApp com respostas automáticas, botões e envio de links.",
    icon: MessageCircle,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-50 dark:bg-emerald-500/15",
  },
  {
    channel: "messenger",
    title: "Messenger",
    desc: "Automatize o atendimento da sua página no Facebook e responda clientes na hora.",
    icon: MessagesSquare,
    iconColor: "text-sky-600 dark:text-sky-400",
    iconBg: "bg-sky-50 dark:bg-sky-500/15",
  },
];

export default function SettingsPage() {
  const {
    channels,
    connectedAccounts,
    accountsLoading,
    syncing,
    refreshAccounts,
    syncZernio,
    toggleChannelConnection,
  } = useEngaja();

  const [syncMessage, setSyncMessage] = React.useState<string | null>(null);

  const handleSync = async () => {
    setSyncMessage(null);
    const res = await syncZernio();
    if (res.ok) {
      setSyncMessage(
        `Sincronizado: ${res.conversationsSynced ?? 0} conversas e ${
          res.messagesSynced ?? 0
        } mensagens salvas no Neon.`
      );
    } else {
      setSyncMessage(res.error || "Falha ao sincronizar");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 pb-12 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-white/[0.07]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Canais Conectados
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Gerencie suas contas conectadas para atender clientes e ativar automações.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
            />
            {syncing ? "Sincronizando..." : "Sincronizar Conversas & Leads"}
          </button>

          <button
            onClick={() => refreshAccounts()}
            disabled={accountsLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 shadow-sm transition hover:bg-zinc-50 disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#111114] dark:text-zinc-200 dark:shadow-none dark:hover:bg-white/[0.06]"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", accountsLoading && "animate-spin")}
            />
            {accountsLoading ? "Atualizando..." : "Atualizar Conexões"}
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
          {syncMessage}
        </div>
      )}

      {/* Synced Accounts */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Contas Ativas ({connectedAccounts.length})
          </h2>
        </div>

        {accountsLoading && connectedAccounts.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100/70 dark:border-white/[0.06] dark:bg-white/[0.03]"
              />
            ))}
          </div>
        ) : connectedAccounts.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {connectedAccounts.map((acc) => {
              const meta = PLATFORM_META[acc.platform] || {
                label: acc.platform.charAt(0).toUpperCase() + acc.platform.slice(1),
                icon: Globe,
                badgeClass:
                  "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300",
                iconBg:
                  "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
              };
              const PlatformIcon = meta.icon;

              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-300 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] dark:hover:border-white/[0.15]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {acc.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={acc.avatarUrl}
                          alt={acc.name}
                          className="h-11 w-11 shrink-0 rounded-full border border-zinc-200 object-cover dark:border-white/[0.1]"
                        />
                      ) : (
                        <div
                          className={cn(
                            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                            meta.iconBg
                          )}
                        >
                          {acc.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                          {acc.name}
                        </p>
                        <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {acc.username}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        meta.badgeClass
                      )}
                    >
                      <PlatformIcon className="h-3 w-3" />
                      {meta.label}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-white/[0.06]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      {acc.connected ? "Ativo e Conectado" : "Desconectado"}
                    </span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-white/[0.1] dark:bg-[#111114]/60">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">
              Nenhuma conta sincronizada ainda
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-600 dark:text-zinc-400">
              Conecte seus perfis abaixo ou clique em &ldquo;Atualizar Conexões&rdquo; para
              carregar suas contas ativas.
            </p>
          </div>
        )}
      </section>

      {/* Connect Channels */}
      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Conectar Canais de Atendimento
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
            Escolha onde você deseja ativar suas automações e receber mensagens.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {CONNECT_CARDS.map((card) => {
            const Icon = card.icon;
            const channelState = channels.find((c) => c.channel === card.channel);
            const isConnected = Boolean(channelState?.connected);

            return (
              <div
                key={card.channel}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-xl",
                        card.iconBg
                      )}
                    >
                      <Icon className={cn("h-5 w-5", card.iconColor)} />
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        isConnected
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-500/15 dark:text-zinc-400"
                      )}
                    >
                      {isConnected ? "Conectado" : "Disponível"}
                    </span>
                  </div>

                  <h3 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {card.desc}
                  </p>

                  {channelState?.accountName && (
                    <p className="mt-3 truncate rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:bg-black/40 dark:text-zinc-300">
                      {channelState.accountName}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => toggleChannelConnection(card.channel)}
                  className={cn(
                    "mt-5 w-full rounded-xl px-3 py-2 text-xs font-medium transition",
                    isConnected
                      ? "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                      : "bg-indigo-600 text-white hover:bg-indigo-500"
                  )}
                >
                  {isConnected ? "Desconectar" : `Conectar ${card.title}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
