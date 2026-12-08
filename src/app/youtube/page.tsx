"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  MessageSquare,
  Send,
  RefreshCw,
  Tag,
  TrendingUp,
  AlertCircle,
  Wand2,
} from "lucide-react";

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3v6Z" />
    </svg>
  );
}
import { useEngaja } from "@/context/engaja-context";
import { cn } from "@/lib/utils";

interface SeoChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

interface SeoAnalysisResult {
  score: number;
  checklist: SeoChecklistItem[];
  suggestedTitles: string[];
  suggestedTags: string[];
  source: "api" | "local";
}

interface YoutubeComment {
  id: string;
  postId?: string;
  author: string;
  authorHandle?: string;
  text: string;
  videoTitle?: string;
  createdAt?: string;
  replied?: boolean;
  replyText?: string;
}

function buildLocalSeoAnalysis(
  title: string,
  description: string,
  tagsRaw: string,
  topic: string
): SeoAnalysisResult {
  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  const cleanTopic = topic.trim();
  const tagsList = tagsRaw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const titleLengthOk = cleanTitle.length >= 35 && cleanTitle.length <= 70;
  const keywordLower = cleanTopic.toLowerCase();
  const titleLower = cleanTitle.toLowerCase();
  const keywordAtStart =
    keywordLower.length > 0 &&
    (titleLower.startsWith(keywordLower) ||
      titleLower.indexOf(keywordLower) >= 0 &&
        titleLower.indexOf(keywordLower) <= 20);

  const hasCta =
    /(inscreva|se inscreva|curta|comente|link|abaixo|descrição|saiba mais|baixe|acesse|whatsapp|instagram|resume)/i.test(
      cleanDesc
    ) && cleanDesc.length >= 80;

  const tagsOk = tagsList.length >= 5;

  const checklist: SeoChecklistItem[] = [
    {
      id: "title-length",
      label: "Comprimento do Título (35–70 caracteres)",
      passed: titleLengthOk,
      detail: `${cleanTitle.length} caracteres ${
        titleLengthOk ? "(ideal para CTR)" : "(ajuste entre 35 e 70)"
      }`,
    },
    {
      id: "keyword-start",
      label: "Palavra-chave no início do título",
      passed: keywordAtStart,
      detail: cleanTopic
        ? keywordAtStart
          ? `"${cleanTopic}" bem posicionada`
          : `Inclua "${cleanTopic}" nos primeiros 20 caracteres`
        : "Informe um tópico principal",
    },
    {
      id: "description-cta",
      label: "Descrição com CTA e contexto",
      passed: hasCta,
      detail: hasCta
        ? "CTA e tamanho adequados detectados"
        : "Adicione chamada para ação (ex: Inscreva-se, link na descrição) e 80+ caracteres",
    },
    {
      id: "tags-count",
      label: "Quantidade de Tags (mín. 5)",
      passed: tagsOk,
      detail: `${tagsList.length} ${
        tagsList.length === 1 ? "tag adicionada" : "tags adicionadas"
      }`,
    },
  ];

  const passedCount = checklist.filter((c) => c.passed).length;
  const bonus =
    (cleanTitle.length > 0 ? 10 : 0) +
    (cleanDesc.length >= 150 ? 10 : 0) +
    (tagsList.length >= 8 ? 10 : 0);
  const score = Math.min(100, Math.round(passedCount * 17.5 + bonus));

  const baseTopic = cleanTopic || cleanTitle || "IA e Produtividade";
  const suggestedTitles = [
    `${baseTopic}: O Guia Completo que Ninguém te Contou`,
    `Como Dominar ${baseTopic} em 2026 (Passo a Passo)`,
    `${baseTopic} na Prática: 5 Erros que Você Precisa Evitar`,
  ];

  const baseSlug = baseTopic.toLowerCase();
  const suggestedTags = Array.from(
    new Set([
      baseSlug,
      `${baseSlug} tutorial`,
      `${baseSlug} 2026`,
      "resume ai",
      "inteligencia artificial",
      "produtividade",
      "dicas youtube",
      "como fazer",
    ])
  );

  return {
    score,
    checklist,
    suggestedTitles,
    suggestedTags,
    source: "local",
  };
}

