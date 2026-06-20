import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { transfers, connections, workflows } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";
import { createClientForConnection } from "@/lib/brale/client";
import { persistTransfer } from "@/lib/brale/persist-transfer";
import type { ComposerMeta } from "../route";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;

    const { id: transferId } = await params;
    const db = getDb(env.DB);

    // Try local cache first
    const [row] = await db
      .select()
      .from(transfers)
      .where(eq(transfers.id, transferId))
      .limit(1);

    if (row) {
      const [connRow] = await db
        .select({ name: connections.name })
        .from(connections)
        .where(eq(connections.id, row.connectionId))
        .limit(1);

      let composer: ComposerMeta | undefined;
      if (row.composerRunId && row.composerWorkflowId) {
        const [wfRow] = await db
          .select({ name: workflows.name })
          .from(workflows)
          .where(eq(workflows.id, row.composerWorkflowId))
          .limit(1);

        composer = {
          runId: row.composerRunId,
          workflowId: row.composerWorkflowId,
          workflowName: wfRow?.name ?? "Unknown",
          stepType: row.composerStepType ?? "unknown",
        };
      }

      return NextResponse.json({
        transfer: {
          id: row.id,
          status: row.status,
          amount: { value: row.amountValue, currency: row.amountCurrency },
          source: JSON.parse(row.sourceJson),
          destination: JSON.parse(row.destinationJson),
          automation_id: row.automationId,
          note: row.note,
          failure: row.failure,
          created_at: row.braleCreatedAt,
          updated_at: row.braleUpdatedAt,
          connectionId: row.connectionId,
          connectionName: connRow?.name ?? "Unknown",
          composer,
        },
      });
    }

    // Fallback: fetch from Brale API and cache locally
    const conns = await db
      .select()
      .from(connections)
      .where(eq(connections.status, "active"));

    for (const conn of conns) {
      if (!conn.braleAccountId) continue;
      try {
        const { client } = await createClientForConnection(db, conn.id, env.ENCRYPTION_KEY);
        const transfer = await client.getTransfer(conn.braleAccountId, transferId);

        await persistTransfer(db, transfer, conn.id, conn.braleAccountId);

        return NextResponse.json({
          transfer: {
            ...transfer,
            connectionId: conn.id,
            connectionName: conn.name,
          },
        });
      } catch {
        // Not in this account, try next
      }
    }

    return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
