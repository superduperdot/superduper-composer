"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Save, Play, Rocket, Loader2, ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import Link from "next/link";
import type { ValidationResult } from "@/lib/workflow/validate";

interface WorkflowHeaderProps {
  name: string;
  status: "active" | "draft" | "paused";
  saving?: boolean;
  onNameChange: (name: string) => void;
  onSave: () => void;
  onTest: () => void;
  onActivate: () => void;
  validation?: ValidationResult;
}

const statusVariant = {
  active: "success" as const,
  draft: "secondary" as const,
  paused: "warning" as const,
};

export function WorkflowHeader({
  name,
  status,
  saving,
  onNameChange,
  onSave,
  onTest,
  onActivate,
  validation,
}: WorkflowHeaderProps) {
  const errorCount = (validation?.stepErrors.length ?? 0) + (validation?.globalErrors.length ?? 0);
  const isReady = validation?.valid ?? true;

  return (
    <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
      <div className="flex items-center gap-3">
        <Link href="/workflows" className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] hover:bg-surface-raised transition-colors">
          <ArrowLeft className="h-4 w-4 text-text-2" />
        </Link>
        <Input
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          className="h-8 w-64 border-transparent bg-transparent px-2 text-sm font-semibold text-text-1 hover:border-border focus:border-border"
        />
        <Badge variant={statusVariant[status]}>{status}</Badge>
        {validation && (
          isReady ? (
            <span className="flex items-center gap-1 text-success text-xs" title="All steps configured">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Ready
            </span>
          ) : (
            <span className="flex items-center gap-1 text-warning text-xs" title={`${errorCount} issue(s) to fix`}>
              <AlertTriangle className="h-3.5 w-3.5" />
              {errorCount} issue{errorCount !== 1 ? "s" : ""}
            </span>
          )
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={onSave} disabled={saving}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {saving ? "Saving..." : "Save"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onTest}
          disabled={!isReady}
          title={isReady ? "Run a test execution" : `Fix ${errorCount} issue(s) before testing`}
        >
          <Play className="h-3.5 w-3.5" />
          Test
        </Button>
        {status === "draft" && (
          <Button
            size="sm"
            onClick={onActivate}
            disabled={!isReady}
            title={isReady ? "Activate this workflow" : `Fix ${errorCount} issue(s) before activating`}
          >
            <Rocket className="h-3.5 w-3.5" />
            Activate
          </Button>
        )}
      </div>
    </div>
  );
}
