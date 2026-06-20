"use client";

import { useState, useCallback, useEffect, useMemo, use } from "react";
import { WorkflowHeader } from "@/components/composer/workflow-header";
import { StepPalette } from "@/components/composer/step-palette";
import { Canvas } from "@/components/composer/canvas";
import { StepConfig } from "@/components/composer/step-config";
import { RunDrawer } from "@/components/composer/run-drawer";
import type { MockStep } from "@/lib/mock-data";

import { generateId, cn } from "@/lib/utils";
import { bridgeUIDefinitionToEngine } from "@/lib/workflow/config-bridge";
import { validateWorkflow, type ValidationResult } from "@/lib/workflow/validate";
import { PanelLeft, PanelRight, X } from "lucide-react";

const defaultStepLabels: Record<string, { label: string; description: string }> = {
  WHEN:    { label: "New trigger",       description: "Configure when this workflow runs" },
  IF:      { label: "Check condition",   description: "Continue only if condition is met" },
  WAIT:    { label: "Wait",             description: "Pause before the next step" },
  SWAP:    { label: "Swap value",       description: "Convert between value types" },
  SEND:    { label: "Send transfer",    description: "Send funds to a destination" },
  SPLIT:   { label: "Split payment",    description: "Distribute across multiple destinations" },
  APPROVE: { label: "Request approval", description: "Wait for manual approval" },
  NOTIFY:  { label: "Send notification",description: "Notify via webhook or email" },
  LOG:     { label: "Log event",        description: "Record a log entry" },
};

interface WalletOption { id: string; name: string; chain: string; address?: string; braleAddressId?: string; connectionId?: string; addressType?: "internal" | "external"; transferTypes?: string[]; valueTypes?: string[] }
interface ConnectionOption { id: string; name: string; environment: string }
interface BankAccountOption { id: string; name: string; transferType: string; connectionId?: string }
interface DepositAccountOption { id: string; name: string; valueType: string; connectionId?: string }

export interface ComposerContext {
  connections: ConnectionOption[];
  wallets: WalletOption[];
  bankAccounts: BankAccountOption[];
  depositAccounts: DepositAccountOption[];
}

