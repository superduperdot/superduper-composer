export type WorkflowStatus = "draft" | "active" | "paused" | "archived";
export type RunStatus =
  | "created"
  | "triggered"
  | "waiting"
  | "running"
  | "needs_approval"
  | "succeeded"
  | "failed"
  | "retrying"
  | "cancelled"
  | "expired";
export type StepRunStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";
export type FailureAction = "stop" | "skip" | "retry";

export interface AmountFilter {
  operator: "gt" | "gte" | "lt" | "lte" | "eq";
  value: string;
  valueType?: string;
}

export type TriggerDefinition =
  | { type: "wallet.received_funds"; walletId: string; filters?: AmountFilter }
  | { type: "deposit.fiat_received"; depositAccountId: string; filters?: AmountFilter }
  | { type: "webhook.received"; endpointId: string }
  | { type: "schedule.cron"; expression: string }
  | { type: "manual.run" };

export type StepType =
  | "condition"
  | "wait"
  | "brale.transfer"
  | "brale.swap"
  | "brale.bank_payout"
  | "brale.create_automation"
  | "split"
  | "approval"
  | "webhook.send"
  | "email.send"
  | "noop.log";

export interface ConditionConfig {
  field: string;
  operator: "gt" | "gte" | "lt" | "lte" | "eq" | "neq" | "contains";
  value: string;
}

export interface WaitConfig {
  duration: string;
}

export interface TransferConfig {
  sourceWalletId?: string;
  destinationWalletId?: string;
  destinationBankAccountId?: string;
  externalAddress?: string;
  sourceValueType: string;
  sourceTransferType: string;
  destValueType: string;
  destTransferType: string;
  amount: { value: string; currency: string };
  wireMemo?: string;
  brandAccountId?: string;
}

export interface SwapConfig {
  walletId: string;
  fromValueType: string;
  toValueType: string;
  transferType: string;
  amount: { value: string; currency: string };
}

export interface BankPayoutConfig {
  sourceWalletId: string;
  bankAccountId: string;
  sourceValueType: string;
  sourceTransferType: string;
  transferType: string;
  amount: { value: string; currency: string };
  wireMemo?: string;
  brandAccountId?: string;
}

export interface CreateAutomationConfig {
  name: string;
  valueType?: string;
}

export interface SplitConfig {
  sourceWalletId?: string;
  splits: Array<{
    percentage: number;
    destinationWalletId?: string;
    destinationBankAccountId?: string;
    label: string;
  }>;
}

export interface ApprovalConfig {
  message?: string;
  timeout?: string;
  notifyEmail?: string;
}

export interface WebhookSendConfig {
  url: string;
  headers?: Record<string, string>;
}

export interface EmailSendConfig {
  to: string;
  subject: string;
  body: string;
}

export interface LogConfig {
  message: string;
}

export type StepConfig =
  | ConditionConfig
  | WaitConfig
  | TransferConfig
  | SwapConfig
  | BankPayoutConfig
  | CreateAutomationConfig
  | SplitConfig
  | ApprovalConfig
  | WebhookSendConfig
  | EmailSendConfig
  | LogConfig;

export interface StepDefinition {
  id: string;
  type: StepType;
  connectionId?: string;
  label: string;
  config: StepConfig;
  onFailure?: FailureAction;
}

export interface GuardrailConfig {
  maxAmountPerRun?: string;
  maxAmountPerDay?: string;
  allowedValueTypes?: string[];
  allowedTransferTypes?: string[];
  retryPolicy?: { limit: number; backoff: "linear" | "exponential" };
  timeoutMinutes?: number;
}

export interface WorkflowDefinition {
  trigger: TriggerDefinition;
  steps: StepDefinition[];
  guardrails: GuardrailConfig;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  definition: WorkflowDefinition;
}
