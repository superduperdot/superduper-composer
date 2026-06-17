import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getBankAccounts } from "@/lib/mock-data";
import { Building2 } from "lucide-react";
import { timeAgo } from "@/lib/utils";

export default async function BankAccountsPage() {
  const accounts = await getBankAccounts();

  return (
    <>
      <Header title="Bank Accounts" />
      <div className="p-6 space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-text-1">Bank Accounts</h2>
          <p className="text-sm text-text-2 mt-1">Synced bank accounts across all connections.</p>
        </div>

        {accounts.length === 0 ? (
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
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-2">Name</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Last 4</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Transfer Type</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Connection</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Last Synced</th>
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
