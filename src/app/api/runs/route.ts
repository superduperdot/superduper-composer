import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { workflowRuns, workflows } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;

    const db = getDb(env.DB);
    const url = new URL(req.url);
    const workflowId = url.searchParams.get("workflowId");
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "50", 10) || 50, 200);

    let query = db
      .select({
        id: workflowRuns.id,
        workflowId: workflowRuns.workflowId,
        workflowName: workflows.name,
        status: workflowRuns.status,
        triggerType: workflowRuns.triggerType,
        triggerPayloadJson: workflowRuns.triggerPayloadJson,
        startedAt: workflowRuns.startedAt,
        completedAt: workflowRuns.completedAt,
        errorCode: workflowRuns.errorCode,
        errorMessage: workflowRuns.errorMessage,
      })
      .from(workflowRuns)
      .leftJoin(workflows, eq(workflowRuns.workflowId, workflows.id))
      .orderBy(desc(workflowRuns.startedAt))
      .limit(limit);

    if (workflowId) {
      query = query.where(eq(workflowRuns.workflowId, workflowId)) as typeof query;
    }

    const rows = await query;

    const runs = rows.map((r) => {
      const started = r.startedAt ? new Date(r.startedAt).getTime() : null;
      const completed = r.completedAt ? new Date(r.completedAt).getTime() : null;
      const durationMs = started && completed ? completed - started : null;

      return {
        id: r.id,
        workflowId: r.workflowId,
        workflowName: r.workflowName ?? r.workflowId,
        status: mapStatus(r.status),
        triggerType: r.triggerType,
        startedAt: r.startedAt,
        completedAt: r.completedAt,
        duration: durationMs !== null ? formatDuration(durationMs) : null,
        error: r.errorMessage,
      };
    });

    return NextResponse.json({ runs });
  } catch (e) {
    return NextResponse.json({ runs: [], error: String(e) }, { status: 500 });
  }
}

function mapStatus(status: string): "running" | "completed" | "failed" | "pending" {
  if (status === "succeeded") return "completed";
  if (status === "failed") return "failed";
  if (status === "running" || status === "triggered") return "running";
  return "pending";
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainSec = seconds % 60;
  return `${minutes}m ${remainSec}s`;
}
