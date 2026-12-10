const ZERNIO_BASE_URL =
  process.env.ZERNIO_API_URL || "https://api.zernio.com/v2";

function getZernioHeaders() {
  const apiKey = process.env.ZERNIO_API_KEY;
  if (!apiKey) {
    throw new Error("ZERNIO_API_KEY não configurada no ambiente.");
  }
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

export function isZernioConfigured() {
  return Boolean(process.env.ZERNIO_API_KEY);
}

export async function listZernioAccounts() {
  const res = await fetch(`${ZERNIO_BASE_URL}/accounts?limit=50`, {
    headers: getZernioHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Zernio /accounts error: ${res.status}`);
  }
  return res.json();
}

export async function listZernioConversations(accountId?: string, limit = 50) {
  const query = accountId
    ? `?accountId=${encodeURIComponent(accountId)}&limit=${limit}`
    : `?limit=${limit}`;
  const res = await fetch(`${ZERNIO_BASE_URL}/conversations${query}`, {
    headers: getZernioHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Zernio /conversations error: ${res.status}`);
  }
  return res.json();
}

export async function listZernioConversationMessages(
  conversationId: string,
  limit = 50,
  sort: "sent-asc" | "sent-desc" = "sent-asc"
) {
  const res = await fetch(
    `${ZERNIO_BASE_URL}/conversations/${encodeURIComponent(conversationId)}/messages?limit=${limit}&sort=${sort}`,
    {
      headers: getZernioHeaders(),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Zernio /conversations/${conversationId}/messages error (${res.status}): ${errText}`
    );
  }
  return res.json();
}

export async function sendZernioMessage(payload: {
  conversationId?: string;
  accountId?: string;
  to?: string;
  message?: string;
  buttons?: Array<Record<string, unknown>>;
  quickReplies?: Array<Record<string, unknown>>;
  template?: Record<string, unknown>;
}) {
  const idempotencyKey = crypto.randomUUID();
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(`${ZERNIO_BASE_URL}/messages`, {
      method: "POST",
      headers: {
        ...getZernioHeaders(),
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return res.json();
    }

    const errText = await res.text();
    if (res.status === 429 && attempt < maxAttempts) {
      const retryAfterSec = Number(res.headers.get("retry-after")) || attempt * 2;
      await new Promise((r) => setTimeout(r, Math.min(retryAfterSec, 10) * 1000));
      continue;
    }

    throw new Error(`Zernio /messages error (${res.status}): ${errText}`);
  }
}

export async function replyZernioComment(commentId: string, text: string) {
  const res = await fetch(
    `${ZERNIO_BASE_URL}/comments/${encodeURIComponent(commentId)}/replies`,
    {
      method: "POST",
      headers: {
        ...getZernioHeaders(),
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({ text }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Zernio comment reply error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function listZernioPosts(accountId?: string, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (accountId) params.set("accountId", accountId);

  try {
    const res = await fetch(`${ZERNIO_BASE_URL}/posts?${params.toString()}`, {
      headers: getZernioHeaders(),
      cache: "no-store",
    });
    if (!res.ok) {
      return { data: [], status: res.status };
    }
    return res.json();
  } catch {
    return { data: [] };
  }
}

export async function listZernioComments(accountId?: string, limit = 30) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (accountId) params.set("accountId", accountId);

  try {
    const res = await fetch(`${ZERNIO_BASE_URL}/comments?${params.toString()}`, {
      headers: getZernioHeaders(),
      cache: "no-store",
    });
    if (!res.ok) {
      return { data: [], status: res.status };
    }
    return res.json();
  } catch {
    return { data: [] };
  }
}

export type NormalizedChannel = "instagram" | "whatsapp" | "messenger";

export function normalizeZernioChannel(platform?: string): NormalizedChannel {
  const p = (platform ?? "").toLowerCase();
  if (p.includes("whatsapp") || p === "wa") return "whatsapp";
  if (p.includes("messenger") || p === "fb" || p === "facebook") return "messenger";
  return "instagram";
}

export interface ParsedZernioWebhook {
  eventType: string;
  channel: NormalizedChannel;
  isIncoming: boolean;
  isComment: boolean;
  externalId: string | null;
  senderName: string;
  senderHandle: string;
  senderPhone: string | null;
  text: string;
  commentId: string | null;
  zernioConversationId: string | null;
  accountId: string | null;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asString(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

export function parseZernioWebhookEvent(rawEvent: unknown): ParsedZernioWebhook {
  const event = asRecord(rawEvent);
  const data = asRecord(event.data ?? event.payload ?? event);
  const sender = asRecord(data.sender ?? data.from ?? data.contact ?? data.author);
  const messageObj = asRecord(data.message ?? data.comment);

  const eventType =
    asString(event.type) ?? asString(event.event) ?? "unknown";
  const lowerType = eventType.toLowerCase();

  const platform =
    asString(event.platform) ??
    asString(data.platform) ??
    asString(data.channel) ??
    "instagram";
  const channel = normalizeZernioChannel(platform);

  const isFromMe =
    data.fromMe === true ||
    data.direction === "outbound" ||
    messageObj.fromMe === true ||
    asString(data.senderType) === "bot" ||
    asString(data.senderType) === "agent";

  const isComment =
    lowerType.includes("comment") || Boolean(data.commentId || data.comment);

  const text =
    asString(data.text) ??
    asString(data.body) ??
    asString(data.content) ??
    asString(messageObj.text) ??
    asString(messageObj.body) ??
    asString(messageObj.content) ??
    "";

  const externalId =
    asString(sender.id) ??
    asString(sender.externalId) ??
    asString(data.senderId) ??
    asString(data.fromId) ??
    asString(data.contactId) ??
    null;

  const senderPhone =
    asString(sender.phone) ??
    (channel === "whatsapp" ? externalId : null);

  const senderName =
    asString(sender.name) ??
    asString(sender.username) ??
    asString(data.senderName) ??
    senderPhone ??
    "Contato";

  const senderHandle =
    asString(sender.username) ??
    asString(sender.handle) ??
    senderPhone ??
    externalId ??
    senderName.toLowerCase().replace(/\s+/g, "_");

  const commentId =
    asString(data.commentId) ??
    (isComment ? asString(messageObj.id) ?? asString(data.id) : null);

  const zernioConversationId =
    asString(data.conversationId) ?? asString(event.conversationId) ?? null;

  const accountId =
    asString(data.accountId) ?? asString(event.accountId) ?? null;

  const isIncoming =
    !isFromMe &&
    text.length > 0 &&
    (lowerType.includes("message") ||
      lowerType.includes("comment") ||
      lowerType.includes("dm") ||
      lowerType.includes("reply") ||
      lowerType === "unknown");

  return {
    eventType,
    channel,
    isIncoming,
    isComment,
    externalId,
    senderName,
    senderHandle,
    senderPhone,
    text,
    commentId,
    zernioConversationId,
    accountId,
  };
}

export function extractAutoReplyFromFlow(
  nodesJson: string,
  isComment: boolean
): { replyText: string | null; publicReply: string | null } {
  try {
    const nodes = JSON.parse(nodesJson) as Array<{
      data?: {
        kind?: string;
        messageText?: string;
        publicReply?: string;
      };
    }>;

    if (!Array.isArray(nodes)) {
      return { replyText: null, publicReply: null };
    }

    let publicReply: string | null = null;
    let replyText: string | null = null;

    for (const node of nodes) {
      const data = node?.data;
      if (!data) continue;

      if (isComment && data.kind === "trigger" && data.publicReply) {
        publicReply = data.publicReply;
      }

      if (
        !replyText &&
        (data.kind === "message" || data.kind === "buttons") &&
        typeof data.messageText === "string" &&
        data.messageText.trim().length > 0
      ) {
        replyText = data.messageText.trim();
      }
    }

    return { replyText, publicReply };
  } catch {
    return { replyText: null, publicReply: null };
  }
}