export default function WorkflowEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [name, setName] = useState("Untitled Workflow");
  const [status, setStatus] = useState<"active" | "draft" | "paused">("draft");
  const [steps, setSteps] = useState<MockStep[]>([]);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [runSteps, setRunSteps] = useState<Array<{ label: string; type: string; status: "completed" | "running" | "failed" | "pending"; duration?: string; output?: string }>>([]);
  const [ctx, setCtx] = useState<ComposerContext>({ connections: [], wallets: [], bankAccounts: [], depositAccounts: [] });

  // Load workflow and context data
  useEffect(() => {
    async function load() {
      const [wfRes, connRes, walletsRes, bankRes, depRes] = await Promise.all([
        fetch(`/api/workflows/${id}`).then((r) => r.ok ? r.json() : null).catch(() => null),
        fetch("/api/accounts").then((r) => r.ok ? r.json() : { connections: [] }).catch(() => ({ connections: [] })),
        fetch("/api/resources/wallets").then((r) => r.ok ? r.json() : { wallets: [] }).catch(() => ({ wallets: [] })),
        fetch("/api/resources/bank-accounts").then((r) => r.ok ? r.json() : { bankAccounts: [] }).catch(() => ({ bankAccounts: [] })),
        fetch("/api/resources/deposit-accounts").then((r) => r.ok ? r.json() : { depositAccounts: [] }).catch(() => ({ depositAccounts: [] })),
      ]);

      if (wfRes) {
        setName(wfRes.name || "Untitled Workflow");
        setStatus(wfRes.status || "draft");
        if (wfRes.uiSteps?.length) {
          setSteps(wfRes.uiSteps);
        } else if (wfRes.steps?.length) {
          setSteps(wfRes.steps);
        }
      }

      setCtx({
        connections: connRes.connections ?? [],
        wallets: (walletsRes.wallets ?? []).map((w: Record<string, unknown>) => ({
          ...w,
          addressType: w.addressType ?? "internal",
          transferTypes: w.transferTypes ?? [],
          valueTypes: w.valueTypes ?? [],
        })),
        bankAccounts: bankRes.bankAccounts ?? [],
        depositAccounts: depRes.depositAccounts ?? [],
      });
      setLoaded(true);
    }
    load();
  }, [id]);

  const selectedStep = steps.find((s) => s.id === selectedStepId) ?? null;

  const validation: ValidationResult = useMemo(
    () => validateWorkflow(steps, ctx.wallets),
    [steps, ctx.wallets],
  );

  const stepErrorMap = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const se of validation.stepErrors) m.set(se.stepId, se.errors);
    return m;
  }, [validation]);

  function buildTestPayload(): Record<string, unknown> {
    const whenStep = steps.find((s) => s.type === "WHEN");
    if (!whenStep) return { test: true, amount: "1.00" };

    const walletId = whenStep.config.walletId as string | undefined;
    const wallet = walletId ? ctx.wallets.find((w) => w.id === walletId) : undefined;
    const conn = whenStep.config.connectionId
      ? ctx.connections.find((c) => c.id === whenStep.config.connectionId)
      : undefined;

    const filterVt = whenStep.config.filterValueType as string | undefined;
    let valueType = filterVt || "USDC";
    if (conn?.environment === "testnet" && (!filterVt || filterVt === "USDC")) {
      valueType = "SBC";
    }

    const transferType = wallet?.transferTypes?.[0] ?? wallet?.chain ?? "solana_devnet";

    return { test: true, amount: "1.00", value_type: valueType, transfer_type: transferType };
  }

  const handleAddStep = useCallback((type: MockStep["type"]) => {
    const defaults = defaultStepLabels[type];
    const newStep: MockStep = {
      id: generateId(),
      type,
      label: defaults.label,
      description: defaults.description,
      config: {},
    };
    setSteps((prev) => [...prev, newStep]);
    setSelectedStepId(newStep.id);
  }, []);

  const handleAddStepAt = useCallback((index: number) => {
    const newStep: MockStep = {
      id: generateId(),
      type: "SEND",
      label: "New step",
      description: "Configure this step",
      config: {},
    };
    setSteps((prev) => {
      const next = [...prev];
      next.splice(index, 0, newStep);
      return next;
    });
    setSelectedStepId(newStep.id);
  }, []);

  const handleDeleteStep = useCallback((stepId: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== stepId));
    setSelectedStepId((prev) => prev === stepId ? null : prev);
  }, []);

  const handleMoveStep = useCallback((stepId: string, direction: "up" | "down") => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === stepId);
      if (idx < 0) return prev;
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }, []);

  const handleUpdateStep = useCallback((stepId: string, updates: Partial<MockStep>) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === stepId ? { ...s, ...updates, config: { ...s.config, ...updates.config } } : s)),
    );
  }, []);

  const handleUpdateStepConfig = useCallback((stepId: string, config: Record<string, unknown>) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === stepId ? { ...s, config: { ...s.config, ...config } } : s)),
    );
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const uiSteps = steps.map((s) => ({
        id: s.id,
        type: s.type,
        label: s.label,
        description: s.description,
        config: s.config,
      }));
      const { trigger, steps: engineSteps } = bridgeUIDefinitionToEngine(uiSteps, ctx.wallets);

      await fetch(`/api/workflows/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          status,
          uiSteps,
          definition: {
            version: 1,
            trigger: trigger ?? { type: "manual.run" },
            steps: engineSteps,
            guardrails: {},
          },
        }),
      });
    } finally {
      setSaving(false);
    }
  }, [id, name, status, steps, ctx.wallets]);

  const handleTest = useCallback(async () => {
    if (!validation.valid) {
      setActivateError(
        `Fix ${validation.stepErrors.length} step error(s) before testing: ${validation.stepErrors.map((e) => e.errors[0]).join("; ")}`,
      );
      return;
    }
    await handleSave();

    setIsRunning(true);
    setRunSteps(
      steps.map((s) => ({
        label: s.label,
        type: s.type,
        status: "pending" as const,
      })),
    );

    setRunSteps((prev) =>
      prev.map((rs, idx) =>
        idx === 0 ? { ...rs, status: "running" as const } : rs,
      ),
    );

    try {
      const res = await fetch(`/api/workflows/${id}/test-run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ triggerPayload: buildTestPayload() }),
      });
      const data = await res.json();

      if (data.ok) {
        setRunSteps((prev) =>
          prev.map((rs) => ({
            ...rs,
            status: "completed" as const,
            duration: "—",
          })),
        );
      } else {
        setRunSteps((prev) =>
          prev.map((rs, idx) =>
            idx === 0
              ? { ...rs, status: "failed" as const, output: data.error ?? "Unknown error" }
              : rs,
          ),
        );
      }
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "Network error";
      setRunSteps((prev) =>
        prev.map((rs, idx) =>
          idx === 0
            ? { ...rs, status: "failed" as const, output: errMsg }
            : rs,
        ),
      );
    } finally {
      setIsRunning(false);
    }
  }, [id, steps, handleSave, validation]);

  const [activateError, setActivateError] = useState<string | null>(null);
  const [activateSuccess, setActivateSuccess] = useState<string | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  const handleActivate = useCallback(async () => {
    if (!validation.valid) {
      setActivateError(
        `Fix ${validation.stepErrors.length} step error(s) before activating: ${validation.stepErrors.map((e) => e.errors[0]).join("; ")}`,
      );
      return;
    }
    setSaving(true);
    setActivateError(null);
    setActivateSuccess(null);
    try {
      await handleSave();

      const res = await fetch(`/api/workflows/${id}/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      const data = await res.json();

      if (!res.ok) {
        setActivateError(data.error ?? "Activation failed");
        return;
      }

      setStatus("active");
      setActivateSuccess(data.message ?? "Workflow activated!");
    } catch (e) {
      setActivateError(e instanceof Error ? e.message : "Activation failed");
    } finally {
      setSaving(false);
    }
  }, [id, name, steps, handleSave]);

  if (!loaded) {
    return (
      <div className="flex h-screen items-center justify-center" role="status" aria-busy={true} aria-label="Loading workflow">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <WorkflowHeader
        name={name}
        status={status}
        saving={saving}
        onNameChange={setName}
        onSave={handleSave}
        onTest={handleTest}
        onActivate={handleActivate}
        validation={validation}
      />

      <div className="flex flex-1 overflow-hidden relative">
        {/* Mobile toggle buttons */}
        <div className="absolute top-2 left-2 z-20 flex gap-1 lg:hidden">
          <button
            type="button"
            onClick={() => { setShowPalette(!showPalette); setShowConfig(false); }}
            className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-surface-raised border border-border text-text-2 hover:text-text-1"
            aria-label={showPalette ? "Hide step palette" : "Show step palette"}
          >
            {showPalette ? <X className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => { setShowConfig(!showConfig); setShowPalette(false); }}
            className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-surface-raised border border-border text-text-2 hover:text-text-1"
            aria-label={showConfig ? "Hide step config" : "Show step config"}
          >
            {showConfig ? <X className="h-4 w-4" /> : <PanelRight className="h-4 w-4" />}
          </button>
        </div>

        {/* Palette — always visible on lg+, toggleable overlay on mobile */}
        <div className={cn(
          "w-48 shrink-0 bg-surface z-10",
          "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:border-r max-lg:border-border max-lg:shadow-lg",
          showPalette ? "max-lg:block" : "max-lg:hidden",
        )}>
          <StepPalette onAddStep={(type) => { handleAddStep(type as MockStep["type"]); setShowPalette(false); }} />
        </div>

        {/* Canvas — always takes remaining space */}
        <div className="flex-1 bg-bg overflow-hidden">
          <Canvas
            steps={steps}
            selectedStepId={selectedStepId}
            onSelectStep={(id) => { setSelectedStepId(id); setShowConfig(true); setShowPalette(false); }}
            onAddStepAt={handleAddStepAt}
            onDeleteStep={handleDeleteStep}
            onMoveStep={handleMoveStep}
            stepErrors={stepErrorMap}
          />
        </div>

        {/* Config — always visible on lg+, toggleable overlay on mobile */}
        <div className={cn(
          "w-72 shrink-0 bg-surface z-10",
          "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:border-l max-lg:border-border max-lg:shadow-lg",
          showConfig ? "max-lg:block" : "max-lg:hidden",
        )}>
          <StepConfig
            step={selectedStep}
            allSteps={steps}
            stepIndex={selectedStep ? steps.findIndex((s) => s.id === selectedStep.id) : -1}
            onUpdate={handleUpdateStepConfig}
            onUpdateStep={handleUpdateStep}
            context={ctx}
            validationErrors={selectedStep ? stepErrorMap.get(selectedStep.id) : undefined}
          />
        </div>
      </div>

      {activateError && (
        <div className="border-t border-error/30 bg-error/10 px-4 py-2 flex items-center justify-between">
          <p className="text-sm text-error" role="alert">{activateError}</p>
          <button type="button" onClick={() => setActivateError(null)} className="text-xs text-error/70 hover:text-error">Dismiss</button>
        </div>
      )}
      {activateSuccess && (
        <div className="border-t border-success/30 bg-success/10 px-4 py-2 flex items-center justify-between">
          <p className="text-sm text-success">{activateSuccess}</p>
          <button type="button" onClick={() => setActivateSuccess(null)} className="text-xs text-success/70 hover:text-success">Dismiss</button>
        </div>
      )}

      <RunDrawer isRunning={isRunning} steps={runSteps} />
    </div>
  );
}
