import { z } from "zod";

export const amountFilterSchema = z.object({
  operator: z.enum(["gt", "gte", "lt", "lte", "eq"]),
  value: z.string().min(1),
  valueType: z.string().optional(),
});

const walletReceivedFundsTrigger = z.object({
  type: z.literal("wallet.received_funds"),
  walletId: z.string().min(1),
  connectionId: z.string().optional(),
  filters: amountFilterSchema.optional(),
});

const depositFiatReceivedTrigger = z.object({
  type: z.literal("deposit.fiat_received"),
  depositAccountId: z.string().min(1),
  connectionId: z.string().optional(),
  filters: amountFilterSchema.optional(),
});

const webhookReceivedTrigger = z.object({
  type: z.literal("webhook.received"),
  endpointId: z.string().min(1),
  connectionId: z.string().optional(),
});

const scheduleCronTrigger = z.object({
  type: z.literal("schedule.cron"),
  expression: z.string().min(1),
  connectionId: z.string().optional(),
});

const manualRunTrigger = z.object({
  type: z.literal("manual.run"),
  connectionId: z.string().optional(),
});

export const triggerDefinitionSchema = z.discriminatedUnion("type", [
  walletReceivedFundsTrigger,
  depositFiatReceivedTrigger,
  webhookReceivedTrigger,
  scheduleCronTrigger,
  manualRunTrigger,
]);

export const stepTypeSchema = z.enum([
  "condition",
  "wait",
  "brale.transfer",
  "brale.swap",
  "brale.bank_payout",
  "brale.create_automation",
  "split",
  "approval",
  "webhook.send",
  "email.send",
  "noop.log",
]);

export const failureActionSchema = z.enum(["stop", "skip", "retry"]);

const amountSchema = z.object({
  value: z.string().min(1),
  currency: z.string().min(1),
});

export const conditionConfigSchema = z.object({
  field: z.string().min(1),
  operator: z.enum(["gt", "gte", "lt", "lte", "eq", "neq", "contains"]),
  value: z.string(),
});

export const waitConfigSchema = z.object({
  duration: z.string().min(1),
});

export const transferConfigSchema = z.object({
  sourceWalletId: z.string().optional(),
  destinationWalletId: z.string().optional(),
  destinationBankAccountId: z.string().optional(),
  externalAddress: z.string().optional(),
  sourceValueType: z.string().min(1),
  sourceTransferType: z.string().min(1),
  destValueType: z.string().min(1),
  destTransferType: z.string().min(1),
  amount: amountSchema,
  wireMemo: z.string().optional(),
  brandAccountId: z.string().optional(),
});

export const swapConfigSchema = z.object({
  walletId: z.string().min(1),
  fromValueType: z.string().min(1),
  toValueType: z.string().min(1),
  transferType: z.string().min(1),
  amount: amountSchema,
});

export const bankPayoutConfigSchema = z.object({
  sourceWalletId: z.string().min(1),
  bankAccountId: z.string().min(1),
  sourceValueType: z.string().min(1),
  sourceTransferType: z.string().min(1),
  transferType: z.string().min(1),
  amount: amountSchema,
  wireMemo: z.string().optional(),
  brandAccountId: z.string().optional(),
});

export const createAutomationConfigSchema = z.object({
  name: z.string().min(1),
  valueType: z.string().optional(),
});

export const splitConfigSchema = z.object({
  sourceWalletId: z.string().optional(),
  splits: z.array(
    z.object({
      percentage: z.number().min(0).max(100),
      destinationWalletId: z.string().optional(),
      destinationBankAccountId: z.string().optional(),
      label: z.string().min(1),
    }),
  ).min(1),
});

export const approvalConfigSchema = z.object({
  message: z.string().optional(),
  timeout: z.string().optional(),
  notifyEmail: z.string().email().optional(),
});

export const webhookSendConfigSchema = z.object({
  url: z.string().url(),
  headers: z.record(z.string()).optional(),
});

export const emailSendConfigSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  body: z.string().min(1),
});

export const logConfigSchema = z.object({
  message: z.string().min(1),
});

export const stepConfigSchema = z.union([
  conditionConfigSchema,
  waitConfigSchema,
  transferConfigSchema,
  swapConfigSchema,
  bankPayoutConfigSchema,
  createAutomationConfigSchema,
  splitConfigSchema,
  approvalConfigSchema,
  webhookSendConfigSchema,
  emailSendConfigSchema,
  logConfigSchema,
]);

export const stepDefinitionSchema = z.object({
  id: z.string().min(1),
  type: stepTypeSchema,
  connectionId: z.string().optional(),
  label: z.string().min(1),
  config: stepConfigSchema,
  onFailure: failureActionSchema.optional(),
});

export const guardrailConfigSchema = z.object({
  maxAmountPerRun: z.string().optional(),
  maxAmountPerDay: z.string().optional(),
  allowedValueTypes: z.array(z.string()).optional(),
  allowedTransferTypes: z.array(z.string()).optional(),
  retryPolicy: z
    .object({
      limit: z.number().int().min(0),
      backoff: z.enum(["linear", "exponential"]),
    })
    .optional(),
  timeoutMinutes: z.number().int().min(1).optional(),
});

export const workflowDefinitionSchema = z.object({
  trigger: triggerDefinitionSchema,
  steps: z.array(stepDefinitionSchema).min(1),
  guardrails: guardrailConfigSchema.optional(),
  uiSteps: z.unknown().optional(),
}).passthrough();
