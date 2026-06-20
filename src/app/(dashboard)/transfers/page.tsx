"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeftRight, AlertCircle, GitBranch, ExternalLink, RefreshCw } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import type { EnrichedTransfer } from "@/app/api/transfers/route";

const statusVariant: Record<string, "success" | "default" | "secondary" | "error" | "warning"> = {
  complete: "success",
  processing: "default",
  pending: "secondary",
  failed: "error",
  canceled: "warning",
};

function FilterBar({
  status,
  valueType,
  onStatusChange,
  onValueTypeChange,
}: {
  status: string;
  valueType: string;
  onStatusChange: (v: string) => void;
  onValueTypeChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={status} onValueChange={onStatusChange}>
        <SelectTrigger className="w-[140px] h-8 text-xs">
          <SelectValue placeholder="All statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="processing">Processing</SelectItem>
          <SelectItem value="complete">Complete</SelectItem>
          <SelectItem value="failed">Failed</SelectItem>
          <SelectItem value="canceled">Canceled</SelectItem>
        </SelectContent>
      </Select>
      <Input
        type="text"
        value={valueType}
        onChange={(e) => onValueTypeChange(e.target.value.toUpperCase())}
        placeholder="e.g. USDC"
        className="w-28 h-8 text-xs"
        aria-label="Filter by value type"
      />
    </div>
  );
}

function TableSkeleton() {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              {["Status", "Amount", "Value Type", "Source", "Destination", "Origin", "Created"].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-medium text-text-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5].map((i) => (
              <tr key={i} className="border-b border-border last:border-0">
                {[1, 2, 3, 4, 5, 6, 7].map((j) => (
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

function formatLeg(leg: { transfer_type: string; value_type: string; address_id?: string }) {
  return `${leg.transfer_type} (${leg.value_type})`;
}

export default function TransfersPage() {
  const [transfers, setTransfers] = useState<EnrichedTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [valueTypeFilter, setValueTypeFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (valueTypeFilter) params.set("value_type", valueTypeFilter);
      if (statusFilter) params.set("status", statusFilter);
      const query = params.toString();
      const res = await fetch(`/api/transfers${query ? `?${query}` : ""}`);
      if (!res.ok) throw new Error("Failed to load transfers");
      const data = await res.json();
      setTransfers(data.transfers ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load transfers");
    } finally {
      setLoading(false);
    }
  }, [valueTypeFilter, statusFilter]);

  const syncAndLoad = useCallback(async () => {
    setSyncing(true);
    try {
      await fetch("/api/transfers/sync", { method: "POST" });
    } catch {
      // Sync failure is non-fatal; we still load cached data
    } finally {
      setSyncing(false);
    }
    await load();
  }, [load]);

  useEffect(() => { syncAndLoad(); }, [syncAndLoad]);

  const filtered = transfers;

  return (
    <>
      <Header
        title="Transfers"
        description="All transfers across your Brale accounts."
        actions={
          <>
            <FilterBar
              status={statusFilter}
              valueType={valueTypeFilter}
              onStatusChange={(v) => setStatusFilter(v === "all" ? "" : v)}
              onValueTypeChange={setValueTypeFilter}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={syncAndLoad}
              disabled={syncing}
              title="Sync latest transfers from Brale"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Refresh"}
            </Button>
          </>
        }
      />
      <div className="p-6 space-y-6">

        {error ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">Failed to load transfers</p>
              <p className="text-xs text-text-3 mt-1">{error}</p>
            </CardContent>
          </Card>
        ) : loading ? (
          <TableSkeleton />
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <ArrowLeftRight className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No transfers found</p>
              <p className="text-xs text-text-3 mt-1">
                Transfers will appear here once workflows execute or you create them in Brale.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Transfer history</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Status</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Amount</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Value Type</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Source</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Destination</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Origin</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Created</th>
                    <th scope="col" className="px-4 py-3 w-10"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t) => (
                    <tr key={t.id} className="border-b border-border last:border-0 hover:bg-surface-raised/50 transition-colors">
                      <td className="px-4 py-3">
                        <Link href={`/transfers/${t.id}`}>
                          <Badge variant={statusVariant[t.status] ?? "secondary"}>{t.status}</Badge>
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-text-1">
                        <Link href={`/transfers/${t.id}`} className="hover:underline">
                          {t.amount.value} {t.amount.currency}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-text-2">
                        {t.source.value_type}
                      </td>
                      <td className="px-4 py-3 text-xs text-text-2 font-mono">
                        {formatLeg(t.source)}
                      </td>
                      <td className="px-4 py-3 text-xs text-text-2 font-mono">
                        {formatLeg(t.destination)}
                      </td>
                      <td className="px-4 py-3">
                        {t.composer ? (
                          <Link href={`/runs/${t.composer.runId}`}>
                            <Badge variant="success" className="gap-1 cursor-pointer">
                              <GitBranch className="h-3 w-3" />
                              Composer
                            </Badge>
                          </Link>
                        ) : (
                          <span className="text-xs text-text-3">Manual</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-2 text-xs">
                        {timeAgo(t.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/transfers/${t.id}`}
                          className="text-text-3 hover:text-accent transition-colors"
                          title="View details"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </td>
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
