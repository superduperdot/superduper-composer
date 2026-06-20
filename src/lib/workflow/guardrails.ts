/**
 * Guardrails enforcement for workflow execution.
 * Validates step-level and workflow-level limits before executing Brale actions.
 */

import { eq, and, gt } from "drizzle-orm";
import { workflowRuns, workflowStepRuns } from "@/lib/db/schema";
import type { Database } from "@/lib/db";
import type { GuardrailConfig, StepDefinition } from "./types";

export interface GuardrailViolation {
  rule: string;
  message: string;
}

/**
 * Check guardrails before executing a step. Returns violations if any.
 * For split steps, pass triggerPayload so the amount can be derived from it.
 */
export async function checkGuardrails(
  db: Database,
  workflowId: string,
  runId: string,
  stepDef: StepDefinition,
  guardrails: GuardrailConfig,
  triggerPayload?: Record<string, unknown>,
): Promise<GuardrailViolation[]> {
  const violations: GuardrailViolation[] = [];

  const amount = extractAmount(stepDef, triggerPayload);

  // Amount-based checks only apply when we can determine a numeric amount
  if (amount !== null) {
    if (guardrails.maxAmountPerRun) {
      const maxPerRun = parseFloat(guardrails.maxAmountPerRun);
      if (amount > maxPerRun) {
        violations.push({
          rule: "maxAmountPerRun",
          message: `Amount $${amount} exceeds per-run limit of $${maxPerRun}`,
        });
      }
    }

    if (guardrails.maxAmountPerDay) {
      const maxPerDay = parseFloat(guardrails.maxAmountPerDay);
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);

      const dayRuns = await db
        .select()
        .from(workflowStepRuns)
        .innerJoin(workflowRuns, eq(workflowStepRuns.runId, workflowRuns.id))
        .where(
          and(
            eq(workflowRuns.workflowId, workflowId),
            gt(workflowStepRuns.startedAt, dayStart.toISOString()),
          ),
        );

      let dayTotal = 0;
      for (const { workflow_step_runs } of dayRuns) {
        if (workflow_step_runs.outputJson) {
          try {
            const output = JSON.parse(workflow_step_runs.outputJson);
            dayTotal += parseFloat(output?.amount?.value ?? "0");
          } catch {
            // skip
          }
        }
      }

      if (dayTotal + amount > maxPerDay) {
        violations.push({
          rule: "maxAmountPerDay",
          message: `Daily total $${dayTotal + amount} would exceed limit of $${maxPerDay} (already used: $${dayTotal})`,
        });
      }
    }
  }

  // Allowed value types
  if (guardrails.allowedValueTypes?.length) {
    const valueTypes = extractValueTypes(stepDef);
    for (const vt of valueTypes) {
      if (!guardrails.allowedValueTypes.includes(vt)) {
        violations.push({
          rule: "allowedValueTypes",
          message: `Value type "${vt}" is not in the allowed list`,
        });
      }
    }
  }

  // Allowed transfer types
  if (guardrails.allowedTransferTypes?.length) {
    const transferTypes = extractTransferTypes(stepDef);
    for (const tt of transferTypes) {
      if (!guardrails.allowedTransferTypes.includes(tt)) {
        violations.push({
          rule: "allowedTransferTypes",
          message: `Transfer type "${tt}" is not in the allowed list`,
        });
      }
    }
  }

  return violations;
}

function extractAmount(stepDef: StepDefinition, triggerPayload?: Record<string, unknown>): number | null {
  const config = stepDef.config as Record<string, unknown>;
  const amount = config.amount as { value?: string } | undefined;
  if (amount?.value) return parseFloat(amount.value);

  // Split steps derive their total amount from triggerPayload
  if (stepDef.type === "split" && triggerPayload) {
    const triggerAmount = parseFloat(String(triggerPayload.amount ?? "0"));
    if (triggerAmount > 0) return triggerAmount;
  }

  return null;
}

function extractValueTypes(stepDef: StepDefinition): string[] {
  const config = stepDef.config as Record<string, unknown>;
  const types: string[] = [];
  if (config.sourceValueType) types.push(String(config.sourceValueType));
  if (config.destValueType) types.push(String(config.destValueType));
  if (config.fromValueType) types.push(String(config.fromValueType));
  if (config.toValueType) types.push(String(config.toValueType));
  return types;
}

function extractTransferTypes(stepDef: StepDefinition): string[] {
  const config = stepDef.config as Record<string, unknown>;
  const types: string[] = [];
  if (config.sourceTransferType) types.push(String(config.sourceTransferType));
  if (config.destTransferType) types.push(String(config.destTransferType));
  if (config.transferType) types.push(String(config.transferType));
  return types;
}
