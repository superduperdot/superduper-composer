/**
 * Sync Brale resources into local friendly-name tables.
 * Called when a connection is added and periodically to refresh.
 */

import { eq } from "drizzle-orm";
import { wallets, bankAccounts, depositAccounts, connections } from "@/lib/db/schema";
import { createClientForConnection } from "./client";
import { OFFCHAIN_TRANSFER_TYPES } from "@/lib/chains";
import { formatTransferType } from "@/lib/labels";
import { generateId } from "@/lib/utils";
import type { Database } from "@/lib/db";
import type { BraleAddress } from "./types";

export async function syncConnection(
  db: Database,
  connectionId: string,
  encryptionKey: string,
): Promise<{ walletsAdded: number; bankAccountsAdded: number }> {
  const { client, braleAccountId } = await createClientForConnection(
    db,
    connectionId,
    encryptionKey,
  );

  const addresses = await client.listAddresses(braleAccountId);
  const now = new Date().toISOString();

  let walletsAdded = 0;
  let bankAccountsAdded = 0;

  for (const addr of addresses) {
    const addrType = addr.type ?? "internal";
    const isBank = addrType === "internal" &&
      addr.transfer_types?.some((tt) => OFFCHAIN_TRANSFER_TYPES.includes(tt));

    if (isBank) {
      const existing = await db
        .select()
        .from(bankAccounts)
        .where(eq(bankAccounts.braleAddressId, addr.id))
        .limit(1);

      if (existing.length === 0) {
        const transferType = addr.transfer_types?.find((tt) =>
          OFFCHAIN_TRANSFER_TYPES.includes(tt),
        ) ?? "ach_credit";

        const last4 = extractLast4(addr);
        const friendlyName = generateBankName(addr, transferType, last4);

        await db.insert(bankAccounts).values({
          id: generateId(),
          connectionId,
          name: friendlyName,
          braleAddressId: addr.id,
          last4,
          transferType,
          lastSyncedAt: now,
          createdAt: now,
        });
        bankAccountsAdded++;
      } else {
        await db
          .update(bankAccounts)
          .set({ lastSyncedAt: now })
          .where(eq(bankAccounts.braleAddressId, addr.id));
      }
    } else {
      const existing = await db
        .select()
        .from(wallets)
        .where(eq(wallets.braleAddressId, addr.id))
        .limit(1);

      if (existing.length === 0) {
        const chain = addr.transfer_types?.[0] ?? "unknown";
        const friendlyName = generateWalletName(addr, chain);
        const onChainAddress = extractOnChainAddress(addr);

        await db.insert(wallets).values({
          id: generateId(),
          connectionId,
          name: friendlyName,
          braleAddressId: addr.id,
          addressType: addrType,
          address: onChainAddress,
          chain,
          transferTypesJson: JSON.stringify(addr.transfer_types ?? []),
          valueTypesJson: JSON.stringify(addr.value_types ?? []),
          lastSyncedAt: now,
          createdAt: now,
        });
        walletsAdded++;
      } else {
        const onChainAddress = extractOnChainAddress(addr);
        await db
          .update(wallets)
          .set({
            address: onChainAddress ?? existing[0].address,
            addressType: addrType,
            transferTypesJson: JSON.stringify(addr.transfer_types ?? []),
            valueTypesJson: JSON.stringify(addr.value_types ?? []),
            lastSyncedAt: now,
          })
          .where(eq(wallets.braleAddressId, addr.id));
      }
    }
  }

  // Fetch and cache balances for internal addresses
  try {
    const balances = await client.listBalances(braleAccountId);
    if (balances.length > 0) {
      const allWallets = await db.select().from(wallets).where(eq(wallets.connectionId, connectionId));
      for (const w of allWallets) {
        if (w.addressType !== "internal") continue;
        const addrBalances = balances.filter((b) => {
          const tts: string[] = w.transferTypesJson ? JSON.parse(w.transferTypesJson) : [];
          return tts.includes(b.transfer_type);
        });
        if (addrBalances.length > 0) {
          await db.update(wallets)
            .set({ balanceCached: JSON.stringify(addrBalances) })
            .where(eq(wallets.id, w.id));
        }
      }
    }
  } catch {
    // Non-fatal — balances may not be available yet
  }

  // Sync automations -> deposit accounts
  const automations = await client.listAutomations(braleAccountId);
  for (const auto of automations) {
    const existing = await db
      .select()
      .from(depositAccounts)
      .where(eq(depositAccounts.braleAutomationId, auto.id))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(depositAccounts).values({
        id: generateId(),
        connectionId,
        name: auto.name ?? `Deposit ${auto.id.slice(-6)}`,
        braleAutomationId: auto.id,
        accountNumber: auto.funding_instructions?.account_number,
        routingNumber: auto.funding_instructions?.routing_number,
        status: auto.status,
        createdAt: now,
      });
    }
  }

  await db
    .update(connections)
    .set({ lastSyncedAt: now })
    .where(eq(connections.id, connectionId));

  return { walletsAdded, bankAccountsAdded };
}

function extractOnChainAddress(addr: BraleAddress): string | null {
  if ((addr as Record<string, unknown>).address) {
    return String((addr as Record<string, unknown>).address);
  }
  for (const detail of addr.details ?? []) {
    if (detail.address) return detail.address;
  }
  return null;
}

function extractLast4(addr: BraleAddress): string | null {
  for (const detail of addr.details ?? []) {
    if (detail.account_number) {
      return detail.account_number.slice(-4);
    }
  }
  return null;
}

function generateWalletName(addr: BraleAddress, chain: string): string {
  const chainLabel = formatTransferType(chain);
  if (addr.name) {
    const alreadyHasChain = addr.name.toLowerCase().includes(chain.toLowerCase()) ||
      addr.name.toLowerCase().includes(chainLabel.toLowerCase());
    return alreadyHasChain ? addr.name : `${addr.name} (${chainLabel})`;
  }
  return `Wallet (${chainLabel})`;
}

function generateBankName(addr: BraleAddress, transferType: string, last4: string | null): string {
  const rail = formatTransferType(transferType);
  const suffix = last4 ? ` ****${last4}` : "";
  if (addr.name) return `${addr.name}${suffix}`;
  return `Bank Account${suffix} (${rail})`;
}
