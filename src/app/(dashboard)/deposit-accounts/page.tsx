"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type MockDepositAccount } from "@/lib/mock-data";
import { Landmark, Plus } from "lucide-react";

const statusVariant: Record<string, "success" | "warning" | "secondary" | "default"> = {
  active: "success",
  pending: "warning",
  disabled: "secondary",
  archived: "secondary",
};

export default function DepositAccountsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<MockDepositAccount[]>([]);
  const [hasConnections, setHasConnections] = useState(false);

  useEffect(() => {
    fetch("/api/automations")
      .then((r) => r.json())
      .then((d) => setAccounts(d.depositAccounts ?? []))
      .catch(() => {});

    fetch("/api/accounts")
      .then((r) => r.json())
      .then((d) => setHasConnections((d.connections ?? []).length > 0))
      .catch(() => {});
  }, []);

  return (
    <>
      <Header
        title="Automations"
        description="Manage your Brale automations for receiving and routing funds."
        actions={
          <Button
            disabled={!hasConnections}
            title={hasConnections ? "Create a new automation" : "Configure a connection first in Settings > Connections"}
            onClick={() => hasConnections && router.push("/settings/connections")}
          >
            <Plus className="h-4 w-4" />
            New Automation
          </Button>
        }
      />
      <div className="p-6 space-y-6">

        {accounts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Landmark className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No automations</p>
              <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                Create an automation to receive funds and trigger automated workflows.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Automations</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Name</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Account Number</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Routing Number</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Value Type</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Status</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Linked Workflow</th>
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
