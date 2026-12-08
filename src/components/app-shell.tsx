"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Workflow,
  MessageSquareText,
  Users,
  Settings2,
  Sparkles,
  ArrowUpRight,
  Zap,
  Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEngaja } from "@/context/engaja-context";

const NAV_ITEMS = [
  { href: "/", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/automations", label: "Automações", icon: Workflow },
  { href: "/chat", label: "Live Chat", icon: MessageSquareText },
  { href: "/crm", label: "CRM & Contatos", icon: Users },
  { href: "/settings", label: "Canais & API", icon: Settings2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { conversations, channels, createFlowFromPrompt } = useEngaja();
  const [aiPrompt, setAiPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const unreadTotal = conversations.reduce((acc, c) => acc + c.unreadCount, 0);
  const connectedCount = channels.filter((c) => c.connected).length;

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    try {
      const flow = createFlowFromPrompt(aiPrompt.trim());
      setAiPrompt("");
      router.push(`/automations?flow=${flow.id}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-white/[0.07] bg-[#0c0c0f]/95 backdrop-blur-xl">
        {/* Brand */}
        <div className="flex h-14 items-center gap-2.5 border-b border-white/[0.07] px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-indigo-500/20">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-white">
              Engaja Social
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              CRM & Flow OS
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-all",
                  active
                    ? "bg-white/[0.08] text-white shadow-sm ring-1 ring-white/[0.08]"
                    : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 transition-colors",
                      active
                        ? "text-indigo-400"
                        : "text-zinc-500 group-hover:text-zinc-300"
                    )}
                  />
                  {item.label}
                </span>
                {item.href === "/chat" && unreadTotal > 0 && (
                  <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                    {unreadTotal}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Channels Status Card */}
        <div className="border-t border-white/[0.07] p-3">
          <Link
            href="/settings"
            className="block rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 transition hover:border-indigo-500/30 hover:bg-white/[0.04]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                Canais Meta
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <span className="text-xs text-zinc-400">
                {connectedCount}/3 conectados
              </span>
            </div>
          </Link>

          <div className="mt-3 flex items-center gap-2.5 px-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
              RN
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-zinc-200">
                Raphael
              </p>
              <p className="truncate text-[10px] text-zinc-500">
                Workspace Principal
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col pl-60">
        <main className="flex-1 pb-24">{children}</main>

        {/* Bottom Floating AI Command Bar (Gaio-inspired, Raycast-styled) */}
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center pl-60">
          <form
            onSubmit={handleAiSubmit}
            className="pointer-events-auto flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#111115]/90 px-3 py-2 shadow-2xl shadow-black/60 backdrop-blur-xl focus-within:border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500/20"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Peça à IA: ex. 'Criar automação de comentário no Reel enviando WhatsApp'..."
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!aiPrompt.trim() || isGenerating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{isGenerating ? "Gerando..." : "Gerar Fluxo"}</span>
              <Send className="h-3 w-3" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
