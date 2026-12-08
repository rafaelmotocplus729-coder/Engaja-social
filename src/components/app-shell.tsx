"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Workflow,
  MessageSquareText,
  Users,
  Radio,
  Sparkles,
  Zap,
  Send,
  Sun,
  Moon,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEngaja } from "@/context/engaja-context";
import { useTheme } from "@/components/theme-provider";

const NAV_ITEMS = [
  { href: "/", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/automations", label: "Automações", icon: Workflow },
  { href: "/chat", label: "Atendimento", icon: MessageSquareText },
  { href: "/crm", label: "Contatos", icon: Users },
  { href: "/settings", label: "Canais", icon: Radio },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { conversations, createFlowFromPrompt } = useEngaja();
  const { theme, toggleTheme } = useTheme();
  const [aiPrompt, setAiPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadTotal = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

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

  const SidebarContent = (
    <>
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-zinc-200/80 px-4 dark:border-white/[0.08]">
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 focus:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-500 shadow-sm shadow-indigo-500/25">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
              Engaja Social
            </span>
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Automação & CRM
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu"
          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 md:hidden dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Navegação principal"
        className="flex-1 space-y-1 p-3"
      >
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
              onClick={() => setMobileMenuOpen(false)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-white/[0.08] dark:text-white dark:ring-white/[0.08]"
                  : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-100"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn(
                    "h-4 w-4 transition-colors",
                    active
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300"
                  )}
                />
                {item.label}
              </span>
              {item.href === "/chat" && unreadTotal > 0 && (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-indigo-500/25 dark:text-indigo-300">
                  {unreadTotal}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Controls: Theme Toggle + User Profile */}
      <div className="space-y-3 border-t border-zinc-200/80 p-3 dark:border-white/[0.08]">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={
            theme === "dark" ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"
          }
          className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/80 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/[0.15] dark:hover:bg-white/[0.06]"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? (
              <Moon className="h-3.5 w-3.5 text-indigo-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span>{theme === "dark" ? "Modo Escuro" : "Modo Claro"}</span>
          </span>
          <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 ring-1 ring-zinc-200 dark:bg-white/[0.08] dark:text-zinc-300 dark:ring-white/[0.08]">
            {theme === "dark" ? "Escuro" : "Claro"}
          </span>
        </button>

        {/* User Profile Card */}
        <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-white px-3 py-2.5 shadow-2xs dark:border-white/[0.08] dark:bg-white/[0.02] dark:shadow-none">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:ring-indigo-500/30">
            RN
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Raphael
            </p>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              Conta Principal
            </p>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-zinc-950 dark:bg-[#09090b] dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-zinc-200/80 bg-white/95 backdrop-blur-xl md:flex dark:border-white/[0.08] dark:bg-[#0c0c0f]/95">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 md:hidden dark:border-white/[0.08] dark:bg-[#0c0c0f]",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {SidebarContent}
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col md:pl-60">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md md:hidden dark:border-white/[0.08] dark:bg-[#0c0c0f]/90">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-zinc-950 dark:text-white">
              Engaja Social
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark"
                ? "Mudar para Modo Claro"
                : "Mudar para Modo Escuro"
            }
            className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 text-zinc-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>
        </header>

        <main className="flex-1 pb-28">{children}</main>

        {/* Bottom Floating AI Command Bar */}
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 md:pl-60">
          <form
            onSubmit={handleAiSubmit}
            className="pointer-events-auto flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 px-3 py-2 shadow-xl shadow-zinc-900/10 backdrop-blur-xl transition focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-white/[0.12] dark:bg-[#111115]/95 dark:shadow-black/60"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <input
              type="text"
              aria-label="Descreva uma automação para criar com IA"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Peça à IA: ex. 'Responder comentário no Reel enviando link no WhatsApp'..."
              className="flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            <button
              type="submit"
              disabled={!aiPrompt.trim() || isGenerating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{isGenerating ? "Criando..." : "Criar Fluxo"}</span>
              <Send className="h-3 w-3" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
