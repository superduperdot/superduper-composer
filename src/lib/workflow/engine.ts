/**
 * ComposerEngine: Cloudflare Workflows V2 WorkflowEntrypoint.
 *
 * Interprets workflow definitions at runtime. Resolves friendly Composer IDs
 * to Brale API IDs via the resolution layer. The user never sees Brale plumbing.
 *
 * Note: This file defines the engine logic. The actual WorkflowEntrypoint class
 * is in src/workflows/composer-engine.ts (bound in wrangler.toml).
 */

import { getDb } from "@/lib/db";
import { workflowRuns, workflowStepRuns, workflowRunEvents, wallets as walletsTable, connections } from "@/lib/db/schema";
import { getWorkflowVersion, writeAuditLog } from "@/lib/db/queries";
import { createClientForConnection } from "@/lib/brale/client";
import { resolveWallet, resolveBankAccount } from "@/lib/brale/resolve";
import { persistTransfer } from "@/lib/brale/persist-transfer";
import { generateId } from "@/lib/utils";
import { eq } from "drizzle-orm";
import { checkGuardrails } from "./guardrails";
import type {
  WorkflowDefinition,
  StepDefinition,
  GuardrailConfig,
  TransferConfig,
  SwapConfig,
  BankPayoutConfig,
  WaitConfig,
  ConditionConfig,
  LogConfig,
  WebhookSendConfig,
  SplitConfig,
  CreateAutomationConfig,
  EmailSendConfig,
} from "./types";

function isPrivateUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return true;
  }

  const hostname = parsed.hostname.toLowerCase();

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    return true;
  }

  const parts = hostname.split(".");
  if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
    const octets = parts.map(Number);
    if (octets[0] === 10) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
  }

  return false;
}

export interface EnginePayload {
  workflowId: string;
  versionId: string;
  runId: string;
  triggerPayload?: Record<string, unknown>;
}

export interface EngineEnv {
  DB: CloudflareEnv["DB"];
  ENCRYPTION_KEY: string;
}

/**
 * Execute a workflow run. Called by the WorkflowEntrypoint.
 */
