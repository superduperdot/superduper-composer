"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronUp, ChevronDown, CheckCircle, Loader2, XCircle } from "lucide-react";

interface RunStep {
  label: string;
  type: string;
  status: "completed" | "running" | "failed" | "pending";
  duration?: string;
  output?: string;
}

interface RunDrawerProps {
  isRunning: boolean;
  steps: RunStep[];
}

const stepStatusIcon = {
  completed: <CheckCircle className="h-3.5 w-3.5 text-success" />,
  running: <Loader2 className="h-3.5 w-3.5 text-accent animate-spin" />,
  failed: <XCircle className="h-3.5 w-3.5 text-error" />,
  pending: <div className="h-3.5 w-3.5 rounded-full border border-text-3" />,
};

export function RunDrawer({ isRunning, steps }: RunDrawerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!isRunning && steps.length === 0) return null;

  return (
    <div
      className={cn(
        "border-t border-border bg-surface transition-all duration-200",
        expanded ? "h-64" : "h-10",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex h-10 w-full items-center justify-between px-4 text-sm hover:bg-surface-raised transition-colors"
        aria-expanded={expanded}
        aria-label={expanded ? "Collapse test run details" : "Expand test run details"}
      >
        <div className="flex items-center gap-2">
          {isRunning && <Loader2 className="h-3.5 w-3.5 text-accent animate-spin" />}
          <span className="font-medium text-text-1">
            {isRunning ? "Test Run in Progress..." : "Test Run Complete"}
          </span>
          {!isRunning && steps.length > 0 && (
            <Badge
              variant={steps.some((s) => s.status === "failed") ? "error" : "success"}
              className="text-[10px]"
            >
              {steps.some((s) => s.status === "failed") ? "Failed" : "Passed"}
            </Badge>
          )}
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-text-3" />
        ) : (
          <ChevronUp className="h-4 w-4 text-text-3" />
        )}
      </button>

      {expanded && (
        <div className="h-[calc(100%-2.5rem)] overflow-y-auto px-4 pb-4">
          <div className="space-y-2">
            {steps.map((step, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-[var(--radius-md)] border border-border p-2.5"
              >
                {stepStatusIcon[step.status]}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-text-1">{step.label}</span>
                    <span className="text-[10px] uppercase text-text-3">{step.type}</span>
                  </div>
                  {step.output && (
                    <p className="mt-0.5 text-xs text-text-3 truncate">{step.output}</p>
                  )}
                </div>
                {step.duration && (
                  <span className="text-[10px] text-text-3 tabular-nums">{step.duration}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
