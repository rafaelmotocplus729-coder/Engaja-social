"use client";

import React from "react";
import { Handle, Position, useReactFlow, type NodeProps, type Node } from "@xyflow/react";
import {
  Zap,
  MessageSquare,
  MousePointerClick,
  UserCheck,
  Tag,
  Clock,
  Sparkles,
  Link2,
  GitBranch,
  ExternalLink,
  Trash2,
} from "lucide-react";
import { FlowNodeData, FlowNodeKind } from "@/types/engaja";
import { cn } from "@/lib/utils";

const KIND_LABELS: Record<FlowNodeKind, string> = {
  trigger: "Gatilho",
  message: "Mensagem",
  buttons: "Botões e Links",
  collect: "Capturar Dados",
  tag: "Etiqueta",
  delay: "Aguardar",
  ai_agent: "Assistente IA",
  webhook: "Integração Externa",
  condition: "Condição",
};

const KIND_STYLES: Record<
  FlowNodeKind,
  { icon: React.ComponentType<{ className?: string }>; badge: string; border: string }
> = {
  trigger: {
    icon: Zap,
    badge: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-500/30",
  },
  message: {
    icon: MessageSquare,
    badge: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    border: "border-indigo-200 dark:border-indigo-500/30",
  },
  buttons: {
    icon: MousePointerClick,
    badge: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    border: "border-violet-200 dark:border-violet-500/30",
  },
  collect: {
    icon: UserCheck,
    badge: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-500/30",
  },
  tag: {
    icon: Tag,
    badge: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300",
    border: "border-pink-200 dark:border-pink-500/30",
  },
  delay: {
    icon: Clock,
    badge: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    border: "border-sky-200 dark:border-sky-500/30",
  },
  ai_agent: {
    icon: Sparkles,
    badge: "bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15 dark:text-fuchsia-300",
    border: "border-fuchsia-200 dark:border-fuchsia-500/30",
  },
  webhook: {
    icon: Link2,
    badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300",
    border: "border-zinc-200 dark:border-zinc-500/30",
  },
  condition: {
    icon: GitBranch,
    badge: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    border: "border-orange-200 dark:border-orange-500/30",
  },
};

const CONDITION_LABELS: Record<string, string> = {
  has_tag: "Possui etiqueta",
  not_has_tag: "Não possui etiqueta",
  channel_equals: "Canal é",
  message_contains: "Mensagem contém",
  has_phone: "Possui WhatsApp",
  has_email: "Possui E-mail",
  is_follower: "É seguidor no IG",
};

export type EngajaNodeType = Node<FlowNodeData, "engajaNode">;

