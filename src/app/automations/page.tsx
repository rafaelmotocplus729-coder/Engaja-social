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
  Trash2,
  FlaskConical,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  GitBranch,
  RefreshCw,
  Search,
} from "lucide-react";
import { useEngaja } from "@/context/engaja-context";
import { useTheme } from "@/components/theme-provider";
import { EngajaFlowNode, EngajaNodeType } from "@/components/flow-node";
import { ChannelBadge } from "@/components/channel-badge";
import { INSTAGRAM_PRESET_FLOWS } from "@/lib/mock-data";
import {
  AutomationFlow,
  FlowNodeData,
  FlowNodeKind,
  KeywordMatchMode,
  TriggerType,
} from "@/types/engaja";
import { cn } from "@/lib/utils";

const nodeTypes = { engajaNode: EngajaFlowNode };

type BlockGroup = "conteudo" | "logica" | "integracoes";

const BLOCK_PALETTE: {
  kind: FlowNodeKind;
  label: string;
  description: string;
  group: BlockGroup;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    kind: "message",
    label: "Mensagem",
    description: "Enviar texto no Direct ou chat",
    group: "conteudo",
    badgeClass: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    icon: MessageSquare,
  },
  {
    kind: "buttons",
    label: "Botões e Links",
    description: "Cartão com botões e links rastreados",
    group: "conteudo",
    badgeClass: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    icon: MousePointerClick,
  },
  {
    kind: "collect",
    label: "Capturar Dados",
    description: "Pedir e salvar WhatsApp, e-mail ou nome",
    group: "conteudo",
    badgeClass: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: UserCheck,
  },
  {
    kind: "condition",
    label: "Condição (Se/Senão)",
    description: "Ramificar fluxo em Sim ou Não",
    group: "logica",
    badgeClass: "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    icon: GitBranch,
  },
  {
    kind: "delay",
    label: "Aguardar Tempo",
    description: "Pausa em segundos ou minutos",
    group: "logica",
    badgeClass: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    icon: Clock,
  },
  {
    kind: "tag",
    label: "Aplicar Etiqueta",
    description: "Adicionar tag no CRM do contato",
    group: "logica",
    badgeClass: "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300",
    icon: Tag,
  },
  {
    kind: "ai_agent",
    label: "Assistente IA",
    description: "Resposta inteligente com contexto",
    group: "integracoes",
    badgeClass: "bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15 dark:text-fuchsia-300",
    icon: Sparkles,
  },
  {
    kind: "webhook",
    label: "Integração Externa",
    description: "Disparar webhook ou API externa",
    group: "integracoes",
    badgeClass: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
    icon: Link2,
  },
];

const BLOCK_GROUPS: { key: BlockGroup; title: string }[] = [
  { key: "conteudo", title: "Conteúdo & Coleta" },
  { key: "logica", title: "Lógica & Tempo" },
  { key: "integracoes", title: "IA & Integrações" },
];

const TRIGGER_SHORT_LABELS: Record<TriggerType, string> = {
  ig_comment: "Comentário",
  ig_story_reply: "Story",
  ig_story_mention: "Menção",
  ig_live_comment: "Live",
  ig_dm: "Direct",
  wa_message: "WhatsApp",
  wa_template: "WA Modelo",
  msg_keyword: "Messenger",
};

const WEBHOOK_VARIABLES = [
  "{{contact.name}}",
  "{{contact.handle}}",
  "{{contact.channel}}",
  "{{message}}",
] as const;

interface TestTraceStep {
  step?: number;
  nodeId?: string;
  label?: string;
  kind?: string;
  status?: string;
  output?: string;
  detail?: string;
  durationMs?: number;
}

const TRIGGER_OPTIONS: { value: TriggerType; label: string }[] = [
  { value: "ig_comment", label: "Comentário (Feed / Reels)" },
  { value: "ig_story_reply", label: "Resposta aos Stories" },
  { value: "ig_story_mention", label: "Menção nos Stories" },
  { value: "ig_live_comment", label: "Comentário em Live" },
  { value: "ig_dm", label: "Mensagem no Direct" },
  { value: "wa_message", label: "Mensagem no WhatsApp" },
  { value: "wa_template", label: "Modelo do WhatsApp" },
  { value: "msg_keyword", label: "Palavra-chave no Messenger" },
];

interface ZernioPostOption {
  id: string;
  caption: string;
  mediaType: string;
  permalink: string | null;
}

