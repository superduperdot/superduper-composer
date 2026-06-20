import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireAuth } from "@/lib/auth/middleware";
import { syncTransfers } from "@/lib/brale/sync-transfers";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;

    const result = await syncTransfers(getDb(env.DB), env.ENCRYPTION_KEY);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
