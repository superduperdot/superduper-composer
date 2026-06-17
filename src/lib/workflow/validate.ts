/**
 * Workflow validation: checks that every step has the required configuration
 * to execute successfully against the Brale API.
 *
 * Called at save/test/activate time to prevent runtime failures.
 */

import type { MockStep } from "@/lib/mock-data";
import type { WorkflowDefinition } from "./types";
import { computeInheritedFields, type InheritedFields } from "./inherit";

export interface StepError {
  stepId: string;
  stepLabel: string;
  errors: string[];
}

export interface ValidationResult {
  valid: boolean;
  stepErrors: StepError[];
  globalErrors: string[];
}

interface WalletLookup {
  id: string;
  name: string;
  chain: string;
  connectionId?: string;
  transferTypes?: string[];
}

const ACTION_TYPES = new Set(["SEND", "SWAP", "SPLIT"]);

export function validateWorkflow(
  steps: MockStep[],
  wallets: WalletLookup[],
): ValidationResult {
  const stepErrors: StepError[] = [];
  const globalErrors: string[] = [];

  if (steps.length === 0) {
    globalErrors.push("Workflow has no steps. Add at least a trigger and one action.");
    return { valid: false, stepErrors, globalErrors };
  }

  const whenStep = steps.find((s) => s.type === "WHEN");
  if (!whenStep) {
    globalErrors.push("Workflow needs a WHEN trigger step to define when it runs.");
  }

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const errors: string[] = [];
    const inherited = computeInheritedFields(steps, i, wallets);

    switch (step.type) {
      case "WHEN":
        validateTrigger(step, errors);
        break;
      case "SEND":
        validateSend(step, inherited as InheritedFields, errors);
        break;
      case "SWAP":
        validateSwap(step, inherited as InheritedFields, errors);
        break;
      case "SPLIT":
        validateSplit(step, inherited as InheritedFields, errors);
        break;
      case "IF":
        validateCondition(step, errors);
        break;
      case "WAIT":
        validateWait(step, errors);
        break;
      case "APPROVE":
        break;
      case "NOTIFY":
        validateNotify(step, errors);
        break;
      case "LOG":
        break;
    }

    if (errors.length > 0) {
      stepErrors.push({ stepId: step.id, stepLabel: step.label, errors });
    }
  }

  const valid = stepErrors.length === 0 && globalErrors.length === 0;
  return { valid, stepErrors, globalErrors };
}

function hasValue(val: unknown): boolean {
  return val != null && val !== "" && val !== undefined;
}

function effectiveField(stepConfig: Record<string, unknown>, field: string, inherited: InheritedFields): unknown {
  return stepConfig[field] || (inherited as Record<string, unknown>)[field];
}

function validateTrigger(step: MockStep, errors: string[]) {
  const cfg = step.config;
  if (!hasValue(cfg.triggerType)) {
    errors.push("Select a trigger type.");
    return;
  }

  const tt = cfg.triggerType as string;

  if (tt === "wallet_received") {
    if (!hasValue(cfg.connectionId)) errors.push("Select a connection for the trigger.");
    if (!hasValue(cfg.walletId)) errors.push("Select a wallet to watch.");
  }

  if (tt === "deposit") {
    if (!hasValue(cfg.connectionId)) errors.push("Select a connection for the trigger.");
    if (!hasValue(cfg.depositAccountId)) errors.push("Select a deposit account.");
  }

  if (tt === "schedule") {
    if (!hasValue(cfg.cron)) errors.push("Enter a cron expression.");
  }
}

function validateSend(step: MockStep, inherited: InheritedFields, errors: string[]) {
  const cfg = step.config;

  if (!effectiveField(cfg, "connectionId", inherited)) {
    errors.push("Select a connection.");
  }
  if (!effectiveField(cfg, "sourceWalletId", inherited)) {
    errors.push("Select a source wallet.");
  }

  const destType = (cfg.destinationType as string) ?? "wallet";
  if (destType === "wallet" && !hasValue(cfg.destinationWalletId)) {
    errors.push("Select a destination wallet.");
  }
  if (destType === "bank" && !hasValue(cfg.bankAccountId)) {
    errors.push("Select a bank account.");
  }
  if (destType === "external" && !hasValue(cfg.externalAddress)) {
    errors.push("Enter an external address.");
  }

  if (!effectiveField(cfg, "transferType", inherited) && !effectiveField(cfg, "sourceTransferType", inherited)) {
    errors.push("Select a source transfer type (chain).");
  }

  const amount = parseFloat(String(cfg.amount ?? ""));
  if (!amount || amount <= 0) {
    errors.push("Enter an amount greater than 0.");
  }
}

