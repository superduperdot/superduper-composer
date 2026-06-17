/**
 * Maps UI step configs (from the Composer editor) to the engine's formal
 * StepDefinition format that can execute against the Brale API.
 *
 * The Brale Create Transfer API requires:
 *   POST /accounts/{account_id}/transfers
 *   {
 *     amount: { value: string, currency: "USD" },
 *     source: { address_id?, value_type, transfer_type },
 *     destination: { address_id?, value_type, transfer_type, wire_memo? }
 *   }
 *
 * UI step configs use friendly field names (sourceWalletId, valueType, etc.)
 * This bridge normalizes them into the engine's TransferConfig / SwapConfig / etc.
 */

import type {
  StepDefinition,
  TransferConfig,
  SwapConfig,
  BankPayoutConfig,
  ConditionConfig,
  WaitConfig,
  ApprovalConfig,
  WebhookSendConfig,
  LogConfig,
  SplitConfig,
} from "./types";
import { computeInheritedFields } from "./inherit";
import type { MockStep } from "@/lib/mock-data";

interface UIStepConfig {
  id: string;
  type: string;
  label: string;
  description?: string;
  config: Record<string, unknown>;
}

export function bridgeUIStepToEngine(uiStep: UIStepConfig): StepDefinition | null {
  const type = uiStep.type.toLowerCase();
  const cfg = uiStep.config;

  switch (type) {
    case "when":
      return null; // triggers aren't steps in the engine

    case "if":
      return {
        id: uiStep.id,
        type: "condition",
        label: uiStep.label,
        config: {
          field: (cfg.field as string) ?? "amount",
          operator: (cfg.operator as ConditionConfig["operator"]) ?? "gte",
          value: String(cfg.value ?? "0"),
        } satisfies ConditionConfig,
      };

    case "wait":
      return {
        id: uiStep.id,
        type: "wait",
        label: uiStep.label,
        config: {
          duration: formatDuration(cfg.duration as string, cfg.unit as string),
        } satisfies WaitConfig,
      };

    case "send":
      return bridgeSendStep(uiStep);

    case "swap":
      return bridgeSwapStep(uiStep);

    case "split":
      return bridgeSplitStep(uiStep);

    case "approve":
      return {
        id: uiStep.id,
        type: "approval",
        label: uiStep.label,
        config: {
          message: (cfg.message as string) ?? "",
          timeout: formatDuration(cfg.timeout as string, cfg.timeoutUnit as string),
          notifyEmail: cfg.notifyEmail as string | undefined,
        } satisfies ApprovalConfig,
      };

    case "notify":
      return bridgeNotifyStep(uiStep);

    case "log":
      return {
        id: uiStep.id,
        type: "noop.log",
        label: uiStep.label,
        config: {
          message: (cfg.logMessage as string) ?? uiStep.label,
        } satisfies LogConfig,
      };

    default:
      return null;
  }
}

function bridgeSendStep(uiStep: UIStepConfig): StepDefinition {
  const cfg = uiStep.config;
  const destType = (cfg.destinationType as string) ?? "wallet";

  if (destType === "bank") {
    const destTT = (cfg.destTransferType as string) || (cfg.transferType as string);
    return {
      id: uiStep.id,
      type: "brale.bank_payout",
      connectionId: cfg.connectionId as string,
      label: uiStep.label,
      config: {
        sourceWalletId: cfg.sourceWalletId as string,
        bankAccountId: cfg.bankAccountId as string,
        sourceValueType: cfg.valueType as string,
        sourceTransferType: cfg.transferType as string,
        transferType: destTT,
        amount: {
          value: String(cfg.amount ?? "0"),
          currency: "USD",
        },
        wireMemo: destTT === "wire" ? cfg.wireMemo as string : undefined,
      } satisfies BankPayoutConfig,
    };
  }

  return {
    id: uiStep.id,
    type: "brale.transfer",
    connectionId: cfg.connectionId as string,
    label: uiStep.label,
    config: {
      sourceWalletId: cfg.sourceWalletId as string | undefined,
      destinationWalletId: destType === "wallet" ? cfg.destinationWalletId as string : undefined,
      destinationBankAccountId: destType === "bank" ? cfg.bankAccountId as string : undefined,
      externalAddress: destType === "external" ? cfg.externalAddress as string : undefined,
      sourceValueType: cfg.valueType as string,
      sourceTransferType: cfg.transferType as string,
      destValueType: (cfg.destValueType as string) || (cfg.valueType as string),
      destTransferType: (cfg.destTransferType as string) || (cfg.transferType as string),
      amount: {
        value: String(cfg.amount ?? "0"),
        currency: "USD",
      },
      wireMemo: cfg.wireMemo as string | undefined,
    } satisfies TransferConfig,
  };
}

