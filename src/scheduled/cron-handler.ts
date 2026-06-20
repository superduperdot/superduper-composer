import { getDb } from "@/lib/db";
import { workflows, workflowVersions, workflowRuns, idempotencyKeys } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { CronExpressionParser } from "cron-parser";

interface WorkflowDefinition {
  triggers?: Array<{
    type: string;
    schedule?: { cron?: string };
  }>;
  [key: string]: unknown;
}

/**
 * Cron handler invoked every minute by Cloudflare's scheduled event.
 * Scans active workflows for schedule.cron triggers matching the current minute
 * and enqueues (or directly creates) workflow runs, using idempotency keys to
 * prevent duplicate runs within the same minute window.
 */
export async function handleScheduled(env: CloudflareEnv): Promise<void> {
  const db = getDb(env.DB);
  const now = new Date();
  const minuteKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}T${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}`;

  const activeWorkflows = await db
    .select({
      id: workflows.id,
      activeVersionId: workflows.activeVersionId,
    })
    .from(workflows)
    .where(eq(workflows.status, "active"));

  for (const wf of activeWorkflows) {
    if (!wf.activeVersionId) continue;

    const [version] = await db
      .select({ definitionJson: workflowVersions.definitionJson })
      .from(workflowVersions)
      .where(eq(workflowVersions.id, wf.activeVersionId))
      .limit(1);

    if (!version) continue;

    let definition: WorkflowDefinition;
    try {
      definition = JSON.parse(version.definitionJson);
    } catch {
      continue;
    }

    const cronTriggers = (definition.triggers ?? []).filter(
      (t) => t.type === "schedule" && t.schedule?.cron,
    );

    for (const trigger of cronTriggers) {
      const cronExpr = trigger.schedule!.cron!;

      if (!cronMatchesMinute(cronExpr, now)) continue;

      const idempotencyKey = `${wf.id}:${minuteKey}`;
      const [existing] = await db
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.scope, "cron"),
            eq(idempotencyKeys.key, idempotencyKey),
          ),
        )
        .limit(1);

      if (existing) continue;

      await db.insert(idempotencyKeys).values({
        id: generateId(),
        scope: "cron",
        key: idempotencyKey,
        status: "used",
        createdAt: now.toISOString(),
      });

      const runId = generateId();
      await db.insert(workflowRuns).values({
        id: runId,
        workflowId: wf.id,
        versionId: wf.activeVersionId,
        status: "triggered",
        triggerType: "schedule.cron",
        triggerPayloadJson: JSON.stringify({ cron: cronExpr, firedAt: now.toISOString() }),
        startedAt: now.toISOString(),
      });

      const triggerPayload = { cron: cronExpr, firedAt: now.toISOString() };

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
        } catch (error) {
          console.error(`Cron handler: failed to start workflow ${wf.id}:`, error);
        }
      }
    }
  }
}

function cronMatchesMinute(expression: string, now: Date): boolean {
  try {
    const interval = CronExpressionParser.parse(expression, {
      currentDate: now,
      tz: "UTC",
    });
    const prev = interval.prev().toDate();
    return (
      prev.getUTCFullYear() === now.getUTCFullYear() &&
      prev.getUTCMonth() === now.getUTCMonth() &&
      prev.getUTCDate() === now.getUTCDate() &&
      prev.getUTCHours() === now.getUTCHours() &&
      prev.getUTCMinutes() === now.getUTCMinutes()
    );
  } catch {
    console.error(`Invalid cron expression: ${expression}`);
    return false;
  }
}