function validateSwap(step: MockStep, inherited: InheritedFields, errors: string[]) {
  const cfg = step.config;

  if (!effectiveField(cfg, "connectionId", inherited)) {
    errors.push("Select a connection.");
  }
  if (!effectiveField(cfg, "sourceWalletId", inherited)) {
    errors.push("Select a source wallet.");
  }
  if (!effectiveField(cfg, "transferType", inherited)) {
    errors.push("Select a source transfer type (chain).");
  }

  if (!hasValue(cfg.toValueType)) {
    errors.push("Select a target value type to swap to.");
  }

  const srcVt = (cfg.valueType as string) || (inherited.valueType as string) || "";
  const dstVt = (cfg.toValueType as string) || "";
  if (srcVt && dstVt && srcVt === dstVt) {
    const srcTt = (cfg.transferType as string) || (inherited.transferType as string) || "";
    const dstTt = (cfg.toTransferType as string) || "";
    if (!dstTt || dstTt === srcTt) {
      errors.push("Source and destination must differ — change value type or transfer type.");
    }
  }

  const amount = parseFloat(String(cfg.amount ?? ""));
  if (!amount || amount <= 0) {
    errors.push("Enter an amount greater than 0.");
  }
}

function validateSplit(step: MockStep, inherited: InheritedFields, errors: string[]) {
  const cfg = step.config;

  if (!effectiveField(cfg, "connectionId", inherited)) {
    errors.push("Select a connection.");
  }
  if (!effectiveField(cfg, "sourceWalletId", inherited)) {
    errors.push("Select a source wallet.");
  }

  const splits = cfg.splits as Array<Record<string, unknown>> | undefined;
  if (!splits || splits.length === 0) {
    errors.push("Add at least one split destination.");
    return;
  }

  let totalPct = 0;
  for (let i = 0; i < splits.length; i++) {
    const s = splits[i];
    const pct = Number(s.percentage ?? 0);
    if (pct <= 0) {
      errors.push(`Split ${i + 1}: percentage must be greater than 0.`);
    }
    totalPct += pct;

    if (!s.destinationWalletId && !s.destinationBankAccountId) {
      errors.push(`Split ${i + 1} "${s.label || "Untitled"}": select a destination.`);
    }
  }

  if (Math.abs(totalPct - 100) > 0.01) {
    errors.push(`Split percentages total ${totalPct}% — they must add up to 100%.`);
  }
}

function validateCondition(step: MockStep, errors: string[]) {
  const cfg = step.config;
  if (!hasValue(cfg.field)) errors.push("Select a field to check.");
  if (!hasValue(cfg.operator)) errors.push("Select an operator.");
  if (!hasValue(cfg.value)) errors.push("Enter a comparison value.");
}

function validateWait(step: MockStep, errors: string[]) {
  const cfg = step.config;
  const dur = parseInt(String(cfg.duration ?? "0"), 10);
  if (!dur || dur <= 0) errors.push("Enter a duration greater than 0.");
}

function validateNotify(step: MockStep, errors: string[]) {
  const cfg = step.config;
  const notifyType = (cfg.notifyType as string) ?? "webhook";
  if (notifyType === "webhook" && !hasValue(cfg.target)) {
    errors.push("Enter a webhook URL.");
  }
  if (notifyType === "email" && !hasValue(cfg.target)) {
    errors.push("Enter an email address.");
  }
}

/**
 * Server-side validation of a WorkflowDefinition (engine format).
 * Returns an array of error strings; empty means valid.
 */
export function validateWorkflowDefinition(def: WorkflowDefinition): string[] {
  const errors: string[] = [];
  if (!def.trigger) errors.push("Workflow has no trigger configured.");
  if (!def.steps || def.steps.length === 0) errors.push("Workflow has no steps.");
  for (const step of def.steps ?? []) {
    if (step.type === "brale.transfer" || step.type === "brale.swap" || step.type === "brale.bank_payout") {
      if (!step.connectionId) errors.push(`Step "${step.label}" is missing a connection.`);
    }
  }
  return errors;
}
