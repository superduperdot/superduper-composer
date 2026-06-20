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
import { createClientForConnection } from "@/lib/brale/client";
import { persistTransfer } from "@/lib/brale/persist-transfer";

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

  const isDevBypass = process.env.NODE_ENV === "development"
    && request.headers.get("x-composer-test") === "true"
    && new URL(request.url).hostname === "localhost";

  if (!isDevBypass) {
    if (!conn.webhookSecretEnc) {
      return NextResponse.json({ error: "Webhook not configured" }, { status: 403 });
    }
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

  // Update local transfer cache for transfer status events
  if (event.event_type === "transfer.completed" || event.event_type === "transfer.failed") {
    const transferId = (event.data as Record<string, unknown>)?.id as string | undefined;
    if (transferId) {
      try {
        const { client } = await createClientForConnection(db, conn.id, env.ENCRYPTION_KEY);
        const updated = await client.getTransfer(accountId, transferId);
        await persistTransfer(db, updated, conn.id, accountId);
      } catch {
        // Non-fatal: cache update failure shouldn't block webhook processing
      }
    }
  }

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

    const triggerPayload = event.data ?? {};

    if (env.TRIGGER_QUEUE) {
      await env.TRIGGER_QUEUE.send({
        runId,
        workflowId: match.workflowId,
        versionId: match.versionId,
        triggerPayload,
      });
    } else if (env.COMPOSER_ENGINE) {
      try {
        const instance = await env.COMPOSER_ENGINE.create({
          id: runId,
          params: {
            workflowId: match.workflowId,
            versionId: match.versionId,
            runId,
            triggerPayload,
          },
        });
        await db
          .update(workflowRuns)
          .set({ cfWorkflowInstanceId: instance.id })
          .where(eq(workflowRuns.id, runId));
      } catch (e) {
        console.error("Failed to start workflow:", e);
      }
    }
  }

  return NextResponse.json({ ok: true, matched: matches.length });
}
