const ZERNIO_BASE_URL =
  process.env.ZERNIO_API_URL || "https://zernio.com/api/v2";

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

export async function listZernioConversations(accountId?: string) {
  const query = accountId
    ? `?accountId=${encodeURIComponent(accountId)}&limit=50`
    : "?limit=50";
  const res = await fetch(`${ZERNIO_BASE_URL}/conversations${query}`, {
    headers: getZernioHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Zernio /conversations error: ${res.status}`);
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
  const res = await fetch(`${ZERNIO_BASE_URL}/messages`, {
    method: "POST",
    headers: getZernioHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Zernio /messages error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function replyZernioComment(commentId: string, text: string) {
  const res = await fetch(
    `${ZERNIO_BASE_URL}/comments/${encodeURIComponent(commentId)}/replies`,
    {
      method: "POST",
      headers: getZernioHeaders(),
      body: JSON.stringify({ text }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Zernio comment reply error (${res.status}): ${errText}`);
  }
  return res.json();
}
