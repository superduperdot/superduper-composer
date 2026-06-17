import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getRuns } from "@/lib/mock-data";
import { Activity } from "lucide-react";
import { timeAgo } from "@/lib/utils";

const statusVariant = {
  completed: "success" as const,
  running: "default" as const,
  failed: "error" as const,
  pending: "secondary" as const,
};

export default async function AllRunsPage() {
  const runs = await getRuns();

  return (
    <>
      <Header title="Runs" />
      <div className="p-6 space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-text-1">All Runs</h2>
          <p className="text-sm text-text-2 mt-1">Execution history across all workflows.</p>
        </div>

        {runs.length === 0 ? (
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
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-medium text-text-2">Run ID</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Workflow</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Status</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Trigger</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Started</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Duration</th>
                    <th className="px-4 py-3 text-left font-medium text-text-2">Error</th>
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
                      <td className="px-4 py-3 font-mono text-xs text-text-3">{run.duration ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-error">{run.error ?? "—"}</td>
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
