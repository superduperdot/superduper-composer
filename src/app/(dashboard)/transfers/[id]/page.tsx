"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowRight, GitBranch, AlertCircle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { timeAgo, getExplorerUrl } from "@/lib/utils";
import type { EnrichedTransfer } from "@/app/api/transfers/route";

const statusVariant: Record<string, "success" | "default" | "secondary" | "error" | "warning"> = {
  complete: "success",
  processing: "default",
  pending: "secondary",
  failed: "error",
  canceled: "warning",
};

function LegCard({ title, leg }: { title: string; leg: { transfer_type: string; value_type: string; address_id?: string; transaction_id?: string } }) {
  const explorer = leg.transaction_id ? getExplorerUrl(leg.transfer_type, leg.transaction_id) : null;
  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface-raised p-4 flex-1 min-w-[200px]">
      <p className="text-xs font-medium uppercase tracking-wider text-text-3 mb-2">{title}</p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-3">Transfer Type</span>
          <span className="text-sm text-text-1 font-mono">{leg.transfer_type}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-3">Value Type</span>
          <span className="text-sm text-text-1 font-mono">{leg.value_type}</span>
        </div>
        {leg.address_id && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-text-3">Address ID</span>
            <span className="text-xs text-text-2 font-mono truncate max-w-[180px]">{leg.address_id}</span>
          </div>
        )}
        {explorer && (
          <div className="pt-1.5 border-t border-border/50">
            <a
              href={explorer.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-accent hover:underline inline-flex items-center gap-1"
            >
              {explorer.label}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TransferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [transfer, setTransfer] = useState<EnrichedTransfer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/transfers/${id}`);
        if (!res.ok) {
          if (res.status === 404) throw new Error("Transfer not found");
          throw new Error("Failed to load transfer");
        }
        const data = await res.json();
        setTransfer(data.transfer);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load transfer");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <>
        <Header title="Transfer Detail" />
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      </>
    );
  }

  if (error || !transfer) {
    return (
      <>
        <Header title="Transfer Detail" />
        <div className="p-6">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">{error ?? "Transfer not found"}</p>
              <Link href="/transfers" className="mt-3 text-sm text-accent hover:underline">
                Back to transfers
              </Link>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Transfer Detail" />
      <div className="p-6 space-y-6">
        {/* Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h2 className="text-2xl font-bold text-text-1 font-mono">
                    {transfer.amount.value} {transfer.amount.currency}
                  </h2>
                  <Badge variant={statusVariant[transfer.status] ?? "secondary"} className="text-xs">
                    {transfer.status}
                  </Badge>
                </div>
                <p className="text-xs text-text-3 font-mono mt-1">
                  Transfer ID: {transfer.id}
                </p>
                {transfer.connectionName && (
                  <p className="text-xs text-text-3 mt-0.5">Connection: {transfer.connectionName}</p>
                )}
              </div>
              <div className="text-right text-xs text-text-3 space-y-0.5">
                <p>Created {timeAgo(transfer.created_at)}</p>
                <p>Updated {timeAgo(transfer.updated_at)}</p>
              </div>
            </div>

            {transfer.failure && (
              <div className="mt-4 rounded-[var(--radius-md)] bg-error/10 border border-error/20 px-4 py-2">
                <p className="text-sm text-error">{transfer.failure}</p>
              </div>
            )}

            {transfer.note && (
              <p className="mt-3 text-sm text-text-2">
                <span className="text-text-3">Note:</span> {transfer.note}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Source -> Destination */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-text-1 mb-4">Transfer Route</h3>
            <div className="flex items-stretch gap-4 flex-wrap">
              <LegCard title="Source" leg={transfer.source} />
              <div className="flex items-center justify-center">
                <ArrowRight className="h-5 w-5 text-text-3" />
              </div>
              <LegCard title="Destination" leg={transfer.destination} />
            </div>
          </CardContent>
        </Card>

        {/* Composer Attribution */}
        {transfer.composer && (
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="rounded-[var(--radius-md)] bg-accent-muted p-2">
                  <GitBranch className="h-5 w-5 text-accent" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-text-1">
                    Created by Composer
                  </p>
                  <p className="text-xs text-text-2 mt-0.5">
                    Workflow: <Link href={`/workflows/${transfer.composer.workflowId}`} className="text-accent hover:underline">{transfer.composer.workflowName}</Link>
                    {" "}&middot;{" "}
                    Step: <span className="font-mono">{transfer.composer.stepType}</span>
                  </p>
                </div>
                <Link
                  href={`/runs/${transfer.composer.runId}`}
                  className="rounded-[var(--radius-md)] border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-1 hover:bg-surface-raised transition-colors"
                >
                  View Run
                </Link>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Raw JSON */}
        <Card>
          <CardContent className="p-0">
            <button
              type="button"
              onClick={() => setShowRaw(!showRaw)}
              className="w-full flex items-center justify-between px-6 py-4 text-sm font-medium text-text-2 hover:text-text-1 transition-colors"
            >
              Raw API Response
              {showRaw ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showRaw && (
              <pre className="px-6 pb-4 text-xs text-text-2 font-mono overflow-x-auto max-h-96 overflow-y-auto">
                {JSON.stringify(transfer, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>

        <div className="pt-2">
          <Link href="/transfers" className="text-sm text-accent hover:underline">
            &larr; Back to transfers
          </Link>
        </div>
      </div>
    </>
  );
}
