import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { getConfig, setConfig, writeAuditLog } from "@/lib/db/queries";
import { hashPassphrase, encrypt } from "@/lib/auth/crypto";
import { createSession, makeSessionCookie } from "@/lib/auth/sessions";
import { BraleAuthManager } from "@/lib/brale/auth";
import { BraleApiClient } from "@/lib/brale/client";
import { syncConnection } from "@/lib/brale/sync";
import { connections } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";
import { getClientIp } from "@/lib/auth/middleware";

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);
  const encryptionKey = env.ENCRYPTION_KEY;

  if (!encryptionKey) {
    return NextResponse.json(
      { error: "Server not configured: ENCRYPTION_KEY missing" },
      { status: 500 },
    );
  }

  const existing = await getConfig(db, "passphrase_hash");
  if (existing) {
    return NextResponse.json(
      { error: "Already configured. Use /api/config/verify to log in." },
      { status: 409 },
    );
  }

  let body: {
    passphrase: string;
    connectionName: string;
    clientId: string;
    clientSecret: string;
    environment: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { passphrase, connectionName, clientId, clientSecret, environment } = body;

  if (!passphrase || passphrase.length < 8) {
    return NextResponse.json(
      { error: "Passphrase must be at least 8 characters" },
      { status: 400 },
    );
  }

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Brale Client ID and Client Secret are required" },
      { status: 400 },
    );
  }

  // Validate credentials against Brale
  const auth = new BraleAuthManager(clientId, clientSecret);
  let braleAccountId: string;
  try {
    const client = new BraleApiClient(() => auth.getToken());
    const accounts = await client.listAccounts();
    if (accounts.length === 0) {
      return NextResponse.json(
        { error: "No Brale accounts found for these credentials" },
        { status: 400 },
      );
    }
    braleAccountId = accounts[0].id;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to validate Brale credentials: ${message}` },
      { status: 400 },
    );
  }

  // Store passphrase hash
  const passphraseHash = await hashPassphrase(passphrase);
  await setConfig(db, "passphrase_hash", passphraseHash);

  // Store encrypted connection
  const connectionId = generateId();
  const now = new Date().toISOString();

  await db.insert(connections).values({
    id: connectionId,
    name: connectionName || "Default",
    clientIdEnc: await encrypt(clientId, encryptionKey),
    clientSecretEnc: await encrypt(clientSecret, encryptionKey),
    environment: environment || "mainnet",
    braleAccountId,
    status: "active",
    createdAt: now,
  });

  // Sync Brale resources
  try {
    await syncConnection(db, connectionId, encryptionKey);
  } catch {
    // Non-fatal: sync can be retried later
  }

  // Create session
  const token = await createSession(db);

  const ip = getClientIp(request);
  await writeAuditLog(db, "auth.setup", {
    detail: "Initial setup completed",
    ipAddress: ip,
  });

  const response = NextResponse.json({ ok: true, connectionId });
  response.headers.set("Set-Cookie", makeSessionCookie(token));
  return response;
}
