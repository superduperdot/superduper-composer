import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { getConfig, writeAuditLog } from "@/lib/db/queries";
import { verifyPassphrase } from "@/lib/auth/crypto";
import { createSession, makeSessionCookie } from "@/lib/auth/sessions";
import { checkRateLimit, recordAttempt } from "@/lib/auth/rate-limit";
import { getClientIp } from "@/lib/auth/middleware";

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);
  const ip = getClientIp(request);

  const allowed = await checkRateLimit(db, ip);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many failed attempts. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  let body: { passphrase: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const storedHash = await getConfig(db, "passphrase_hash");
  if (!storedHash) {
    return NextResponse.json(
      { error: "Not configured. Use /api/config/setup first." },
      { status: 404 },
    );
  }

  const valid = await verifyPassphrase(body.passphrase, storedHash);

  if (!valid) {
    await recordAttempt(db, ip, false);
    await writeAuditLog(db, "auth.failed", { ipAddress: ip });
    return NextResponse.json({ error: "Invalid passphrase" }, { status: 401 });
  }

  await recordAttempt(db, ip, true);
  const token = await createSession(db);

  await writeAuditLog(db, "auth.login", { ipAddress: ip });

  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", makeSessionCookie(token));
  return response;
}
