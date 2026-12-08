"use client";

import React, { useMemo, useState } from "react";
import { Search, UserPlus, Tag, PauseCircle } from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { ChannelBadge } from "@/components/channel-badge";
import { ChannelType, ContactStatus } from "@/types/engaja";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<ContactStatus, { label: string; badge: string }> = {
  lead: {
    label: "Lead",
    badge: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
  },
  qualified: {
    label: "Qualificado",
    badge: "border-indigo-500/30 bg-indigo-500/15 text-indigo-300",
  },
  customer: {
    label: "Cliente",
    badge: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
};

export default function CrmPage() {
  const { contacts, addContact, updateContactStatus } = useEngaja();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContactStatus | "all">("all");
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<ChannelType>("instagram");
  const [tagsInput, setTagsInput] = useState("lead-manual");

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
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            CRM & Audiência
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Segmentação automática por tags, campos personalizados e score de leads.
          </p>
        </div>

        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <UserPlus className="h-3.5 w-3.5" /> Adicionar Contato
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-indigo-500/30 bg-[#111114] p-4 sm:grid-cols-5"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo"
            className="rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@usuario ou telefone"
            className="rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp (opcional)"
            className="rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as ChannelType)}
            className="rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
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
              placeholder="Tags"
              className="w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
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
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome, @handle ou #tag..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#111114] py-2 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex gap-1.5">
          {(["all", "lead", "qualified", "customer"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                statusFilter === st
                  ? "border-indigo-500/40 bg-indigo-500/15 text-white"
                  : "border-white/[0.08] bg-[#111114] text-zinc-400 hover:text-white"
              )}
            >
              {st === "all" ? "Todos" : STATUS_LABELS[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.08] bg-white/[0.02] text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Contato</th>
              <th className="px-4 py-3 font-medium">Canal</th>
              <th className="px-4 py-3 font-medium">Estágio Funil</th>
              <th className="px-4 py-3 font-medium">Tags</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Última Interação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {filtered.map((contact) => (
              <tr key={contact.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/15 text-[11px] font-semibold text-indigo-300">
                      {contact.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 font-medium text-white">
                        {contact.name}
                        {contact.automationPaused && (
                          <PauseCircle
                            className="h-3.5 w-3.5 text-amber-400"
                            aria-label="Automação pausada"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        {contact.handle} {contact.phone ? `· ${contact.phone}` : ""}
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
                    <option value="lead" className="bg-[#111114] text-white">
                      Lead
                    </option>
                    <option value="qualified" className="bg-[#111114] text-white">
                      Qualificado
                    </option>
                    <option value="customer" className="bg-[#111114] text-white">
                      Cliente
                    </option>
                  </select>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap gap-1">
                    {contact.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-300"
                      >
                        <Tag className="h-2.5 w-2.5 text-zinc-500" />
                        {t}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3.5 font-mono text-emerald-400">
                  {contact.leadScore}
                </td>
                <td className="px-4 py-3.5 text-zinc-400">
                  {contact.lastInteractionAt}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
