import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth/middleware";
import { provisionDepositAccount, listDepositAccounts } from "@/lib/brale/automations";

export async function GET(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  const accounts = await listDepositAccounts(db);

  return NextResponse.json({ depositAccounts: accounts });
}

export async function POST(request: Request) {
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  const encryptionKey = env.ENCRYPTION_KEY;

  let body: { connectionId: string; name: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const result = await provisionDepositAccount(
      db,
      body.connectionId,
      encryptionKey,
      body.name,
    );

    return NextResponse.json({
      id: result.id,
      accountNumber: result.accountNumber,
      routingNumber: result.routingNumber,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
