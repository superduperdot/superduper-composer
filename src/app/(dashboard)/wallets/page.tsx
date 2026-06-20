"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wallet, Copy, ExternalLink, ShieldCheck, AlertCircle } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import { CHAINS } from "@/lib/chains";
import { BalanceBreakdown } from "@/components/balance-breakdown";

interface BalanceTuple {
  valueType: string;
  transferType: string;
  balance: string;
}

interface ApiWallet {
  id: string;
  name: string;
  addressType: "internal" | "external";
  chain: string;
  address: string | null;
  braleAddressId: string;
  transferTypes: string[];
  valueTypes: string[];
  balances: BalanceTuple[];
  connectionName: string;
  connectionEnv: string;
  lastSynced: string;
}

interface GroupedWallet {
  address: string;
  transferTypes: string[];
  wallets: ApiWallet[];
  name: string;
  addressType: "internal" | "external";
}

function isEvmAddress(addr: string): boolean {
  return addr.startsWith("0x") && addr.length === 42;
}

function groupByOnChainAddress(walletList: ApiWallet[]): GroupedWallet[] {
  const map = new Map<string, GroupedWallet>();

  for (const w of walletList) {
    const key = w.address || w.braleAddressId;
    const existing = map.get(key);
    if (existing) {
      for (const tt of w.transferTypes) {
        if (!existing.transferTypes.includes(tt)) existing.transferTypes.push(tt);
      }
      existing.wallets.push(w);
    } else {
      map.set(key, {
        address: w.address || "",
        transferTypes: [...w.transferTypes],
        wallets: [w],
        name: w.name,
        addressType: w.addressType,
      });
    }
  }

  return Array.from(map.values());
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {});
}

