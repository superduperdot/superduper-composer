"use client";

import { type StepType, stepMeta } from "./step-card";

const paletteItems: { type: StepType; label: string }[] = [
  { type: "WHEN",    label: "Trigger" },
  { type: "IF",      label: "Condition" },
  { type: "WAIT",    label: "Wait" },
  { type: "SWAP",    label: "Swap" },
  { type: "SEND",    label: "Send" },
  { type: "SPLIT",   label: "Split" },
  { type: "APPROVE", label: "Approval" },
  { type: "NOTIFY",  label: "Notify" },
  { type: "LOG",     label: "Log" },
];

interface StepPaletteProps {
  onAddStep: (type: StepType) => void;
}

export function StepPalette({ onAddStep }: StepPaletteProps) {
  return (
    <div className="flex h-full flex-col border-r border-border bg-surface">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-text-1">Steps</h3>
        <p className="text-xs text-text-3 mt-0.5">Click to add to workflow</p>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {paletteItems.map((item) => {
          const meta = stepMeta[item.type];
          const Icon = meta.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onAddStep(item.type)}
              className="flex w-full items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors hover:bg-surface-raised group"
            >
              <div className={`rounded-[var(--radius-sm)] p-1.5 ${meta.color} bg-surface-raised group-hover:bg-surface`}>
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="text-sm font-medium text-text-1">{item.label}</p>
                <p className="text-[10px] uppercase tracking-wider text-text-3">{item.type}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
