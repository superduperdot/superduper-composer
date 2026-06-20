import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { bankAccounts, connections } from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const rows = await db.select().from(bankAccounts);
    const conns = await db.select().from(connections);
    const connMap = Object.fromEntries(conns.map((c) => [c.id, c.name]));

    return NextResponse.json({
      bankAccounts: rows.map((b) => ({
        id: b.id,
        name: b.name,
        last4: b.last4 ?? "****",
        transferType: b.transferType,
        connectionId: b.connectionId,
        connectionName: connMap[b.connectionId] ?? "Unknown",
        lastSynced: b.lastSyncedAt ?? b.createdAt,
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { bankAccounts: [], error: "Failed to load bank accounts" },
      { status: 500 },
    );
  }
}
