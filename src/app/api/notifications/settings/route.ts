import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth/middleware";
import { encrypt } from "@/lib/auth/crypto";
import { notificationSettings } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";
import { eq } from "drizzle-orm";

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  let body: {
    provider?: string;
    apiKey?: string;
    fromEmail?: string;
    fromName?: string;
    replyTo?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const db = getDb(env.DB);
  const encryptionKey = env.ENCRYPTION_KEY;

  const apiKeyEnc = body.apiKey
    ? await encrypt(body.apiKey, encryptionKey)
    : undefined;

  const existing = await db
    .select({ id: notificationSettings.id })
    .from(notificationSettings)
    .limit(1);

  const now = new Date().toISOString();

  if (existing.length > 0) {
    const updates: Record<string, unknown> = {
      provider: body.provider || "resend",
      fromEmail: body.fromEmail || null,
      fromName: body.fromName || null,
      replyTo: body.replyTo || null,
    };
    if (apiKeyEnc !== undefined) updates.apiKeyEnc = apiKeyEnc;

    await db
      .update(notificationSettings)
      .set(updates)
      .where(eq(notificationSettings.id, existing[0].id));
  } else {
    await db.insert(notificationSettings).values({
      id: generateId(),
      provider: body.provider || "resend",
      apiKeyEnc: apiKeyEnc ?? null,
      fromEmail: body.fromEmail || null,
      fromName: body.fromName || null,
      replyTo: body.replyTo || null,
      createdAt: now,
    });
  }

  return NextResponse.json({ ok: true });
}
