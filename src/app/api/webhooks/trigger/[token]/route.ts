import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { webhookEndpoints, workflows, workflowVersions, workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { writeAuditLog } from "@/lib/db/queries";
import { decrypt } from "@/lib/auth/crypto";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const { env } = await getCloudflareContext();
  const db = getDb(env.DB);

  // Find the webhook endpoint
  const [endpoint] = await db
    .select()
    .from(webhookEndpoints)
    .where(eq(webhookEndpoints.pathToken, token))
    .limit(1);

  if (!endpoint || endpoint.status !== "active") {
    return NextResponse.json({ error: "Unknown endpoint" }, { status: 404 });
  }

  const body = await request.text();

  if (endpoint.signingSecretEncrypted) {
    const encryptionKey = env.ENCRYPTION_KEY;
    const signingSecret = await decrypt(endpoint.signingSecretEncrypted, encryptionKey);

    const signatureHeader = request.headers.get("x-webhook-signature");
    if (!signatureHeader) {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(signingSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
    const expectedHex = Array.from(new Uint8Array(mac), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");

    let mismatch = expectedHex.length !== signatureHeader.length;
    for (let i = 0; i < expectedHex.length; i++) {
      if (expectedHex.charCodeAt(i) !== (signatureHeader.charCodeAt(i) ?? 0)) {
        mismatch = true;
      }
    }
    if (mismatch) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  // Find the associated workflow
  const [wf] = await db
    .select()
    .from(workflows)
    .where(eq(workflows.id, endpoint.workflowId))
    .limit(1);

  if (!wf || wf.status !== "active" || !wf.activeVersionId) {
    return NextResponse.json({ error: "Workflow not active" }, { status: 404 });
  }

  const runId = generateId();
  const now = new Date().toISOString();

  await db.insert(workflowRuns).values({
    id: runId,
    workflowId: wf.id,
    versionId: wf.activeVersionId,
    status: "triggered",
    triggerType: "webhook.received",
    triggerPayloadJson: body,
    startedAt: now,
  });

  await writeAuditLog(db, "workflow.triggered", {
    resourceType: "workflow",
    resourceId: wf.id,
    detail: `Triggered via inbound webhook ${endpoint.pathToken.slice(0, 8)}`,
  });

  let triggerPayload: Record<string, unknown> = {};
  try {
    triggerPayload = JSON.parse(body);
  } catch {
    // non-JSON body — pass empty payload
  }

  if (env.TRIGGER_QUEUE) {
    await env.TRIGGER_QUEUE.send({
      runId,
      workflowId: wf.id,
      versionId: wf.activeVersionId,
      triggerPayload,
    });
  } else if (env.COMPOSER_ENGINE) {
    try {
      const instance = await env.COMPOSER_ENGINE.create({
        id: runId,
        params: {
          workflowId: wf.id,
          versionId: wf.activeVersionId,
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

  return NextResponse.json({ ok: true, runId });
}
