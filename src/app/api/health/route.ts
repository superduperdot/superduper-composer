import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { deleteExpiredSessions } from "@/lib/auth/sessions";

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    await deleteExpiredSessions(getDb(env.DB));
  } catch {
    // Session cleanup is best-effort; don't fail the health check
  }

  return NextResponse.json({ status: "ok", timestamp: new Date().toISOString() });
}
