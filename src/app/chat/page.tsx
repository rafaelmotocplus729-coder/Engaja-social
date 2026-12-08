"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Send,
  PauseCircle,
  PlayCircle,
  Sparkles,
  User,
  Tag,
  Phone,
  Mail,
  Clock,
  MessageSquareText,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

const CHANNEL_LABELS: Record<ChannelType | "all", string> = {
  all: "Todos",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  messenger: "Messenger",
};

function sanitizeMessageDisplay(text?: string | null): string {
  if (!text) return "Mensagem sem texto";
  const trimmed = text.trim();
  if (!trimmed || trimmed === "[object Object]") {
    return "Anexo ou mídia recebida";
  }
  return trimmed;
}

function ContactAvatar({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string;
  size?: "sm" | "md";
}) {
  const [imgError, setImgError] = useState(false);
  const dims = size === "sm" ? "h-8 w-8 text-[11px]" : "h-9 w-9 text-xs";

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={cn(
          "shrink-0 rounded-full border border-zinc-200 object-cover dark:border-white/[0.1]",
          dims
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
        dims
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

export default function LiveChatPage() {
  const {
    conversations,
    contacts,
    connectedAccounts,
    isLoading,
    syncing,
    syncZernio,
    loadConversationMessages,
    sendMessage,
    toggleAutomationPause,
    addTagToContact,
    updateContactStatus,
  } = useEngaja();

  const [channelFilter, setChannelFilter] = useState<ChannelType | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedConvId, setSelectedConvId] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [newTag, setNewTag] = useState("");
  const [sendFeedback, setSendFeedback] = useState<string | null>(null);
  const didAutoSync = useRef(false);

  const connectedIgAccount = useMemo(() => {
    const ig = connectedAccounts.find(
      (a) => a.channel === "instagram" && a.connected
    );
    return ig?.username || "@resumeai.raphael";
  }, [connectedAccounts]);

  const activeConvRef = useRef<string>("");

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (channelFilter !== "all" && conv.channel !== channelFilter) return false;
      const contact = contacts.find((c) => c.id === conv.contactId);
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        contact?.name.toLowerCase().includes(q) ||
        contact?.handle.toLowerCase().includes(q) ||
        conv.lastMessagePreview.toLowerCase().includes(q)
      );
    });
  }, [conversations, contacts, channelFilter, search]);

  const activeConv =
    conversations.find((c) => c.id === selectedConvId) || filteredConversations[0];
  const activeContact = contacts.find((c) => c.id === activeConv?.contactId);

  useEffect(() => {
    activeConvRef.current = activeConv?.id || "";
  }, [activeConv?.id]);

  useEffect(() => {
    const runAutoSync = async (silent: boolean) => {
      await syncZernio({ silent });
      if (activeConvRef.current) {
        await loadConversationMessages(activeConvRef.current);
      }
    };

    if (!didAutoSync.current) {
      didAutoSync.current = true;
      void runAutoSync(true);
    }

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void runAutoSync(true);
      }
    }, 10_000);

    return () => clearInterval(interval);
  }, [syncZernio, loadConversationMessages]);

  useEffect(() => {
    if (activeConv?.id) {
      void loadConversationMessages(activeConv.id);
    }
  }, [activeConv?.id, loadConversationMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    const text = draft.trim();
    setDraft("");
    setSendFeedback(null);
    const result = await sendMessage(activeConv.id, text, "agent");
    if (result.error) {
      setSendFeedback(`Aviso: ${result.error}`);
    } else if (result.zernioSent) {
      setSendFeedback("Enviado para o Instagram via Zernio");
      setTimeout(() => setSendFeedback(null), 3000);
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !newTag.trim()) return;
    addTagToContact(activeContact.id, newTag);
    setNewTag("");
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-zinc-50 md:h-screen dark:bg-[#08090c]">
      {/* Left: Conversation List */}
      <div className="flex w-80 shrink-0 flex-col border-r border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0c0e14]">
        <div className="border-b border-zinc-200 p-4 dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-zinc-900 dark:text-white">
                Atendimento
              </h1>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {connectedIgAccount}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void syncZernio()}
              disabled={syncing}
              title="Sincronizar conversas reais do Zernio"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            >
              <RefreshCw
                className={cn("h-3 w-3", syncing && "animate-spin")}
              />
              {syncing ? "Sincronizando..." : "Sincronizar"}
            </button>
          </div>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conversa ou contato..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-black/40 dark:text-white dark:placeholder:text-zinc-500"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(["all", "instagram", "whatsapp", "messenger"] as const).map((ch) => (
              <button
                key={ch}
                onClick={() => setChannelFilter(ch)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition",
                  channelFilter === ch
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-white/[0.04] dark:text-zinc-400 dark:hover:text-white"
                )}
              >
                {CHANNEL_LABELS[ch]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-white/[0.05]">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-zinc-100 dark:bg-white/[0.04]"
                />
              ))}
            </div>
          ) : filteredConversations.length > 0 ? (
            filteredConversations.map((conv) => {
              const contact = contacts.find((c) => c.id === conv.contactId);
              const selected = conv.id === activeConv?.id;
              return (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConvId(conv.id)}
                  className={cn(
                    "flex w-full items-start gap-2.5 px-4 py-3 text-left transition",
                    selected
                      ? "bg-indigo-50/70 dark:bg-white/[0.06]"
                      : "hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
                  )}
                >
                  <ContactAvatar
                    name={contact?.name || "Contato"}
                    avatarUrl={contact?.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-zinc-900 dark:text-white">
                        {contact?.name || "Contato"}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {conv.unreadCount > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold tabular-nums text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                        <span className="text-[11px] tabular-nums text-zinc-500">
                          {conv.updatedAt}
                        </span>
                      </div>
                    </div>
                    <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                      {sanitizeMessageDisplay(conv.lastMessagePreview)}
                    </p>
                    <div className="flex items-center justify-between">
                      <ChannelBadge channel={conv.channel} />
                      {conv.automationPaused && (
                        <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          Automação pausada
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <MessageSquareText className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
              <p className="mt-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Nenhuma conversa encontrada
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                As mensagens recebidas nos seus canais aparecerão aqui.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Center: Thread */}
      <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-[#08090c]">
        {activeConv && activeContact ? (
          <>
            {/* Thread Header */}
            <div className="flex items-center justify-between border-b border-zinc-200/80 bg-white px-5 py-3 dark:border-white/[0.07] dark:bg-[#0c0e14]">
              <div className="flex items-center gap-3">
                <ContactAvatar
                  name={activeContact.name}
                  avatarUrl={activeContact.avatarUrl}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {activeContact.name}
                    </h2>
                    <ChannelBadge channel={activeConv.channel} />
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {activeContact.handle} · Última msg: {activeConv.updatedAt}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <Clock className="h-3 w-3" /> Conversa ativa
                </span>
                <button
                  onClick={() => toggleAutomationPause(activeConv.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                    activeConv.automationPaused
                      ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                  )}
                >
                  {activeConv.automationPaused ? (
                    <>
                      <PlayCircle className="h-3.5 w-3.5" /> Retomar Automação
                    </>
                  ) : (
                    <>
                      <PauseCircle className="h-3.5 w-3.5" /> Pausar Automação
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {activeConv.messages.map((msg) => {
                const isIncoming = msg.sender === "contact";
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex flex-col",
                      isIncoming ? "items-start" : "items-end"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-md rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs",
                        isIncoming
                          ? "rounded-tl-sm border border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.07] dark:bg-[#13161f] dark:text-zinc-100"
                          : msg.sender === "bot"
                          ? "rounded-tr-sm border border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-500/25 dark:bg-indigo-600/20 dark:text-indigo-100"
                          : "rounded-tr-sm bg-indigo-600 text-white"
                      )}
                    >
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium opacity-75">
                        {msg.sender === "bot" ? (
                          <>
                            <Sparkles className="h-3 w-3" /> Automação
                          </>
                        ) : msg.sender === "agent" ? (
                          <>
                            <User className="h-3 w-3" /> Atendente
                          </>
                        ) : (
                          <span>{activeContact.name}</span>
                        )}
                        <span className="tabular-nums">· {msg.timestamp}</span>
                      </div>
                      {sanitizeMessageDisplay(msg.content)}
                      {msg.metadata?.buttons && msg.metadata.buttons.length > 0 && (
                        <div className="mt-2.5 flex flex-col gap-1.5 border-t border-black/10 pt-2 dark:border-white/10">
                          {msg.metadata.buttons.map((btn, idx) =>
                            btn.url ? (
                              <a
                                key={`${msg.id}-btn-${idx}`}
                                href={btn.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                              >
                                <span>{btn.label}</span>
                                <ExternalLink className="h-3 w-3 opacity-75" />
                              </a>
                            ) : (
                              <span
                                key={`${msg.id}-btn-${idx}`}
                                className="inline-flex items-center justify-center rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 dark:border-white/15 dark:bg-white/10 dark:text-white"
                              >
                                {btn.label}
                              </span>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-zinc-200/80 bg-white p-4 dark:border-white/[0.07] dark:bg-[#0c0e14]"
            >
              {sendFeedback && (
                <p className="mb-2 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {sendFeedback}
                </p>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Digite uma resposta para o cliente..."
                  className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#13161f] dark:text-white dark:placeholder:text-zinc-500"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-40"
                >
                  Enviar <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <MessageSquareText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
              {conversations.length === 0
                ? "Nenhuma conversa por aqui ainda"
                : "Selecione uma conversa"}
            </h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              {conversations.length === 0
                ? "Clique abaixo para importar suas conversas reais do @resumeai.raphael via Zernio para o Neon."
                : "Escolha um contato na lista ao lado para visualizar o histórico e responder."}
            </p>
            {conversations.length === 0 && (
              <button
                type="button"
                onClick={() => void syncZernio()}
                disabled={syncing}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
                />
                {syncing
                  ? "Sincronizando @resumeai.raphael..."
                  : "Sincronizar @resumeai.raphael"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Contact CRM Sidebar */}
      {activeContact && (
        <div className="hidden w-76 shrink-0 flex-col overflow-y-auto border-l border-zinc-200/80 bg-white p-4 dark:border-white/[0.07] dark:bg-[#0c0e14] xl:flex">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Perfil do Contato
          </p>

          <div className="mt-3 flex items-center gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 dark:border-white/[0.06] dark:bg-[#13161f]">
            <ContactAvatar
              name={activeContact.name}
              avatarUrl={activeContact.avatarUrl}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                {activeContact.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {activeContact.handle}
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-3 text-xs">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 dark:border-white/[0.06] dark:bg-[#13161f]">
              <div className="flex items-center justify-between">
                <p className="text-zinc-500 dark:text-zinc-400">
                  Pontuação de Interesse
                </p>
                <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {activeContact.leadScore}/100
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    activeContact.leadScore >= 70
                      ? "bg-emerald-500"
                      : activeContact.leadScore >= 40
                      ? "bg-amber-500"
                      : "bg-zinc-400"
                  )}
                  style={{ width: `${Math.min(100, Math.max(0, activeContact.leadScore))}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 dark:border-white/[0.06] dark:bg-[#13161f]">
              <label
                htmlFor="chat-contact-stage"
                className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Estágio no Funil
              </label>
              <select
                id="chat-contact-stage"
                value={activeContact.status}
                onChange={(e) =>
                  updateContactStatus(
                    activeContact.id,
                    e.target.value as "lead" | "qualified" | "customer"
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#0c0e14] dark:text-zinc-100"
              >
                <option value="lead">Novo Contato</option>
                <option value="qualified">Qualificado</option>
                <option value="customer">Cliente</option>
              </select>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 dark:border-white/[0.06] dark:bg-[#13161f]">
              <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <Phone className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                <span>{activeContact.phone || "Não informado"}</span>
              </div>
              <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <Mail className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
                <span className="truncate">
                  {activeContact.email || "Não informado"}
                </span>
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                <Tag className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />{" "}
                Etiquetas
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeContact.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300"
                  >
                    #{t}
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddTag} className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Nova etiqueta..."
                  className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#13161f] dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.14]"
                >
                  +
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
