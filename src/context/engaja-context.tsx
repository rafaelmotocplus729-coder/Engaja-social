"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  AutomationFlow,
  ChannelConnection,
  ChannelType,
  Contact,
  ContactStatus,
  Conversation,
  OnboardingMission,
} from "@/types/engaja";
import {
  INITIAL_CHANNELS,
  INITIAL_CONTACTS,
  INITIAL_CONVERSATIONS,
  INITIAL_FLOWS,
  INITIAL_MISSIONS,
} from "@/lib/mock-data";

interface EngajaContextValue {
  channels: ChannelConnection[];
  contacts: Contact[];
  conversations: Conversation[];
  flows: AutomationFlow[];
  missions: OnboardingMission[];
  toggleChannelConnection: (channel: ChannelType, accountName?: string) => void;
  toggleFlowActive: (flowId: string) => void;
  saveFlow: (flow: AutomationFlow) => void;
  createFlowFromPrompt: (prompt: string) => AutomationFlow;
  createFlowFromTemplate: (
    title: string,
    channel: ChannelType | "multichannel",
    triggerType: AutomationFlow["triggerType"]
  ) => AutomationFlow;
  sendMessage: (conversationId: string, content: string, sender?: "agent" | "bot") => void;
  toggleAutomationPause: (conversationId: string) => void;
  addContact: (contact: Omit<Contact, "id" | "createdAt" | "lastInteractionAt">) => void;
  updateContactStatus: (contactId: string, status: ContactStatus) => void;
  addTagToContact: (contactId: string, tag: string) => void;
}

const EngajaContext = createContext<EngajaContextValue | null>(null);

const STORAGE_KEY = "engaja_social_state_v1";

export function EngajaProvider({ children }: { children: React.ReactNode }) {
  const [channels, setChannels] = useState<ChannelConnection[]>(INITIAL_CHANNELS);
  const [contacts, setContacts] = useState<Contact[]>(INITIAL_CONTACTS);
  const [conversations, setConversations] = useState<Conversation[]>(INITIAL_CONVERSATIONS);
  const [flows, setFlows] = useState<AutomationFlow[]>(INITIAL_FLOWS);
  const [missions] = useState<OnboardingMission[]>(INITIAL_MISSIONS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.channels) setChannels(parsed.channels);
        if (parsed.contacts) setContacts(parsed.contacts);
        if (parsed.conversations) setConversations(parsed.conversations);
        if (parsed.flows) setFlows(parsed.flows);
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ channels, contacts, conversations, flows })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [channels, contacts, conversations, flows, hydrated]);

  const toggleChannelConnection = (channel: ChannelType, accountName?: string) => {
    setChannels((prev) =>
      prev.map((c) =>
        c.channel === channel
          ? {
              ...c,
              connected: !c.connected,
              webhookActive: !c.connected,
              accountName: !c.connected
                ? accountName ||
                  (channel === "instagram"
                    ? "@engajasocial.oficial"
                    : channel === "whatsapp"
                    ? "+55 11 99999-8888"
                    : "Página Engaja Social")
                : undefined,
              lastSyncAt: !c.connected ? "Agora mesmo" : undefined,
            }
          : c
      )
    );
  };

  const toggleFlowActive = (flowId: string) => {
    setFlows((prev) =>
      prev.map((f) =>
        f.id === flowId ? { ...f, active: !f.active, updatedAt: "Agora mesmo" } : f
      )
    );
  };

  const saveFlow = (updated: AutomationFlow) => {
    setFlows((prev) => {
      const exists = prev.some((f) => f.id === updated.id);
      if (exists) {
        return prev.map((f) =>
          f.id === updated.id ? { ...updated, updatedAt: "Agora mesmo" } : f
        );
      }
      return [{ ...updated, updatedAt: "Agora mesmo" }, ...prev];
    });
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
      description: `Fluxo gerado por IA a partir de: "${prompt}"`,
      channel,
      triggerType,
      keywords: ["EU QUERO", "INFO"],
      active: false,
      executions: 0,
      linkClicks: 0,
      leadsCaptured: 0,
      updatedAt: "Agora mesmo",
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
            publicReply: "Te respondi no Direct! 🔥",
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
              { id: "b1", label: "Ver Link", action: "url", value: "https://engajasocial.com" },
              { id: "b2", label: "Falar com Atendente", action: "reply", value: "ATENDENTE" },
            ],
          },
        },
        {
          id: "ai-n3",
          type: "engajaNode",
          position: { x: 780, y: 120 },
          data: {
            label: "Capturar Contato no CRM",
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
      description: `Template rápido: ${title}`,
      channel,
      triggerType,
      keywords: ["QUERO", "LINK"],
      active: false,
      executions: 0,
      linkClicks: 0,
      leadsCaptured: 0,
      updatedAt: "Agora mesmo",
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
            messageText: "Aqui está o link que você solicitou! Clique abaixo para acessar:",
            buttons: [{ id: "tb1", label: "Abrir Agora", action: "url", value: "https://engajasocial.com" }],
          },
        },
      ],
      edges: [{ id: "t-e1", source: "t-n1", target: "t-n2", animated: true }],
    };
    setFlows((prev) => [newFlow, ...prev]);
    return newFlow;
  };

  const sendMessage = (
    conversationId: string,
    content: string,
    sender: "agent" | "bot" = "agent"
  ) => {
    const time = new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId
          ? {
              ...conv,
              unreadCount: 0,
              lastMessagePreview: content,
              updatedAt: time,
              messages: [
                ...conv.messages,
                {
                  id: `msg-${Date.now()}`,
                  conversationId,
                  sender,
                  content,
                  type: "text",
                  timestamp: time,
                },
              ],
            }
          : conv
      )
    );
  };

  const toggleAutomationPause = (conversationId: string) => {
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== conversationId) return conv;
        const nextPaused = !conv.automationPaused;
        setContacts((cPrev) =>
          cPrev.map((c) =>
            c.id === conv.contactId ? { ...c, automationPaused: nextPaused } : c
          )
        );
        return { ...conv, automationPaused: nextPaused };
      })
    );
  };

  const addContact = (
    contact: Omit<Contact, "id" | "createdAt" | "lastInteractionAt">
  ) => {
    const newContact: Contact = {
      ...contact,
      id: `c-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      lastInteractionAt: "Agora mesmo",
    };
    setContacts((prev) => [newContact, ...prev]);
  };

  const updateContactStatus = (contactId: string, status: ContactStatus) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, status } : c))
    );
  };

  const addTagToContact = (contactId: string, tag: string) => {
    const clean = tag.trim().toLowerCase();
    if (!clean) return;
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId && !c.tags.includes(clean)
          ? { ...c, tags: [...c.tags, clean] }
          : c
      )
    );
  };

  return (
    <EngajaContext.Provider
      value={{
        channels,
        contacts,
        conversations,
        flows,
        missions,
        toggleChannelConnection,
        toggleFlowActive,
        saveFlow,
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
