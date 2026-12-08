"use client";

import React, { Suspense, useCallback, useMemo, useRef, useState } from "react";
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
  Link2,
  Check,
  Workflow,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { EngajaFlowNode, EngajaNodeType } from "@/components/flow-node";
import { ChannelBadge } from "@/components/channel-badge";
import { AutomationFlow, FlowNodeData, FlowNodeKind } from "@/types/engaja";
import { cn } from "@/lib/utils";

const nodeTypes = { engajaNode: EngajaFlowNode };

const BLOCK_PALETTE: {
  kind: FlowNodeKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { kind: "message", label: "Mensagem", icon: MessageSquare },
  { kind: "buttons", label: "Botões e Links", icon: MousePointerClick },
  { kind: "collect", label: "Capturar Dados", icon: UserCheck },
  { kind: "tag", label: "Aplicar Etiqueta", icon: Tag },
  { kind: "delay", label: "Aguardar Tempo", icon: Clock },
  { kind: "ai_agent", label: "Assistente IA", icon: Sparkles },
  { kind: "webhook", label: "Integração Externa", icon: Link2 },
];

interface FlowBuilderBodyProps {
  flows: AutomationFlow[];
  activeFlow: AutomationFlow | undefined;
  isLoading: boolean;
  onSelectFlow: (id: string) => void;
  onNewFlow: () => void;
  onToggleActive: (id: string) => void;
  onSaveFlow: (flow: AutomationFlow) => void;
}

