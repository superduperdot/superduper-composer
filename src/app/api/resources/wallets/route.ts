import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { wallets, connections } from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const rows = await db.select().from(wallets);
    const conns = await db.select().from(connections);
    const connMap = Object.fromEntries(
      conns.map((c) => [c.id, { name: c.name, env: c.environment }]),
    );

    return NextResponse.json({
      wallets: rows.map((w) => {
        const conn = connMap[w.connectionId] ?? { name: "Unknown", env: "mainnet" };
        return {
          id: w.id,
          name: w.name,
          chain: w.chain,
          address: w.address,
          braleAddressId: w.braleAddressId,
          connectionId: w.connectionId,
          addressType: w.addressType ?? "internal",
          valueTypes: w.valueTypesJson ? JSON.parse(w.valueTypesJson) : [],
          transferTypes: w.transferTypesJson ? JSON.parse(w.transferTypesJson) : [w.chain],
          balances: w.balanceCached ? JSON.parse(w.balanceCached) : [],
          connectionName: conn.name,
          connectionEnv: conn.env,
          lastSynced: w.lastSyncedAt ?? w.createdAt,
        };
      }),
    });
  } catch (e) {
    return NextResponse.json(
      { wallets: [], error: "Failed to load wallets" },
      { status: 500 },
    );
  }
}