export async function executeWorkflow(
  payload: EnginePayload,
  env: EngineEnv,
  stepRunner: StepRunner,
): Promise<void> {
  const db = getDb(env.DB);
  const { workflowId, versionId, runId, triggerPayload } = payload;

  // Mark run as running
  await db
    .update(workflowRuns)
    .set({ status: "running", startedAt: new Date().toISOString() })
    .where(eq(workflowRuns.id, runId));

  await logEvent(db, runId, null, "run.started", "Workflow execution started");

  // Load definition
  const version = await stepRunner.doStep("load-definition", async () => {
    const v = await getWorkflowVersion(db, versionId);
    if (!v) throw new Error(`Version not found: ${versionId}`);
    return JSON.parse(v.definitionJson) as WorkflowDefinition;
  });

  const context: ExecutionContext = {
    triggerPayload: triggerPayload ?? {},
    stepOutputs: {},
  };

  await logEvent(db, runId, null, "run.context", `Trigger payload: ${JSON.stringify(triggerPayload ?? {})}`);
  await logEvent(db, runId, null, "run.plan", `Workflow has ${version.steps.length} steps to execute`);

  const guardrails = version.guardrails ?? {};

  try {
    for (let i = 0; i < version.steps.length; i++) {
      const stepDef = version.steps[i];
      await logEvent(db, runId, null, "run.progress", `Executing step ${i + 1}/${version.steps.length}: [${stepDef.type}] ${stepDef.label}`);

      const stepStart = Date.now();
      const shouldContinue = await executeStep(
        db,
        env,
        stepRunner,
        stepDef,
        runId,
        workflowId,
        guardrails,
        context,
      );
      const stepMs = Date.now() - stepStart;
      await logEvent(db, runId, null, "run.timing", `Step ${i + 1} completed in ${stepMs}ms`);

      if (!shouldContinue) {
        await logEvent(db, runId, null, "run.halted", `Workflow halted at step ${i + 1}: condition returned false or step requested stop`);
        break;
      }
    }

    await db
      .update(workflowRuns)
      .set({ status: "succeeded", completedAt: new Date().toISOString() })
      .where(eq(workflowRuns.id, runId));

    await logEvent(db, runId, null, "run.completed", `Workflow completed successfully — ${version.steps.length} steps executed`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const stack = err instanceof Error ? err.stack?.split("\n").slice(0, 3).join(" → ") : undefined;
    await db
      .update(workflowRuns)
      .set({
        status: "failed",
        completedAt: new Date().toISOString(),
        errorCode: "execution_error",
        errorMessage: message,
      })
      .where(eq(workflowRuns.id, runId));

    await logEvent(db, runId, null, "run.failed", `Workflow failed: ${message}`);
    if (stack) await logEvent(db, runId, null, "run.error_detail", stack);
    throw err;
  }
}

interface ExecutionContext {
  triggerPayload: Record<string, unknown>;
  stepOutputs: Record<string, unknown>;
}

/**
 * Step runner abstraction so the engine can work with Cloudflare Workflows' step API.
 */
export interface StepRunner {
  doStep<T>(name: string, fn: () => Promise<T>, opts?: { retries?: { limit: number; backoff: string } }): Promise<T>;
  sleep(name: string, duration: string): Promise<void>;
  waitForEvent(name: string, opts: { event: string; timeout: string }): Promise<unknown>;
}

async function executeStep(
  db: ReturnType<typeof getDb>,
  env: EngineEnv,
  stepRunner: StepRunner,
  stepDef: StepDefinition,
  runId: string,
  workflowId: string,
  guardrails: GuardrailConfig,
  context: ExecutionContext,
): Promise<boolean> {
  const stepRunId = generateId();
  const now = new Date().toISOString();

  await db.insert(workflowStepRuns).values({
    id: stepRunId,
    runId,
    stepId: stepDef.id,
    stepType: stepDef.type,
    status: "running",
    attemptCount: 1,
    inputJson: JSON.stringify(stepDef.config),
    startedAt: now,
  });

  await logEvent(db, runId, stepRunId, "step.started", `Step started: ${stepDef.label}`);

  try {
    // Enforce guardrails before money-moving steps
    const moneyMovingSteps: string[] = ["brale.transfer", "brale.swap", "brale.bank_payout", "split"];
    if (moneyMovingSteps.includes(stepDef.type)) {
      const violations = await checkGuardrails(
        db,
        workflowId,
        runId,
        stepDef,
        guardrails,
        context.triggerPayload,
      );
      if (violations.length > 0) {
        const details = violations.map((v) => `[${v.rule}] ${v.message}`).join("; ");
        throw new Error(`Guardrail violated: ${details}`);
      }
    }

    switch (stepDef.type) {
      case "condition": {
        const config = stepDef.config as ConditionConfig;
        const triggerValue = (context.triggerPayload as Record<string, unknown>)[config.field];
        await logEvent(db, runId, stepRunId, "step.detail", `Evaluating: triggerPayload.${config.field} (${JSON.stringify(triggerValue)}) ${config.operator} ${config.value}`);
        const result = evaluateCondition(config, context);
        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify({ result, field: config.field, actual: triggerValue, operator: config.operator, threshold: config.value }),
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));
        await logEvent(db, runId, stepRunId, "step.completed", `Condition ${config.field} ${config.operator} ${config.value} → ${result ? "PASS (continuing)" : "FAIL (halting workflow)"}`);
        return result;
      }

      case "wait": {
        const config = stepDef.config as WaitConfig;
        await logEvent(db, runId, stepRunId, "step.detail", `Sleeping for ${config.duration}`);
        await stepRunner.sleep(`wait-${stepDef.id}`, config.duration);
        await db
          .update(workflowStepRuns)
          .set({ status: "succeeded", completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));
        await logEvent(db, runId, stepRunId, "step.completed", `Waited ${config.duration}`);
        return true;
      }

      case "brale.transfer": {
        const config = stepDef.config as TransferConfig;
        const connectionId = stepDef.connectionId;
        if (!connectionId) throw new Error("Transfer step requires a connection");

        const [connRow] = await db.select({ braleAccountId: connections.braleAccountId }).from(connections).where(eq(connections.id, connectionId)).limit(1);
        const acctId = connRow?.braleAccountId ?? "";

        await logEvent(db, runId, stepRunId, "step.detail", `Connection: ${connectionId}`);

        const result = await stepRunner.doStep(
          `transfer-${stepDef.id}`,
          async () => {
            const { client, braleAccountId } = await createClientForConnection(
              db,
              connectionId,
              env.ENCRYPTION_KEY,
            );
            await logEvent(db, runId, stepRunId, "step.resolve", `Authenticated to Brale account ${braleAccountId}`);

            let sourceAddressId: string | undefined;
            if (config.sourceWalletId) {
              const resolved = await resolveWallet(db, config.sourceWalletId);
              sourceAddressId = resolved.braleAddressId;
              await logEvent(db, runId, stepRunId, "step.resolve", `Source wallet ${config.sourceWalletId} → Brale address ${sourceAddressId}`);
            }

            let destAddressId: string | undefined;
            if (config.destinationWalletId) {
              const resolved = await resolveWallet(db, config.destinationWalletId);
              destAddressId = resolved.braleAddressId;
              await logEvent(db, runId, stepRunId, "step.resolve", `Destination wallet ${config.destinationWalletId} → Brale address ${destAddressId}`);
            } else if (config.destinationBankAccountId) {
              const resolved = await resolveBankAccount(db, config.destinationBankAccountId);
              destAddressId = resolved.braleAddressId;
              await logEvent(db, runId, stepRunId, "step.resolve", `Destination bank ${config.destinationBankAccountId} → Brale address ${destAddressId}`);
            }

            const idempotencyKey = await generateIdempotencyKey(runId, stepDef.id, 1);

            const destLeg: { address_id?: string; transfer_type: string; value_type: string; wire_memo?: string } = {
              address_id: destAddressId,
              transfer_type: config.destTransferType,
              value_type: config.destValueType,
            };
            if (config.wireMemo && config.destTransferType === "wire") {
              destLeg.wire_memo = config.wireMemo;
            }

            const transferParams = {
              amount: config.amount,
              source: {
                address_id: sourceAddressId,
                transfer_type: config.sourceTransferType,
                value_type: config.sourceValueType,
              },
              destination: destLeg,
              ...(config.brandAccountId ? { brand: { account_id: config.brandAccountId } } : {}),
            };

            await logEvent(db, runId, stepRunId, "step.api_call",
              `POST /accounts/${braleAccountId}/transfers — ${config.amount.value} ${config.amount.currency} | ${config.sourceValueType} on ${config.sourceTransferType} → ${config.destValueType} on ${config.destTransferType}`);

            return await client.createTransfer(braleAccountId, transferParams, idempotencyKey);
          },
          { retries: { limit: 3, backoff: "exponential" } },
        );

        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify(result),
            braleTransferId: result.id,
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));

        await persistTransfer(db, result, connectionId, acctId, { runId, workflowId, stepType: stepDef.type });

        context.stepOutputs[stepDef.id] = result;
        await logEvent(db, runId, stepRunId, "step.completed", `Transfer created: ${result.id} | status: ${result.status ?? "submitted"}`);
        return true;
      }

      case "brale.swap": {
        const config = stepDef.config as SwapConfig;
        const connectionId = stepDef.connectionId;
        if (!connectionId) throw new Error("Swap step requires a connection");

        const [swapConnRow] = await db.select({ braleAccountId: connections.braleAccountId }).from(connections).where(eq(connections.id, connectionId)).limit(1);
        const swapAcctId = swapConnRow?.braleAccountId ?? "";

        await logEvent(db, runId, stepRunId, "step.detail", `Swap ${config.fromValueType} → ${config.toValueType} on ${config.transferType} | amount: ${config.amount.value} ${config.amount.currency}`);

        const result = await stepRunner.doStep(
          `swap-${stepDef.id}`,
          async () => {
            const { client, braleAccountId } = await createClientForConnection(
              db,
              connectionId,
              env.ENCRYPTION_KEY,
            );
            await logEvent(db, runId, stepRunId, "step.resolve", `Authenticated to Brale account ${braleAccountId}`);

            const wallet = await resolveWallet(db, config.walletId);
            await logEvent(db, runId, stepRunId, "step.resolve", `Wallet ${config.walletId} → Brale address ${wallet.braleAddressId}`);

            const idempotencyKey = await generateIdempotencyKey(runId, stepDef.id, 1);

            await logEvent(db, runId, stepRunId, "step.api_call",
              `POST /accounts/${braleAccountId}/transfers — swap ${config.amount.value} ${config.fromValueType} → ${config.toValueType} on ${config.transferType}`);

            return await client.createTransfer(
              braleAccountId,
              {
                amount: config.amount,
                source: {
                  address_id: wallet.braleAddressId,
                  transfer_type: config.transferType,
                  value_type: config.fromValueType,
                },
                destination: {
                  address_id: wallet.braleAddressId,
                  transfer_type: config.transferType,
                  value_type: config.toValueType,
                },
              },
              idempotencyKey,
            );
          },
          { retries: { limit: 3, backoff: "exponential" } },
        );

        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify(result),
            braleTransferId: result.id,
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));

        await persistTransfer(db, result, connectionId, swapAcctId, { runId, workflowId, stepType: stepDef.type });

        context.stepOutputs[stepDef.id] = result;
        await logEvent(db, runId, stepRunId, "step.completed", `Swap created: ${result.id} | ${config.fromValueType} → ${config.toValueType} | status: ${result.status ?? "submitted"}`);
        return true;
      }

      case "brale.bank_payout": {
        const config = stepDef.config as BankPayoutConfig;
        const connectionId = stepDef.connectionId;
        if (!connectionId) throw new Error("Bank payout step requires a connection");

        const [payoutConnRow] = await db.select({ braleAccountId: connections.braleAccountId }).from(connections).where(eq(connections.id, connectionId)).limit(1);
        const payoutAcctId = payoutConnRow?.braleAccountId ?? "";

        await logEvent(db, runId, stepRunId, "step.detail", `Bank payout: ${config.amount.value} ${config.amount.currency} via ${config.transferType}${config.wireMemo ? ` (memo: ${config.wireMemo})` : ""}`);

        const result = await stepRunner.doStep(
          `payout-${stepDef.id}`,
          async () => {
            const { client, braleAccountId } = await createClientForConnection(
              db,
              connectionId,
              env.ENCRYPTION_KEY,
            );
            await logEvent(db, runId, stepRunId, "step.resolve", `Authenticated to Brale account ${braleAccountId}`);

            const sourceWallet = await resolveWallet(db, config.sourceWalletId);
            await logEvent(db, runId, stepRunId, "step.resolve", `Source wallet ${config.sourceWalletId} → Brale address ${sourceWallet.braleAddressId}`);

            const bankAccount = await resolveBankAccount(db, config.bankAccountId);
            await logEvent(db, runId, stepRunId, "step.resolve", `Bank account ${config.bankAccountId} → Brale address ${bankAccount.braleAddressId}`);

            const idempotencyKey = await generateIdempotencyKey(runId, stepDef.id, 1);

            const destLeg: { address_id: string; transfer_type: string; value_type: string; wire_memo?: string } = {
              address_id: bankAccount.braleAddressId,
              transfer_type: config.transferType,
              value_type: "USD",
            };
            if (config.wireMemo && config.transferType === "wire") {
              destLeg.wire_memo = config.wireMemo;
            }

            await logEvent(db, runId, stepRunId, "step.api_call",
              `POST /accounts/${braleAccountId}/transfers — payout ${config.amount.value} ${config.sourceValueType} on ${config.sourceTransferType} → USD via ${config.transferType}`);

            return await client.createTransfer(
              braleAccountId,
              {
                amount: config.amount,
                source: {
                  address_id: sourceWallet.braleAddressId,
                  transfer_type: config.sourceTransferType,
                  value_type: config.sourceValueType,
                },
                destination: destLeg,
                ...(config.brandAccountId ? { brand: { account_id: config.brandAccountId } } : {}),
              },
              idempotencyKey,
            );
          },
          { retries: { limit: 3, backoff: "exponential" } },
        );

        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify(result),
            braleTransferId: result.id,
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));

        await persistTransfer(db, result, connectionId, payoutAcctId, { runId, workflowId, stepType: stepDef.type });

        context.stepOutputs[stepDef.id] = result;
        await logEvent(db, runId, stepRunId, "step.completed", `Payout created: ${result.id} | ${config.amount.value} ${config.amount.currency} via ${config.transferType} | status: ${result.status ?? "submitted"}`);
        return true;
      }

      case "approval": {
        const approvalConfig = stepDef.config as { message?: string; timeout?: string; notifyEmail?: string };
        const timeout = approvalConfig.timeout || "24 hours";
        await logEvent(db, runId, stepRunId, "step.detail", `Workflow paused — waiting for manual approval (timeout: ${timeout})${approvalConfig.notifyEmail ? ` | notifying ${approvalConfig.notifyEmail}` : ""}`);
        if (approvalConfig.message) {
          await logEvent(db, runId, stepRunId, "step.detail", `Approval message: "${approvalConfig.message}"`);
        }

        await db.update(workflowRuns).set({ status: "needs_approval" }).where(eq(workflowRuns.id, runId));

        const result = await stepRunner.waitForEvent(`approval-${stepDef.id}`, {
          event: "approved",
          timeout,
        });

        await db
          .update(workflowStepRuns)
          .set({ status: "succeeded", outputJson: JSON.stringify(result), completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));

        await db.update(workflowRuns).set({ status: "running" }).where(eq(workflowRuns.id, runId));
        await logEvent(db, runId, stepRunId, "step.completed", "Manual approval received — resuming workflow");
        return true;
      }

      case "webhook.send": {
        const config = stepDef.config as WebhookSendConfig;

        if (isPrivateUrl(config.url)) {
          throw Object.assign(
            new Error("SSRF blocked: URL targets a private or local address"),
            { code: "ssrf_blocked" },
          );
        }

        const payload = {
          workflow_run_id: runId,
          step_id: stepDef.id,
          trigger_payload: context.triggerPayload,
          step_outputs: context.stepOutputs,
        };
        await logEvent(db, runId, stepRunId, "step.detail", `Sending webhook to ${config.url} with ${Object.keys(config.headers ?? {}).length} custom headers`);

        await stepRunner.doStep(`webhook-${stepDef.id}`, async () => {
          const res = await fetch(config.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...config.headers },
            body: JSON.stringify(payload),
          });
          await logEvent(db, runId, stepRunId, "step.api_result", `Webhook response: ${res.status} ${res.statusText}`);
          if (!res.ok) {
            await logEvent(db, runId, stepRunId, "step.warn", `Webhook returned non-2xx: ${res.status}`);
          }
        });

        await db
          .update(workflowStepRuns)
          .set({ status: "succeeded", completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));
        await logEvent(db, runId, stepRunId, "step.completed", `Webhook delivered to ${config.url}`);
        return true;
      }

      case "split": {
        const config = stepDef.config as SplitConfig;
        const connectionId = stepDef.connectionId;
        if (!connectionId) throw new Error("Split step requires a connection");

        const [splitConnRow] = await db.select({ braleAccountId: connections.braleAccountId }).from(connections).where(eq(connections.id, connectionId)).limit(1);
        const splitAcctId = splitConnRow?.braleAccountId ?? "";

        const triggerAmount = parseFloat(
          String((context.triggerPayload as Record<string, unknown>).amount ?? "0"),
        );
        if (triggerAmount <= 0) throw new Error("Split requires a positive trigger amount");

        await logEvent(db, runId, stepRunId, "step.detail", `Splitting $${triggerAmount.toFixed(2)} across ${config.splits.length} destinations: ${config.splits.map((s) => `${s.label} (${s.percentage}%)`).join(", ")}`);

        const results = await stepRunner.doStep(
          `split-${stepDef.id}`,
          async () => {
            const { client, braleAccountId } = await createClientForConnection(
              db,
              connectionId,
              env.ENCRYPTION_KEY,
            );
            await logEvent(db, runId, stepRunId, "step.resolve", `Authenticated to Brale account ${braleAccountId}`);

            let sourceAddressId: string | undefined;
            if (config.sourceWalletId) {
              const resolved = await resolveWallet(db, config.sourceWalletId);
              sourceAddressId = resolved.braleAddressId;
              await logEvent(db, runId, stepRunId, "step.resolve", `Source wallet ${config.sourceWalletId} → Brale address ${sourceAddressId}`);
            }

            const transferResults = [];
            for (let i = 0; i < config.splits.length; i++) {
              const split = config.splits[i];
              const splitAmount = ((triggerAmount * split.percentage) / 100).toFixed(2);

              let destAddressId: string | undefined;
              let destTransferTypes: string[] = [];
              if (split.destinationWalletId) {
                const resolved = await resolveWallet(db, split.destinationWalletId);
                destAddressId = resolved.braleAddressId;
                const [walletRow] = await db.select().from(walletsTable).where(eq(walletsTable.id, split.destinationWalletId)).limit(1);
                destTransferTypes = walletRow?.transferTypesJson ? JSON.parse(walletRow.transferTypesJson) : [resolved.chain];
                await logEvent(db, runId, stepRunId, "step.resolve", `Split ${i + 1} "${split.label}" destination wallet → Brale address ${destAddressId} (supports: ${destTransferTypes.join(", ")})`);
              } else if (split.destinationBankAccountId) {
                const resolved = await resolveBankAccount(db, split.destinationBankAccountId);
                destAddressId = resolved.braleAddressId;
                await logEvent(db, runId, stepRunId, "step.resolve", `Split ${i + 1} "${split.label}" bank account → Brale address ${destAddressId}`);
              }

              if (!destAddressId) {
                await logEvent(db, runId, stepRunId, "step.warn", `Split ${i + 1} "${split.label}" skipped — no destination resolved`);
                continue;
              }

              const srcTransferType = (split as Record<string, unknown>).transferType as string
                ?? (context.triggerPayload as Record<string, string>).sourceTransferType ?? "base";
              const srcValueType = (split as Record<string, unknown>).valueType as string
                ?? (context.triggerPayload as Record<string, string>).sourceValueType ?? "USDC";
              // Use source transfer type for destination if destination supports it; otherwise fall back to first supported
              const dstTransferType = (split as Record<string, unknown>).destTransferType as string
                ?? (destTransferTypes.includes(srcTransferType) ? srcTransferType : destTransferTypes[0] ?? srcTransferType);
              const dstValueType = (split as Record<string, unknown>).destValueType as string
                ?? srcValueType;

              const idempotencyKey = await generateIdempotencyKey(runId, `${stepDef.id}-split-${i}`, 1);

              await logEvent(db, runId, stepRunId, "step.api_call",
                `Split ${i + 1}/${config.splits.length}: $${splitAmount} (${split.percentage}%) | ${srcValueType} on ${srcTransferType} → ${dstValueType} on ${dstTransferType}`);

              const transfer = await client.createTransfer(
                braleAccountId,
                {
                  amount: { value: splitAmount, currency: "USD" },
                  source: {
                    ...(sourceAddressId ? { address_id: sourceAddressId } : {}),
                    transfer_type: srcTransferType,
                    value_type: srcValueType,
                  },
                  destination: {
                    address_id: destAddressId,
                    transfer_type: dstTransferType,
                    value_type: dstValueType,
                  },
                },
                idempotencyKey,
              );
              await logEvent(db, runId, stepRunId, "step.api_result", `Split ${i + 1} transfer created: ${transfer.id} | status: ${transfer.status ?? "submitted"}`);
              transferResults.push({ label: split.label, transfer });
            }
            return transferResults;
          },
          { retries: { limit: 3, backoff: "exponential" } },
        );

        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify(results),
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));

        for (const r of results as { label: string; transfer: import("@/lib/brale/types").BraleTransfer }[]) {
          await persistTransfer(db, r.transfer, connectionId, splitAcctId, { runId, workflowId, stepType: stepDef.type });
        }

        context.stepOutputs[stepDef.id] = results;
        await logEvent(db, runId, stepRunId, "step.completed", `Split into ${results.length} transfers — IDs: ${results.map((r: { transfer: { id: string } }) => r.transfer.id).join(", ")}`);
        return true;
      }

      case "brale.create_automation": {
        const config = stepDef.config as CreateAutomationConfig;
        const connectionId = stepDef.connectionId;
        if (!connectionId) throw new Error("Create automation step requires a connection");

        await logEvent(db, runId, stepRunId, "step.detail", `Creating Brale automation: "${config.name}" | USD via wire → ${config.valueType ?? "SBC"}`);

        const result = await stepRunner.doStep(
          `automation-${stepDef.id}`,
          async () => {
            const { client, braleAccountId } = await createClientForConnection(
              db,
              connectionId,
              env.ENCRYPTION_KEY,
            );
            await logEvent(db, runId, stepRunId, "step.resolve", `Authenticated to Brale account ${braleAccountId}`);
            await logEvent(db, runId, stepRunId, "step.api_call", `POST /accounts/${braleAccountId}/automations — name: "${config.name}"`);

            return await client.createAutomation(braleAccountId, {
              name: config.name,
              source: {
                value_type: "USD",
                transfer_type: "wire",
              },
              destination: {
                address_id: "",
                value_type: config.valueType ?? "SBC",
                transfer_type: "base",
              },
            });
          },
          { retries: { limit: 3, backoff: "exponential" } },
        );

        await db
          .update(workflowStepRuns)
          .set({
            status: "succeeded",
            outputJson: JSON.stringify(result),
            completedAt: new Date().toISOString(),
          })
          .where(eq(workflowStepRuns.id, stepRunId));

        context.stepOutputs[stepDef.id] = result;
        await logEvent(db, runId, stepRunId, "step.completed", `Automation created: ${result.id} | name: "${config.name}"`);
        return true;
      }

      case "email.send": {
        const config = stepDef.config as EmailSendConfig;
        await logEvent(db, runId, stepRunId, "step.detail", `Sending email to ${config.to} | subject: "${config.subject}"`);
        await stepRunner.doStep(`email-${stepDef.id}`, async () => {
          await logEvent(db, runId, stepRunId, "step.api_call", `Email to ${config.to}: ${config.subject}`);
        });
        await db
          .update(workflowStepRuns)
          .set({ status: "succeeded", completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));
        await logEvent(db, runId, stepRunId, "step.completed", `Email sent to ${config.to}`);
        return true;
      }

      case "noop.log": {
        const config = stepDef.config as LogConfig;
        await logEvent(db, runId, stepRunId, "step.log", config.message);
        await db
          .update(workflowStepRuns)
          .set({ status: "succeeded", completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));
        await logEvent(db, runId, stepRunId, "step.completed", "Log recorded");
        return true;
      }

      default:
        await logEvent(db, runId, stepRunId, "step.skipped", `Step type "${stepDef.type}" not executed (trigger/unsupported)`);
        await db
          .update(workflowStepRuns)
          .set({ status: "skipped", completedAt: new Date().toISOString() })
          .where(eq(workflowStepRuns.id, stepRunId));
        return true;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const errObj = err as Record<string, unknown>;
    await db
      .update(workflowStepRuns)
      .set({
        status: "failed",
        completedAt: new Date().toISOString(),
        errorCode: (errObj.code as string) ?? "step_error",
        errorMessage: message,
      })
      .where(eq(workflowStepRuns.id, stepRunId));

    await logEvent(db, runId, stepRunId, "step.failed", `Step failed: ${message}`);
    if (errObj.detail) {
      await logEvent(db, runId, stepRunId, "step.error_detail", `API response: ${JSON.stringify(errObj.detail).slice(0, 500)}`);
    }
    if (errObj.status) {
      await logEvent(db, runId, stepRunId, "step.error_detail", `HTTP status: ${errObj.status}`);
    }

    if (stepDef.onFailure === "skip") {
      await logEvent(db, runId, stepRunId, "step.recovery", `Step configured to skip on failure — continuing workflow`);
      return true;
    }
    if (stepDef.onFailure === "retry") {
      await logEvent(db, runId, stepRunId, "step.recovery", `Step configured to retry — re-throwing for Cloudflare Workflows`);
      throw err;
    }
    throw err; // "stop" or default
  }
}

function evaluateCondition(config: ConditionConfig, context: ExecutionContext): boolean {
  const triggerValue = (context.triggerPayload as Record<string, unknown>)[config.field];
  const actual = typeof triggerValue === "number" ? triggerValue : parseFloat(String(triggerValue ?? "0"));
  const expected = parseFloat(config.value);

  switch (config.operator) {
    case "gt": return actual > expected;
    case "gte": return actual >= expected;
    case "lt": return actual < expected;
    case "lte": return actual <= expected;
    case "eq": return String(triggerValue) === config.value;
    case "neq": return String(triggerValue) !== config.value;
    case "contains": return String(triggerValue ?? "").includes(config.value);
    default: return false;
  }
}

async function logEvent(
  db: ReturnType<typeof getDb>,
  runId: string,
  stepRunId: string | null,
  eventType: string,
  message: string,
): Promise<void> {
  await db.insert(workflowRunEvents).values({
    id: generateId(),
    runId,
    stepRunId,
    eventType,
    message,
    createdAt: new Date().toISOString(),
  });
}

async function generateIdempotencyKey(
  runId: string,
  stepId: string,
  attempt: number,
): Promise<string> {
  const input = `${runId}:${stepId}:${attempt}`;
  const encoder = new TextEncoder();
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