function bridgeSwapStep(uiStep: UIStepConfig): StepDefinition {
  const cfg = uiStep.config;

  const fromTransferType = cfg.transferType as string;
  const toTransferType = (cfg.toTransferType as string) || fromTransferType;

  if (fromTransferType !== toTransferType) {
    // Cross-chain swap: source and dest have different transfer_types
    // but may use the same address_id (Brale handles burn+mint)
    return {
      id: uiStep.id,
      type: "brale.transfer",
      connectionId: cfg.connectionId as string,
      label: uiStep.label,
      config: {
        sourceWalletId: cfg.sourceWalletId as string,
        destinationWalletId: cfg.sourceWalletId as string,
        sourceValueType: cfg.valueType as string,
        sourceTransferType: fromTransferType,
        destValueType: (cfg.toValueType as string) || (cfg.valueType as string),
        destTransferType: toTransferType,
        amount: {
          value: String(cfg.amount ?? "0"),
          currency: "USD",
        },
      } satisfies TransferConfig,
    };
  }

  // Same-chain swap (value type change only)
  return {
    id: uiStep.id,
    type: "brale.swap",
    connectionId: cfg.connectionId as string,
    label: uiStep.label,
    config: {
      walletId: (cfg.sourceWalletId as string) ?? "",
      fromValueType: (cfg.valueType as string) ?? "",
      toValueType: (cfg.toValueType as string) ?? "",
      transferType: fromTransferType,
      amount: {
        value: String(cfg.amount ?? "0"),
        currency: "USD",
      },
    } satisfies SwapConfig,
  };
}

function bridgeSplitStep(uiStep: UIStepConfig): StepDefinition {
  const cfg = uiStep.config;

  return {
    id: uiStep.id,
    type: "split",
    connectionId: cfg.connectionId as string,
    label: uiStep.label,
    config: {
      sourceWalletId: cfg.sourceWalletId as string | undefined,
      splits: ((cfg.splits as Array<Record<string, unknown>>) ?? []).map((s) => ({
        percentage: Number(s.percentage ?? 0),
        destinationWalletId: s.destinationWalletId as string | undefined,
        destinationBankAccountId: s.destinationBankAccountId as string | undefined,
        label: (s.label as string) ?? "",
      })),
    } satisfies SplitConfig,
  };
}

function bridgeNotifyStep(uiStep: UIStepConfig): StepDefinition {
  const cfg = uiStep.config;
  const notifyType = (cfg.notifyType as string) ?? "webhook";

  if (notifyType === "email") {
    return {
      id: uiStep.id,
      type: "email.send",
      label: uiStep.label,
      config: {
        to: (cfg.target as string) ?? "",
        subject: (cfg.emailSubject as string) ?? "Workflow notification",
        body: (cfg.emailBody as string) ?? "A workflow step completed.",
      },
    };
  }

  return {
    id: uiStep.id,
    type: "webhook.send",
    label: uiStep.label,
    config: {
      url: (cfg.target as string) ?? "",
      headers: {},
    } satisfies WebhookSendConfig,
  };
}

function formatDuration(value?: string, unit?: string): string {
  const num = parseInt(value ?? "0", 10) || 0;
  const u = unit ?? "minutes";
  return `${num} ${u}`;
}

/**
 * Convert a full UI workflow definition into engine-ready format.
 * Applies inheritance so engine configs include values from upstream steps.
 */
export function bridgeUIDefinitionToEngine(
  uiSteps: UIStepConfig[],
  wallets?: Array<{ id: string; name: string; chain: string; connectionId?: string }>,
): { trigger: Record<string, unknown> | null; steps: StepDefinition[] } {
  const whenStep = uiSteps.find((s) => s.type.toLowerCase() === "when");
  const trigger = whenStep?.config ?? null;

  const mockSteps = uiSteps as unknown as MockStep[];

  const engineSteps = uiSteps
    .map((uiStep, index) => {
      const inherited = computeInheritedFields(mockSteps, index, wallets ?? []);

      const mergedConfig: Record<string, unknown> = { ...uiStep.config };
      if (inherited.connectionId && !mergedConfig.connectionId) mergedConfig.connectionId = inherited.connectionId;
      if (inherited.sourceWalletId && !mergedConfig.sourceWalletId) mergedConfig.sourceWalletId = inherited.sourceWalletId;
      if (inherited.transferType && !mergedConfig.transferType) mergedConfig.transferType = inherited.transferType;
      if (inherited.valueType && !mergedConfig.valueType) mergedConfig.valueType = inherited.valueType;

      return bridgeUIStepToEngine({ ...uiStep, config: mergedConfig });
    })
    .filter((s): s is StepDefinition => s !== null);

  return { trigger, steps: engineSteps };
}
