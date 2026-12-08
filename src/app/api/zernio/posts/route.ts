import { NextRequest, NextResponse } from "next/server";
import { isZernioConfigured, listZernioPosts } from "@/lib/zernio";

interface RawZernioPost {
  id?: string;
  _id?: string;
  postId?: string;
  platformPostId?: string;
  caption?: string;
  content?: string;
  text?: string;
  mediaType?: string;
  type?: string;
  permalink?: string;
  url?: string;
  thumbnailUrl?: string;
  mediaUrl?: string;
  createdAt?: string;
  publishedAt?: string;
}

export async function GET(request: NextRequest) {
  try {
    if (!isZernioConfigured()) {
      return NextResponse.json({ posts: [], zernioConfigured: false });
    }

    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get("accountId") || undefined;
    const raw = await listZernioPosts(accountId, 25);

    const list: RawZernioPost[] = Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw?.posts)
      ? raw.posts
      : [];

    const posts = list
      .map((p) => {
        const id = String(p.platformPostId || p.postId || p.id || p._id || "").trim();
        if (!id) return null;
        const caption = String(p.caption || p.content || p.text || "").trim();
        return {
          id,
          caption: caption ? caption.slice(0, 120) : "Post sem legenda",
          mediaType: String(p.mediaType || p.type || "post"),
          permalink: p.permalink || p.url || null,
          thumbnailUrl: p.thumbnailUrl || p.mediaUrl || null,
          createdAt: p.publishedAt || p.createdAt || null,
        };
      })
      .filter(Boolean);

    return NextResponse.json({ posts, zernioConfigured: true });
  } catch (err) {
    console.error("[GET /api/zernio/posts]", err);
    return NextResponse.json(
      { posts: [], error: "Falha ao listar posts da Zernio" },
      { status: 500 }
    );
  }
}
