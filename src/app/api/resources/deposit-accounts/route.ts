import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { depositAccounts } from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const rows = await db.select().from(depositAccounts);
    return NextResponse.json({
      depositAccounts: rows.map((d) => ({
        id: d.id,
        name: d.name,
        valueType: d.valueType ?? "",
        status: d.status,
        connectionId: d.connectionId,
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { depositAccounts: [], error: "Failed to load deposit accounts" },
      { status: 500 },
    );
  }
}
