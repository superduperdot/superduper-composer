import { eq, isNotNull } from "drizzle-orm";
import { connections, transfers, workflowStepRuns, workflowRuns } from "@/lib/db/schema";
import { createClientForConnection } from "./client";
import { persistTransfer } from "./persist-transfer";
import type { Database } from "@/lib/db";

/**
 * Fetch recent transfers from Brale for all active connections and upsert
 * into the local cache. Backfills Composer origin from workflowStepRuns.
 */
export async function syncTransfers(
  db: Database,
  encryptionKey: string,
): Promise<{ synced: number; connections: number }> {
  const conns = await db
    .select()
    .from(connections)
    .where(eq(connections.status, "active"));

  if (conns.length === 0) return { synced: 0, connections: 0 };

  const composerMap = await buildComposerMap(db);

  let totalSynced = 0;
  let connCount = 0;

  for (const conn of conns) {
    if (!conn.braleAccountId) continue;
    try {
      const { client } = await createClientForConnection(db, conn.id, encryptionKey);
      const result = await client.listTransfers(conn.braleAccountId, { pageSize: 50 });

      for (const t of result.transfers) {
        const composer = composerMap.get(t.id);
        await persistTransfer(db, t, conn.id, conn.braleAccountId, composer);
        totalSynced++;
      }
      connCount++;
    } catch {
      // Skip connections that fail (expired credentials, etc.)
    }
  }

  return { synced: totalSynced, connections: connCount };
}

async function buildComposerMap(db: Database) {
  const rows = await db
    .select({
      braleTransferId: workflowStepRuns.braleTransferId,
      runId: workflowStepRuns.runId,
      stepType: workflowStepRuns.stepType,
      workflowId: workflowRuns.workflowId,
    })
    .from(workflowStepRuns)
    .innerJoin(workflowRuns, eq(workflowStepRuns.runId, workflowRuns.id))
    .where(isNotNull(workflowStepRuns.braleTransferId));

  const map = new Map<string, { runId: string; workflowId: string; stepType: string }>();
  for (const row of rows) {
    if (row.braleTransferId) {
      map.set(row.braleTransferId, {
        runId: row.runId,
        workflowId: row.workflowId,
        stepType: row.stepType,
      });
    }
  }
  return map;
}
