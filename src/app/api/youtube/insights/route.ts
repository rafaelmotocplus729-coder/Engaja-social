import { NextRequest, NextResponse } from "next/server";
import {
  isZernioConfigured,
  listZernioAccounts,
  listZernioComments,
  listZernioPosts,
} from "@/lib/zernio";

interface ZernioAccountItem {
  id?: string;
  platform?: string;
  username?: string;
  displayName?: string;
  status?: string;
  avatarUrl?: string;
  profilePicture?: string;
}

export async function GET() {
  try {
    if (!isZernioConfigured()) {
      return NextResponse.json({
        account: null,
        videos: [],
        comments: [],
        configured: false,
      });
    }

    const accountsRes = await listZernioAccounts();
    const accounts: ZernioAccountItem[] = Array.isArray(accountsRes?.data)
      ? accountsRes.data
      : Array.isArray(accountsRes?.accounts)
      ? accountsRes.accounts
      : [];

    const youtubeAccount =
      accounts.find((a) => (a.platform || "").toLowerCase().includes("youtube")) ?? null;

    if (!youtubeAccount?.id) {
      return NextResponse.json({
        account: null,
        videos: [],
        comments: [],
        configured: true,
      });
    }

    const [postsRes, commentsRes] = await Promise.all([
      listZernioPosts(youtubeAccount.id, 20),
      listZernioComments(youtubeAccount.id, 30),
    ]);

    const videos = Array.isArray(postsRes?.data)
      ? postsRes.data
      : Array.isArray(postsRes?.posts)
      ? postsRes.posts
      : [];

    const comments = Array.isArray(commentsRes?.data)
      ? commentsRes.data
      : Array.isArray(commentsRes?.comments)
      ? commentsRes.comments
      : [];

    return NextResponse.json({
      account: youtubeAccount,
      videos,
      comments,
      configured: true,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao buscar insights do YouTube",
        account: null,
        videos: [],
        comments: [],
      },
      { status: 500 }
    );
  }
}

interface ChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  tip: string;
}

