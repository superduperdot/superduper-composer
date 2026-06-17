"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mockTemplates } from "@/lib/mock-data";
import { ArrowRight, Plus, Loader2 } from "lucide-react";

export default function NewWorkflowPage() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  async function handleCreateBlank() {
    setCreating(true);
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Untitled Workflow" }),
      });
      if (!res.ok) throw new Error("Failed to create workflow");
      const { id } = await res.json();
      router.push(`/workflows/${id}`);
    } catch {
      setCreating(false);
    }
  }

  async function handleUseTemplate(templateId: string, templateName: string) {
    setCreating(true);
    const tpl = mockTemplates.find((t) => t.id === templateId);
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: templateName,
          description: tpl?.description ?? "",
          definition: {
            version: 1,
            trigger: null,
            steps: tpl?.steps.map((s) => ({
              id: s.id,
              type: s.type.toLowerCase(),
              label: s.label,
              description: s.description,
            })) ?? [],
            guardrails: {},
          },
        }),
      });
      if (!res.ok) throw new Error("Failed to create workflow");
      const { id } = await res.json();
      router.push(`/workflows/${id}`);
    } catch {
      setCreating(false);
    }
  }

  const templates = mockTemplates;

  return (
    <>
      <Header title="New Workflow" />
      <div className="p-6 space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-text-1">Create a Workflow</h2>
          <p className="text-sm text-text-2 mt-1">
            Start from scratch or pick a template to customize.
          </p>
        </div>

        {/* Start from scratch hero */}
        <Card className="border-accent/30 bg-gradient-to-br from-accent/5 to-transparent">
          <CardContent className="flex items-center justify-between p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-accent/40 bg-accent-muted">
                <Plus className="h-5 w-5 text-accent" />
              </div>
              <div>
                <p className="text-base font-semibold text-text-1">Start from Scratch</p>
                <p className="text-sm text-text-2 mt-0.5">
                  Build your own workflow by adding triggers and actions step by step.
                </p>
              </div>
            </div>
            <Button onClick={handleCreateBlank} disabled={creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create Blank Workflow
            </Button>
          </CardContent>
        </Card>

        {/* Template grid */}
        <div>
          <h3 className="text-sm font-semibold text-text-2 uppercase tracking-wider mb-3">
            Or start from a template
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((tpl) => (
              <Card key={tpl.id} className="flex flex-col transition-colors hover:border-accent/30">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary">{tpl.category}</Badge>
                    <span className="text-xs text-text-3">{tpl.triggerType}</span>
                  </div>
                  <CardTitle className="mt-2">{tpl.name}</CardTitle>
                  <CardDescription>{tpl.description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto">
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {tpl.steps.map((step) => (
                      <span
                        key={step.id}
                        className="inline-flex items-center rounded-[var(--radius-sm)] bg-surface px-2 py-0.5 text-xs text-text-3"
                      >
                        {step.type}
                      </span>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={creating}
                    onClick={() => handleUseTemplate(tpl.id, tpl.name)}
                  >
                    Use Template
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
