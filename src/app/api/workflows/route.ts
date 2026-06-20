import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { workflows, workflowVersions, workflowRuns } from "@/lib/db/schema";
import { desc, eq, sql, count, max } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const rows = await db.select().from(workflows).orderBy(desc(workflows.updatedAt));

    const runStats = await db
      .select({
        workflowId: workflowRuns.workflowId,
        runCount: count().as("run_count"),
        lastRunAt: max(workflowRuns.startedAt).as("last_run_at"),
      })
      .from(workflowRuns)
      .groupBy(workflowRuns.workflowId);

    const statsMap = new Map(runStats.map((s) => [s.workflowId, s]));

    return NextResponse.json({
      workflows: rows.map((w) => {
        const stats = statsMap.get(w.id);
        return {
          id: w.id,
          name: w.name,
          status: w.status ?? "draft",
          triggerType: "",
          triggerSummary: w.description || "No trigger configured",
          lastRunAt: stats?.lastRunAt ?? null,
          runCount: stats?.runCount ?? 0,
          steps: [],
          createdAt: w.createdAt,
        };
      }),
    });
  } catch (e) {
    return NextResponse.json({ workflows: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const body = await req.json();
    const id = generateId();
    const versionId = generateId();
    const now = new Date().toISOString();
    const name = body.name || "Untitled Workflow";
    const description = body.description || "";
    const definition = body.definition || { version: 1, trigger: null, steps: [], guardrails: {} };

    // Validation is deferred to activation — drafts and templates may have
    // incomplete definitions (null trigger, UI-level step types, empty configs).

    await db.insert(workflows).values({
      id,
      name,
      description,
      status: "draft",
      activeVersionId: versionId,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(workflowVersions).values({
      id: versionId,
      workflowId: id,
      versionNumber: 1,
      definitionJson: JSON.stringify(definition),
      createdAt: now,
    });

    return NextResponse.json({ id, name, status: "draft" }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
