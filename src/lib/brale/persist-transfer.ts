import type { Database } from "@/lib/db";
import { transfers } from "@/lib/db/schema";
import type { BraleTransfer } from "./types";

export interface ComposerMeta {
  runId: string;
  workflowId: string;
  stepType: string;
}

export async function persistTransfer(
  db: Database,
  transfer: BraleTransfer,
  connectionId: string,
  braleAccountId: string,
  composerMeta?: ComposerMeta,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .insert(transfers)
    .values({
      id: transfer.id,
      connectionId,
      braleAccountId,
      status: transfer.status,
      amountValue: transfer.amount.value,
      amountCurrency: transfer.amount.currency,
      sourceJson: JSON.stringify(transfer.source),
      destinationJson: JSON.stringify(transfer.destination),
      automationId: transfer.automation_id ?? null,
      note: transfer.note ?? null,
      failure: transfer.failure ?? null,
      composerRunId: composerMeta?.runId ?? null,
      composerWorkflowId: composerMeta?.workflowId ?? null,
      composerStepType: composerMeta?.stepType ?? null,
      braleCreatedAt: transfer.created_at,
      braleUpdatedAt: transfer.updated_at,
      syncedAt: now,
    })
    .onConflictDoUpdate({
      target: transfers.id,
      set: {
        status: transfer.status,
        failure: transfer.failure ?? null,
        sourceJson: JSON.stringify(transfer.source),
        destinationJson: JSON.stringify(transfer.destination),
        braleUpdatedAt: transfer.updated_at,
        syncedAt: now,
      },
    });
}