interface FlowBuilderBodyProps {
  flows: AutomationFlow[];
  activeFlow: AutomationFlow | undefined;
  isLoading: boolean;
  onSelectFlow: (id: string) => void;
  onNewFlow: () => void;
  onCreatePreset: (preset: AutomationFlow) => void;
  onAddMissingIgPresets: () => void;
  missingIgCount: number;
  onToggleActive: (id: string) => void;
  onSaveFlow: (flow: AutomationFlow) => void;
  onDeleteFlow: (id: string) => void;
}

function FlowBuilderBody({
  flows,
  activeFlow,
  isLoading,
  onSelectFlow,
  onNewFlow,
  onCreatePreset,
  onAddMissingIgPresets,
  missingIgCount,
  onToggleActive,
  onSaveFlow,
  onDeleteFlow,
}: FlowBuilderBodyProps) {
  const { theme } = useTheme();
  const [flowName, setFlowName] = useState(activeFlow?.name || "");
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
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [zernioPosts, setZernioPosts] = useState<ZernioPostOption[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const loadZernioPosts = useCallback(async () => {
    setLoadingPosts(true);
    try {
      const res = await fetch("/api/zernio/posts");
      if (res.ok) {
        const data = (await res.json()) as { posts?: ZernioPostOption[] };
        setZernioPosts(data.posts ?? []);
      }
    } catch {
      // ignore fetch error
    } finally {
      setLoadingPosts(false);
    }
  }, []);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [flowSearch, setFlowSearch] = useState("");
  const [testingFlow, setTestingFlow] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testTrace, setTestTrace] = useState<(TestTraceStep | string)[]>([]);
  const nodeCounterRef = useRef(0);

  const filteredFlows = useMemo(() => {
    const q = flowSearch.trim().toLowerCase();
    if (!q) return flows;
    return flows.filter((f) => f.name.toLowerCase().includes(q));
  }, [flows, flowSearch]);

  const onConnect = useCallback(
    (params: Connection) => {
      const isTrueBranch = params.sourceHandle === "true";
      const isFalseBranch = params.sourceHandle === "false";
      const branchExtras = isTrueBranch
        ? {
            label: "Sim",
            style: { stroke: "#10b981", strokeWidth: 2 },
            labelStyle: { fill: "#059669", fontWeight: 600, fontSize: 10 },
          }
        : isFalseBranch
        ? {
            label: "Não",
            style: { stroke: "#f43f5e", strokeWidth: 2 },
            labelStyle: { fill: "#e11d48", fontWeight: 600, fontSize: 10 },
          }
        : {};
      setEdges((eds) => addEdge({ ...params, animated: true, ...branchExtras }, eds));
    },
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

  const deleteNode = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target || target.data.kind === "trigger") return;
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) =>
        eds.filter((e) => e.source !== nodeId && e.target !== nodeId)
      );
      setSelectedNodeId((curr) => (curr === nodeId ? null : curr));
    },
    [nodes, setEdges, setNodes]
  );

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
            : kind === "collect"
            ? "Qual é o seu WhatsApp para contato?"
            : undefined,
        buttons:
          kind === "buttons"
            ? [
                {
                  id: `btn-${nodes.length + 1}-${nodeCounterRef.current}`,
                  label: "Acessar Link",
                  action: "url",
                  value: "https://engajasocial.com",
                },
              ]
            : undefined,
        collectField: kind === "collect" ? "whatsapp" : undefined,
        tagName: kind === "tag" ? "novo-contato" : undefined,
        conditionField: kind === "condition" ? "has_tag" : undefined,
        conditionValue: kind === "condition" ? "vip" : undefined,
        delayMinutes: kind === "delay" ? 5 : undefined,
        delaySeconds: kind === "delay" ? 0 : undefined,
        aiPrompt:
          kind === "ai_agent"
            ? "Responda dúvidas e envie o link de pagamento."
            : undefined,
        webhookMethod: kind === "webhook" ? "POST" : undefined,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(newId);
  };

  const handleSave = () => {
    if (!activeFlow) return;
    const triggerNode = nodes.find((n) => n.data.kind === "trigger");
    const syncedKeywords = Array.isArray(triggerNode?.data.keywords)
      ? triggerNode.data.keywords
      : activeFlow.keywords;
    const syncedTrigger = triggerNode?.data.triggerType || activeFlow.triggerType;

    onSaveFlow({
      ...activeFlow,
      name: flowName.trim() || activeFlow.name,
      triggerType: syncedTrigger,
      keywords: syncedKeywords,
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
        ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
        ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
        ...(typeof e.label === "string" ? { label: e.label } : {}),
        ...(e.style ? { style: e.style as Record<string, string | number> } : {}),
        animated: e.animated,
      })),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleTestFlow = async () => {
    if (!activeFlow) return;
    setTestingFlow(true);
    setTestError(null);
    setTestTrace([]);
    setTestModalOpen(true);

    try {
      const res = await fetch(`/api/flows/${activeFlow.id}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
            ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
            ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
            animated: e.animated,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestError(data.error || "Erro ao testar fluxo");
      } else {
        const traceList = Array.isArray(data.trace)
          ? data.trace
          : Array.isArray(data.steps)
          ? data.steps
          : [];
        setTestTrace(traceList);
      }
    } catch (err) {
      setTestError(
        err instanceof Error ? err.message : "Erro de rede ao testar fluxo"
      );
    } finally {
      setTestingFlow(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-slate-50 md:h-screen dark:bg-[#08090c]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-white px-5 py-3 dark:border-white/[0.07] dark:bg-[#0c0e14]">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Automações
          </h1>
          {activeFlow && (
            <input
              type="text"
              value={flowName}
              onChange={(e) => setFlowName(e.target.value)}
              aria-label="Nome do fluxo"
              className="w-56 rounded-lg border border-transparent bg-zinc-100/70 px-2.5 py-1 text-xs font-medium text-zinc-800 transition hover:border-zinc-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:border-white/[0.1] dark:focus:bg-black/40"
            />
          )}
          {activeFlow && <ChannelBadge channel={activeFlow.channel} />}
          {activeFlow && (
            <span className="text-xs text-zinc-500">
              {activeFlow.executions} execuções
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setPresetsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-pink-200 bg-pink-50 px-3 py-1.5 text-xs font-medium text-pink-700 transition hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/15 dark:text-pink-300 dark:hover:bg-pink-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" /> Modelos IG
            </button>
            {presetsOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-white/[0.1] dark:bg-[#141418]">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Fluxos Pré-configurados (Instagram)
                </p>
                <div className="mt-1 space-y-1">
                  {INSTAGRAM_PRESET_FLOWS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onCreatePreset(preset);
                        setPresetsOpen(false);
                      }}
                      className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                    >
                      <span className="text-xs font-medium text-zinc-900 dark:text-white">
                        {preset.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Palavras-chave:{" "}
                        {preset.keywords.length > 0
                          ? preset.keywords.join(", ")
                          : "Qualquer menção"}
                      </span>
                    </button>
                  ))}
                </div>
                {missingIgCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddMissingIgPresets();
                      setPresetsOpen(false);
                    }}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" /> Adicionar {missingIgCount} faltantes
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            onClick={onNewFlow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" /> Novo Fluxo
          </button>

          {activeFlow && (
            <button
              onClick={() => void handleTestFlow()}
              disabled={testingFlow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
            >
              {testingFlow ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Testar Fluxo
            </button>
          )}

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

          {activeFlow && (
            <button
              type="button"
              onClick={() => {
                if (confirmDeleteId === activeFlow.id) {
                  onDeleteFlow(activeFlow.id);
                  setConfirmDeleteId(null);
                } else {
                  setConfirmDeleteId(activeFlow.id);
                }
              }}
              title="Excluir fluxo atual"
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                confirmDeleteId === activeFlow.id
                  ? "border-red-300 bg-red-600 text-white hover:bg-red-700 dark:border-red-500/50"
                  : "border-zinc-200 bg-white text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDeleteId === activeFlow.id && <span>Confirmar</span>}
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Builder */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Flows & Blocks */}
        <div className="flex w-72 shrink-0 flex-col border-r border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-[#0c0e14]">
          <div className="border-b border-zinc-200/80 p-3 dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Seus Fluxos
                </p>
                <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-white/[0.08] dark:text-zinc-300">
                  {flows.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {missingIgCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPresetsOpen(true)}
                    title="Escolher um modelo pronto para adicionar"
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                  >
                    + Modelo
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNewFlow}
                  title="Criar novo fluxo"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {flows.length > 4 && (
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={flowSearch}
                  onChange={(e) => setFlowSearch(e.target.value)}
                  placeholder="Buscar fluxo..."
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-7 pr-2.5 text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-black/30 dark:text-zinc-200"
                />
              </div>
            )}

            <div className="mt-2.5 max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
              {isLoading && flows.length === 0 ? (
                <div className="space-y-1.5">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-12 animate-pulse rounded-xl bg-zinc-100 dark:bg-white/[0.04]"
                    />
                  ))}
                </div>
              ) : filteredFlows.length > 0 ? (
                filteredFlows.map((f) => {
                  const isConfirming = confirmDeleteId === f.id;
                  const isSelected = f.id === activeFlow?.id;
                  const triggerLabel =
                    TRIGGER_SHORT_LABELS[f.triggerType] || f.triggerType;
                  return (
                    <div
                      key={f.id}
                      className={cn(
                        "group flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition",
                        isSelected
                          ? "border-indigo-200 bg-indigo-50/80 text-indigo-900 shadow-xs dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-white"
                          : "border-transparent bg-zinc-50/60 text-zinc-700 hover:border-zinc-200 hover:bg-zinc-100/80 dark:bg-white/[0.02] dark:text-zinc-300 dark:hover:border-white/[0.08] dark:hover:bg-white/[0.05]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onSelectFlow(f.id);
                        }}
                        title={f.name}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              f.active
                                ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)] dark:bg-emerald-400"
                                : "bg-zinc-300 dark:bg-zinc-600"
                            )}
                          />
                          <span className="truncate font-semibold">{f.name}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 pl-4 text-[10px] text-zinc-500 dark:text-zinc-400">
                          <span className="rounded bg-white/80 px-1.5 py-0.2 font-medium text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-white/[0.06] dark:text-zinc-300 dark:ring-white/[0.08]">
                            {triggerLabel}
                          </span>
                          <span>·</span>
                          <span>{f.executions} exec.</span>
                          {f.active && (
                            <>
                              <span>·</span>
                              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                Ativo
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      {isConfirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteFlow(f.id);
                              setConfirmDeleteId(null);
                            }}
                            title="Confirmar exclusão"
                            className="rounded bg-red-600 p-1 text-white hover:bg-red-700"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            title="Cancelar"
                            className="rounded bg-zinc-200 p-1 text-zinc-700 hover:bg-zinc-300 dark:bg-white/[0.1] dark:text-zinc-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(f.id)}
                          title="Excluir fluxo"
                          className="shrink-0 rounded-md p-1 text-zinc-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="py-3 text-center text-xs text-zinc-500">
                  {flowSearch ? "Nenhum fluxo encontrado." : "Nenhum fluxo criado ainda."}
                </p>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Adicionar Bloco
            </p>
            <div className="mt-2.5 space-y-3.5">
              {BLOCK_GROUPS.map((grp) => {
                const items = BLOCK_PALETTE.filter((b) => b.group === grp.key);
                return (
                  <div key={grp.key}>
                    <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {grp.title}
                    </p>
                    <div className="space-y-1.5">
                      {items.map((blk) => {
                        const Icon = blk.icon;
                        return (
                          <button
                            key={blk.kind}
                            onClick={() => addBlock(blk.kind, blk.label)}
                            disabled={!activeFlow}
                            className="group flex w-full items-center gap-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/70 px-2.5 py-2 text-left transition hover:border-indigo-300 hover:bg-indigo-50/60 disabled:opacity-40 dark:border-white/[0.06] dark:bg-white/[0.02] dark:hover:border-indigo-500/40 dark:hover:bg-white/[0.05]"
                          >
                            <div
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-105",
                                blk.badgeClass
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                {blk.label}
                              </p>
                              <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                {blk.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Variáveis disponíveis
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {["{{contact.name}}", "{{contact.handle}}", "{{message}}"].map(
                  (v) => (
                    <code
                      key={v}
                      className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 ring-1 ring-zinc-200/80 dark:bg-black/40 dark:text-indigo-300 dark:ring-white/[0.08]"
                    >
                      {v}
                    </code>
                  )
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Center: React Flow Canvas */}
        <div className="relative flex-1 bg-slate-50 dark:bg-[#08090c]">
          {activeFlow ? (
            <ReactFlow
              forceColorMode={theme}
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onNodesDelete={(deleted) => {
                if (deleted.some((n) => n.id === selectedNodeId)) {
                  setSelectedNodeId(null);
                }
              }}
              onBeforeDelete={async ({ nodes: nodesToDelete }) =>
                nodesToDelete.every((n) => n.data.kind !== "trigger")
              }
              deleteKeyCode={["Backspace", "Delete"]}
              nodeTypes={nodeTypes}
              fitView
            >
              <Background
                color={theme === "dark" ? "#27272a" : "#cbd5e1"}
                gap={20}
                size={1}
              />
              <Controls />
              <MiniMap
                nodeColor={theme === "dark" ? "#3f3f46" : "#cbd5e1"}
                maskColor={
                  theme === "dark"
                    ? "rgba(9, 9, 11, 0.75)"
                    : "rgba(241, 245, 249, 0.75)"
                }
              />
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
        <div className="w-76 shrink-0 overflow-y-auto border-l border-zinc-200/80 bg-white p-4 dark:border-white/[0.07] dark:bg-[#0c0e14]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Propriedades do Bloco
            </p>
            {selectedNode && selectedNode.data.kind !== "trigger" && (
              <button
                type="button"
                onClick={() => deleteNode(selectedNode.id)}
                title="Excluir bloco"
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25"
              >
                <Trash2 className="h-3 w-3" /> Excluir
              </button>
            )}
          </div>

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

              {selectedNode.data.kind === "trigger" && (() => {
                const currentTrigger =
                  selectedNode.data.triggerType || activeFlow?.triggerType || "ig_comment";
                const isCommentTrigger =
                  currentTrigger === "ig_comment" || currentTrigger === "ig_live_comment";
                const matchMode = selectedNode.data.matchMode || "contains";
                const targetMode = selectedNode.data.targetMode || "all";

                return (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                        Tipo de Gatilho
                      </label>
                      <select
                        value={currentTrigger}
                        onChange={(e) => {
                          const nextTrigger = e.target.value as TriggerType;
                          const nextLabel =
                            TRIGGER_OPTIONS.find((o) => o.value === nextTrigger)?.label ||
                            nextTrigger;
                          updateSelectedNodeData({
                            triggerType: nextTrigger,
                            ...(nextTrigger === "ig_story_mention"
                              ? { matchMode: "any", keywords: [] }
                              : {}),
                            ...(selectedNode.data.label?.startsWith("Gatilho:")
                              ? { label: `Gatilho: ${nextLabel}` }
                              : {}),
                          });
                        }}
                        className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                      >
                        {TRIGGER_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isCommentTrigger && (
                      <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Onde disparar o comentário
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedNodeData({
                                targetMode: "all",
                                targetPostId: undefined,
                                targetPostLabel: undefined,
                              })
                            }
                            className={cn(
                              "rounded-md border px-2 py-1.5 text-[11px] font-medium transition",
                              targetMode === "all"
                                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                                : "border-zinc-200 text-zinc-600 dark:border-white/10 dark:text-zinc-400"
                            )}
                          >
                            Todos os posts/vídeos
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateSelectedNodeData({ targetMode: "specific" });
                              if (zernioPosts.length === 0) {
                                void loadZernioPosts();
                              }
                            }}
                            className={cn(
                              "rounded-md border px-2 py-1.5 text-[11px] font-medium transition",
                              targetMode === "specific"
                                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                                : "border-zinc-200 text-zinc-600 dark:border-white/10 dark:text-zinc-400"
                            )}
                          >
                            Vídeo / post específico
                          </button>
                        </div>

                        {targetMode === "specific" && (
                          <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Selecionar publicação
                              </span>
                              <button
                                type="button"
                                onClick={() => void loadZernioPosts()}
                                className="inline-flex items-center gap-1 text-[10px] text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                <RefreshCw
                                  className={cn("h-3 w-3", loadingPosts && "animate-spin")}
                                />
                                Atualizar
                              </button>
                            </div>

                            {zernioPosts.length > 0 && (
                              <select
                                value={selectedNode.data.targetPostId || ""}
                                onChange={(e) => {
                                  const found = zernioPosts.find((p) => p.id === e.target.value);
                                  updateSelectedNodeData({
                                    targetPostId: e.target.value || undefined,
                                    targetPostLabel: found?.caption || undefined,
                                  });
                                }}
                                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-white/10 dark:bg-black/40 dark:text-white"
                              >
                                <option value="">Escolha um post ou Reel...</option>
                                {zernioPosts.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    [{p.mediaType}] {p.caption}
                                  </option>
                                ))}
                              </select>
                            )}

                            <input
                              type="text"
                              value={selectedNode.data.targetPostId || ""}
                              onChange={(e) =>
                                updateSelectedNodeData({
                                  targetPostId: e.target.value.trim() || undefined,
                                })
                              }
                              placeholder="Ou cole o ID do post/vídeo aqui"
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-black/40 dark:text-white"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {currentTrigger === "ig_story_mention" ? (
                      <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5 text-[11px] text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                        Menções nos Stories não possuem texto — este fluxo dispara
                        automaticamente sempre que alguém mencionar seu @ nos Stories.
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                            Regra das palavras-chave
                          </label>
                          <select
                            value={matchMode}
                            onChange={(e) =>
                              updateSelectedNodeData({
                                matchMode: e.target.value as KeywordMatchMode,
                              })
                            }
                            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                          >
                            <option value="contains">Contém a palavra-chave</option>
                            <option value="exact">Mensagem exata</option>
                            <option value="starts_with">Começa com a palavra</option>
                            <option value="any">Qualquer mensagem / comentário</option>
                          </select>
                        </div>

                        {matchMode !== "any" && (
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                              Palavras-chave (separadas por vírgula)
                            </label>
                            <input
                              key={`${selectedNode.id}-keywords`}
                              type="text"
                              defaultValue={(selectedNode.data.keywords || []).join(", ")}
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
                        )}
                      </>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                        Palavras negativas / ignorar (opcional)
                      </label>
                      <input
                        key={`${selectedNode.id}-exclude-keywords`}
                        type="text"
                        defaultValue={(selectedNode.data.excludeKeywords || []).join(", ")}
                        onChange={(e) =>
                          updateSelectedNodeData({
                            excludeKeywords: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="reclamação, spam, cancelar"
                        className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                      />
                    </div>

                    {isCommentTrigger && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                          Respostas públicas no comentário (1 por linha — anti-spam)
                        </label>
                        <textarea
                          key={`${selectedNode.id}-public-replies`}
                          rows={3}
                          defaultValue={
                            Array.isArray(selectedNode.data.publicReplies) &&
                            selectedNode.data.publicReplies.length > 0
                              ? selectedNode.data.publicReplies.join("\n")
                              : selectedNode.data.publicReply || ""
                          }
                          onChange={(e) => {
                            const lines = e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            updateSelectedNodeData({
                              publicReplies: lines,
                              publicReply: lines[0] || "",
                            });
                          }}
                          placeholder={"Te enviei no Direct!\nOlha sua caixa de entrada 👀\nAcabei de te chamar no DM!"}
                          className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                        />
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200/80 px-2.5 py-2 text-xs text-zinc-700 dark:border-white/[0.08] dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.data.oncePerContact)}
                        onChange={(e) =>
                          updateSelectedNodeData({ oncePerContact: e.target.checked })
                        }
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Disparar apenas 1x por contato
                    </label>
                  </>
                );
              })()}

              {(selectedNode.data.kind === "message" ||
                selectedNode.data.kind === "buttons" ||
                selectedNode.data.kind === "collect") && (
                <>
                  {selectedNode.data.kind === "collect" && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                        Campo a capturar
                      </label>
                      <select
                        value={selectedNode.data.collectField || "whatsapp"}
                        onChange={(e) =>
                          updateSelectedNodeData({
                            collectField: e.target.value as
                              | "whatsapp"
                              | "email"
                              | "name"
                              | "custom",
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">E-mail</option>
                        <option value="name">Nome</option>
                        <option value="custom">Campo personalizado</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      {selectedNode.data.kind === "collect"
                        ? "Texto da pergunta"
                        : "Texto da mensagem"}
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
                </>
              )}

              {selectedNode.data.kind === "buttons" && (
                <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Botões e Links
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const current = selectedNode.data.buttons || [];
                        updateSelectedNodeData({
                          buttons: [
                            ...current,
                            {
                              id: `btn-${Date.now()}-${current.length + 1}`,
                              label: "Novo Botão",
                              action: "url",
                              value: "https://",
                            },
                          ],
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                    >
                      <Plus className="h-3 w-3" /> Adicionar Botão
                    </button>
                  </div>

                  {(selectedNode.data.buttons || []).length === 0 ? (
                    <p className="rounded-lg border border-dashed border-zinc-200 p-3 text-center text-[11px] text-zinc-500 dark:border-white/[0.1]">
                      Nenhum botão adicionado ainda.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(selectedNode.data.buttons || []).map((btn, idx) => (
                        <div
                          key={btn.id}
                          className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-white/[0.08] dark:bg-black/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                              Botão #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (
                                  selectedNode.data.buttons || []
                                ).filter((b) => b.id !== btn.id);
                                updateSelectedNodeData({ buttons: next });
                              }}
                              title="Remover botão"
                              className="rounded p-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                              Texto do Botão
                            </label>
                            <input
                              type="text"
                              value={btn.label}
                              onChange={(e) => {
                                const next = (
                                  selectedNode.data.buttons || []
                                ).map((b) =>
                                  b.id === btn.id
                                    ? { ...b, label: e.target.value }
                                    : b
                                );
                                updateSelectedNodeData({ buttons: next });
                              }}
                              placeholder="Ex: Acessar oferta"
                              className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/50 dark:text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                              Tipo de Ação
                            </label>
                            <select
                              value={btn.action}
                              onChange={(e) => {
                                const action = e.target.value as
                                  | "url"
                                  | "reply";
                                const next = (
                                  selectedNode.data.buttons || []
                                ).map((b) =>
                                  b.id === btn.id ? { ...b, action } : b
                                );
                                updateSelectedNodeData({ buttons: next });
                              }}
                              className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/50 dark:text-white"
                            >
                              <option value="url">Abrir Link</option>
                              <option value="reply">Resposta Rápida</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                              {btn.action === "url"
                                ? "Link (URL)"
                                : "Payload / Resposta"}
                            </label>
                            <input
                              type={btn.action === "url" ? "url" : "text"}
                              value={btn.value}
                              onChange={(e) => {
                                const next = (
                                  selectedNode.data.buttons || []
                                ).map((b) =>
                                  b.id === btn.id
                                    ? { ...b, value: e.target.value }
                                    : b
                                );
                                updateSelectedNodeData({ buttons: next });
                              }}
                              placeholder={
                                btn.action === "url"
                                  ? "https://seusite.com/oferta"
                                  : "ATENDENTE"
                              }
                              className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/50 dark:text-white"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedNode.data.kind === "condition" && (() => {
                const condField = selectedNode.data.conditionField || "has_tag";
                const needsValue = !["has_phone", "has_email", "is_follower"].includes(
                  condField
                );
                return (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                        Regra da condição (Se / Senão)
                      </label>
                      <select
                        value={condField}
                        onChange={(e) =>
                          updateSelectedNodeData({
                            conditionField: e.target.value as FlowNodeData["conditionField"],
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                      >
                        <option value="has_tag">Contato possui a etiqueta</option>
                        <option value="not_has_tag">Contato NÃO possui a etiqueta</option>
                        <option value="message_contains">Mensagem contém o texto</option>
                        <option value="has_phone">Contato já tem WhatsApp/Telefone</option>
                        <option value="has_email">Contato já tem E-mail</option>
                        <option value="is_follower">Contato é seguidor no Instagram</option>
                        <option value="channel_equals">Canal é igual a</option>
                      </select>
                    </div>

                    {needsValue && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                          Valor esperado
                        </label>
                        <input
                          type="text"
                          value={selectedNode.data.conditionValue || ""}
                          onChange={(e) =>
                            updateSelectedNodeData({ conditionValue: e.target.value })
                          }
                          placeholder={
                            condField === "channel_equals"
                              ? "instagram, whatsapp ou messenger"
                              : condField === "message_contains"
                              ? "Ex: orçamento, preço, curso"
                              : "Ex: vip, perserverança"
                          }
                          className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                        />
                      </div>
                    )}

                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 text-[11px] dark:border-white/[0.08] dark:bg-white/[0.02]">
                      <p className="font-semibold text-zinc-700 dark:text-zinc-300">
                        Como conectar os ramos:
                      </p>
                      <div className="mt-1.5 space-y-1 text-zinc-600 dark:text-zinc-400">
                        <p className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          <span>
                            <strong>Sim (Se):</strong> arraste da bolinha verde para o
                            próximo bloco quando verdadeiro.
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                          <span>
                            <strong>Não (Senão):</strong> arraste da bolinha vermelha
                            para o caminho alternativo.
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {selectedNode.data.kind === "delay" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Espera rápida em segundos (0–15s, ao vivo)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={15}
                      value={selectedNode.data.delaySeconds ?? 0}
                      onChange={(e) =>
                        updateSelectedNodeData({
                          delaySeconds: Math.min(
                            15,
                            Math.max(0, Number.parseInt(e.target.value || "0", 10) || 0)
                          ),
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Ou pausa longa (minutos)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.data.delayMinutes ?? 5}
                      onChange={(e) =>
                        updateSelectedNodeData({
                          delayMinutes: Math.max(
                            1,
                            Number.parseInt(e.target.value || "1", 10) || 1
                          ),
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                  </div>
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
                <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Método HTTP
                    </label>
                    <select
                      value={
                        typeof selectedNode.data.webhookMethod === "string" &&
                        selectedNode.data.webhookMethod
                          ? selectedNode.data.webhookMethod
                          : "POST"
                      }
                      onChange={(e) =>
                        updateSelectedNodeData({ webhookMethod: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    >
                      <option value="POST">POST</option>
                      <option value="GET">GET</option>
                      <option value="PUT">PUT</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      URL do Webhook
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

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Headers JSON (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={
                        typeof selectedNode.data.webhookHeaders === "string"
                          ? selectedNode.data.webhookHeaders
                          : ""
                      }
                      onChange={(e) =>
                        updateSelectedNodeData({
                          webhookHeaders: e.target.value,
                        })
                      }
                      placeholder='{"Authorization": "Bearer ..."}'
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-[11px] text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-400">
                      Payload / Body JSON
                    </label>
                    <textarea
                      rows={4}
                      value={
                        typeof selectedNode.data.webhookBody === "string"
                          ? selectedNode.data.webhookBody
                          : ""
                      }
                      onChange={(e) =>
                        updateSelectedNodeData({ webhookBody: e.target.value })
                      }
                      placeholder='{"nome": "{{contact.name}}", "canal": "{{contact.channel}}"}'
                      className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-[11px] text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {WEBHOOK_VARIABLES.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => {
                            const current =
                              typeof selectedNode.data.webhookBody === "string"
                                ? selectedNode.data.webhookBody
                                : "";
                            updateSelectedNodeData({
                              webhookBody: current ? `${current}${v}` : v,
                            });
                          }}
                          className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/15"
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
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

      {/* Test Flow Modal */}
      {testModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#111114]">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Simulação do Fluxo
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {testingFlow ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400" />
                  <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
                    Executando simulação passo a passo...
                  </p>
                </div>
              ) : testError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Falha ao testar fluxo</p>
                    <p className="mt-0.5 opacity-90">{testError}</p>
                  </div>
                </div>
              ) : testTrace.length === 0 ? (
                <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Nenhum passo retornado pela simulação.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {testTrace.map((item, idx) => {
                    if (typeof item === "string") {
                      return (
                        <div
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-800 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-200"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          <span>{item}</span>
                        </div>
                      );
                    }
                    const stepNum = item.step ?? idx + 1;
                    return (
                      <div
                        key={item.nodeId || idx}
                        className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                              {stepNum}
                            </span>
                            <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                              {item.label || item.nodeId || "Bloco"}
                            </span>
                          </div>
                          {item.status && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              {item.status}
                            </span>
                          )}
                        </div>
                        {(item.output || item.detail) && (
                          <p className="mt-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.output || item.detail}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AutomationsWorkspace() {
  const searchParams = useSearchParams();
  const flowIdParam = searchParams.get("flow");
  const {
    flows,
    isLoading,
    toggleFlowActive,
    saveFlow,
    deleteFlow,
    createPresetFlow,
    addMissingInstagramPresets,
    createFlowFromTemplate,
  } = useEngaja();

  const [manualFlowId, setManualFlowId] = useState<string>("");

  const activeFlow = useMemo(() => {
    const preferredId = manualFlowId || flowIdParam;
    if (preferredId) {
      const match = flows.find((f) => f.id === preferredId);
      if (match) return match;
    }
    return flows[0];
  }, [flows, manualFlowId, flowIdParam]);

  const missingIgCount = useMemo(() => {
    const existingTriggers = new Set(
      flows.filter((f) => f.channel === "instagram").map((f) => f.triggerType)
    );
    return INSTAGRAM_PRESET_FLOWS.filter(
      (p) => !existingTriggers.has(p.triggerType)
    ).length;
  }, [flows]);

  const handleNewFlow = () => {
    const created = createFlowFromTemplate(
      `Novo Fluxo #${flows.length + 1}`,
      "instagram",
      "ig_comment"
    );
    setManualFlowId(created.id);
  };

  const handleCreatePreset = async (preset: AutomationFlow) => {
    const created = await createPresetFlow(preset);
    setManualFlowId(created.id);
  };

  const handleDeleteFlow = async (flowId: string) => {
    await deleteFlow(flowId);
    if (manualFlowId === flowId) {
      setManualFlowId("");
    }
  };

  return (
    <FlowBuilderBody
      key={activeFlow?.id || "empty"}
      flows={flows}
      activeFlow={activeFlow}
      isLoading={isLoading}
      onSelectFlow={setManualFlowId}
      onNewFlow={handleNewFlow}
      onCreatePreset={(preset) => void handleCreatePreset(preset)}
      onAddMissingIgPresets={() => void addMissingInstagramPresets()}
      missingIgCount={missingIgCount}
      onToggleActive={toggleFlowActive}
      onSaveFlow={saveFlow}
      onDeleteFlow={(id) => void handleDeleteFlow(id)}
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
