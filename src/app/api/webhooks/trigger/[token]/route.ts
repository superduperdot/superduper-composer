import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { webhookEndpoints, workflows, workflowVersions, workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { writeAuditLog } from "@/lib/db/queries";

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

  // TODO: Phase 3 will trigger the Cloudflare Workflow instance here

  return NextResponse.json({ ok: true, runId });
}
