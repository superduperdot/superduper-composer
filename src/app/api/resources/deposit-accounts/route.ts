import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { depositAccounts } from "@/lib/db/schema";

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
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
  } catch {
    return NextResponse.json({ depositAccounts: [] });
  }
}
