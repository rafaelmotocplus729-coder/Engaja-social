"use client";

import React, { useState } from "react";
import {
  Camera,
  MessageCircle,
  MessagesSquare,
  CheckCircle2,
  Copy,
  Check,
  Server,
  Cloud,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const { channels, toggleChannelConnection } = useEngaja();
  const [copied, setCopied] = useState(false);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/webhooks/meta`
      : "https://seu-dominio.com/api/webhooks/meta";

  const copyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const CHANNEL_META = {
    instagram: {
      title: "Instagram Graph API",
      desc: "Comentários em Posts/Reels, Lives, Stories e Direct Messages.",
      icon: Camera,
      color: "text-pink-400",
    },
    whatsapp: {
      title: "WhatsApp Business Cloud API",
      desc: "Mensagens oficiais, templates aprovados, botões e mídias.",
      icon: MessageCircle,
      color: "text-emerald-400",
    },
    messenger: {
      title: "Facebook Messenger",
      desc: "Automações de página, comentários e Click-to-Messenger Ads.",
      icon: MessagesSquare,
      color: "text-sky-400",
    },
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-7">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Canais & Integrações Meta
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Conecte suas contas oficiais e configure os webhooks na Meta for Developers.
        </p>
      </div>

      {/* Channels Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {channels.map((ch) => {
          const meta = CHANNEL_META[ch.channel];
          const Icon = meta.icon;
          return (
            <div
              key={ch.channel}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111114] p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <Icon className={cn("h-5 w-5", meta.color)} />
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                      ch.connected
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-zinc-500/15 text-zinc-400"
                    )}
                  >
                    {ch.connected ? "Conectado" : "Desconectado"}
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-semibold text-white">
                  {meta.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {meta.desc}
                </p>
                {ch.accountName && (
                  <p className="mt-3 rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
                    {ch.accountName}
                  </p>
                )}
              </div>

              <button
                onClick={() => toggleChannelConnection(ch.channel)}
                className={cn(
                  "mt-4 w-full rounded-xl px-3 py-2 text-xs font-medium transition",
                  ch.connected
                    ? "border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-rose-500/15 hover:text-rose-300"
                    : "bg-indigo-600 text-white hover:bg-indigo-500"
                )}
              >
                {ch.connected ? "Desconectar" : "Conectar Conta"}
              </button>
            </div>
          );
        })}
      </div>

      {/* Webhook Config */}
      <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/30 via-[#111114] to-[#111114] p-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
              Recomendado · Sem App Review da Meta
            </span>
            <h2 className="mt-2 text-sm font-semibold text-white">
              Webhook Unificado Zernio (Instagram + WhatsApp + Messenger)
            </h2>
          </div>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          No painel do <span className="text-zinc-200">Zernio</span>, cadastre a
          URL abaixo para receber mensagens e comentários em tempo real e
          configure <code className="text-zinc-200">ZERNIO_API_KEY</code> na
          Vercel.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="flex-1 rounded-xl border border-white/[0.08] bg-black/50 px-3.5 py-2.5 font-mono text-xs text-emerald-300">
            {webhookUrl.replace("/api/webhooks/meta", "/api/webhooks/zernio")}
          </code>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
        <h2 className="text-sm font-semibold text-white">
          Webhook Direto Meta for Developers (Opcional)
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Use esta URL caso opte por configurar um App próprio em{" "}
          <span className="text-zinc-200">developers.facebook.com</span>.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="flex-1 rounded-xl border border-white/[0.08] bg-black/50 px-3.5 py-2.5 font-mono text-xs text-indigo-300">
            {webhookUrl}
          </code>
          <button
            onClick={copyWebhook}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-white/[0.1]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" /> Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copiar URL
              </>
            )}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            Verify Token padrão:{" "}
            <code className="text-zinc-200">
              engaja_social_verify_token_2026
            </code>{" "}
            (configurável via <code className="text-zinc-200">META_WEBHOOK_VERIFY_TOKEN</code>)
          </span>
        </div>
      </div>

      {/* Deploy Comparison */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cloud className="h-4 w-4 text-indigo-400" /> Deploy na Vercel
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-zinc-400">
            <li>• Use Neon ou Supabase para `DATABASE_URL`</li>
            <li>• Use Upstash Redis para `REDIS_URL`</li>
            <li>• `vercel.json` já configurado para `gru1` (São Paulo)</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Server className="h-4 w-4 text-emerald-400" /> Deploy em VPS (Docker)
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-zinc-400">
            <li>• `docker-compose.yml` sobe App + Postgres 16 + Redis 7</li>
            <li>• `Dockerfile` usa Next.js `standalone` otimizado</li>
            <li>• Ideal com Coolify, EasyPanel ou Nginx + Certbot HTTPS</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
