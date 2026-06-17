import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { wallets } from "@/lib/db/schema";

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const db = getDb(env.DB);
    const rows = await db.select().from(wallets);
    return NextResponse.json({
      wallets: rows.map((w) => ({
        id: w.id,
        name: w.name,
        chain: w.chain,
        address: w.address,
        braleAddressId: w.braleAddressId,
        connectionId: w.connectionId,
        addressType: w.addressType ?? "internal",
        valueTypes: w.valueTypesJson ? JSON.parse(w.valueTypesJson) : [],
        transferTypes: w.transferTypesJson ? JSON.parse(w.transferTypesJson) : [],
      })),
    });
  } catch {
    return NextResponse.json({ wallets: [] });
  }
}
