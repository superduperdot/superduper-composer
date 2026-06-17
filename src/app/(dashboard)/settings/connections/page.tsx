"use client";

import { useEffect, useState } from "react";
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
import { Link as LinkIcon, Plus, RefreshCw, Trash2 } from "lucide-react";
import { timeAgo } from "@/lib/utils";

const statusVariant = {
  connected: "success" as const,
  error: "error" as const,
  syncing: "default" as const,
};

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<MockConnection[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const token = document.cookie.match(/session=([a-f0-9]+)/)?.[1];
    fetch("/api/accounts", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then((d) => setConnections((d.connections ?? []).map((c: Record<string, string>) => ({
        ...c,
        status: "connected",
        lastSynced: c.lastSyncedAt || c.createdAt,
      }))))
      .catch(() => {});
  }, []);

  return (
    <>
      <Header title="Connections" />
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-text-1">Connections</h2>
            <p className="text-sm text-text-2 mt-1">Manage your Brale API connections.</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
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
                  <Label>Connection Name</Label>
                  <Input placeholder="My Brale Account" />
                </div>
                <div className="space-y-2">
                  <Label>Client ID</Label>
                  <Input placeholder="brale_client_..." />
                </div>
                <div className="space-y-2">
                  <Label>Client Secret</Label>
                  <Input type="password" placeholder="••••••••" />
                </div>
                <div className="space-y-2">
                  <Label>Environment</Label>
                  <Select defaultValue="testnet">
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="testnet">Testnet</SelectItem>
                      <SelectItem value="mainnet">Mainnet</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => setDialogOpen(false)}>Add Connection</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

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
              <Card key={conn.id}>
                <CardContent className="flex items-center justify-between p-4">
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
                    <Button variant="ghost" size="icon">
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-error hover:text-error">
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
