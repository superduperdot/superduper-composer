import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { transfers, connections, workflows } from "@/lib/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

export interface ComposerMeta {
  runId: string;
  workflowId: string;
  workflowName: string;
  stepType: string;
}

export interface TransferLeg {
  transfer_type: string;
  value_type: string;
  address_id?: string;
  transaction_id?: string;
  financial_institution_id?: string;
  wire_memo?: string;
}

export interface EnrichedTransfer {
  id: string;
  status: string;
  amount: { value: string; currency: string };
  source: TransferLeg;
  destination: TransferLeg;
  automation_id?: string | null;
  note?: string | null;
  failure?: string | null;
  created_at: string;
  updated_at: string;
  connectionId: string;
  connectionName: string;
  composer?: ComposerMeta;
}

export async function GET(req: NextRequest) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;

    const db = getDb(env.DB);
    const url = new URL(req.url);
    const status = url.searchParams.get("status") || undefined;
    const valueType = url.searchParams.get("value_type") || undefined;
    const pageSize = Math.min(parseInt(url.searchParams.get("page_size") ?? "50", 10) || 50, 200);
    const page = Math.max(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1);

    const connMap = new Map<string, string>();
    const conns = await db.select({ id: connections.id, name: connections.name }).from(connections);
    for (const c of conns) connMap.set(c.id, c.name);

    const workflowMap = new Map<string, string>();
    const wfs = await db.select({ id: workflows.id, name: workflows.name }).from(workflows);
    for (const w of wfs) workflowMap.set(w.id, w.name);

    let query = db.select().from(transfers).orderBy(desc(transfers.braleCreatedAt));

    const conditions = [];
    if (status) conditions.push(eq(transfers.status, status));
    if (valueType) {
      conditions.push(
        sql`(json_extract(${transfers.sourceJson}, '$.value_type') = ${valueType} OR json_extract(${transfers.destinationJson}, '$.value_type') = ${valueType})`,
      );
    }

    const rows = conditions.length > 0
      ? await query.where(sql`${sql.join(conditions, sql` AND `)}`)
          .limit(pageSize)
          .offset((page - 1) * pageSize)
      : await query
          .limit(pageSize)
          .offset((page - 1) * pageSize);

    const result: EnrichedTransfer[] = rows.map((row) => {
      const composer: ComposerMeta | undefined = row.composerRunId && row.composerWorkflowId
        ? {
            runId: row.composerRunId,
            workflowId: row.composerWorkflowId,
            workflowName: workflowMap.get(row.composerWorkflowId) ?? "Unknown",
            stepType: row.composerStepType ?? "unknown",
          }
        : undefined;

      return {
        id: row.id,
        status: row.status,
        amount: { value: row.amountValue, currency: row.amountCurrency },
        source: JSON.parse(row.sourceJson) as TransferLeg,
        destination: JSON.parse(row.destinationJson) as TransferLeg,
        automation_id: row.automationId,
        note: row.note,
        failure: row.failure,
        created_at: row.braleCreatedAt,
        updated_at: row.braleUpdatedAt,
        connectionId: row.connectionId,
        connectionName: connMap.get(row.connectionId) ?? "Unknown",
        composer,
      };
    });

    return NextResponse.json({ transfers: result, pagination: { page, pageSize } });
  } catch (e) {
    return NextResponse.json({ transfers: [], error: String(e) }, { status: 500 });
  }
}
