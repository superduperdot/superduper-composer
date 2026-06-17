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
    <div className="space-y-2">
      {workflows.map((wf) => (
        <Link key={wf.id} href={`/workflows/${wf.id}`}>
          <Card className="transition-colors hover:bg-surface-raised/80 cursor-pointer">
            <CardContent className="flex items-center justify-between p-4">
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
                  <p className="text-xs text-text-3">{wf.runCount} runs</p>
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

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<MockWorkflow[]>([]);

  useEffect(() => {
    const token = document.cookie.match(/session=([a-f0-9]+)/)?.[1];
    fetch("/api/workflows", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.ok ? r.json() : { workflows: [] })
      .then((d) => setWorkflows(d.workflows ?? []))
      .catch(() => {});
  }, []);

  return (
    <>
      <Header title="Workflows" />
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-text-1">Workflows</h2>
            <p className="text-sm text-text-2 mt-1">Build and manage your automation workflows.</p>
          </div>
          <Button asChild>
            <Link href="/workflows/new">
              <Plus className="h-4 w-4" />
              New Workflow
            </Link>
          </Button>
        </div>

        <Tabs defaultValue="all">
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="draft">Draft</TabsTrigger>
            <TabsTrigger value="paused">Paused</TabsTrigger>
          </TabsList>
          <TabsContent value="all">
            <WorkflowList workflows={workflows} />
          </TabsContent>
          <TabsContent value="active">
            <WorkflowList workflows={workflows.filter((w) => w.status === "active")} />
          </TabsContent>
          <TabsContent value="draft">
            <WorkflowList workflows={workflows.filter((w) => w.status === "draft")} />
          </TabsContent>
          <TabsContent value="paused">
            <WorkflowList workflows={workflows.filter((w) => w.status === "paused")} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