function WalletCard({ group }: { group: GroupedWallet }) {
  const isEvm = group.address ? isEvmAddress(group.address) : false;
  const displayChains = group.transferTypes.map((tt) => CHAINS[tt]).filter(Boolean);
  const primaryChain = displayChains[0];

  const allBalances = group.wallets.flatMap((w) => w.balances);
  const connectionName = group.wallets[0]?.connectionName ?? "";
  const connectionEnv = group.wallets[0]?.connectionEnv ?? "";
  const lastSynced = group.wallets[0]?.lastSynced ?? "";

  const label = isEvm
    ? "EVM"
    : primaryChain?.name ?? group.transferTypes[0] ?? "Unknown";

  return (
    <div className="px-4 py-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isEvm ? (
            <div className="flex -space-x-1.5 shrink-0">
              {displayChains.slice(0, 5).map((meta, i) => (
                <div
                  key={i}
                  className="h-6 w-6 rounded-full ring-2 ring-bg flex items-center justify-center text-[8px] font-bold text-white"
                  style={{ backgroundColor: meta.color !== "#000000" ? meta.color : "#555" }}
                >
                  {meta.name.slice(0, 2)}
                </div>
              ))}
              {displayChains.length > 5 && (
                <div className="h-6 w-6 rounded-full bg-surface-raised ring-2 ring-bg flex items-center justify-center text-[8px] font-bold text-text-3">
                  +{displayChains.length - 5}
                </div>
              )}
            </div>
          ) : (
            <div
              className="h-7 w-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
              style={{ backgroundColor: primaryChain?.color !== "#000000" ? primaryChain?.color ?? "#555" : "#555" }}
            >
              {label.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text-1">{label}</p>
            <p className="text-[10px] text-text-3 truncate">
              {group.transferTypes.length <= 4
                ? group.transferTypes.map((tt) => CHAINS[tt]?.name ?? tt).join(", ")
                : `${group.transferTypes.slice(0, 3).map((tt) => CHAINS[tt]?.name ?? tt).join(", ")} +${group.transferTypes.length - 3} more`}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="flex items-center gap-1.5 justify-end">
            <span className="text-xs text-text-3">{connectionName}</span>
            <Badge variant="secondary" className="text-[10px]">{connectionEnv}</Badge>
          </div>
          <p className="text-[10px] text-text-3 mt-0.5">{timeAgo(lastSynced)}</p>
        </div>
      </div>

      {group.address && (
        <button
          type="button"
          onClick={() => copyToClipboard(group.address)}
          className="flex items-center gap-2 rounded-md bg-surface px-3 py-2 w-full text-left hover:bg-surface-raised transition-colors group"
          title="Click to copy"
        >
          <p className="font-mono text-sm text-text-1 truncate flex-1 select-all">{group.address}</p>
          <Copy className="h-3.5 w-3.5 text-text-3 shrink-0 group-hover:text-accent transition-colors" />
        </button>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {group.transferTypes.slice(0, 6).map((tt) => (
          <Badge key={tt} variant="secondary" className="text-[10px]">{CHAINS[tt]?.name ?? tt}</Badge>
        ))}
        {group.transferTypes.length > 6 && (
          <Badge variant="secondary" className="text-[10px]">+{group.transferTypes.length - 6} more</Badge>
        )}
      </div>

      {group.addressType === "internal" && (
        <BalanceBreakdown balances={allBalances} />
      )}
    </div>
  );
}

function WalletsSkeleton() {
  return (
    <div className="space-y-8">
      {[1, 2].map((section) => (
        <section key={section} className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="h-5 w-5 animate-pulse rounded bg-surface-raised" />
            <div className="space-y-1">
              <div className="h-5 w-28 animate-pulse rounded bg-surface-raised" />
              <div className="h-3 w-48 animate-pulse rounded bg-surface-raised" />
            </div>
          </div>
          <Card>
            <div className="divide-y divide-border">
              {[1, 2].map((i) => (
                <div key={i} className="px-4 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-7 w-7 animate-pulse rounded-full bg-surface-raised" />
                      <div className="space-y-1">
                        <div className="h-4 w-20 animate-pulse rounded bg-surface-raised" />
                        <div className="h-3 w-32 animate-pulse rounded bg-surface-raised" />
                      </div>
                    </div>
                    <div className="h-4 w-24 animate-pulse rounded bg-surface-raised" />
                  </div>
                  <div className="h-8 animate-pulse rounded bg-surface-raised" />
                </div>
              ))}
            </div>
          </Card>
        </section>
      ))}
    </div>
  );
}

export default function WalletsPage() {
  const [allWallets, setAllWallets] = useState<ApiWallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/resources/wallets");
        if (!res.ok) throw new Error("Failed to load wallets");
        const data = await res.json();
        setAllWallets(data.wallets ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load wallets");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const internal = allWallets.filter((w) => w.addressType === "internal");
  const external = allWallets.filter((w) => w.addressType === "external");
  const groupedInternal = groupByOnChainAddress(internal);
  const groupedExternal = groupByOnChainAddress(external);

  return (
    <>
      <Header title="Addresses" description="Custodial and external wallet addresses synced from Brale." />
      <div className="p-6 space-y-8">
        {error ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">Failed to load addresses</p>
              <p className="text-xs text-text-3 mt-1">{error}</p>
            </CardContent>
          </Card>
        ) : loading ? (
          <WalletsSkeleton />
        ) : (
          <>
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-green-400" />
                <div>
                  <h2 className="text-lg font-semibold text-text-1">My Accounts</h2>
                  <p className="text-xs text-text-2">
                    Custodial deposit addresses at Brale — send tokens here to fund your account
                  </p>
                </div>
              </div>

              {groupedInternal.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Wallet className="h-8 w-8 text-text-3 mb-2" />
                    <p className="text-sm font-medium text-text-2">No addresses synced</p>
                    <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                      Add a connection to sync your custodial addresses from Brale.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <div className="px-4 py-2.5 border-b border-border">
                    <Badge variant="secondary">
                      {groupedInternal.length} deposit {groupedInternal.length === 1 ? "address" : "addresses"}
                    </Badge>
                  </div>
                  <div className="divide-y divide-border">
                    {groupedInternal.map((group) => (
                      <WalletCard key={group.address || group.wallets[0]?.braleAddressId} group={group} />
                    ))}
                  </div>
                </Card>
              )}
            </section>

            {groupedExternal.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <ExternalLink className="h-5 w-5 text-text-3" />
                  <div>
                    <h2 className="text-lg font-semibold text-text-1">External Accounts</h2>
                    <p className="text-xs text-text-2">
                      Counterparty and recipient addresses — wallets outside your custody
                    </p>
                  </div>
                </div>

                <Card>
                  <div className="px-4 py-2.5 border-b border-border">
                    <Badge variant="secondary">
                      {groupedExternal.length} external {groupedExternal.length === 1 ? "address" : "addresses"}
                    </Badge>
                  </div>
                  <div className="divide-y divide-border">
                    {groupedExternal.map((group) => (
                      <WalletCard key={group.address || group.wallets[0]?.braleAddressId} group={group} />
                    ))}
                  </div>
                </Card>
              </section>
            )}

            {allWallets.length === 0 && (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-16">
                  <Wallet className="h-10 w-10 text-text-3 mb-3" />
                  <p className="text-sm font-medium text-text-2">No addresses synced</p>
                  <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                    Add a connection to sync addresses from your Brale account.
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  );
}
