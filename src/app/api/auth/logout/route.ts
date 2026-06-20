import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { deleteSession, makeClearSessionCookie } from "@/lib/auth/sessions";
import { extractBearerToken, extractCookieToken, getClientIp } from "@/lib/auth/middleware";
import { writeAuditLog } from "@/lib/db/queries";

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);

  const token = extractBearerToken(request) || extractCookieToken(request);
  if (token) {
    await deleteSession(db, token);
  }

  const ip = getClientIp(request);
  await writeAuditLog(db, "auth.logout", { ipAddress: ip });

  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", makeClearSessionCookie());
  return response;
}
