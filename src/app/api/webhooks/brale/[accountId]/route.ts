import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/brale/webhook";
import { decrypt } from "@/lib/auth/crypto";
import { connections, workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { writeAuditLog } from "@/lib/db/queries";
import { matchWebhookTriggers, isDuplicateEvent } from "@/lib/workflow/triggers";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ accountId: string }> },
) {
  const { accountId } = await params;
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);

  const body = await request.text();
  const signature = request.headers.get("x-request-signature-sha-256") ?? "";

  const [conn] = await db
    .select()
    .from(connections)
    .where(eq(connections.braleAccountId, accountId))
    .limit(1);

  if (!conn) {
    return NextResponse.json({ error: "Unknown account" }, { status: 404 });
  }

  const isDevSimulation = request.headers.get("x-composer-test") === "true"
    && new URL(request.url).hostname === "localhost";

  if (conn.webhookSecretEnc && !isDevSimulation) {
    const secret = await decrypt(conn.webhookSecretEnc, env.ENCRYPTION_KEY);
    const valid = await verifyWebhookSignature(body, signature, secret);
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  let event: { id: string; event_type: string; data: Record<string, unknown> };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Deduplicate events
  const duplicate = await isDuplicateEvent(db, event.id);
  if (duplicate) {
    return NextResponse.json({ ok: true, deduplicated: true });
  }

  await writeAuditLog(db, "webhook.received", {
    resourceType: "webhook",
    detail: `${event.event_type} from ${accountId}`,
  });

  // Match against active workflow triggers
  const matches = await matchWebhookTriggers(db, event.event_type, event.data ?? {});

  for (const match of matches) {
    const runId = generateId();
    const now = new Date().toISOString();

    await db.insert(workflowRuns).values({
      id: runId,
      workflowId: match.workflowId,
      versionId: match.versionId,
      status: "triggered",
      triggerType: event.event_type,
      triggerPayloadJson: body,
      startedAt: now,
    });

    // TODO: Trigger Cloudflare Workflow instance via env.COMPOSER_ENGINE.create()
  }

  return NextResponse.json({ ok: true, matched: matches.length });
}
