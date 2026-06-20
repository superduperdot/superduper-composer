import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth/middleware";
import { workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; runId: string }> },
) {
  const { runId } = await params;
  const { env } = await getCloudflareContext();
  const authError = await requireAuth(request, env.DB);
  if (authError) return authError;

  const db = getDb(env.DB);

  const [run] = await db
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.id, runId))
    .limit(1);

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  let cfStatus: string | null = null;

  if (run.cfWorkflowInstanceId && env.COMPOSER_ENGINE) {
    try {
      const instance = await env.COMPOSER_ENGINE.get(run.cfWorkflowInstanceId);
      const instanceStatus = await instance.status();
      cfStatus = instanceStatus.status;
    } catch (e) {
      console.error("Failed to get workflow instance status:", e);
      cfStatus = "unknown";
    }
  }

  return NextResponse.json({
    status: run.status,
    cfStatus,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
  });
}
