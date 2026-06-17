/**
 * Trigger matching: given a webhook event, find active workflows whose triggers match.
 */

import { eq } from "drizzle-orm";
import { workflows, workflowVersions, wallets, depositAccounts } from "@/lib/db/schema";
import type { Database } from "@/lib/db";
import type { TriggerDefinition, WorkflowDefinition } from "./types";

export interface TriggerMatch {
  workflowId: string;
  versionId: string;
  trigger: TriggerDefinition;
}

/**
 * Match Brale webhook events against active workflow triggers.
 */
export async function matchWebhookTriggers(
  db: Database,
  eventType: string,
  eventData: Record<string, unknown>,
): Promise<TriggerMatch[]> {
  const matches: TriggerMatch[] = [];

  const activeWorkflows = await db
    .select()
    .from(workflows)
    .where(eq(workflows.status, "active"));

  for (const wf of activeWorkflows) {
    if (!wf.activeVersionId) continue;

    const [version] = await db
      .select()
      .from(workflowVersions)
      .where(eq(workflowVersions.id, wf.activeVersionId))
      .limit(1);

    if (!version) continue;

    try {
      const definition = JSON.parse(version.definitionJson) as WorkflowDefinition;

      // Support both the legacy definition.trigger and step-based triggers
      let trigger = definition.trigger;
      if (!trigger || !trigger.type) {
        const steps = definition.steps as unknown as Array<{ type: string; config?: Record<string, unknown> }>;
        const whenStep = (steps ?? []).find(
          (s) => s.type === "when" || s.type === "WHEN",
        );
        const cfg = whenStep?.config;
        if (cfg?.triggerType) {
          const triggerType = cfg.triggerType as string;
          if (triggerType === "wallet_received") {
            trigger = {
              type: "wallet.received_funds",
              walletId: cfg.walletId as string,
              connectionId: cfg.connectionId as string,
              filters: cfg.minAmount
                ? { operator: "gte", value: cfg.minAmount as string }
                : undefined,
            } as unknown as TriggerDefinition;
          } else if (triggerType === "deposit") {
            trigger = {
              type: "deposit.fiat_received",
              depositAccountId: cfg.depositAccountId as string,
              connectionId: cfg.connectionId as string,
            } as unknown as TriggerDefinition;
          }
        }
      }

      if (trigger && await doesTriggerMatch(db, trigger, eventType, eventData)) {
        matches.push({
          workflowId: wf.id,
          versionId: version.id,
          trigger,
        });
      }
    } catch {
      // Skip malformed definitions
    }
  }

  return matches;
}

async function doesTriggerMatch(
  db: Database,
  trigger: TriggerDefinition,
  eventType: string,
  eventData: Record<string, unknown>,
): Promise<boolean> {
  if (trigger.type === "wallet.received_funds") {
    if (eventType !== "transfer.completed" && eventType !== "payment.completed") return false;

    // Check if the transfer destination matches the trigger's wallet
    const [wallet] = await db
      .select()
      .from(wallets)
      .where(eq(wallets.id, trigger.walletId))
      .limit(1);

    if (!wallet) return false;

    const destAddressId =
      (eventData as { destination?: { address_id?: string } }).destination?.address_id;

    if (destAddressId && destAddressId !== wallet.braleAddressId) return false;

    // Check amount filters
    if (trigger.filters) {
      const amount = parseFloat(
        String((eventData as { amount?: { value?: string } }).amount?.value ?? "0"),
      );
      if (!evaluateAmountFilter(amount, trigger.filters)) return false;
    }

    return true;
  }

  if (trigger.type === "deposit.fiat_received") {
    if (eventType !== "payment.completed") return false;

    const [deposit] = await db
      .select()
      .from(depositAccounts)
      .where(eq(depositAccounts.id, trigger.depositAccountId))
      .limit(1);

    if (!deposit) return false;

    const automationId = (eventData as { automation_id?: string }).automation_id;
    if (automationId && automationId !== deposit.braleAutomationId) return false;

    if (trigger.filters) {
      const amount = parseFloat(
        String((eventData as { amount?: { value?: string } }).amount?.value ?? "0"),
      );
      if (!evaluateAmountFilter(amount, trigger.filters)) return false;
    }

    return true;
  }

  return false;
}

function evaluateAmountFilter(
  amount: number,
  filter: { operator: string; value: string },
): boolean {
  const threshold = parseFloat(filter.value);
  switch (filter.operator) {
    case "gt": return amount > threshold;
    case "gte": return amount >= threshold;
    case "lt": return amount < threshold;
    case "lte": return amount <= threshold;
    case "eq": return amount === threshold;
    default: return true;
  }
}

// ── Event Deduplication ───────────────────────────────────────────────

import { idempotencyKeys } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";

/**
 * Check if a webhook event has already been processed (dedup by event ID).
 * Returns true if this is a duplicate.
 */
export async function isDuplicateEvent(
  db: Database,
  eventId: string,
  scope: string = "webhook",
): Promise<boolean> {
  const [existing] = await db
    .select()
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.key, eventId))
    .limit(1);

  if (existing) return true;

  await db.insert(idempotencyKeys).values({
    id: generateId(),
    scope,
    key: eventId,
    status: "used",
    createdAt: new Date().toISOString(),
  });

  return false;
}
