import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import {
  workflowRuns,
  workflowStepRuns,
  workflowRunEvents,
  workflows,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;

    const { id } = await params;
    const db = getDb(env.DB);

    const [run] = await db
      .select({
        id: workflowRuns.id,
        workflowId: workflowRuns.workflowId,
        workflowName: workflows.name,
        versionId: workflowRuns.versionId,
        status: workflowRuns.status,
        triggerType: workflowRuns.triggerType,
        triggerPayloadJson: workflowRuns.triggerPayloadJson,
        startedAt: workflowRuns.startedAt,
        completedAt: workflowRuns.completedAt,
        errorCode: workflowRuns.errorCode,
        errorMessage: workflowRuns.errorMessage,
        cfWorkflowInstanceId: workflowRuns.cfWorkflowInstanceId,
      })
      .from(workflowRuns)
      .leftJoin(workflows, eq(workflowRuns.workflowId, workflows.id))
      .where(eq(workflowRuns.id, id))
      .limit(1);

    if (!run) {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }

    const stepRuns = await db
      .select()
      .from(workflowStepRuns)
      .where(eq(workflowStepRuns.runId, id));

    const events = await db
      .select()
      .from(workflowRunEvents)
      .where(eq(workflowRunEvents.runId, id));

    const started = run.startedAt ? new Date(run.startedAt).getTime() : null;
    const completed = run.completedAt ? new Date(run.completedAt).getTime() : null;
    const durationMs = started && completed ? completed - started : null;

    return NextResponse.json({
      run: {
        id: run.id,
        workflowId: run.workflowId,
        workflowName: run.workflowName ?? run.workflowId,
        versionId: run.versionId,
        status: mapStatus(run.status),
        triggerType: run.triggerType,
        triggerPayload: run.triggerPayloadJson
          ? safeParse(run.triggerPayloadJson)
          : null,
        startedAt: run.startedAt,
        completedAt: run.completedAt,
        duration: durationMs !== null ? formatDuration(durationMs) : null,
        errorCode: run.errorCode,
        errorMessage: run.errorMessage,
        cfWorkflowInstanceId: run.cfWorkflowInstanceId,
      },
      stepRuns: stepRuns.map((s) => ({
        id: s.id,
        stepId: s.stepId,
        stepType: s.stepType,
        status: s.status,
        attemptCount: s.attemptCount,
        input: s.inputJson ? safeParse(s.inputJson) : null,
        output: s.outputJson ? safeParse(s.outputJson) : null,
        braleTransferId: s.braleTransferId,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
        duration:
          s.startedAt && s.completedAt
            ? formatDuration(
                new Date(s.completedAt).getTime() -
                  new Date(s.startedAt).getTime(),
              )
            : null,
        errorCode: s.errorCode,
        errorMessage: s.errorMessage,
      })),
      events: events.map((e) => ({
        id: e.id,
        stepRunId: e.stepRunId,
        eventType: e.eventType,
        message: e.message,
        metadata: e.metadataJson ? safeParse(e.metadataJson) : null,
        createdAt: e.createdAt,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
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

function safeParse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return json;
  }
}
