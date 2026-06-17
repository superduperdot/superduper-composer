/**
 * Brale Automations API wrapper.
 * Provisions virtual bank accounts (account number + routing number) for receiving fiat deposits.
 */

import { eq } from "drizzle-orm";
import { depositAccounts } from "@/lib/db/schema";
import { createClientForConnection } from "./client";
import { generateId } from "@/lib/utils";
import type { Database } from "@/lib/db";
import type { BraleAutomation } from "./types";

export async function provisionDepositAccount(
  db: Database,
  connectionId: string,
  encryptionKey: string,
  name: string,
): Promise<{
  id: string;
  accountNumber?: string;
  routingNumber?: string;
  automation: BraleAutomation;
}> {
  const { client, braleAccountId } = await createClientForConnection(
    db,
    connectionId,
    encryptionKey,
  );

  const automations = await client.listAutomations(braleAccountId);

  // For now, return an existing automation if available
  // Full provisioning requires POST /accounts/{id}/automations which may need additional params
  const existing = automations[0];
  if (!existing) {
    throw new Error(
      "No automations available on this account. Create one in the Brale dashboard first.",
    );
  }

  const id = generateId();
  const now = new Date().toISOString();

  await db.insert(depositAccounts).values({
    id,
    connectionId,
    name,
    braleAutomationId: existing.id,
    accountNumber: existing.funding_instructions?.account_number,
    routingNumber: existing.funding_instructions?.routing_number,
    status: existing.status,
    createdAt: now,
  });

  return {
    id,
    accountNumber: existing.funding_instructions?.account_number,
    routingNumber: existing.funding_instructions?.routing_number,
    automation: existing,
  };
}

export async function listDepositAccounts(db: Database, connectionId?: string) {
  if (connectionId) {
    return db
      .select()
      .from(depositAccounts)
      .where(eq(depositAccounts.connectionId, connectionId));
  }
  return db.select().from(depositAccounts);
}
