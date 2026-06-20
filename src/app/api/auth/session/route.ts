import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { extractBearerToken, extractCookieToken } from "@/lib/auth/middleware";
import { validateSession } from "@/lib/auth/sessions";

export async function GET(request: NextRequest) {
  const { env } = await getCloudflareContext({ async: true });
  const db = getDb(env.DB);
  const token = extractBearerToken(request) || extractCookieToken(request);
  const valid = await validateSession(db, token);
  return NextResponse.json({ authenticated: valid });
}
