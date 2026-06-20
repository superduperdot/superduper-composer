"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Building2, AlertCircle } from "lucide-react";
import { timeAgo } from "@/lib/utils";

interface BankAccount {
  id: string;
  name: string;
  last4: string;
  transferType: string;
  connectionName: string;
  lastSynced: string;
}

function TableSkeleton() {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              {["Name", "Last 4", "Transfer Type", "Connection", "Last Synced"].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-medium text-text-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3].map((i) => (
              <tr key={i} className="border-b border-border last:border-0">
                {[1, 2, 3, 4, 5].map((j) => (
                  <td key={j} className="px-4 py-3">
                    <div className="h-4 w-20 animate-pulse rounded bg-surface-raised" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function BankAccountsPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/resources/bank-accounts");
        if (!res.ok) throw new Error("Failed to load bank accounts");
        const data = await res.json();
        setAccounts(data.bankAccounts ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load bank accounts");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <>
      <Header title="Bank Accounts" description="Synced bank accounts across all connections." />
      <div className="p-6 space-y-6">

        {error ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">Failed to load bank accounts</p>
              <p className="text-xs text-text-3 mt-1">{error}</p>
            </CardContent>
          </Card>
        ) : loading ? (
          <TableSkeleton />
        ) : accounts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Building2 className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No bank accounts synced</p>
              <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                Add a connection to sync bank accounts from your Brale account.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Bank accounts</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Name</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Last 4</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Transfer Type</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Connection</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Last Synced</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acct) => (
                    <tr key={acct.id} className="border-b border-border last:border-0 hover:bg-surface-raised/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-text-1">{acct.name}</td>
                      <td className="px-4 py-3 font-mono text-text-2">••••{acct.last4}</td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary">{acct.transferType}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-2">{acct.connectionName}</td>
                      <td className="px-4 py-3 text-text-3">{timeAgo(acct.lastSynced)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
