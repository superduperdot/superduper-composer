"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, GitBranch } from "lucide-react";
import { type MockWorkflow } from "@/lib/mock-data";
import { timeAgo } from "@/lib/utils";

const statusVariant = {
  active: "success" as const,
  draft: "secondary" as const,
  paused: "warning" as const,
};

function WorkflowList({ workflows }: { workflows: MockWorkflow[] }) {
  if (workflows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <GitBranch className="h-10 w-10 text-text-3 mb-3" />
        <p className="text-sm font-medium text-text-2">No workflows yet</p>
        <p className="text-xs text-text-3 mt-1 max-w-xs">
          Create one from a template to automate your stablecoin operations.
        </p>
        <Button asChild className="mt-4" size="sm">
          <Link href="/workflows/new">Create Workflow</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {workflows.map((wf) => (
        <Link key={wf.id} href={`/workflows/${wf.id}`}>
          <Card className="transition-all duration-150 hover:bg-surface-raised/80 hover:shadow-[var(--shadow-md)] cursor-pointer">
            <CardContent className="flex items-center justify-between px-5 py-4">
              <div className="flex items-center gap-4">
                <div className="rounded-[var(--radius-md)] bg-accent-muted p-2">
                  <GitBranch className="h-4 w-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text-1">{wf.name}</p>
                  <p className="text-xs text-text-3 mt-0.5">{wf.triggerSummary}</p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div className="hidden sm:block">
                  <p className="text-xs text-text-3">
                    {wf.lastRunAt ? timeAgo(wf.lastRunAt) : "Never run"}
                  </p>
                  <p className="text-xs text-text-3">{wf.runCount} {wf.runCount === 1 ? "run" : "runs"}</p>
                </div>
                <Badge variant={statusVariant[wf.status]}>{wf.status}</Badge>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function WorkflowListSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i}>
          <CardContent className="flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-4">
              <div className="h-8 w-8 animate-pulse rounded-[var(--radius-md)] bg-surface-raised" />
              <div className="space-y-1.5">
                <div className="h-4 w-32 animate-pulse rounded bg-surface-raised" />
                <div className="h-3 w-48 animate-pulse rounded bg-surface-raised" />
              </div>
            </div>
            <div className="h-5 w-14 animate-pulse rounded bg-surface-raised" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<MockWorkflow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/workflows")
      .then((r) => r.ok ? r.json() : { workflows: [] })
      .then((d) => setWorkflows(d.workflows ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <Header
        title="Workflows"
        description="Build and manage your automation workflows."
        actions={
          <Button asChild>
            <Link href="/workflows/new">
              <Plus className="h-4 w-4" />
              New Workflow
            </Link>
          </Button>
        }
      />
      <div className="p-6 space-y-6">

        <Tabs defaultValue="all">
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="draft">Draft</TabsTrigger>
            <TabsTrigger value="paused">Paused</TabsTrigger>
          </TabsList>
          <TabsContent value="all">
            {loading ? <WorkflowListSkeleton /> : <WorkflowList workflows={workflows} />}
          </TabsContent>
          <TabsContent value="active">
            {loading ? <WorkflowListSkeleton /> : <WorkflowList workflows={workflows.filter((w) => w.status === "active")} />}
          </TabsContent>
          <TabsContent value="draft">
            {loading ? <WorkflowListSkeleton /> : <WorkflowList workflows={workflows.filter((w) => w.status === "draft")} />}
          </TabsContent>
          <TabsContent value="paused">
            {loading ? <WorkflowListSkeleton /> : <WorkflowList workflows={workflows.filter((w) => w.status === "paused")} />}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
