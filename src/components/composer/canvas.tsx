"use client";

import { Plus, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import { StepCard, type StepType } from "./step-card";
import type { MockStep } from "@/lib/mock-data";

interface CanvasProps {
  steps: MockStep[];
  selectedStepId: string | null;
  onSelectStep: (id: string) => void;
  onAddStepAt: (index: number) => void;
  onDeleteStep: (id: string) => void;
  onMoveStep: (id: string, direction: "up" | "down") => void;
  stepErrors?: Map<string, string[]>;
}

function AddStepButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex flex-col items-center">
      <div className="h-6 w-px bg-border" />
      <button
        type="button"
        onClick={onClick}
        className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-text-3 text-text-3 transition-colors hover:border-accent hover:text-accent hover:bg-accent-muted"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      <div className="h-6 w-px bg-border" />
    </div>
  );
}

export function Canvas({ steps, selectedStepId, onSelectStep, onAddStepAt, onDeleteStep, onMoveStep, stepErrors }: CanvasProps) {
  if (steps.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center max-w-sm">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-accent/40 bg-accent-muted">
            <Plus className="h-8 w-8 text-accent" />
          </div>
          <p className="text-base font-semibold text-text-1">Build your workflow</p>
          <p className="text-sm text-text-2 mt-2 leading-relaxed">
            Add a <strong className="text-blue-400">Trigger</strong> to define when this workflow runs,
            then add <strong className="text-accent">Actions</strong> like Send, Swap, or Split to
            define what happens.
          </p>
          <p className="text-xs text-text-3 mt-3">
            Use the palette on the left to add steps.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center overflow-y-auto py-8 px-4">
      <div className="w-full max-w-md space-y-0">
        {steps.map((step, index) => (
          <div key={step.id} className="flex flex-col items-center group/step">
            {index > 0 && (
              <AddStepButton onClick={() => onAddStepAt(index)} />
            )}
            <div className="w-full relative">
              <StepCard
                type={step.type as StepType}
                label={step.label}
                description={step.description}
                selected={selectedStepId === step.id}
                onClick={() => onSelectStep(step.id)}
                stepNumber={index + 1}
                errors={stepErrors?.get(step.id)}
              />
              {/* Step actions — visible on hover, positioned inside the card's top-right */}
              <div className="absolute right-2 top-2 opacity-0 group-hover/step:opacity-100 focus-within:opacity-100 transition-opacity flex gap-0.5">
                {index > 0 && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onMoveStep(step.id, "up"); }}
                    className="flex h-6 w-6 items-center justify-center rounded text-text-3 hover:text-text-1 hover:bg-surface-raised/80 transition-colors"
                    aria-label="Move step up"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                )}
                {index < steps.length - 1 && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onMoveStep(step.id, "down"); }}
                    className="flex h-6 w-6 items-center justify-center rounded text-text-3 hover:text-text-1 hover:bg-surface-raised/80 transition-colors"
                    aria-label="Move step down"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onDeleteStep(step.id); }}
                  className="flex h-6 w-6 items-center justify-center rounded text-text-3 hover:text-error hover:bg-error/10 transition-colors"
                  aria-label="Delete step"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
        <div className="flex flex-col items-center">
          <AddStepButton onClick={() => onAddStepAt(steps.length)} />
        </div>
      </div>
    </div>
  );
}
