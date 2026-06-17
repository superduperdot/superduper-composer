import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { validateSession } from "./sessions";

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7);
}

export function extractCookieToken(request: Request): string | null {
  const cookie = request.headers.get("Cookie");
  if (!cookie) return null;
  const match = cookie.match(/session=([a-f0-9]{64})/);
  return match ? match[1] : null;
}

export async function requireAuth(
  request: Request,
  d1: CloudflareEnv["DB"],
): Promise<NextResponse | null> {
  const token = extractBearerToken(request) || extractCookieToken(request);
  const db = getDb(d1);
  const valid = await validateSession(db, token);

  if (!valid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return null;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
