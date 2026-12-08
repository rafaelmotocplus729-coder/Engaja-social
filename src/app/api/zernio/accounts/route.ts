import { NextResponse } from "next/server";
import { isZernioConfigured, listZernioAccounts } from "@/lib/zernio";

export async function GET() {
  if (!isZernioConfigured()) {
    return NextResponse.json({
      configured: false,
      accounts: [],
      message: "Defina ZERNIO_API_KEY no .env.local ou nas variáveis da Vercel.",
    });
  }

  try {
    const data = await listZernioAccounts();
    return NextResponse.json({
      configured: true,
      accounts: data.accounts || data.data || data || [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        accounts: [],
        error: err instanceof Error ? err.message : "Erro ao consultar Zernio",
      },
      { status: 502 }
    );
  }
}
