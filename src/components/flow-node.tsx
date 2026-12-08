"use client";

import React from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import {
  Zap,
  MessageSquare,
  MousePointerClick,
  UserCheck,
  Tag,
  Clock,
  Sparkles,
  Webhook,
  GitBranch,
} from "lucide-react";
import { FlowNodeData, FlowNodeKind } from "@/types/engaja";
import { cn } from "@/lib/utils";

const KIND_STYLES: Record<
  FlowNodeKind,
  { icon: React.ComponentType<{ className?: string }>; badge: string; border: string }
> = {
  trigger: {
    icon: Zap,
    badge: "bg-amber-500/15 text-amber-300",
    border: "border-amber-500/30",
  },
  message: {
    icon: MessageSquare,
    badge: "bg-indigo-500/15 text-indigo-300",
    border: "border-indigo-500/30",
  },
  buttons: {
    icon: MousePointerClick,
    badge: "bg-violet-500/15 text-violet-300",
    border: "border-violet-500/30",
  },
  collect: {
    icon: UserCheck,
    badge: "bg-emerald-500/15 text-emerald-300",
    border: "border-emerald-500/30",
  },
  tag: {
    icon: Tag,
    badge: "bg-pink-500/15 text-pink-300",
    border: "border-pink-500/30",
  },
  delay: {
    icon: Clock,
    badge: "bg-sky-500/15 text-sky-300",
    border: "border-sky-500/30",
  },
  ai_agent: {
    icon: Sparkles,
    badge: "bg-fuchsia-500/15 text-fuchsia-300",
    border: "border-fuchsia-500/30",
  },
  webhook: {
    icon: Webhook,
    badge: "bg-zinc-500/20 text-zinc-300",
    border: "border-zinc-500/30",
  },
  condition: {
    icon: GitBranch,
    badge: "bg-orange-500/15 text-orange-300",
    border: "border-orange-500/30",
  },
};

export type EngajaNodeType = Node<FlowNodeData, "engajaNode">;

export function EngajaFlowNode({ data, selected }: NodeProps<EngajaNodeType>) {
  const style = KIND_STYLES[data.kind] || KIND_STYLES.message;
  const Icon = style.icon;

  return (
    <div
      className={cn(
        "w-64 rounded-xl border bg-[#131317] p-3 shadow-xl transition",
        selected
          ? "border-indigo-400 ring-2 ring-indigo-500/30"
          : `${style.border} hover:border-white/25`
      )}
    >
      {data.kind !== "trigger" && (
        <Handle
          type="target"
          position={Position.Left}
          className="!h-2.5 !w-2.5 !border-2 !border-[#131317] !bg-indigo-400"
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
          <p className="truncate text-xs font-semibold text-white">
            {data.label}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            {data.kind.replace("_", " ")}
          </p>
        </div>
      </div>

      {data.keywords && data.keywords.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {data.keywords.map((kw) => (
            <span
              key={kw}
              className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono text-zinc-300"
            >
              {kw}
            </span>
          ))}
        </div>
      )}

      {data.messageText && (
        <p className="mt-2 line-clamp-2 rounded-lg bg-black/30 p-2 text-[11px] text-zinc-300">
          {data.messageText}
        </p>
      )}

      {data.aiPrompt && (
        <p className="mt-2 line-clamp-2 rounded-lg bg-fuchsia-500/10 p-2 text-[11px] text-fuchsia-200">
          IA: {data.aiPrompt}
        </p>
      )}

      {data.tagName && (
        <p className="mt-2 text-[11px] text-pink-300">
          Tag: <span className="font-mono">#{data.tagName}</span>
        </p>
      )}

      {data.buttons && data.buttons.length > 0 && (
        <div className="mt-2 space-y-1">
          {data.buttons.map((b) => (
            <div
              key={b.id}
              className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-center text-[10px] font-medium text-indigo-300"
            >
              {b.label}
            </div>
          ))}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#131317] !bg-indigo-400"
      />
    </div>
  );
}
