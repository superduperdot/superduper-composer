import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { requireAuth, getClientIp } from "@/lib/auth/middleware";
import { approvalRequests, workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { writeAuditLog } from "@/lib/db/queries";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: runId } = await params;
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);
  let body: { action: "approve" | "reject" };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const [approval] = await db
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.runId, runId))
    .limit(1);

  if (!approval || approval.status !== "pending") {
    return NextResponse.json({ error: "No pending approval found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const ip = getClientIp(request);

  await db
    .update(approvalRequests)
    .set({
      status: body.action === "approve" ? "approved" : "rejected",
      resolvedAt: now,
      resolvedBy: ip,
    })
    .where(eq(approvalRequests.id, approval.id));

  const [run] = await db
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.id, runId))
    .limit(1);

  if (run?.cfWorkflowInstanceId && env.COMPOSER_ENGINE) {
    try {
      const instance = await env.COMPOSER_ENGINE.get(run.cfWorkflowInstanceId);
      await instance.sendEvent(body.action === "approve" ? "approved" : "rejected");
    } catch (e) {
      console.error("Failed to send event to workflow:", e);
    }
  }

  await writeAuditLog(db, `approval.${body.action}`, {
    resourceType: "approval",
    resourceId: approval.id,
    detail: `${body.action} for run ${runId}`,
    ipAddress: ip,
  });

  return NextResponse.json({ ok: true, status: body.action === "approve" ? "approved" : "rejected" });
}
