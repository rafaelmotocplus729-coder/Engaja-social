"use client";

import React, { useEffect, useState } from "react";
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
  PanelLeftClose,
  PanelLeftOpen,
  BarChart3,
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
import { cn } from "@/lib/utils";
import { useEngaja } from "@/context/engaja-context";
import { useTheme } from "@/components/theme-provider";

const SIDEBAR_STORAGE_KEY = "engaja_sidebar_collapsed";

const NAV_ITEMS = [
  { href: "/", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/automations", label: "Automações", icon: Workflow },
  { href: "/campaigns", label: "Campanhas 24h", icon: Send },
  { href: "/analytics", label: "Análises", icon: BarChart3 },
  { href: "/chat", label: "Atendimento", icon: MessageSquareText },
  { href: "/crm", label: "Contatos", icon: Users },
  { href: "/youtube", label: "YouTube & vidIQ", icon: YoutubeIcon },
  { href: "/settings", label: "Canais", icon: Radio },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { conversations, createFlowFromPrompt } = useEngaja();
  const { theme, toggleTheme } = useTheme();
  const [aiPrompt, setAiPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAiModalOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setAiModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (stored === "true") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  const unreadTotal = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    try {
      const flow = createFlowFromPrompt(aiPrompt.trim());
      setAiPrompt("");
      setAiModalOpen(false);
      router.push(`/automations?flow=${flow.id}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <>
      {/* Brand */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-zinc-200/80 dark:border-white/[0.08]",
          isCollapsed ? "justify-center px-2" : "justify-between px-4"
        )}
      >
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          title={isCollapsed ? "Engaja Social" : undefined}
          className="flex items-center gap-2.5 focus:outline-none"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-500 shadow-sm shadow-indigo-500/25">
            <Zap className="h-4 w-4 text-white" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col overflow-hidden">
              <span className="truncate text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                Engaja Social
              </span>
              <span className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Automação & CRM
              </span>
            </div>
          )}
        </Link>

        {!isCollapsed && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 md:hidden dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Navegação principal"
        className={cn("flex-1 space-y-1", isCollapsed ? "p-2" : "p-3")}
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
              aria-label={item.label}
              title={isCollapsed ? item.label : undefined}
              className={cn(
                "group relative flex items-center rounded-xl text-sm font-medium transition-all",
                isCollapsed
                  ? "justify-center px-0 py-2.5"
                  : "justify-between px-3 py-2.5",
                active
                  ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-white/[0.08] dark:text-white dark:ring-white/[0.08]"
                  : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-100"
              )}
            >
              <span
                className={cn(
                  "flex items-center",
                  isCollapsed ? "justify-center" : "gap-2.5"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300"
                  )}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </span>

              {item.href === "/chat" && unreadTotal > 0 && (
                <span
                  className={cn(
                    "rounded-full bg-indigo-600 font-semibold text-white dark:bg-indigo-500 dark:text-white",
                    isCollapsed
                      ? "absolute top-1 right-1.5 flex h-4 min-w-4 items-center justify-center px-1 text-[9px] ring-2 ring-white dark:ring-[#0c0c0f]"
                      : "px-1.5 py-0.5 text-[10px] dark:bg-indigo-500/25 dark:text-indigo-300"
                  )}
                >
                  {unreadTotal > 99 ? "99+" : unreadTotal}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Controls: AI Trigger + Theme Toggle + User Profile */}
      <div
        className={cn(
          "space-y-2.5 border-t border-zinc-200/80 dark:border-white/[0.07]",
          isCollapsed ? "p-2" : "p-3"
        )}
      >
        {/* AI Command Trigger */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setAiModalOpen(true);
          }}
          title={isCollapsed ? "Criar Fluxo com IA (Ctrl+K)" : undefined}
          aria-label="Criar Fluxo com IA"
          className={cn(
            "group flex w-full items-center rounded-xl border border-indigo-200/80 bg-indigo-50/70 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100/80 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/20",
            isCollapsed ? "justify-center p-2.5" : "justify-between px-3 py-2"
          )}
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            {!isCollapsed && <span>Criar com IA</span>}
          </span>
          {!isCollapsed && (
            <kbd className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 ring-1 ring-indigo-200/80 dark:bg-black/30 dark:text-indigo-300 dark:ring-indigo-500/30">
              ⌘K
            </kbd>
          )}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          title={
            theme === "dark" ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"
          }
          aria-label={
            theme === "dark" ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"
          }
          className={cn(
            "flex w-full items-center rounded-xl border border-zinc-200 bg-zinc-50/80 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/[0.15] dark:hover:bg-white/[0.06]",
            isCollapsed ? "justify-center p-2.5" : "justify-between px-3 py-2"
          )}
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? (
              <Moon className="h-3.5 w-3.5 text-indigo-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-500" />
            )}
            {!isCollapsed && (
              <span>{theme === "dark" ? "Modo Escuro" : "Modo Claro"}</span>
            )}
          </span>
          {!isCollapsed && (
            <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 ring-1 ring-zinc-200 dark:bg-white/[0.08] dark:text-zinc-300 dark:ring-white/[0.08]">
              {theme === "dark" ? "Escuro" : "Claro"}
            </span>
          )}
        </button>

        {/* User Profile Card */}
        <div
          title={isCollapsed ? "Raphael — Conta Principal" : undefined}
          className={cn(
            "flex items-center rounded-xl border border-zinc-200/80 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-white/[0.02] dark:shadow-none",
            isCollapsed ? "justify-center p-1.5" : "gap-2.5 px-3 py-2.5"
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:ring-indigo-500/30">
            RN
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Raphael
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Conta Principal
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-zinc-950 dark:bg-[#08090c] dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-zinc-200/80 bg-white/95 backdrop-blur-xl transition-all duration-200 md:flex dark:border-white/[0.07] dark:bg-[#0c0e14]/95",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        {/* Collapse/Expand Button */}
        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? "Expandir barra lateral" : "Retrair barra lateral"}
          aria-label={
            collapsed ? "Expandir barra lateral" : "Retrair barra lateral"
          }
          className="absolute top-5 -right-3 z-40 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 shadow-xs transition hover:border-indigo-300 hover:text-indigo-600 dark:border-white/[0.12] dark:bg-[#141418] dark:text-zinc-400 dark:hover:border-indigo-500/40 dark:hover:text-indigo-300"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>

        {renderSidebarContent(collapsed)}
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
        {renderSidebarContent(false)}
      </aside>

      {/* Main Content */}
      <div
        className={cn(
          "flex flex-1 flex-col transition-all duration-200",
          collapsed ? "md:pl-[72px]" : "md:pl-64"
        )}
      >
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md md:hidden dark:border-white/[0.07] dark:bg-[#0c0e14]/90">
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              aria-label="Criar automação com IA"
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>IA</span>
            </button>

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
          </div>
        </header>

        <main className="flex-1">{children}</main>

        {/* AI Command Palette Modal (Ctrl+K / ⌘K) */}
        {aiModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Criar automação com IA"
            className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/60 px-4 pt-24 backdrop-blur-xs"
            onClick={() => setAiModalOpen(false)}
          >
            <div
              className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#0f1117]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Assistente de Fluxos IA
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Descreva o gatilho e a resposta desejada
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAiModalOpen(false)}
                  aria-label="Fechar assistente IA"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAiSubmit} className="p-4">
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-3 py-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-white/[0.08] dark:bg-[#161922]">
                  <input
                    type="text"
                    autoFocus
                    aria-label="Descreva uma automação para criar com IA"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Ex: Responder comentário no Reel enviando link no Direct..."
                    className="flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={!aiPrompt.trim() || isGenerating}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>{isGenerating ? "Criando..." : "Criar Fluxo"}</span>
                    <Send className="h-3 w-3" />
                  </button>
                </div>

                <div className="mt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Sugestões rápidas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Responder comentário no Reel enviando link no Direct",
                      "Boas-vindas no Direct para quem responder Story",
                      "Qualificar lead no WhatsApp e aplicar etiqueta",
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setAiPrompt(suggestion)}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-600 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:border-indigo-500/30 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-300"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
