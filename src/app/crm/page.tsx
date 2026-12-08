"use client";

import React, { useMemo, useState } from "react";
import { Search, UserPlus, Tag, PauseCircle, Users } from "lucide-react";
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
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<ChannelType>("instagram");
  const [tagsInput, setTagsInput] = useState("contato-manual");

  const filtered = useMemo(() => {
    return contacts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [contacts, statusFilter, search]);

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
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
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
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-500"
        >
          <UserPlus className="h-3.5 w-3.5" /> Adicionar Contato
        </button>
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

        <div className="flex flex-wrap gap-1.5">
          {(["all", "lead", "qualified", "customer"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                statusFilter === st
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-white"
                  : "border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400 dark:hover:text-white"
              )}
            >
              {st === "all" ? "Todos" : STATUS_LABELS[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Table or Empty State */}
      {isLoading ? (
        <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl bg-zinc-100 dark:bg-white/[0.04]"
            />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#111114] dark:shadow-none">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Canal</th>
                <th className="px-4 py-3 font-medium">Estágio</th>
                <th className="px-4 py-3 font-medium">Etiquetas</th>
                <th className="px-4 py-3 font-medium">Pontuação</th>
                <th className="px-4 py-3 font-medium">Última Interação</th>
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
                        className="bg-white text-zinc-900 dark:bg-[#111114] dark:text-white"
                      >
                        Novo Contato
                      </option>
                      <option
                        value="qualified"
                        className="bg-white text-zinc-900 dark:bg-[#111114] dark:text-white"
                      >
                        Qualificado
                      </option>
                      <option
                        value="customer"
                        className="bg-white text-zinc-900 dark:bg-[#111114] dark:text-white"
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
                  <td className="px-4 py-3.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    {contact.leadScore}
                  </td>
                  <td className="px-4 py-3.5 text-zinc-500 dark:text-zinc-400">
                    {contact.lastInteractionAt}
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
