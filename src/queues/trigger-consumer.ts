import { getDb } from "@/lib/db";
import { workflowRuns } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

interface TriggerMessage {
  runId: string;
  workflowId: string;
  versionId: string;
  triggerPayload: Record<string, unknown>;
}

/**
 * Queue consumer for workflow trigger messages.
 * Each message starts a Cloudflare Workflow instance and updates the run record.
 * Failed messages are automatically retried by the queue (max_retries = 3)
 * then routed to the dead-letter queue.
 */
export async function handleTriggerQueue(
  batch: MessageBatch<TriggerMessage>,
  env: CloudflareEnv,
): Promise<void> {
  const db = getDb(env.DB);

  for (const message of batch.messages) {
    const { runId, workflowId, versionId, triggerPayload } = message.body;

    try {
      const instance = await env.COMPOSER_ENGINE.create({
        id: runId,
        params: { workflowId, versionId, runId, triggerPayload },
      });

      await db
        .update(workflowRuns)
        .set({ cfWorkflowInstanceId: instance.id })
        .where(eq(workflowRuns.id, runId));

      message.ack();
    } catch (error) {
      console.error(`Queue consumer: failed to start workflow run ${runId}:`, error);
      message.retry();
    }
  }
}
