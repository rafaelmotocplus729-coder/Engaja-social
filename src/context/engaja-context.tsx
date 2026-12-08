"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AutomationFlow,
  ChannelConnection,
  ChannelType,
  Contact,
  ContactStatus,
  Conversation,
  OnboardingMission,
} from "@/types/engaja";
import { INITIAL_MISSIONS, INSTAGRAM_PRESET_FLOWS } from "@/lib/mock-data";

export interface EngajaContact extends Contact {
  avatarUrl?: string;
}

export interface EngajaConversation extends Conversation {
  lastMessageAt?: string;
}

export interface ConnectedAccount {
  id: string;
  platform: string;
  channel: ChannelType | "other";
  name: string;
  username: string;
  avatarUrl?: string;
  connected: boolean;
  statusLabel: string;
}

interface EngajaContextValue {
  channels: ChannelConnection[];
  connectedAccounts: ConnectedAccount[];
  contacts: EngajaContact[];
  conversations: EngajaConversation[];
  flows: AutomationFlow[];
  missions: OnboardingMission[];
  isLoading: boolean;
  accountsLoading: boolean;
  syncing: boolean;
  refreshAccounts: () => Promise<void>;
  refreshAll: () => Promise<void>;
  syncZernio: (options?: { silent?: boolean }) => Promise<{
    ok: boolean;
    error?: string;
    conversationsSynced?: number;
    messagesSynced?: number;
  }>;
  loadConversationMessages: (conversationId: string) => Promise<void>;
  toggleChannelConnection: (channel: ChannelType, accountName?: string) => void;
  toggleFlowActive: (flowId: string) => void;
  saveFlow: (flow: AutomationFlow) => void;
  deleteFlow: (flowId: string) => Promise<void>;
  createPresetFlow: (preset: AutomationFlow) => Promise<AutomationFlow>;
  addMissingInstagramPresets: () => Promise<number>;
  createFlowFromPrompt: (prompt: string) => AutomationFlow;
  createFlowFromTemplate: (
    title: string,
    channel: ChannelType | "multichannel",
    triggerType: AutomationFlow["triggerType"]
  ) => AutomationFlow;
  sendMessage: (
    conversationId: string,
    content: string,
    sender?: "agent" | "bot"
  ) => Promise<{ ok: boolean; zernioSent?: boolean; error?: string }>;
  toggleAutomationPause: (conversationId: string) => void;
  addContact: (
    contact: Omit<Contact, "id" | "createdAt" | "lastInteractionAt">
  ) => void;
  updateContactStatus: (contactId: string, status: ContactStatus) => void;
  addTagToContact: (contactId: string, tag: string) => void;
}

const EngajaContext = createContext<EngajaContextValue | null>(null);