export function EngajaFlowNode({ id, data, selected }: NodeProps<EngajaNodeType>) {
  const { deleteElements } = useReactFlow();
  const style = KIND_STYLES[data.kind] || KIND_STYLES.message;
  const Icon = style.icon;
  const kindLabel = KIND_LABELS[data.kind] || "Bloco";

  return (
    <div
      className={cn(
        "group relative w-68 rounded-2xl border bg-white p-3.5 shadow-md transition dark:bg-[#0f1117] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]",
        selected
          ? "border-indigo-500 ring-2 ring-indigo-500/25 dark:border-indigo-400 dark:ring-indigo-500/30"
          : `${style.border} hover:border-zinc-400 dark:hover:border-white/25`
      )}
    >
      {data.kind !== "trigger" && (
        <Handle
          type="target"
          position={Position.Left}
          className="!h-2.5 !w-2.5 !border-2 !border-white !bg-indigo-500 dark:!border-[#0f1117] dark:!bg-indigo-400"
        />
      )}

      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
            style.badge
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
            {data.label}
          </p>
          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            {kindLabel}
          </p>
        </div>
        {data.kind !== "trigger" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void deleteElements({ nodes: [{ id }] });
            }}
            title="Excluir bloco"
            aria-label="Excluir bloco"
            className={cn(
              "nodrag nopan shrink-0 rounded-md p-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400",
              selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {data.keywords && data.keywords.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {data.keywords.map((kw) => (
            <span
              key={kw}
              className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300"
            >
              {kw}
            </span>
          ))}
        </div>
      )}

      {data.publicReply && (
        <p className="mt-2 line-clamp-1 rounded-md bg-amber-50/80 px-2 py-1 text-[10px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          Comentário: {data.publicReply}
        </p>
      )}

      {data.messageText && (
        <p className="mt-2 line-clamp-2 rounded-lg bg-zinc-50 p-2 text-[11px] text-zinc-700 dark:bg-black/30 dark:text-zinc-300">
          {data.messageText}
        </p>
      )}

      {data.kind === "collect" && data.collectField && (
        <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-300">
          Campo: <span className="font-semibold uppercase">{data.collectField}</span>
        </p>
      )}

      {data.kind === "delay" &&
        ((typeof data.delayMinutes === "number" && data.delayMinutes > 0) ||
          (typeof data.delaySeconds === "number" && data.delaySeconds > 0)) && (
          <p className="mt-2 text-[11px] text-sky-700 dark:text-sky-300">
            Aguardar{" "}
            <span className="font-semibold">
              {data.delayMinutes && data.delayMinutes > 0
                ? `${data.delayMinutes} min`
                : `${data.delaySeconds}s`}
            </span>
          </p>
        )}

      {data.kind === "webhook" && data.webhookUrl && (
        <div className="mt-2 rounded-lg bg-zinc-100 p-2 text-[10px] text-zinc-700 dark:bg-black/30 dark:text-zinc-300">
          <span className="mr-1.5 rounded bg-zinc-200 px-1 py-0.5 font-mono text-[9px] font-semibold text-zinc-800 dark:bg-white/10 dark:text-zinc-200">
            {typeof data.webhookMethod === "string" && data.webhookMethod
              ? data.webhookMethod
              : "POST"}
          </span>
          <span className="break-all font-mono">{data.webhookUrl}</span>
        </div>
      )}

      {data.aiPrompt && (
        <p className="mt-2 line-clamp-2 rounded-lg bg-fuchsia-50 p-2 text-[11px] text-fuchsia-800 dark:bg-fuchsia-500/10 dark:text-fuchsia-200">
          IA: {data.aiPrompt}
        </p>
      )}

      {data.tagName && (
        <p className="mt-2 text-[11px] text-pink-600 dark:text-pink-300">
          Etiqueta:{" "}
          <span className="font-medium">
            #{data.tagName.replace(/^#+/, "")}
          </span>
        </p>
      )}

      {data.kind === "condition" && (
        <div className="mt-2.5 space-y-2">
          <div className="rounded-lg border border-orange-200/80 bg-orange-50/70 px-2.5 py-1.5 text-[11px] text-orange-900 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-200">
            <span className="font-semibold">Se: </span>
            <span>{CONDITION_LABELS[data.conditionField || "has_tag"] || "Condição"}</span>
            {data.conditionValue &&
              !["has_phone", "has_email", "is_follower"].includes(
                data.conditionField || ""
              ) && (
                <span className="ml-1 font-mono font-semibold text-orange-700 dark:text-orange-300">
                  &ldquo;{data.conditionValue}&rdquo;
                </span>
              )}
          </div>

          <div className="space-y-1.5 pt-0.5">
            <div className="relative flex items-center justify-end pr-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Sim (Se)
              </span>
              <Handle
                id="true"
                type="source"
                position={Position.Right}
                style={{ top: "50%", right: -14 }}
                className="!h-3 !w-3 !border-2 !border-white !bg-emerald-500 dark:!border-[#0f1117] dark:!bg-emerald-400"
              />
            </div>
            <div className="relative flex items-center justify-end pr-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Não (Senão)
              </span>
              <Handle
                id="false"
                type="source"
                position={Position.Right}
                style={{ top: "50%", right: -14 }}
                className="!h-3 !w-3 !border-2 !border-white !bg-rose-500 dark:!border-[#0f1117] dark:!bg-rose-400"
              />
            </div>
          </div>
        </div>
      )}

      {data.buttons && data.buttons.length > 0 && (
        <div className="mt-2 space-y-1">
          {data.buttons.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-1.5 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-medium text-indigo-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-indigo-300"
            >
              <span className="truncate">{b.label || "Botão"}</span>
              {b.action === "url" ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[9px] text-zinc-500 dark:text-zinc-400">
                  <ExternalLink className="h-2.5 w-2.5" />
                  Link
                </span>
              ) : (
                <span className="shrink-0 text-[9px] text-zinc-400 dark:text-zinc-500">
                  Resposta
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {data.kind !== "condition" && (
        <Handle
          type="source"
          position={Position.Right}
          className="!h-2.5 !w-2.5 !border-2 !border-white !bg-indigo-500 dark:!border-[#131317] dark:!bg-indigo-400"
        />
      )}
    </div>
  );
}
