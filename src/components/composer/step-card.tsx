"use client";

import { cn } from "@/lib/utils";
import {
  Zap,
  GitBranch,
  Clock,
  ArrowRightLeft,
  Send,
  Split,
  ShieldCheck,
  BellRing,
  FileText,
  AlertCircle,
} from "lucide-react";

export type StepType = "WHEN" | "IF" | "WAIT" | "SWAP" | "SEND" | "SPLIT" | "APPROVE" | "NOTIFY" | "LOG" | (string & {});

const stepMeta: Record<string, { icon: React.ComponentType<{ className?: string }>; color: string; bg: string; label: string }> = {
  WHEN:    { icon: Zap,            color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/20",    label: "Trigger" },
  IF:      { icon: GitBranch,      color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", label: "Condition" },
  WAIT:    { icon: Clock,          color: "text-text-3",     bg: "bg-surface border-border",              label: "Wait" },
  SWAP:    { icon: ArrowRightLeft, color: "text-accent",     bg: "bg-accent-muted border-accent/20",      label: "Swap" },
  SEND:    { icon: Send,           color: "text-accent",     bg: "bg-accent-muted border-accent/20",      label: "Send" },
  SPLIT:   { icon: Split,          color: "text-accent",     bg: "bg-accent-muted border-accent/20",      label: "Split" },
  APPROVE: { icon: ShieldCheck,    color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20",  label: "Approval" },
  NOTIFY:  { icon: BellRing,       color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/20",  label: "Notify" },
  LOG:     { icon: FileText,       color: "text-text-3",     bg: "bg-surface border-border",               label: "Log" },
  // Engine-level step type aliases
  "noop.log":        { icon: FileText,       color: "text-text-3",     bg: "bg-surface border-border",               label: "Log" },
  "condition":       { icon: GitBranch,      color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", label: "Condition" },
  "brale.transfer":  { icon: Send,           color: "text-accent",     bg: "bg-accent-muted border-accent/20",      label: "Transfer" },
  "brale.swap":      { icon: ArrowRightLeft, color: "text-accent",     bg: "bg-accent-muted border-accent/20",      label: "Swap" },
  "wait":            { icon: Clock,          color: "text-text-3",     bg: "bg-surface border-border",              label: "Wait" },
  "notify.webhook":  { icon: BellRing,       color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/20",  label: "Notify" },
};

const fallbackMeta = { icon: Zap, color: "text-text-3", bg: "bg-surface border-border", label: "Step" };

interface StepCardProps {
  type: StepType;
  label: string;
  description: string;
  selected?: boolean;
  onClick?: () => void;
  stepNumber?: number;
  errors?: string[];
}

export function StepCard({ type, label, description, selected, onClick, stepNumber, errors }: StepCardProps) {
  const meta = stepMeta[type] ?? fallbackMeta;
  const Icon = meta.icon;
  const hasErrors = errors && errors.length > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-[var(--radius-lg)] border p-4 text-left transition-all duration-150",
        meta.bg,
        hasErrors && "border-error/40",
        selected
          ? "ring-2 ring-accent shadow-[var(--shadow-md)]"
          : "hover:shadow-[var(--shadow-sm)] hover:brightness-110",
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn("mt-0.5 rounded-[var(--radius-sm)] p-1.5", meta.color)}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {stepNumber != null && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-surface text-[9px] font-bold text-text-3 border border-border">
                {stepNumber}
              </span>
            )}
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-3">
              {meta.label}
            </span>
            {hasErrors && (
              <span className="flex items-center gap-0.5 text-error" title={errors.join("\n")}>
                <AlertCircle className="h-3 w-3" />
                <span className="text-[10px] font-medium">{errors.length}</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm font-medium text-text-1">{label}</p>
          <p className="mt-0.5 text-xs text-text-2 leading-relaxed">{description}</p>
        </div>
      </div>
    </button>
  );
}

export { stepMeta };