function normalizeApiComments(raw: unknown): YoutubeComment[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const c = item as Record<string, unknown>;
    return {
      id: String(c.id || c._id || c.commentId || `comment-${idx}`),
      postId: c.postId ? String(c.postId) : undefined,
      author: String(
        c.authorName || c.author || c.username || "Inscrito do Canal"
      ),
      authorHandle: c.authorHandle ? String(c.authorHandle) : undefined,
      text: String(c.text || c.content || c.comment || ""),
      videoTitle: c.videoTitle ? String(c.videoTitle) : undefined,
      createdAt: c.createdAt ? String(c.createdAt) : "Recente",
      replied: Boolean(c.replied),
      replyText: c.replyText ? String(c.replyText) : undefined,
    };
  });
}

export default function YoutubeStudioPage() {
  const { connectedAccounts } = useEngaja();

  const youtubeAccount = useMemo(
    () =>
      connectedAccounts.find((a) =>
        a.platform.toLowerCase().includes("youtube")
      ),
    [connectedAccounts]
  );

  const [channelInfo, setChannelInfo] = useState({
    name: "Resume aí",
    handle: "@resumeai.raphael",
    connected: true,
  });

  // SEO Form State
  const [title, setTitle] = useState(
    "Como Usar IA para Turbinar seu Currículo em 2026"
  );
  const [topic, setTopic] = useState("IA para Currículo");
  const [description, setDescription] = useState(
    "Aprenda passo a passo como otimizar seu currículo usando inteligência artificial e conseguir mais entrevistas.\n\nAcesse o Resume aí pelo link abaixo e inscreva-se no canal!"
  );
  const [tags, setTags] = useState(
    "ia para curriculo, resume ai, curriculo com ia, emprego 2026, dicas de carreira"
  );

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<SeoAnalysisResult | null>(() =>
    buildLocalSeoAnalysis(
      "Como Usar IA para Turbinar seu Currículo em 2026",
      "Aprenda passo a passo como otimizar seu currículo usando inteligência artificial e conseguir mais entrevistas.\n\nAcesse o Resume aí pelo link abaixo e inscreva-se no canal!",
      "ia para curriculo, resume ai, curriculo com ia, emprego 2026, dicas de carreira",
      "IA para Currículo"
    )
  );
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Comments State
  const [comments, setComments] = useState<YoutubeComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replySending, setReplySending] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (youtubeAccount) {
      setChannelInfo({
        name: youtubeAccount.name || "Resume aí",
        handle: youtubeAccount.username || "@resumeai.raphael",
        connected: youtubeAccount.connected,
      });
    }
  }, [youtubeAccount]);

  const fetchInsights = useCallback(async () => {
    setCommentsLoading(true);
    try {
      const res = await fetch("/api/youtube/insights", { cache: "no-store" });
      if (!res.ok) {
        setComments([]);
        return;
      }
      const data = await res.json();
      if (data.channel) {
        setChannelInfo((prev) => ({
          name: String(data.channel.name || prev.name),
          handle: String(data.channel.handle || data.channel.username || prev.handle),
          connected: data.channel.connected !== false,
        }));
      }
      const rawComments = data.comments || data.recentComments || [];
      setComments(normalizeApiComments(rawComments));
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  const handleAnalyzeSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyzing(true);
    setApiNotice(null);

    const localFallback = buildLocalSeoAnalysis(
      title,
      description,
      tags,
      topic
    );

    try {
      const res = await fetch("/api/youtube/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          topic,
        }),
      });

      if (!res.ok) {
        setAnalysis(localFallback);
        setApiNotice(
          "Análise calculada localmente (endpoint /api/youtube/insights indisponível no momento)."
        );
        return;
      }

      const data = await res.json();
      const seoData = data.seo || data.analysis || data;

      const parsedChecklist: SeoChecklistItem[] = Array.isArray(
        seoData.checklist
      )
        ? seoData.checklist.map((item: Record<string, unknown>, i: number) => ({
            id: String(item.id || `check-${i}`),
            label: String(item.label || item.title || "Critério SEO"),
            passed: Boolean(item.passed ?? item.ok),
            detail: String(item.detail || item.message || ""),
          }))
        : localFallback.checklist;

      const parsedScore =
        typeof seoData.score === "number"
          ? Math.max(0, Math.min(100, Math.round(seoData.score)))
          : localFallback.score;

      const parsedTitles = Array.isArray(seoData.suggestedTitles)
        ? seoData.suggestedTitles.map(String)
        : Array.isArray(seoData.suggestions?.titles)
        ? seoData.suggestions.titles.map(String)
        : localFallback.suggestedTitles;

      const parsedTags = Array.isArray(seoData.suggestedTags)
        ? seoData.suggestedTags.map(String)
        : Array.isArray(seoData.suggestions?.tags)
        ? seoData.suggestions.tags.map(String)
        : localFallback.suggestedTags;

      setAnalysis({
        score: parsedScore,
        checklist: parsedChecklist,
        suggestedTitles: parsedTitles,
        suggestedTags: parsedTags,
        source: "api",
      });
    } catch {
      setAnalysis(localFallback);
      setApiNotice(
        "Análise calculada localmente devido a falha de rede ao consultar /api/youtube/insights."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleAddTag = (newTag: string) => {
    const existing = tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (!existing.some((t) => t.toLowerCase() === newTag.toLowerCase())) {
      setTags([...existing, newTag].join(", "));
    }
  };

  const handleReplyComment = async (comment: YoutubeComment) => {
    const draft = (replyDrafts[comment.id] || "").trim();
    if (!draft) return;

    setReplySending((prev) => ({ ...prev, [comment.id]: true }));
    try {
      const res = await fetch("/api/youtube/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reply",
          commentId: comment.id,
          postId: comment.postId,
          replyText: draft,
        }),
      });

      if (res.ok) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === comment.id ? { ...c, replied: true, replyText: draft } : c
          )
        );
        setReplyDrafts((prev) => ({ ...prev, [comment.id]: "" }));
      }
    } finally {
      setReplySending((prev) => ({ ...prev, [comment.id]: false }));
    }
  };

  const score = analysis?.score ?? 0;
  const scoreColor =
    score >= 80
      ? "text-emerald-600 dark:text-emerald-400"
      : score >= 50
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";
  const scoreStroke =
    score >= 80
      ? "stroke-emerald-500"
      : score >= 50
      ? "stroke-amber-500"
      : "stroke-rose-500";
  const scoreBarBg =
    score >= 80
      ? "bg-emerald-500"
      : score >= 50
      ? "bg-amber-500"
      : "bg-rose-500";
  const scoreLabel =
    score >= 80
      ? "Excelente (Pronto para publicar)"
      : score >= 50
      ? "Bom (Pode melhorar)"
      : "Crítico (Otimize antes de publicar)";

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const tagCount = tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-12 sm:px-6 sm:py-8">
      {/* Header & Connected YouTube Account */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-white/[0.07]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <YoutubeIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                YouTube & vidIQ Studio
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Otimização de SEO para vídeos e gestão de comentários via Zernio
              </p>
            </div>
          </div>
        </div>

        {/* Connected Zernio YouTube Account Card */}
        <div className="flex items-center gap-3 rounded-2xl border border-zinc-200/80 bg-white px-4 py-2.5 shadow-2xs dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
            RA
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                {channelInfo.name}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Conectado via Zernio
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {channelInfo.handle} · Canal YouTube
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: SEO Form + vidIQ Score & Checklist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: SEO Analyzer Form */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-7 dark:border-white/[0.07] dark:bg-[#0f1117] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between border-b border-zinc-200/70 pb-4 dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Analisador de SEO estilo vidIQ
              </h2>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              Score em tempo real
            </span>
          </div>

          <form onSubmit={handleAnalyzeSeo} className="mt-4 space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="yt-topic"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Tópico / Palavra-chave Principal
                </label>
              </div>
              <input
                id="yt-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ex: IA para Currículo"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-[#16161b]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="yt-title"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Título do Vídeo
                </label>
                <span
                  className={cn(
                    "text-[11px] font-mono",
                    title.length >= 35 && title.length <= 70
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {title.length}/70 chars
                </span>
              </div>
              <input
                id="yt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Digite o título do seu vídeo..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-[#16161b]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="yt-description"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Descrição do Vídeo
                </label>
                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {description.length} chars
                </span>
              </div>
              <textarea
                id="yt-description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva o vídeo com palavras-chave nos primeiros parágrafos e um CTA claro..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-[#16161b]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="yt-tags"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Tags (separadas por vírgula)
                </label>
                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {tagCount} tags
                </span>
              </div>
              <input
                id="yt-tags"
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="ex: ia, curriculo, produtividade, resume ai"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-[#16161b]"
              />
            </div>

            {apiNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{apiNotice}</span>
              </div>
            )}

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
              >
                <Sparkles className={cn("h-3.5 w-3.5", analyzing && "animate-pulse")} />
                <span>{analyzing ? "Analisando SEO..." : "Calcular Score vidIQ"}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Score Gauge + Checklist + Clickable Suggestions */}
        <section className="space-y-4 lg:col-span-5">
          {/* Score Card */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-[#111114] dark:shadow-none">
            <div className="flex items-center gap-5">
              {/* Circular SVG Gauge */}
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    strokeWidth="8"
                    className="stroke-zinc-100 dark:stroke-white/[0.08]"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className={cn("transition-all duration-500", scoreStroke)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className={cn("text-2xl font-bold", scoreColor)}>
                    {score}
                  </span>
                  <span className="text-[10px] font-medium text-zinc-400">
                    / 100
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Score vidIQ de Otimização
                </span>
                <p className={cn("mt-0.5 text-sm font-semibold", scoreColor)}>
                  {scoreLabel}
                </p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.08]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      scoreBarBg
                    )}
                    style={{ width: `${score}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Checklist */}
            <div className="mt-5 space-y-2.5 border-t border-zinc-200/70 pt-4 dark:border-white/[0.06]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Checklist de Otimização
              </h3>
              {analysis?.checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl border border-zinc-200/60 bg-zinc-50/70 px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.02]"
                >
                  {item.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sugestões Clicáveis de Títulos & Tags */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-[#111114] dark:shadow-none">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Sugestões com 1 Clique
              </h3>
            </div>

            {/* Suggested Titles */}
            <div className="mt-3 space-y-2">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Títulos recomendados (clique para copiar ou aplicar):
              </p>
              {analysis?.suggestedTitles.map((sTitle, idx) => {
                const key = `title-${idx}`;
                const copied = copiedKey === key;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.02]"
                  >
                    <button
                      type="button"
                      onClick={() => setTitle(sTitle)}
                      title="Clique para aplicar este título"
                      className="min-w-0 flex-1 text-left text-xs font-medium text-zinc-800 hover:text-indigo-600 dark:text-zinc-200 dark:hover:text-indigo-300"
                    >
                      {sTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(sTitle, key)}
                      aria-label="Copiar título"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Suggested Tags */}
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tags sugeridas (clique para adicionar e copiar):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {analysis?.suggestedTags.map((sTag, idx) => {
                  const key = `tag-${idx}`;
                  const copied = copiedKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        handleAddTag(sTag);
                        handleCopy(sTag, key);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:border-indigo-500/30 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Tag className="h-3 w-3 text-zinc-400" />
                      )}
                      <span>{sTag}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Comentários do Canal via Zernio */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-white/[0.08] dark:bg-[#111114] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/70 pb-4 dark:border-white/[0.06]">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-red-600 dark:text-red-400" />
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Comentários do Canal via Zernio
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Responda rapidamente aos comentários recentes de {channelInfo.handle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchInsights}
            disabled={commentsLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-60 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", commentsLoading && "animate-spin")}
            />
            <span>Atualizar</span>
          </button>
        </div>

        {commentsLoading ? (
          <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Carregando comentários do canal...
          </div>
        ) : comments.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-10 text-center dark:border-white/[0.08] dark:bg-white/[0.02]">
            <MessageSquare className="h-8 w-8 text-zinc-400 dark:text-zinc-600" />
            <p className="mt-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-200">
              Nenhum comentário pendente no momento
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
              Quando novos comentários chegarem nos vídeos de{" "}
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                {channelInfo.name} ({channelInfo.handle})
              </span>
              , eles aparecerão aqui para resposta rápida via Zernio.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 dark:border-white/[0.06] dark:bg-white/[0.02]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                      {comment.author}
                    </span>
                    {comment.videoTitle && (
                      <span className="rounded-md bg-zinc-200/70 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-400">
                        {comment.videoTitle}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {comment.createdAt}
                  </span>
                </div>

                <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
                  {comment.text}
                </p>

                {comment.replied && comment.replyText ? (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <span className="font-semibold">Sua resposta: </span>
                    {comment.replyText}
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="text"
                      value={replyDrafts[comment.id] || ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [comment.id]: e.target.value,
                        }))
                      }
                      placeholder="Escreva uma resposta rápida..."
                      className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                    <button
                      type="button"
                      disabled={
                        !replyDrafts[comment.id]?.trim() ||
                        replySending[comment.id]
                      }
                      onClick={() => handleReplyComment(comment)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-3 w-3" />
                      <span>
                        {replySending[comment.id] ? "Enviando..." : "Responder"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
