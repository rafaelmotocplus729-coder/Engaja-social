"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Plus,
  Play,
  Pause,
  Save,
  Sparkles,
  MessageSquare,
  MousePointerClick,
  UserCheck,
  Tag,
  Clock,
  Webhook,
  Check,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { EngajaFlowNode, EngajaNodeType } from "@/components/flow-node";
import { ChannelBadge } from "@/components/channel-badge";
import { FlowNodeData, FlowNodeKind } from "@/types/engaja";
import { cn } from "@/lib/utils";

const nodeTypes = { engajaNode: EngajaFlowNode };

const BLOCK_PALETTE: {
  kind: FlowNodeKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { kind: "message", label: "Mensagem", icon: MessageSquare },
  { kind: "buttons", label: "Botões / Link", icon: MousePointerClick },
  { kind: "collect", label: "Coletar Lead", icon: UserCheck },
  { kind: "tag", label: "Aplicar Tag", icon: Tag },
  { kind: "delay", label: "Atraso (Delay)", icon: Clock },
  { kind: "ai_agent", label: "Agente IA", icon: Sparkles },
  { kind: "webhook", label: "Webhook / API", icon: Webhook },
];

function AutomationsWorkspace() {
  const searchParams = useSearchParams();
  const flowIdParam = searchParams.get("flow");
  const { flows, toggleFlowActive, saveFlow, createFlowFromTemplate } =
    useEngaja();

  const [selectedFlowId, setSelectedFlowId] = useState<string>(
    flowIdParam || flows[0]?.id || ""
  );

  useEffect(() => {
    if (flowIdParam && flows.some((f) => f.id === flowIdParam)) {
      setSelectedFlowId(flowIdParam);
    }
  }, [flowIdParam, flows]);

  const activeFlow = useMemo(
    () => flows.find((f) => f.id === selectedFlowId) || flows[0],
    [flows, selectedFlowId]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<EngajaNodeType>(
    (activeFlow?.nodes as EngajaNodeType[]) || []
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    (activeFlow?.edges as Edge[]) || []
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (activeFlow) {
      setNodes(activeFlow.nodes as EngajaNodeType[]);
      setEdges(activeFlow.edges as Edge[]);
      setSelectedNodeId(activeFlow.nodes[0]?.id || null);
    }
  }, [activeFlow?.id, setNodes, setEdges]);

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const updateSelectedNodeData = (patch: Partial<FlowNodeData>) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((n) =>
        n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n
      )
    );
  };

  const addBlock = (kind: FlowNodeKind, label: string) => {
    const newId = `node-${Date.now()}`;
    const newNode: EngajaNodeType = {
      id: newId,
      type: "engajaNode",
      position: {
        x: 240 + (nodes.length % 4) * 90,
        y: 120 + (nodes.length % 3) * 80,
      },
      data: {
        label,
        kind,
        messageText:
          kind === "message" || kind === "buttons"
            ? "Digite a mensagem automática aqui..."
            : undefined,
        collectField: kind === "collect" ? "whatsapp" : undefined,
        tagName: kind === "tag" ? "novo-lead" : undefined,
        delayMinutes: kind === "delay" ? 5 : undefined,
        aiPrompt:
          kind === "ai_agent"
            ? "Responda dúvidas e envie o link de checkout."
            : undefined,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(newId);
  };

  const handleSave = () => {
    if (!activeFlow) return;
    saveFlow({
      ...activeFlow,
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type || "engajaNode",
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: e.animated,
      })),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleNewFlow = () => {
    const created = createFlowFromTemplate(
      `Novo Fluxo #${flows.length + 1}`,
      "instagram",
      "ig_comment"
    );
    setSelectedFlowId(created.id);
  };

  return (
    <div className="flex h-[calc(100vh-1px)] flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0c0c0f] px-5 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-white">
            Flow Builder Visual
          </h1>
          {activeFlow && <ChannelBadge channel={activeFlow.channel} />}
          {activeFlow && (
            <span className="text-xs text-zinc-500">
              {activeFlow.executions} execuções
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleNewFlow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" /> Novo Fluxo
          </button>

          {activeFlow && (
            <button
              onClick={() => toggleFlowActive(activeFlow.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                activeFlow.active
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : "border-white/[0.1] bg-white/[0.04] text-zinc-300"
              )}
            >
              {activeFlow.active ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> Ativa
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Publicar Fluxo
                </>
              )}
            </button>
          )}

          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            {savedToast ? (
              <>
                <Check className="h-3.5 w-3.5" /> Salvo
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" /> Salvar Fluxo
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3-Column Builder */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Flows & Blocks */}
        <div className="flex w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#0e0e12]">
          <div className="border-b border-white/[0.08] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Seus Fluxos
            </p>
            <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {flows.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSelectedFlowId(f.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition",
                    f.id === activeFlow?.id
                      ? "bg-indigo-500/15 text-white ring-1 ring-indigo-500/30"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  )}
                >
                  <span className="truncate font-medium">{f.name}</span>
                  <span
                    className={cn(
                      "ml-2 h-2 w-2 shrink-0 rounded-full",
                      f.active ? "bg-emerald-400" : "bg-zinc-600"
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Adicionar Bloco
            </p>
            <div className="mt-2 space-y-1.5">
              {BLOCK_PALETTE.map((blk) => {
                const Icon = blk.icon;
                return (
                  <button
                    key={blk.kind}
                    onClick={() => addBlock(blk.kind, blk.label)}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left text-xs text-zinc-300 transition hover:border-indigo-500/40 hover:bg-white/[0.05]"
                  >
                    <Icon className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{blk.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: React Flow Canvas */}
        <div className="relative flex-1 bg-[#09090b]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            nodeTypes={nodeTypes}
            fitView
          >
            <Background color="#27272a" gap={20} size={1} />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>

        {/* Right: Node Inspector */}
        <div className="w-72 shrink-0 overflow-y-auto border-l border-white/[0.08] bg-[#0e0e12] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Propriedades do Bloco
          </p>

          {selectedNode ? (
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400">
                  Título do bloco
                </label>
                <input
                  type="text"
                  value={selectedNode.data.label}
                  onChange={(e) =>
                    updateSelectedNodeData({ label: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {selectedNode.data.kind === "trigger" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400">
                      Palavras-chave (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={(selectedNode.data.keywords || []).join(", ")}
                      onChange={(e) =>
                        updateSelectedNodeData({
                          keywords: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="EU QUERO, LINK, PRECO"
                      className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400">
                      Resposta pública no comentário
                    </label>
                    <input
                      type="text"
                      value={selectedNode.data.publicReply || ""}
                      onChange={(e) =>
                        updateSelectedNodeData({ publicReply: e.target.value })
                      }
                      placeholder="Te enviei no Direct!"
                      className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {(selectedNode.data.kind === "message" ||
                selectedNode.data.kind === "buttons" ||
                selectedNode.data.kind === "collect") && (
                <div>
                  <label className="block text-xs font-medium text-zinc-400">
                    Texto da mensagem
                  </label>
                  <textarea
                    rows={4}
                    value={selectedNode.data.messageText || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ messageText: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {selectedNode.data.kind === "ai_agent" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-400">
                    Prompt do Agente IA
                  </label>
                  <textarea
                    rows={4}
                    value={selectedNode.data.aiPrompt || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ aiPrompt: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {selectedNode.data.kind === "tag" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-400">
                    Nome da Tag CRM
                  </label>
                  <input
                    type="text"
                    value={selectedNode.data.tagName || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ tagName: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {selectedNode.data.kind === "webhook" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-400">
                    URL do Webhook (POST)
                  </label>
                  <input
                    type="url"
                    value={selectedNode.data.webhookUrl || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ webhookUrl: e.target.value })
                    }
                    placeholder="https://seu-n8n-ou-crm.com/webhook"
                    className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-black/40 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-zinc-500">
              Clique em um bloco no canvas para editar suas configurações.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AutomationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center text-sm text-zinc-400">
          Carregando Flow Builder...
        </div>
      }
    >
      <AutomationsWorkspace />
    </Suspense>
  );
}
