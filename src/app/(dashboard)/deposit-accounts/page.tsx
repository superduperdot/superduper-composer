"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type MockDepositAccount } from "@/lib/mock-data";
import { Landmark, Plus } from "lucide-react";

const statusVariant = {
  active: "success" as const,
  pending: "warning" as const,
  disabled: "secondary" as const,
};

export default function DepositAccountsPage() {
  const [accounts, setAccounts] = useState<MockDepositAccount[]>([]);

  useEffect(() => {
    fetch("/api/automations")
      .then((r) => r.json())
      .then((d) => setAccounts(d.depositAccounts ?? []))
      .catch(() => {});
  }, []);

  return (
    <>
      <Header title="Deposit Accounts" />
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-text-1">Deposit Accounts</h2>
            <p className="text-sm text-text-2 mt-1">Brale Automation deposit accounts.</p>
          </div>
          <Button>
            <Plus className="h-4 w-4" />
            New Deposit Account
          </Button>
        </div>

        {accounts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Landmark className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No deposit accounts</p>
              <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                Create a deposit account to receive funds and trigger automated workflows.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-2">Name</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Account Number</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Routing Number</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Value Type</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Status</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Linked Workflow</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acct) => (
                    <tr key={acct.id} className="border-b border-border last:border-0 hover:bg-surface-raised/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-text-1">{acct.name}</td>
                      <td className="px-4 py-3 font-mono text-text-2">{acct.accountNumber}</td>
                      <td className="px-4 py-3 font-mono text-text-2">{acct.routingNumber}</td>
                      <td className="px-4 py-3">
                        <Badge variant="default">{acct.valueType}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant[acct.status]}>{acct.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-2">{acct.linkedWorkflow ?? "—"}</td>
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
