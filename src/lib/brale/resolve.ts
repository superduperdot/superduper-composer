/**
 * Resolution layer: Composer friendly IDs -> Brale API IDs.
 * The user never sees Brale IDs; this module bridges the gap at execution time.
 */

import { eq } from "drizzle-orm";
import { wallets, bankAccounts, depositAccounts, connections } from "@/lib/db/schema";
import type { Database } from "@/lib/db";

export interface ResolvedWallet {
  braleAddressId: string;
  braleAccountId: string;
  chain: string;
  connectionId: string;
}

export interface ResolvedBankAccount {
  braleAddressId: string;
  braleAccountId: string;
  transferType: string;
  connectionId: string;
}

export interface ResolvedDepositAccount {
  braleAutomationId: string;
  braleAddressId: string;
  braleAccountId: string;
  connectionId: string;
}

export async function resolveWallet(db: Database, walletId: string): Promise<ResolvedWallet> {
  const [wallet] = await db.select().from(wallets).where(eq(wallets.id, walletId)).limit(1);
  if (!wallet) throw new Error(`Wallet not found: ${walletId}`);

  const [conn] = await db
    .select()
    .from(connections)
    .where(eq(connections.id, wallet.connectionId))
    .limit(1);
  if (!conn) throw new Error(`Connection not found for wallet: ${walletId}`);

  return {
    braleAddressId: wallet.braleAddressId,
    braleAccountId: conn.braleAccountId ?? "",
    chain: wallet.chain,
    connectionId: wallet.connectionId,
  };
}

export async function resolveBankAccount(
  db: Database,
  bankAccountId: string,
): Promise<ResolvedBankAccount> {
  const [bank] = await db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.id, bankAccountId))
    .limit(1);
  if (!bank) throw new Error(`Bank account not found: ${bankAccountId}`);

  const [conn] = await db
    .select()
    .from(connections)
    .where(eq(connections.id, bank.connectionId))
    .limit(1);
  if (!conn) throw new Error(`Connection not found for bank account: ${bankAccountId}`);

  return {
    braleAddressId: bank.braleAddressId,
    braleAccountId: conn.braleAccountId ?? "",
    transferType: bank.transferType,
    connectionId: bank.connectionId,
  };
}

export async function resolveDepositAccount(
  db: Database,
  depositAccountId: string,
): Promise<ResolvedDepositAccount> {
  const [deposit] = await db
    .select()
    .from(depositAccounts)
    .where(eq(depositAccounts.id, depositAccountId))
    .limit(1);
  if (!deposit) throw new Error(`Deposit account not found: ${depositAccountId}`);

  const [conn] = await db
    .select()
    .from(connections)
    .where(eq(connections.id, deposit.connectionId))
    .limit(1);
  if (!conn) throw new Error(`Connection not found for deposit account: ${depositAccountId}`);

  return {
    braleAutomationId: deposit.braleAutomationId,
    braleAddressId: deposit.braleAddressId ?? "",
    braleAccountId: conn.braleAccountId ?? "",
    connectionId: deposit.connectionId,
  };
}
