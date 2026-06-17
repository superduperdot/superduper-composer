import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { requireAuth, getClientIp } from "@/lib/auth/middleware";
import { encrypt } from "@/lib/auth/crypto";
import { listConnections, writeAuditLog } from "@/lib/db/queries";
import { BraleAuthManager } from "@/lib/brale/auth";
import { BraleApiClient } from "@/lib/brale/client";
import { syncConnection } from "@/lib/brale/sync";
import { connections } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";

export async function GET(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  const rows = await listConnections(db);

  const safe = rows.map((c) => ({
    id: c.id,
    name: c.name,
    environment: c.environment,
    status: c.status,
    lastSyncedAt: c.lastSyncedAt,
    createdAt: c.createdAt,
  }));

  return NextResponse.json({ connections: safe });
}

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  const encryptionKey = env.ENCRYPTION_KEY;

  let body: { name: string; clientId: string; clientSecret: string; environment?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { name, clientId, clientSecret, environment } = body;

  if (!name || !clientId || !clientSecret) {
    return NextResponse.json(
      { error: "name, clientId, and clientSecret are required" },
      { status: 400 },
    );
  }

  // Validate against Brale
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
      { error: `Invalid credentials: ${message}` },
      { status: 400 },
    );
  }

  const connectionId = generateId();
  const now = new Date().toISOString();

  await db.insert(connections).values({
    id: connectionId,
    name,
    clientIdEnc: await encrypt(clientId, encryptionKey),
    clientSecretEnc: await encrypt(clientSecret, encryptionKey),
    environment: environment || "mainnet",
    braleAccountId,
    status: "active",
    createdAt: now,
  });

  try {
    await syncConnection(db, connectionId, encryptionKey);
  } catch {
    // Non-fatal
  }

  const ip = getClientIp(request);
  await writeAuditLog(db, "connection.created", {
    resourceType: "connection",
    resourceId: connectionId,
    detail: `Added connection "${name}"`,
    ipAddress: ip,
  });

  return NextResponse.json({ id: connectionId, name, environment: environment || "mainnet" });
}

export async function PUT(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  const rows = await listConnections(db);

  let synced = 0;
  for (const conn of rows) {
    try {
      await syncConnection(db, conn.id, env.ENCRYPTION_KEY);
      synced++;
    } catch {
      // continue syncing other connections
    }
  }

  return NextResponse.json({ synced, total: rows.length });
}
