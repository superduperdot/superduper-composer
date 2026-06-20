import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { workflows, workflowVersions, workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { executeWorkflow, type StepRunner } from "@/lib/workflow/engine";
import { writeAuditLog } from "@/lib/db/queries";
import { requireAuth } from "@/lib/auth/middleware";

/**
 * POST /api/workflows/[id]/test-run
 *
 * Executes a workflow synchronously for testing (no Cloudflare Workflow binding needed).
 * Uses a simple in-process StepRunner instead of the durable step runner.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { env } = await getCloudflareContext({ async: true });
  const authError = await requireAuth(req, env.DB);
  if (authError) return authError;
  const db = getDb(env.DB);

  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  if (!wf.activeVersionId) return NextResponse.json({ error: "No version found" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const triggerPayload = body.triggerPayload ?? {};

  const runId = generateId();
  const now = new Date().toISOString();

  await db.insert(workflowRuns).values({
    id: runId,
    workflowId: id,
    versionId: wf.activeVersionId,
    status: "pending",
    triggerType: "test_run",
    triggerPayloadJson: JSON.stringify(triggerPayload),
    startedAt: now,
  });

  const simpleStepRunner: StepRunner = {
    async doStep<T>(_name: string, fn: () => Promise<T>): Promise<T> {
      return fn();
    },
    async sleep(_name: string, duration: string): Promise<void> {
      const ms = parseDuration(duration);
      if (ms > 5000) return; // Skip long waits in test mode
      await new Promise((resolve) => setTimeout(resolve, Math.min(ms, 2000)));
    },
    async waitForEvent(_name: string): Promise<unknown> {
      return { skipped: true, reason: "test-run mode" };
    },
  };

  try {
    await executeWorkflow(
      { workflowId: id, versionId: wf.activeVersionId, runId, triggerPayload },
      { DB: env.DB, ENCRYPTION_KEY: env.ENCRYPTION_KEY },
      simpleStepRunner,
    );

    await writeAuditLog(db, "workflow.test_run", {
      resourceType: "workflow",
      resourceId: id,
      detail: `Test run completed for "${wf.name}"`,
    });

    const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);

    return NextResponse.json({
      ok: true,
      runId,
      status: run?.status ?? "unknown",
      startedAt: run?.startedAt,
      completedAt: run?.completedAt,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);

    return NextResponse.json({
      ok: false,
      runId,
      status: run?.status ?? "failed",
      error: message,
    }, { status: 500 });
  }
}

function parseDuration(dur: string): number {
  const match = dur.match(/^(\d+)(ms|s|m|h)$/);
  if (!match) return 0;
  const val = parseInt(match[1], 10);
  switch (match[2]) {
    case "ms": return val;
    case "s": return val * 1000;
    case "m": return val * 60_000;
    case "h": return val * 3_600_000;
    default: return 0;
  }
}
