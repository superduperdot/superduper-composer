import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/layout/header";
import { getDashboardStats, getRuns, getWorkflows } from "@/lib/mock-data";
import { Activity, GitBranch, CheckCircle, Link as LinkIcon } from "lucide-react";
import { timeAgo } from "@/lib/utils";

export default async function DashboardPage() {
  const stats = await getDashboardStats();
  const recentRuns = (await getRuns()).slice(0, 5);
  const workflows = await getWorkflows();

  const statCards = [
    { label: "Active Workflows", value: stats.activeWorkflows, icon: GitBranch, color: "text-accent" },
    { label: "Total Runs (30d)", value: stats.totalRuns30d, icon: Activity, color: "text-info" },
    { label: "Success Rate", value: stats.totalRuns30d > 0 ? `${stats.successRate}%` : "—", icon: CheckCircle, color: "text-success" },
    { label: "Connections", value: stats.connections, icon: LinkIcon, color: "text-warning" },
  ];

  return (
    <>
      <Header title="Dashboard" />
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-text-2">{stat.label}</p>
                    <p className="mt-1 text-2xl font-semibold text-text-1">{stat.value}</p>
                  </div>
                  <div className={`rounded-[var(--radius-md)] bg-surface p-2.5 ${stat.color}`}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Runs</CardTitle>
            </CardHeader>
            <CardContent>
              {recentRuns.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Activity className="h-8 w-8 text-text-3 mb-2" />
                  <p className="text-sm text-text-2">No runs yet</p>
                  <p className="text-xs text-text-3 mt-1">Runs will appear here once a workflow executes.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentRuns.map((run) => (
                    <div key={run.id} className="flex items-center justify-between rounded-[var(--radius-md)] border border-border p-3">
                      <div>
                        <p className="text-sm font-medium text-text-1">{run.workflowName}</p>
                        <p className="text-xs text-text-3">{timeAgo(run.startedAt)}</p>
                      </div>
                      <Badge variant={run.status === "completed" ? "success" : run.status === "failed" ? "error" : "default"}>
                        {run.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active Workflows</CardTitle>
            </CardHeader>
            <CardContent>
              {workflows.filter((w) => w.status === "active").length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <GitBranch className="h-8 w-8 text-text-3 mb-2" />
                  <p className="text-sm text-text-2">No active workflows</p>
                  <p className="text-xs text-text-3 mt-1">Create a workflow from a template to get started.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {workflows.filter((w) => w.status === "active").map((workflow) => (
                    <div key={workflow.id} className="flex items-center justify-between rounded-[var(--radius-md)] border border-border p-3">
                      <div>
                        <p className="text-sm font-medium text-text-1">{workflow.name}</p>
                        <p className="text-xs text-text-3">{workflow.triggerSummary}</p>
                      </div>
                      <Badge variant="success">Active</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