const HIGH_VOLUME_CONCURSO_KEYWORDS = [
  "história",
  "historia",
  "concurso",
  "concursos",
  "resumo",
  "enem",
  "edital",
  "questões",
  "questoes",
  "aula",
  "revisão",
  "revisao",
  "brasil",
  "república",
  "republica",
  "império",
  "imperio",
  "era vargas",
  "ditadura",
  "pm",
  "prf",
  "pf",
  "esa",
  "espcex",
  "fgv",
  "cebraspe",
  "cespe",
  "vunesp",
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const topic = String(body.topic || title || "História do Brasil").trim();

    const tagsRaw = Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : typeof body.tags === "string"
      ? body.tags
          .split(",")
          .map((t: string) => t.trim())
          .filter(Boolean)
      : [];

    const titleLower = title.toLowerCase();
    const descLower = description.toLowerCase();
    const combinedText = `${titleLower} ${descLower} ${tagsRaw.join(" ").toLowerCase()}`;

    // 1. Title length (45-70 chars ideal) - 20 pts
    const titleLen = title.length;
    const titleLengthIdeal = titleLen >= 45 && titleLen <= 70;
    const titleLengthOk = titleLen >= 30 && titleLen <= 85;
    const titlePoints = titleLengthIdeal ? 20 : titleLengthOk ? 12 : titleLen > 0 ? 5 : 0;

    // 2. High-volume keywords in title - 20 pts
    const matchedKeywords = HIGH_VOLUME_CONCURSO_KEYWORDS.filter((kw) =>
      combinedText.includes(kw)
    );
    const titleHasKeyword = HIGH_VOLUME_CONCURSO_KEYWORDS.some((kw) =>
      titleLower.includes(kw)
    );
    const keywordPoints = titleHasKeyword
      ? Math.min(20, 12 + matchedKeywords.length * 2)
      : Math.min(10, matchedKeywords.length * 3);

    // 3. Description density & length (>= 200 chars and keyword repetition) - 20 pts
    const descLen = description.length;
    const descHasTopic = topic
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .some((w) => descLower.includes(w));
    const descPoints =
      descLen >= 250 && descHasTopic
        ? 20
        : descLen >= 120
        ? 12
        : descLen > 0
        ? 5
        : 0;

    // 4. Tags count (ideal 8-15 tags) - 15 pts
    const tagCount = tagsRaw.length;
    const tagPoints =
      tagCount >= 8 && tagCount <= 15
        ? 15
        : tagCount >= 4
        ? 9
        : tagCount > 0
        ? 4
        : 0;

    // 5. CTA in description (inscreva, comente, baixe, material, link, instagram) - 15 pts
    const hasCta = /(inscreva|comente|baixe|material|apostila|resumo|link|instagram|clique|whatsapp)/i.test(
      description
    );
    const ctaPoints = hasCta ? 15 : 0;

    // 6. Timestamps / Chapters in description (e.g., 00:00) - 10 pts
    const hasTimestamps = /\b\d{1,2}:\d{2}\b/.test(description);
    const timestampPoints = hasTimestamps ? 10 : 0;

    const score = Math.min(
      100,
      titlePoints + keywordPoints + descPoints + tagPoints + ctaPoints + timestampPoints
    );

    const checklist: ChecklistItem[] = [
      {
        id: "title_length",
        label: "Tamanho ideal do título (45–70 caracteres)",
        passed: titleLengthIdeal,
        points: titlePoints,
        maxPoints: 20,
        tip: titleLengthIdeal
          ? `Ótimo! Seu título tem ${titleLen} caracteres.`
          : `Seu título tem ${titleLen} caracteres. Mire entre 45 e 70 para evitar cortes na busca.`,
      },
      {
        id: "high_volume_keywords",
        label: "Palavras-chave de alto volume (Concursos / História)",
        passed: titleHasKeyword && matchedKeywords.length >= 2,
        points: keywordPoints,
        maxPoints: 20,
        tip:
          matchedKeywords.length > 0
            ? `Detectadas: ${matchedKeywords.slice(0, 5).join(", ")}.`
            : "Inclua termos como 'História', 'Concurso', 'Resumo' ou a banca (FGV, Cebraspe, ESA).",
      },
      {
        id: "description_density",
        label: "Densidade da descrição (250+ caracteres + tópico)",
        passed: descLen >= 250 && descHasTopic,
        points: descPoints,
        maxPoints: 20,
        tip:
          descLen >= 250
            ? "Descrição robusta para indexação semântica do YouTube."
            : "Expanda a descrição para pelo menos 250 caracteres repetindo o tema nas 2 primeiras linhas.",
      },
      {
        id: "tags_count",
        label: "Quantidade estratégica de tags (8–15 tags)",
        passed: tagCount >= 8 && tagCount <= 15,
        points: tagPoints,
        maxPoints: 15,
        tip: `Você informou ${tagCount} tag(s). O ideal para @resumeai.raphael é entre 8 e 15 tags.`,
      },
      {
        id: "cta_present",
        label: "CTA de engajamento / captura de leads na descrição",
        passed: hasCta,
        points: ctaPoints,
        maxPoints: 15,
        tip: hasCta
          ? "CTA identificado na descrição!"
          : "Adicione um CTA claro (ex: 'Baixe o resumo em PDF no link' ou 'Comente EU QUERO').",
      },
      {
        id: "timestamps",
        label: "Capítulos / Timestamps (ex: 00:00 Introdução)",
        passed: hasTimestamps,
        points: timestampPoints,
        maxPoints: 10,
        tip: hasTimestamps
          ? "Capítulos detectados — melhora retenção e snippets no Google."
          : "Adicione marcações de tempo (00:00, 02:15...) para liberar capítulos automáticos.",
      },
    ];

    const cleanTopic = topic || "História do Brasil";
    const suggestedTitles = [
      `${cleanTopic}: Resumo Completo para Concursos (Sem Enrolação!)`,
      `Tudo sobre ${cleanTopic} que MAIS CAI em Provas e Concursos`,
      `${cleanTopic} em 10 Minutos | Mapa Mental + Questões Comentadas`,
    ];

    const suggestedTags = Array.from(
      new Set([
        cleanTopic.toLowerCase(),
        `${cleanTopic.toLowerCase()} resumo`,
        `${cleanTopic.toLowerCase()} concurso`,
        "história para concursos",
        "história do brasil",
        "resumo história",
        "concursos públicos",
        "resumeai raphael",
        "aula de história",
        "revisão concurso",
        "questões comentadas",
        "enem história",
      ])
    ).slice(0, 12);

    return NextResponse.json({
      ok: true,
      channelHandle: "@resumeai.raphael",
      niche: "História para Concursos",
      score,
      grade: score >= 85 ? "A+" : score >= 70 ? "B" : score >= 50 ? "C" : "D",
      checklist,
      matchedKeywords,
      suggestedTitles,
      suggestedTags,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Erro ao calcular SEO score",
      },
      { status: 500 }
    );
  }
}
