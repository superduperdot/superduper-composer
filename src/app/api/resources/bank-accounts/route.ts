import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { bankAccounts } from "@/lib/db/schema";

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const db = getDb(env.DB);
    const rows = await db.select().from(bankAccounts);
    return NextResponse.json({
      bankAccounts: rows.map((b) => ({
        id: b.id,
        name: b.name,
        transferType: b.transferType,
        connectionId: b.connectionId,
      })),
    });
  } catch {
    return NextResponse.json({ bankAccounts: [] });
  }
}
