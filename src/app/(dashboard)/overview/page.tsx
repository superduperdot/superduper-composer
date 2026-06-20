"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/layout/header";
import { Activity, GitBranch, CheckCircle, Loader2, AlertCircle } from "lucide-react";
import { timeAgo } from "@/lib/utils";

interface Workflow {
  id: string;
  name: string;
  status: string;
  triggerSummary: string;
}

interface Run {
  id: string;
  workflowName: string;
  status: "running" | "completed" | "failed" | "pending";
  startedAt: string;
}

function StatSkeleton() {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-4 w-24 animate-pulse rounded bg-surface-raised" />
            <div className="h-7 w-12 animate-pulse rounded bg-surface-raised" />
          </div>
          <div className="h-10 w-10 animate-pulse rounded-[var(--radius-md)] bg-surface-raised" />
        </div>
      </CardContent>
    </Card>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center justify-between rounded-[var(--radius-md)] border border-border p-3">
          <div className="space-y-1.5">
            <div className="h-4 w-32 animate-pulse rounded bg-surface-raised" />
            <div className="h-3 w-16 animate-pulse rounded bg-surface-raised" />
          </div>
          <div className="h-5 w-16 animate-pulse rounded bg-surface-raised" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [wfRes, runsRes] = await Promise.all([
          fetch("/api/workflows"),
          fetch("/api/runs?limit=5"),
        ]);

        if (!wfRes.ok || !runsRes.ok) {
          throw new Error("Failed to load dashboard data");
        }

        const wfData = await wfRes.json();
        const runsData = await runsRes.json();

        setWorkflows(wfData.workflows ?? []);
        setRuns(runsData.runs ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const activeWorkflows = workflows.filter((w) => w.status === "active");
  const totalRuns = runs.length;
  const completedRuns = runs.filter((r) => r.status === "completed").length;
  const successRate = totalRuns > 0 ? Math.round((completedRuns / totalRuns) * 100) : 0;

  const statCards = [
    { label: "Active Workflows", value: activeWorkflows.length, icon: GitBranch, color: "text-accent" },
    { label: "Total Workflows", value: workflows.length, icon: Activity, color: "text-info" },
    { label: "Success Rate", value: totalRuns > 0 ? `${successRate}%` : "—", icon: CheckCircle, color: "text-success" },
    { label: "Recent Runs", value: totalRuns, icon: Activity, color: "text-warning" },
  ];

  if (error) {
    return (
      <>
        <Header title="Dashboard" description="Overview of your workflow operations." />
        <div className="p-6">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="h-10 w-10 text-error mb-3" />
              <p className="text-sm font-medium text-text-2">Failed to load dashboard</p>
              <p className="text-xs text-text-3 mt-1">{error}</p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Dashboard" description="Overview of your workflow operations." />
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? [1, 2, 3, 4].map((i) => <StatSkeleton key={i} />)
            : statCards.map((stat) => (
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
              {loading ? (
                <ListSkeleton />
              ) : runs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Activity className="h-8 w-8 text-text-3 mb-2" />
                  <p className="text-sm text-text-2">No runs yet</p>
                  <p className="text-xs text-text-3 mt-1">Runs will appear here once a workflow executes.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {runs.map((run) => (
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
              {loading ? (
                <ListSkeleton />
              ) : activeWorkflows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <GitBranch className="h-8 w-8 text-text-3 mb-2" />
                  <p className="text-sm text-text-2">No active workflows</p>
                  <p className="text-xs text-text-3 mt-1">Create a workflow from a template to get started.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeWorkflows.map((workflow) => (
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
