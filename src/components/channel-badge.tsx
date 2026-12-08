"use client";

import React from "react";
import { Camera, MessageCircle, MessagesSquare, Layers } from "lucide-react";
import { ChannelType } from "@/types/engaja";
import { cn } from "@/lib/utils";

export function ChannelBadge({
  channel,
  size = "sm",
}: {
  channel: ChannelType | "multichannel";
  size?: "sm" | "md";
}) {
  const config = {
    instagram: {
      label: "Instagram",
      icon: Camera,
      className:
        "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-500/10 dark:text-pink-300 dark:border-pink-500/20",
    },
    whatsapp: {
      label: "WhatsApp",
      icon: MessageCircle,
      className:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    },
    messenger: {
      label: "Messenger",
      icon: MessagesSquare,
      className:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/20",
    },
    multichannel: {
      label: "Multicanal",
      icon: Layers,
      className:
        "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20",
    },
  }[channel];

  const Icon = config.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        config.className
      )}
    >
      <Icon className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
      {config.label}
    </span>
  );
}
