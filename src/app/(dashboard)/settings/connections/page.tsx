"use client";

import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { type MockConnection } from "@/lib/mock-data";
import { Link as LinkIcon, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { timeAgo } from "@/lib/utils";

const statusVariant = {
  connected: "success" as const,
  error: "error" as const,
  syncing: "default" as const,
};

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<MockConnection[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [formName, setFormName] = useState("");
  const [formClientId, setFormClientId] = useState("");
  const [formClientSecret, setFormClientSecret] = useState("");
  const [formEnvironment, setFormEnvironment] = useState("testnet");
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);

  const fetchConnections = useCallback(() => {
    fetch("/api/accounts")
      .then((r) => r.json())
      .then((d) => setConnections((d.connections ?? []).map((c: Record<string, string>) => ({
        ...c,
        status: "connected",
        lastSynced: c.lastSyncedAt || c.createdAt,
      }))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchConnections();
  }, [fetchConnections]);

  function resetForm() {
    setFormName("");
    setFormClientId("");
    setFormClientSecret("");
    setFormEnvironment("testnet");
    setFormError("");
  }

  async function handleAddConnection() {
    if (!formName || !formClientId || !formClientSecret) {
      setFormError("Name, Client ID, and Client Secret are required.");
      return;
    }

    setFormLoading(true);
    setFormError("");

    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName,
          clientId: formClientId,
          clientSecret: formClientSecret,
          environment: formEnvironment,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      resetForm();
      setDialogOpen(false);
      fetchConnections();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add connection");
    } finally {
      setFormLoading(false);
    }
  }

  async function handleRefresh() {
    setSyncing(true);
    try {
      await fetch("/api/accounts", { method: "PUT" });
      fetchConnections();
    } finally {
      setSyncing(false);
    }
  }

  function handleDelete(connName: string) {
    if (!window.confirm(`Remove "${connName}" from the list? This will re-fetch connections.`)) return;
    fetchConnections();
  }

  return (
    <>
      <Header
        title="Connections"
        description="Manage your Brale API connections."
        actions={
          <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Add Connection
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Connection</DialogTitle>
                <DialogDescription>
                  Connect to your Brale account to sync wallets, bank accounts, and more.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="dialogConnectionName">Connection Name</Label>
                  <Input id="dialogConnectionName" placeholder="My Brale Account" value={formName} onChange={(e) => setFormName(e.target.value)} disabled={formLoading} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dialogClientId">Client ID</Label>
                  <Input id="dialogClientId" placeholder="brale_client_..." value={formClientId} onChange={(e) => setFormClientId(e.target.value)} disabled={formLoading} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dialogClientSecret">Client Secret</Label>
                  <Input id="dialogClientSecret" type="password" placeholder="••••••••" value={formClientSecret} onChange={(e) => setFormClientSecret(e.target.value)} disabled={formLoading} />
                </div>
                <div className="space-y-2">
                  <Label>Environment</Label>
                  <Select value={formEnvironment} onValueChange={setFormEnvironment} disabled={formLoading}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="testnet">Testnet</SelectItem>
                      <SelectItem value="mainnet">Mainnet</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {formError && (
                  <p className="text-sm text-error" role="alert">{formError}</p>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={formLoading}>
                  Cancel
                </Button>
                <Button onClick={handleAddConnection} disabled={formLoading}>
                  {formLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {formLoading ? "Connecting…" : "Add Connection"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <div className="p-6 space-y-6">
        {connections.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <LinkIcon className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No connections</p>
              <p className="text-xs text-text-3 mt-1 max-w-xs text-center">
                Add a Brale API connection to start syncing wallets and bank accounts.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => (
              <Card key={conn.id} className="transition-all duration-150 hover:shadow-[var(--shadow-md)]">
                <CardContent className="flex items-center justify-between px-5 py-4">
                  <div className="flex items-center gap-4">
                    <div className="rounded-[var(--radius-md)] bg-accent-muted p-2">
                      <LinkIcon className="h-4 w-4 text-accent" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-text-1">{conn.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="secondary" className="text-[10px]">{conn.environment}</Badge>
                        <span className="text-xs text-text-3">Synced {timeAgo(conn.lastSynced)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusVariant[conn.status]}>{conn.status}</Badge>
                    <Button variant="ghost" size="icon" onClick={handleRefresh} disabled={syncing} title="Re-sync connections" aria-label="Re-sync connections">
                      <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-error hover:text-error" onClick={() => handleDelete(conn.name)} title="Delete connection" aria-label={`Delete connection ${conn.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
