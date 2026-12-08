"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, UserPlus, Tag, PauseCircle, Users, MessageSquareText } from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType, ContactStatus } from "@/types/engaja";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<ContactStatus, { label: string; badge: string }> = {
  lead: {
    label: "Novo Contato",
    badge:
      "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-500/30 dark:bg-zinc-500/10 dark:text-zinc-300",
  },
  qualified: {
    label: "Qualificado",
    badge:
      "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  customer: {
    label: "Cliente",
    badge:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
};

export default function CrmPage() {
  const { contacts, isLoading, addContact, updateContactStatus } = useEngaja();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContactStatus | "all">("all");
  const [channelFilter, setChannelFilter] = useState<ChannelType | "all">("all");
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<ChannelType>("instagram");
  const [tagsInput, setTagsInput] = useState("contato-manual");

  const stageCounts = useMemo(() => {
    return {
      all: contacts.length,
      lead: contacts.filter((c) => c.status === "lead").length,
      qualified: contacts.filter((c) => c.status === "qualified").length,
      customer: contacts.filter((c) => c.status === "customer").length,
    };
  }, [contacts]);

  const filtered = useMemo(() => {
    return contacts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (channelFilter !== "all" && c.channel !== channelFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [contacts, statusFilter, channelFilter, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !handle.trim()) return;
    addContact({
      name: name.trim(),
      handle: handle.trim(),
      phone: phone.trim() || undefined,
      channel,
      status: "lead",
      tags: tagsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      customFields: {},
      automationPaused: false,
      leadScore: 50,
    });
    setName("");
    setHandle("");
    setPhone("");
    setShowAdd(false);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-12 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-white/[0.07]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Contatos
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Acompanhe seus contatos, organize por etiquetas e gerencie o estágio de cada cliente.
          </p>
        </div>

        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500"
        >
          <UserPlus className="h-3.5 w-3.5" /> Adicionar Contato
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { key: "all" as const, label: "Total de Contatos", count: stageCounts.all, accent: "text-zinc-950 dark:text-white" },
          { key: "lead" as const, label: "Novos Contatos", count: stageCounts.lead, accent: "text-indigo-600 dark:text-indigo-400" },
          { key: "qualified" as const, label: "Qualificados", count: stageCounts.qualified, accent: "text-amber-600 dark:text-amber-400" },
          { key: "customer" as const, label: "Clientes", count: stageCounts.customer, accent: "text-emerald-600 dark:text-emerald-400" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setStatusFilter(item.key)}
            className={cn(
              "rounded-2xl border p-4 text-left transition",
              statusFilter === item.key
                ? "border-indigo-300 bg-indigo-50/40 dark:border-indigo-500/35 dark:bg-indigo-500/10"
                : "border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-white/[0.07] dark:bg-[#0f1117] dark:hover:border-white/[0.14]"
            )}
          >
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {item.label}
            </p>
            <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", item.accent)}>
              {isLoading ? "—" : item.count}
            </p>
          </button>
        ))}
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm dark:border-indigo-500/30 dark:bg-[#111114] dark:shadow-none sm:grid-cols-5"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo"
            required
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          />
          <input
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@usuario ou telefone"
            required
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp (opcional)"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          />
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as ChannelType)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
          >
            <option value="instagram">Instagram</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="messenger">Messenger</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Etiquetas"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400 dark:text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, @usuario ou #etiqueta..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 shadow-xs focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#111114] dark:text-white dark:placeholder:text-zinc-500 dark:shadow-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "instagram", "whatsapp", "messenger"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                  channelFilter === ch
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900 dark:border-white/[0.07] dark:bg-[#0f1117] dark:text-zinc-400 dark:hover:text-white"
                )}
              >
                {ch === "all"
                  ? "Todos canais"
                  : ch.charAt(0).toUpperCase() + ch.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table or Empty State */}
      {isLoading ? (
        <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-white/[0.07] dark:bg-[#0f1117]">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl bg-zinc-100 dark:bg-white/[0.04]"
            />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-none">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Canal</th>
                <th className="px-4 py-3 font-medium">Estágio</th>
                <th className="px-4 py-3 font-medium">Etiquetas</th>
                <th className="px-4 py-3 font-medium">Pontuação</th>
                <th className="px-4 py-3 font-medium">Última Interação</th>
                <th className="px-4 py-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.05]">
              {filtered.map((contact) => (
                <tr
                  key={contact.id}
                  className="transition hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                        {contact.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 font-medium text-zinc-900 dark:text-white">
                          {contact.name}
                          {contact.automationPaused && (
                            <PauseCircle
                              className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400"
                              aria-label="Automação pausada"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500">
                          {contact.handle}{" "}
                          {contact.phone ? `· ${contact.phone}` : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <ChannelBadge channel={contact.channel} />
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={contact.status}
                      onChange={(e) =>
                        updateContactStatus(
                          contact.id,
                          e.target.value as ContactStatus
                        )
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-medium focus:outline-none",
                        STATUS_LABELS[contact.status].badge
                      )}
                    >
                      <option
                        value="lead"
                        className="bg-white text-zinc-900 dark:bg-[#0f1117] dark:text-white"
                      >
                        Novo Contato
                      </option>
                      <option
                        value="qualified"
                        className="bg-white text-zinc-900 dark:bg-[#0f1117] dark:text-white"
                      >
                        Qualificado
                      </option>
                      <option
                        value="customer"
                        className="bg-white text-zinc-900 dark:bg-[#0f1117] dark:text-white"
                      >
                        Cliente
                      </option>
                    </select>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {contact.tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-700 dark:bg-white/[0.05] dark:text-zinc-300"
                        >
                          <Tag className="h-2.5 w-2.5 text-zinc-400 dark:text-zinc-500" />
                          {t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            contact.leadScore >= 70
                              ? "bg-emerald-500"
                              : contact.leadScore >= 40
                              ? "bg-amber-500"
                              : "bg-zinc-400"
                          )}
                          style={{ width: `${Math.min(100, Math.max(0, contact.leadScore))}%` }}
                        />
                      </div>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {contact.leadScore}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-zinc-500 dark:text-zinc-400">
                    {contact.lastInteractionAt}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href="/chat"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-indigo-500/30 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-300"
                    >
                      <MessageSquareText className="h-3 w-3" />
                      Chat
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-12 text-center dark:border-white/[0.1] dark:bg-[#111114]/60">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
            {contacts.length === 0
              ? "Nenhum contato cadastrado ainda"
              : "Nenhum contato encontrado com esses filtros"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-zinc-600 dark:text-zinc-400">
            {contacts.length === 0
              ? "Novos contatos serão adicionados automaticamente quando interagirem com suas automações, ou você pode cadastrar manualmente."
              : "Tente limpar a busca ou selecionar outro estágio do funil."}
          </p>
          {contacts.length === 0 && (
            <button
              onClick={() => setShowAdd(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <UserPlus className="h-3.5 w-3.5" /> Adicionar Primeiro Contato
            </button>
          )}
        </div>
      )}
    </div>
  );
}
