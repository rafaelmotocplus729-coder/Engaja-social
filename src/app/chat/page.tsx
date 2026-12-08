"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Send,
  PauseCircle,
  PlayCircle,
  Bot,
  User,
  Tag,
  Phone,
  Mail,
  Clock,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

export default function LiveChatPage() {
  const {
    conversations,
    contacts,
    sendMessage,
    toggleAutomationPause,
    addTagToContact,
  } = useEngaja();

  const [channelFilter, setChannelFilter] = useState<ChannelType | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedConvId, setSelectedConvId] = useState<string>(
    conversations[0]?.id || ""
  );
  const [draft, setDraft] = useState("");
  const [newTag, setNewTag] = useState("");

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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    sendMessage(activeConv.id, draft.trim(), "agent");
    setDraft("");
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !newTag.trim()) return;
    addTagToContact(activeContact.id, newTag);
    setNewTag("");
  };

  return (
    <div className="flex h-[calc(100vh-1px)] overflow-hidden">
      {/* Left: Conversation List */}
      <div className="flex w-80 shrink-0 flex-col border-r border-white/[0.08] bg-[#0c0c0f]">
        <div className="border-b border-white/[0.08] p-4">
          <h1 className="text-base font-semibold text-white">
            Live Chat Unificado
          </h1>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conversa ou @..."
              className="w-full rounded-lg border border-white/[0.08] bg-black/40 py-2 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {(["all", "instagram", "whatsapp", "messenger"] as const).map((ch) => (
              <button
                key={ch}
                onClick={() => setChannelFilter(ch)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition",
                  channelFilter === ch
                    ? "bg-indigo-600 text-white"
                    : "bg-white/[0.04] text-zinc-400 hover:text-white"
                )}
              >
                {ch === "all" ? "Todos" : ch}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
          {filteredConversations.map((conv) => {
            const contact = contacts.find((c) => c.id === conv.contactId);
            const selected = conv.id === activeConv?.id;
            return (
              <button
                key={conv.id}
                onClick={() => setSelectedConvId(conv.id)}
                className={cn(
                  "flex w-full flex-col gap-1.5 px-4 py-3 text-left transition",
                  selected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-white">
                    {contact?.name || "Contato"}
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {conv.updatedAt}
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-400">
                  {conv.lastMessagePreview}
                </p>
                <div className="mt-0.5 flex items-center justify-between">
                  <ChannelBadge channel={conv.channel} />
                  {conv.automationPaused && (
                    <span className="text-[10px] font-medium text-amber-400">
                      Bot Pausado
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Thread */}
      <div className="flex flex-1 flex-col bg-[#09090b]">
        {activeConv && activeContact ? (
          <>
            {/* Thread Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0c0c0f] px-5 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                  {activeContact.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">
                      {activeContact.name}
                    </h2>
                    <ChannelBadge channel={activeConv.channel} />
                  </div>
                  <p className="text-xs text-zinc-400">{activeContact.handle}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
                  <Clock className="h-3 w-3" /> Janela 24h aberta
                </span>
                <button
                  onClick={() => toggleAutomationPause(activeConv.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                    activeConv.automationPaused
                      ? "border-amber-500/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                      : "border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]"
                  )}
                >
                  {activeConv.automationPaused ? (
                    <>
                      <PlayCircle className="h-3.5 w-3.5" /> Retomar Bot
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
            <div className="flex-1 space-y-3 overflow-y-auto p-6 pb-24">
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
                        "max-w-md rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                        isIncoming
                          ? "border border-white/[0.08] bg-[#141418] text-zinc-100"
                          : msg.sender === "bot"
                          ? "border border-indigo-500/25 bg-indigo-600/20 text-indigo-100"
                          : "bg-indigo-600 text-white"
                      )}
                    >
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium opacity-75">
                        {msg.sender === "bot" ? (
                          <>
                            <Bot className="h-3 w-3" /> Automação
                          </>
                        ) : msg.sender === "agent" ? (
                          <>
                            <User className="h-3 w-3" /> Atendente
                          </>
                        ) : (
                          <span>{activeContact.name}</span>
                        )}
                        <span>· {msg.timestamp}</span>
                      </div>
                      {msg.content}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-white/[0.08] bg-[#0c0c0f] p-4 pb-20"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Digite uma resposta humana (pausa o fluxo automaticamente)..."
                  className="flex-1 rounded-xl border border-white/[0.1] bg-black/40 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  Enviar <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
            Selecione uma conversa para visualizar
          </div>
        )}
      </div>

      {/* Right: Contact CRM Sidebar */}
      {activeContact && (
        <div className="hidden w-72 shrink-0 flex-col border-l border-white/[0.08] bg-[#0c0c0f] p-4 xl:flex">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Dados do CRM
          </p>
          <div className="mt-4 space-y-3 text-xs">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="text-zinc-400">Lead Score</p>
              <p className="mt-1 text-lg font-semibold text-emerald-400">
                {activeContact.leadScore}/100
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex items-center gap-2 text-zinc-300">
                <Phone className="h-3.5 w-3.5 text-zinc-500" />
                <span>{activeContact.phone || "Não coletado"}</span>
              </div>
              <div className="flex items-center gap-2 text-zinc-300">
                <Mail className="h-3.5 w-3.5 text-zinc-500" />
                <span className="truncate">
                  {activeContact.email || "Não coletado"}
                </span>
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 font-medium text-zinc-300">
                <Tag className="h-3.5 w-3.5 text-indigo-400" /> Tags
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeContact.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-300"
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
                  placeholder="Nova tag..."
                  className="flex-1 rounded-lg border border-white/[0.08] bg-black/40 px-2.5 py-1 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-xs text-white hover:bg-white/[0.14]"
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