function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") {
    return (value as T) ?? fallback;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function formatShortTime(value?: string | Date | null): string {
  if (!value) return "Agora";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatConversationTime(value?: string | Date | null): string {
  if (!value) return "Agora";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60_000);

  if (diffMs >= 0 && diffMin < 1) return "Agora";
  if (diffMs >= 0 && diffMin < 60) return `há ${diffMin} min`;

  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  return `${d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  })} ${d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function normalizeChannel(platform?: string): ChannelType | "other" {
  const p = (platform || "").toLowerCase();
  if (p.includes("insta")) return "instagram";
  if (p.includes("whats")) return "whatsapp";
  if (p.includes("messenger") || p === "facebook" || p === "fb") {
    return "messenger";
  }
  return "other";
}

function normalizeZernioAccount(raw: Record<string, unknown>): ConnectedAccount {
  const id = String(raw.id || raw._id || raw.accountId || `acc-${Math.random()}`);
  const platform = String(
    raw.platform || raw.provider || raw.channel || raw.type || "instagram"
  ).toLowerCase();
  const rawUsername = String(
    raw.username || raw.handle || raw.screenName || raw.accountName || ""
  ).trim();
  const displayName = String(
    raw.displayName || raw.name || raw.title || rawUsername || "Conta Conectada"
  ).trim();
  const username = rawUsername
    ? rawUsername.startsWith("@") || rawUsername.startsWith("+")
      ? rawUsername
      : `@${rawUsername}`
    : displayName;
  const avatarUrl =
    typeof raw.profilePicture === "string"
      ? raw.profilePicture
      : typeof raw.avatarUrl === "string"
      ? raw.avatarUrl
      : typeof raw.avatar === "string"
      ? raw.avatar
      : typeof raw.picture === "string"
      ? raw.picture
      : undefined;

  const isActive =
    raw.isActive !== false &&
    raw.connected !== false &&
    raw.status !== "disconnected" &&
    raw.status !== "inactive";

  return {
    id,
    platform,
    channel: normalizeChannel(platform),
    name: displayName,
    username,
    avatarUrl,
    connected: isActive,
    statusLabel: isActive ? "Conectado" : "Desconectado",
  };
}

function normalizeFlow(raw: Record<string, unknown>): AutomationFlow {
  const nodes = Array.isArray(raw.nodes)
    ? raw.nodes
    : safeJsonParse(raw.nodesJson, []);
  const edges = Array.isArray(raw.edges)
    ? raw.edges
    : safeJsonParse(raw.edgesJson, []);

  return {
    id: String(raw.id),
    name: String(raw.name || "Fluxo sem nome"),
    description: String(raw.description || ""),
    channel: (raw.channel as ChannelType | "multichannel") || "instagram",
    triggerType:
      (raw.triggerType as AutomationFlow["triggerType"]) || "ig_comment",
    keywords: Array.isArray(raw.keywords) ? (raw.keywords as string[]) : [],
    active: Boolean(raw.active),
    executions: Number(raw.executions || 0),
    linkClicks: Number(raw.linkClicks || 0),
    leadsCaptured: Number(raw.leadsCaptured || 0),
    updatedAt: raw.updatedAt ? formatShortTime(String(raw.updatedAt)) : "Agora",
    nodes: nodes as AutomationFlow["nodes"],
    edges: edges as AutomationFlow["edges"],
  };
}

function normalizeContact(raw: Record<string, unknown>): EngajaContact {
  const customFields =
    raw.customFields && typeof raw.customFields === "object"
      ? (raw.customFields as Record<string, string>)
      : safeJsonParse<Record<string, string>>(raw.customFieldsJson, {});

  const avatarUrl =
    typeof raw.avatarUrl === "string" && raw.avatarUrl.trim()
      ? raw.avatarUrl
      : typeof raw.profilePicture === "string" && raw.profilePicture.trim()
      ? raw.profilePicture
      : undefined;

  return {
    id: String(raw.id),
    name: String(raw.name || "Sem nome"),
    handle: String(raw.handle || ""),
    avatarUrl,
    phone: raw.phone ? String(raw.phone) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    channel: (raw.channel as ChannelType) || "instagram",
    status: (raw.status as ContactStatus) || "lead",
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    customFields,
    automationPaused: Boolean(raw.automationPaused),
    leadScore: Number(raw.leadScore || 0),
    lastInteractionAt: raw.lastInteractionAt
      ? String(raw.lastInteractionAt)
      : raw.lastInteraction
      ? formatShortTime(String(raw.lastInteraction))
      : "Agora",
    createdAt: raw.createdAt
      ? String(raw.createdAt).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    notes: raw.notes ? String(raw.notes) : undefined,
  };
}

function normalizeConversation(raw: Record<string, unknown>): EngajaConversation {
  const rawMessages = Array.isArray(raw.messages)
    ? (raw.messages as Record<string, unknown>[])
    : [];

  const messages = rawMessages.map((m) => {
    const metadata =
      m.metadata && typeof m.metadata === "object"
        ? (m.metadata as Conversation["messages"][number]["metadata"] & {
            sentAt?: string;
          })
        : safeJsonParse<
            (Conversation["messages"][number]["metadata"] & {
              sentAt?: string;
            }) | undefined
          >(m.metadataJson, undefined);

    return {
      id: String(m.id),
      conversationId: String(m.conversationId || raw.id),
      sender: (m.sender as "contact" | "bot" | "agent") || "contact",
      content: String(m.content || ""),
      type:
        (m.type as "text" | "image" | "audio" | "card" | "button_reply") ||
        "text",
      timestamp: m.timestamp
        ? String(m.timestamp)
        : formatShortTime(
            metadata?.sentAt || (m.createdAt ? String(m.createdAt) : undefined)
          ),
      metadata,
    };
  });

  const lastMsg = messages[messages.length - 1];
  const rawLastMsg = rawMessages[rawMessages.length - 1];
  const rawLastMeta =
    rawLastMsg?.metadata && typeof rawLastMsg.metadata === "object"
      ? (rawLastMsg.metadata as { sentAt?: string })
      : safeJsonParse<{ sentAt?: string } | undefined>(
          rawLastMsg?.metadataJson,
          undefined
        );

  const lastMessageAt =
    typeof raw.lastMessageAt === "string" && raw.lastMessageAt
      ? raw.lastMessageAt
      : rawLastMeta?.sentAt
      ? String(rawLastMeta.sentAt)
      : rawLastMsg?.createdAt
      ? String(rawLastMsg.createdAt)
      : typeof raw.updatedAt === "string" && raw.updatedAt
      ? raw.updatedAt
      : undefined;

  return {
    id: String(raw.id),
    contactId: String(
      raw.contactId || (raw.contact as Record<string, unknown>)?.id || ""
    ),
    channel: (raw.channel as ChannelType) || "instagram",
    unreadCount: Number(raw.unreadCount || 0),
    automationPaused: Boolean(raw.automationPaused),
    window24hOpen: raw.window24hOpen !== false,
    lastMessagePreview: String(
      raw.lastMessagePreview || lastMsg?.content || "Sem mensagens"
    ),
    lastMessageAt,
    updatedAt: lastMessageAt
      ? formatConversationTime(lastMessageAt)
      : lastMsg?.timestamp || "Agora",
    messages,
  };
}

export function EngajaProvider({ children }: { children: React.ReactNode }) {
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedAccount[]>(
    []
  );
  const [contacts, setContacts] = useState<EngajaContact[]>([]);
  const [conversations, setConversations] = useState<EngajaConversation[]>([]);
  const [flows, setFlows] = useState<AutomationFlow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const syncInFlightRef = useRef(false);
  const lastSyncAtRef = useRef(0);

  const fetchAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const res = await fetch("/api/zernio/accounts", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const rawList = Array.isArray(data.accounts)
        ? data.accounts
        : Array.isArray(data)
        ? data
        : [];
      setConnectedAccounts(
        rawList.map((item: Record<string, unknown>) =>
          normalizeZernioAccount(item)
        )
      );
    } catch {
      // Keep current accounts on transient network error
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    try {
      const [flowsRes, contactsRes, convsRes, accountsRes] =
        await Promise.allSettled([
          fetch("/api/flows", { cache: "no-store" }),
          fetch("/api/contacts", { cache: "no-store" }),
          fetch("/api/conversations", { cache: "no-store" }),
          fetch("/api/zernio/accounts", { cache: "no-store" }),
        ]);

      if (flowsRes.status === "fulfilled" && flowsRes.value.ok) {
        const data = await flowsRes.value.json();
        const list = Array.isArray(data.flows)
          ? data.flows
          : Array.isArray(data)
          ? data
          : [];
        setFlows(list.map((f: Record<string, unknown>) => normalizeFlow(f)));
      }

      if (contactsRes.status === "fulfilled" && contactsRes.value.ok) {
        const data = await contactsRes.value.json();
        const list = Array.isArray(data.contacts)
          ? data.contacts
          : Array.isArray(data)
          ? data
          : [];
        setContacts(
          list.map((c: Record<string, unknown>) => normalizeContact(c))
        );
      }

      if (convsRes.status === "fulfilled" && convsRes.value.ok) {
        const data = await convsRes.value.json();
        const list = Array.isArray(data.conversations)
          ? data.conversations
          : Array.isArray(data)
          ? data
          : [];
        const normalizedConvs: EngajaConversation[] = list.map(
          (c: Record<string, unknown>) => normalizeConversation(c)
        );
        normalizedConvs.sort((a, b) => {
          const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return tb - ta;
        });
        setConversations(normalizedConvs);
      }

      if (accountsRes.status === "fulfilled" && accountsRes.value.ok) {
        const data = await accountsRes.value.json();
        const list = Array.isArray(data.accounts)
          ? data.accounts
          : Array.isArray(data)
          ? data
          : [];
        setConnectedAccounts(
          list.map((a: Record<string, unknown>) => normalizeZernioAccount(a))
        );
      }
    } finally {
      setIsLoading(false);
      setAccountsLoading(false);
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setAccountsLoading(true);
    await loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const syncZernio = useCallback(
    async (options?: { silent?: boolean }) => {
      if (syncInFlightRef.current) {
        return { ok: true };
      }
      syncInFlightRef.current = true;
      lastSyncAtRef.current = Date.now();
      if (!options?.silent) {
        setSyncing(true);
      }
      try {
        const res = await fetch("/api/conversations/sync", { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error: data.error || "Erro ao sincronizar Zernio",
          };
        }
        await loadInitialData();
        return {
          ok: true,
          conversationsSynced: data.conversationsSynced,
          messagesSynced: data.messagesSynced,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Erro de rede ao sincronizar",
        };
      } finally {
        syncInFlightRef.current = false;
        if (!options?.silent) {
          setSyncing(false);
        }
      }
    },
    [loadInitialData]
  );

  // Background auto-sync across the app on tab focus & periodic interval
  useEffect(() => {
    const triggerBackgroundSync = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastSyncAtRef.current < 10_000) return;
      void syncZernio({ silent: true });
    };

    const interval = setInterval(triggerBackgroundSync, 25_000);
    window.addEventListener("focus", triggerBackgroundSync);
    document.addEventListener("visibilitychange", triggerBackgroundSync);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", triggerBackgroundSync);
      document.removeEventListener("visibilitychange", triggerBackgroundSync);
    };
  }, [syncZernio]);

  const loadConversationMessages = useCallback(async (conversationId: string) => {
    if (!conversationId) return;
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const rawMessages = Array.isArray(data.messages) ? data.messages : [];
      const normalized = rawMessages.map((m: Record<string, unknown>) => {
        const metadata =
          m.metadata && typeof m.metadata === "object"
            ? (m.metadata as Conversation["messages"][number]["metadata"] & {
                sentAt?: string;
              })
            : safeJsonParse<
                (Conversation["messages"][number]["metadata"] & {
                  sentAt?: string;
                }) | undefined
              >(m.metadataJson, undefined);
        return {
          id: String(m.id),
          conversationId: String(m.conversationId || conversationId),
          sender: (m.sender as "contact" | "bot" | "agent") || "contact",
          content: String(m.content || ""),
          type:
            (m.type as "text" | "image" | "audio" | "card" | "button_reply") ||
            "text",
          timestamp: formatShortTime(
            metadata?.sentAt || (m.createdAt ? String(m.createdAt) : undefined)
          ),
          metadata,
        };
      });

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: normalized,
                lastMessagePreview:
                  normalized[normalized.length - 1]?.content ||
                  c.lastMessagePreview,
              }
            : c
        )
      );
    } catch {
      // ignore transient errors
    }
  }, []);

  const channels = useMemo<ChannelConnection[]>(() => {
    const coreChannels: ChannelType[] = ["instagram", "whatsapp", "messenger"];
    return coreChannels.map((ch) => {
      const match = connectedAccounts.find(
        (acc) => acc.channel === ch && acc.connected
      );
      return {
        channel: ch,
        connected: Boolean(match),
        accountName: match?.username || match?.name,
        accountId: match?.id,
        webhookActive: Boolean(match),
        lastSyncAt: match ? "Sincronizado" : undefined,
      };
    });
  }, [connectedAccounts]);

  const missions = useMemo<OnboardingMission[]>(() => {
    const hasConnected = connectedAccounts.some((a) => a.connected);
    const hasActiveFlow = flows.some((f) => f.active);
    const hasContacts = contacts.length > 0;
    return INITIAL_MISSIONS.map((m, idx) => {
      if (idx === 0) {
        return {
          ...m,
          progress: hasConnected ? m.target : 0,
          completed: hasConnected,
        };
      }
      if (idx === 1) {
        return {
          ...m,
          progress: hasActiveFlow ? m.target : 0,
          completed: hasActiveFlow,
        };
      }
      if (idx === 2) {
        const prog = Math.min(contacts.length, m.target);
        return {
          ...m,
          progress: prog,
          completed: hasContacts && prog >= m.target,
        };
      }
      return m;
    });
  }, [connectedAccounts, flows, contacts.length]);

  const toggleChannelConnection = (
    channel: ChannelType,
    accountName?: string
  ) => {
    setConnectedAccounts((prev) => {
      const existing = prev.find((a) => a.channel === channel);
      if (existing) {
        return prev.map((a) =>
          a.id === existing.id
            ? {
                ...a,
                connected: !a.connected,
                statusLabel: !a.connected ? "Conectado" : "Desconectado",
              }
            : a
        );
      }
      const newAcc: ConnectedAccount = {
        id: `local-${channel}-${Date.now()}`,
        platform: channel,
        channel,
        name:
          accountName ||
          (channel === "instagram"
            ? "Instagram Comercial"
            : channel === "whatsapp"
            ? "WhatsApp Business"
            : "Facebook Messenger"),
        username:
          accountName ||
          (channel === "instagram"
            ? "@sua.conta"
            : channel === "whatsapp"
            ? "+55 11 99999-0000"
            : "Sua Página"),
        connected: true,
        statusLabel: "Conectado",
      };
      return [...prev, newAcc];
    });
  };

  const persistFlow = async (flow: AutomationFlow, isNew: boolean): Promise<AutomationFlow | null> => {
    try {
      const endpoint = isNew ? "/api/flows" : `/api/flows/${flow.id}`;
      const method = isNew ? "POST" : "PATCH";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(flow),
      });
      if (res.ok) {
        const data = await res.json();
        const savedRaw = data?.flow;
        if (savedRaw?.id) {
          const normalized = normalizeFlow(savedRaw);
          if (isNew && normalized.id !== flow.id) {
            setFlows((prev) =>
              prev.map((f) => (f.id === flow.id ? normalized : f))
            );
          }
          return normalized;
        }
      } else if (!isNew) {
        const retryRes = await fetch("/api/flows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(flow),
        });
        if (retryRes.ok) {
          const data = await retryRes.json();
          if (data?.flow?.id) {
            const normalized = normalizeFlow(data.flow);
            setFlows((prev) =>
              prev.map((f) => (f.id === flow.id ? normalized : f))
            );
            return normalized;
          }
        }
      }
    } catch {
      // Optimistic state remains; transient error handled gracefully
    }
    return null;
  };

  const deleteFlow = async (flowId: string) => {
    setFlows((prev) => prev.filter((f) => f.id !== flowId));
    try {
      await fetch(`/api/flows/${flowId}`, { method: "DELETE" });
    } catch {
      // Ignore transient error
    }
  };

  const createPresetFlow = async (preset: AutomationFlow): Promise<AutomationFlow> => {
    const tempId = `flow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const clone: AutomationFlow = {
      ...preset,
      id: tempId,
      active: false,
      executions: 0,
      linkClicks: 0,
      leadsCaptured: 0,
      updatedAt: "Agora",
    };
    setFlows((prev) => [clone, ...prev]);
    const saved = await persistFlow(clone, true);
    return saved || clone;
  };

  const addMissingInstagramPresets = async (): Promise<number> => {
    const existingTriggers = new Set(
      flows.filter((f) => f.channel === "instagram").map((f) => f.triggerType)
    );
    const missing = INSTAGRAM_PRESET_FLOWS.filter(
      (preset) => !existingTriggers.has(preset.triggerType)
    );
    for (const preset of missing) {
      await createPresetFlow(preset);
    }
    return missing.length;
  };

  const toggleFlowActive = (flowId: string) => {
    let nextActive = false;
    setFlows((prev) =>
      prev.map((f) => {
        if (f.id !== flowId) return f;
        nextActive = !f.active;
        return { ...f, active: nextActive, updatedAt: "Agora" };
      })
    );
    fetch(`/api/flows/${flowId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: nextActive }),
    }).catch(() => {});
  };

  const saveFlow = (updated: AutomationFlow) => {
    const exists = flows.some((f) => f.id === updated.id);
    const nextFlow = { ...updated, updatedAt: "Agora" };
    setFlows((prev) => {
      if (exists) {
        return prev.map((f) => (f.id === updated.id ? nextFlow : f));
      }
      return [nextFlow, ...prev];
    });
    persistFlow(nextFlow, !exists);
  };

  const createFlowFromPrompt = (prompt: string): AutomationFlow => {
    const lower = prompt.toLowerCase();
    const isWhatsapp = lower.includes("whatsapp") || lower.includes("zap");
    const isStory = lower.includes("story") || lower.includes("stories");
    const channel: ChannelType = isWhatsapp ? "whatsapp" : "instagram";
    const triggerType = isWhatsapp
      ? "wa_message"
      : isStory
      ? "ig_story_reply"
      : "ig_comment";

    const newFlow: AutomationFlow = {
      id: `flow-${Date.now()}`,
      name: prompt.length > 42 ? `${prompt.slice(0, 42)}...` : prompt,
      description: `Fluxo criado automaticamente para: "${prompt}"`,
      channel,
      triggerType,
      keywords: ["EU QUERO", "INFO"],
      active: false,
      executions: 0,
      linkClicks: 0,
      leadsCaptured: 0,
      updatedAt: "Agora",
      nodes: [
        {
          id: "ai-n1",
          type: "engajaNode",
          position: { x: 80, y: 120 },
          data: {
            label: isWhatsapp
              ? "Gatilho: Mensagem WhatsApp"
              : isStory
              ? "Gatilho: Resposta no Story"
              : "Gatilho: Comentário no Post/Reel",
            kind: "trigger",
            channel,
            triggerType,
            keywords: ["EU QUERO", "INFO"],
            publicReply: "Te respondi no Direct!",
          },
        },
        {
          id: "ai-n2",
          type: "engajaNode",
          position: { x: 430, y: 120 },
          data: {
            label: "Resposta Automática IA",
            kind: "buttons",
            channel,
            messageText: `Olá! Recebemos sua solicitação sobre "${prompt.slice(0, 60)}". Como prefere continuar?`,
            buttons: [
              {
                id: "b1",
                label: "Ver Link",
                action: "url",
                value: "https://engajasocial.com",
              },
              {
                id: "b2",
                label: "Falar com Atendente",
                action: "reply",
                value: "ATENDENTE",
              },
            ],
          },
        },
        {
          id: "ai-n3",
          type: "engajaNode",
          position: { x: 780, y: 120 },
          data: {
            label: "Salvar Contato",
            kind: "collect",
            collectField: "whatsapp",
            messageText: "Informe seu WhatsApp para enviarmos os detalhes:",
          },
        },
      ],
      edges: [
        { id: "ai-e1", source: "ai-n1", target: "ai-n2", animated: true },
        { id: "ai-e2", source: "ai-n2", target: "ai-n3", animated: true },
      ],
    };

    setFlows((prev) => [newFlow, ...prev]);
    persistFlow(newFlow, true);
    return newFlow;
  };

  const createFlowFromTemplate = (
    title: string,
    channel: ChannelType | "multichannel",
    triggerType: AutomationFlow["triggerType"]
  ): AutomationFlow => {
    const newFlow: AutomationFlow = {
      id: `flow-${Date.now()}`,
      name: title,
      description: `Modelo rápido: ${title}`,
      channel,
      triggerType,
      keywords: ["QUERO", "LINK"],
      active: false,
      executions: 0,
      linkClicks: 0,
      leadsCaptured: 0,
      updatedAt: "Agora",
      nodes: [
        {
          id: "t-n1",
          type: "engajaNode",
          position: { x: 90, y: 130 },
          data: {
            label: `Gatilho: ${title}`,
            kind: "trigger",
            channel: channel === "multichannel" ? "instagram" : channel,
            triggerType,
            keywords: ["QUERO", "LINK"],
          },
        },
        {
          id: "t-n2",
          type: "engajaNode",
          position: { x: 450, y: 130 },
          data: {
            label: "Mensagem com Link",
            kind: "buttons",
            messageText:
              "Aqui está o link que você solicitou! Clique abaixo para acessar:",
            buttons: [
              {
                id: "tb1",
                label: "Abrir Agora",
                action: "url",
                value: "https://engajasocial.com",
              },
            ],
          },
        },
      ],
      edges: [{ id: "t-e1", source: "t-n1", target: "t-n2", animated: true }],
    };

    setFlows((prev) => [newFlow, ...prev]);
    persistFlow(newFlow, true);
    return newFlow;
  };

  const sendMessage = async (
    conversationId: string,
    content: string,
    sender: "agent" | "bot" = "agent"
  ): Promise<{ ok: boolean; zernioSent?: boolean; error?: string }> => {
    const time = new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const optimisticId = `msg-${Date.now()}`;

    const nowIso = new Date().toISOString();
    setConversations((prev) =>
      prev
        .map((conv) =>
          conv.id === conversationId
            ? {
                ...conv,
                unreadCount: 0,
                automationPaused:
                  sender === "agent" ? true : conv.automationPaused,
                lastMessagePreview: content,
                lastMessageAt: nowIso,
                updatedAt: time,
                messages: [
                  ...conv.messages,
                  {
                    id: optimisticId,
                    conversationId,
                    sender,
                    content,
                    type: "text" as const,
                    timestamp: time,
                  },
                ],
              }
            : conv
        )
        .sort((a, b) => {
          const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return tb - ta;
        })
    );

    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, sender, type: "text" }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "Erro ao enviar mensagem" };
      }
      return {
        ok: true,
        zernioSent: Boolean(data.zernioSent),
        error: data.zernioError,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Erro de rede",
      };
    }
  };

  const toggleAutomationPause = (conversationId: string) => {
    let nextPaused = false;
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== conversationId) return conv;
        nextPaused = !conv.automationPaused;
        setContacts((cPrev) =>
          cPrev.map((c) =>
            c.id === conv.contactId ? { ...c, automationPaused: nextPaused } : c
          )
        );
        return { ...conv, automationPaused: nextPaused };
      })
    );

    fetch(`/api/conversations/${conversationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ automationPaused: nextPaused }),
    }).catch(() => {});
  };

  const addContact = (
    contact: Omit<Contact, "id" | "createdAt" | "lastInteractionAt">
  ) => {
    const tempId = `c-${Date.now()}`;
    const newContact: Contact = {
      ...contact,
      id: tempId,
      createdAt: new Date().toISOString().slice(0, 10),
      lastInteractionAt: "Agora",
    };
    setContacts((prev) => [newContact, ...prev]);

    fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(contact),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const saved = data?.contact || data;
        if (saved?.id) {
          setContacts((prev) =>
            prev.map((c) => (c.id === tempId ? normalizeContact(saved) : c))
          );
        }
      })
      .catch(() => {});
  };

  const updateContactStatus = (contactId: string, status: ContactStatus) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, status } : c))
    );
    fetch(`/api/contacts/${contactId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).catch(() => {});
  };

  const addTagToContact = (contactId: string, tag: string) => {
    const clean = tag.trim().toLowerCase();
    if (!clean) return;
    let updatedTags: string[] = [];
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id === contactId && !c.tags.includes(clean)) {
          updatedTags = [...c.tags, clean];
          return { ...c, tags: updatedTags };
        }
        return c;
      })
    );
    if (updatedTags.length > 0) {
      fetch(`/api/contacts/${contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: updatedTags }),
      }).catch(() => {});
    }
  };

  return (
    <EngajaContext.Provider
      value={{
        channels,
        connectedAccounts,
        contacts,
        conversations,
        flows,
        missions,
        isLoading,
        accountsLoading,
        syncing,
        refreshAccounts: fetchAccounts,
        refreshAll: fetchAll,
        syncZernio,
        loadConversationMessages,
        toggleChannelConnection,
        toggleFlowActive,
        saveFlow,
        deleteFlow,
        createPresetFlow,
        addMissingInstagramPresets,
        createFlowFromPrompt,
        createFlowFromTemplate,
        sendMessage,
        toggleAutomationPause,
        addContact,
        updateContactStatus,
        addTagToContact,
      }}
    >
      {children}
    </EngajaContext.Provider>
  );
}

export function useEngaja() {
  const ctx = useContext(EngajaContext);
  if (!ctx) {
    throw new Error("useEngaja must be used within EngajaProvider");
  }
  return ctx;
}
