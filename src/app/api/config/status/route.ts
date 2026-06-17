import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { getConfig } from "@/lib/db/queries";

export async function GET() {
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);

  const passphraseHash = await getConfig(db, "passphrase_hash");
  const configured = !!passphraseHash;

  return NextResponse.json({ configured });
}
