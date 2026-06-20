"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, AlertCircle } from "lucide-react";
import { timeAgo } from "@/lib/utils";

interface Run {
  id: string;
  workflowName: string;
  status: "running" | "completed" | "failed" | "pending";
  triggerType: string;
  startedAt: string;
  duration: string | null;
  error: string | null;
}

const statusVariant = {
  completed: "success" as const,
  running: "default" as const,
  failed: "error" as const,
  pending: "secondary" as const,
};

function TableSkeleton() {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              {["Run ID", "Workflow", "Status", "Trigger", "Started", "Duration", "Error"].map((h) => (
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

export default function AllRunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/runs");
        if (!res.ok) throw new Error("Failed to load runs");
        const data = await res.json();
        setRuns(data.runs ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load runs");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <>
      <Header title="Runs" description="Execution history across all workflows." />
      <div className="p-6 space-y-6">

        {error ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">Failed to load runs</p>
              <p className="text-xs text-text-3 mt-1">{error}</p>
            </CardContent>
          </Card>
        ) : loading ? (
          <TableSkeleton />
        ) : runs.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Activity className="h-10 w-10 text-text-3 mb-3" />
              <p className="text-sm font-medium text-text-2">No runs yet</p>
              <p className="text-xs text-text-3 mt-1">
                Runs will appear here once any workflow executes.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Workflow execution runs</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Run ID</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Workflow</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Status</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Trigger</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Started</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Duration</th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-text-2">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <tr key={run.id} className="border-b border-border last:border-0 hover:bg-surface-raised/50 transition-colors">
                      <td className="px-4 py-3">
                        <Link href={`/runs/${run.id}`} className="font-mono text-xs text-accent hover:underline">
                          {run.id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-text-1">{run.workflowName}</td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant[run.status]}>{run.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-2">{run.triggerType}</td>
                      <td className="px-4 py-3 text-text-2">{timeAgo(run.startedAt)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-text-3">{run.duration ?? ""}</td>
                      <td className="px-4 py-3 text-xs text-error max-w-[200px] truncate">{run.error ?? ""}</td>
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