function FlowBuilderBody({
  flows,
  activeFlow,
  isLoading,
  onSelectFlow,
  onNewFlow,
  onToggleActive,
  onSaveFlow,
}: FlowBuilderBodyProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<EngajaNodeType>(
    (activeFlow?.nodes as EngajaNodeType[]) || []
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    (activeFlow?.edges as Edge[]) || []
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    activeFlow?.nodes[0]?.id || null
  );
  const [savedToast, setSavedToast] = useState(false);
  const nodeCounterRef = useRef(0);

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
    if (!activeFlow) return;
    nodeCounterRef.current += 1;
    const newId = `node-${nodes.length + 1}-${nodeCounterRef.current}`;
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
        tagName: kind === "tag" ? "novo-contato" : undefined,
        delayMinutes: kind === "delay" ? 5 : undefined,
        aiPrompt:
          kind === "ai_agent"
            ? "Responda dúvidas e envie o link de pagamento."
            : undefined,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(newId);
  };

  const handleSave = () => {
    if (!activeFlow) return;
    onSaveFlow({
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

  return (
    <div className="flex h-[calc(100vh-1px)] flex-col bg-zinc-50 dark:bg-[#09090b]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-5 py-3 dark:border-white/[0.08] dark:bg-[#0c0c0f]">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Automações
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
            onClick={onNewFlow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" /> Novo Fluxo
          </button>

          {activeFlow && (
            <button
              onClick={() => onToggleActive(activeFlow.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                activeFlow.active
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300"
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
            disabled={!activeFlow}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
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
        <div className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-[#0e0e12]">
          <div className="border-b border-zinc-200 p-3 dark:border-white/[0.08]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Seus Fluxos
            </p>
            <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {isLoading && flows.length === 0 ? (
                <div className="space-y-1.5">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-8 animate-pulse rounded-lg bg-zinc-100 dark:bg-white/[0.04]"
                    />
                  ))}
                </div>
              ) : flows.length > 0 ? (
                flows.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => onSelectFlow(f.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition",
                      f.id === activeFlow?.id
                        ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/15 dark:text-white dark:ring-indigo-500/30"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-200"
                    )}
                  >
                    <span className="truncate font-medium">{f.name}</span>
                    <span
                      className={cn(
                        "ml-2 h-2 w-2 shrink-0 rounded-full",
                        f.active
                          ? "bg-emerald-500 dark:bg-emerald-400"
                          : "bg-zinc-300 dark:bg-zinc-600"
                      )}
                    />
                  </button>
                ))
              ) : (
                <p className="py-2 text-xs text-zinc-500">
                  Nenhum fluxo criado ainda.
                </p>
              )}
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
                    disabled={!activeFlow}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs text-zinc-700 transition hover:border-indigo-300 hover:bg-indigo-50/60 disabled:opacity-40 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-zinc-300 dark:hover:border-indigo-500/40 dark:hover:bg-white/[0.05]"
                  >
                    <Icon className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                    <span>{blk.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: React Flow Canvas */}
        <div className="relative flex-1 bg-zinc-50 dark:bg-[#09090b]">
          {activeFlow ? (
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
              <Background
                className="opacity-40 dark:opacity-100"
                color="#71717a"
                gap={20}
                size={1}
              />
              <Controls />
              <MiniMap />
            </ReactFlow>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <Workflow className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
                Crie sua primeira automação
              </h2>
              <p className="mt-1 max-w-sm text-xs text-zinc-600 dark:text-zinc-400">
                Monte fluxos visuais para responder comentários, enviar links no Direct e
                atender clientes automaticamente.
              </p>
              <button
                onClick={onNewFlow}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" /> Criar Novo Fluxo
              </button>
            </div>
          )}
        </div>

        {/* Right: Node Inspector */}
        <div className="w-72 shrink-0 overflow-y-auto border-l border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0e0e12]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Propriedades do Bloco
          </p>

          {selectedNode ? (
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                  Título do bloco
                </label>
                <input
                  type="text"
                  value={selectedNode.data.label}
                  onChange={(e) =>
                    updateSelectedNodeData({ label: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                />
              </div>

              {selectedNode.data.kind === "trigger" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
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
                      placeholder="EU QUERO, LINK, PREÇO"
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Resposta pública no comentário
                    </label>
                    <input
                      type="text"
                      value={selectedNode.data.publicReply || ""}
                      onChange={(e) =>
                        updateSelectedNodeData({ publicReply: e.target.value })
                      }
                      placeholder="Te enviei no Direct!"
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                  </div>
                </>
              )}

              {(selectedNode.data.kind === "message" ||
                selectedNode.data.kind === "buttons" ||
                selectedNode.data.kind === "collect") && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                    Texto da mensagem
                  </label>
                  <textarea
                    rows={4}
                    value={selectedNode.data.messageText || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ messageText: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                  />
                </div>
              )}

              {selectedNode.data.kind === "ai_agent" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                    Instruções da IA
                  </label>
                  <textarea
                    rows={4}
                    value={selectedNode.data.aiPrompt || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ aiPrompt: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                  />
                </div>
              )}

              {selectedNode.data.kind === "tag" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                    Nome da Etiqueta
                  </label>
                  <input
                    type="text"
                    value={selectedNode.data.tagName || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ tagName: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                  />
                </div>
              )}

              {selectedNode.data.kind === "webhook" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                    Endereço da Integração
                  </label>
                  <input
                    type="url"
                    value={selectedNode.data.webhookUrl || ""}
                    onChange={(e) =>
                      updateSelectedNodeData({ webhookUrl: e.target.value })
                    }
                    placeholder="https://sua-integracao.com/destino"
                    className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-zinc-500">
              Clique em um bloco no painel central para editar suas configurações.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AutomationsWorkspace() {
  const searchParams = useSearchParams();
  const flowIdParam = searchParams.get("flow");
  const { flows, isLoading, toggleFlowActive, saveFlow, createFlowFromTemplate } =
    useEngaja();

  const [manualFlowId, setManualFlowId] = useState<string>("");

  const activeFlow = useMemo(() => {
    const preferredId = manualFlowId || flowIdParam;
    if (preferredId) {
      const match = flows.find((f) => f.id === preferredId);
      if (match) return match;
    }
    return flows[0];
  }, [flows, manualFlowId, flowIdParam]);

  const handleNewFlow = () => {
    const created = createFlowFromTemplate(
      `Novo Fluxo #${flows.length + 1}`,
      "instagram",
      "ig_comment"
    );
    setManualFlowId(created.id);
  };

  return (
    <FlowBuilderBody
      key={activeFlow?.id || "empty"}
      flows={flows}
      activeFlow={activeFlow}
      isLoading={isLoading}
      onSelectFlow={setManualFlowId}
      onNewFlow={handleNewFlow}
      onToggleActive={toggleFlowActive}
      onSaveFlow={saveFlow}
    />
  );
}

export default function AutomationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
          Carregando automações...
        </div>
      }
    >
      <AutomationsWorkspace />
    </Suspense>
  );
}
