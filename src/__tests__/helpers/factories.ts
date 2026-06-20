import type {
  WorkflowDefinition,
  StepDefinition,
  StepType,
  TriggerDefinition,
  GuardrailConfig,
  TransferConfig,
  StepConfig,
} from "@/lib/workflow/types";

export function createTestWorkflow(overrides?: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    name: "Test Workflow",
    description: "A test workflow for unit testing",
    status: "draft" as const,
    activeVersionId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    archivedAt: null,
    ...overrides,
  };
}

export function createTestWallet(overrides?: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    connectionId: crypto.randomUUID(),
    name: "Test Wallet",
    braleAddressId: `addr_${crypto.randomUUID().slice(0, 8)}`,
    addressType: "internal" as const,
    address: "0x742d35Cc6634C0532925a3b844Bc9e7595f2bD28",
    chain: "ethereum",
    transferTypesJson: JSON.stringify(["crypto"]),
    valueTypesJson: JSON.stringify(["usdc"]),
    balanceCached: "1000.00",
    lastSyncedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createTestConnection(overrides?: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    name: "Test Connection",
    clientIdEnc: "enc_client_id_mock",
    clientSecretEnc: "enc_client_secret_mock",
    webhookSecretEnc: "enc_webhook_secret_mock",
    environment: "mainnet" as const,
    braleAccountId: `acct_${crypto.randomUUID().slice(0, 8)}`,
    status: "active" as const,
    lastSyncedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createTestRun(overrides?: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    workflowId: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    status: "running" as const,
    triggerType: "manual.run",
    triggerPayloadJson: JSON.stringify({ source: "test" }),
    cfWorkflowInstanceId: null,
    idempotencyScope: null,
    startedAt: new Date().toISOString(),
    completedAt: null,
    errorCode: null,
    errorMessage: null,
    ...overrides,
  };
}

export function createTestStepDefinition(
  type: StepType = "brale.transfer",
  overrides?: Partial<StepDefinition>,
): StepDefinition {
  const configs: Record<string, StepConfig> = {
    "brale.transfer": {
      sourceWalletId: crypto.randomUUID(),
      destinationWalletId: crypto.randomUUID(),
      sourceValueType: "usdc",
      sourceTransferType: "crypto",
      destValueType: "usdc",
      destTransferType: "crypto",
      amount: { value: "100.00", currency: "USD" },
    } satisfies TransferConfig,
    "noop.log": { message: "Test log step" },
    condition: { field: "trigger.amount", operator: "gt", value: "50" },
    wait: { duration: "5m" },
    approval: { message: "Approve this transfer?", timeout: "24h" },
  };

  return {
    id: crypto.randomUUID(),
    type,
    label: `Test ${type} step`,
    config: configs[type] ?? configs["noop.log"]!,
    onFailure: "stop",
    ...overrides,
  };
}

export function createTestTriggerPayload(overrides?: Record<string, unknown>) {
  return {
    amount: { value: "500.00", currency: "USD" },
    address: "0x742d35Cc6634C0532925a3b844Bc9e7595f2bD28",
    chain: "ethereum",
    valueType: "usdc",
    transferType: "crypto",
    transactionId: `tx_${crypto.randomUUID().slice(0, 12)}`,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

export function createTestWorkflowDefinition(
  overrides?: Partial<WorkflowDefinition>,
): WorkflowDefinition {
  const trigger: TriggerDefinition = { type: "manual.run" };
  const steps: StepDefinition[] = [createTestStepDefinition("noop.log")];
  const guardrails: GuardrailConfig = {
    maxAmountPerRun: "10000",
    retryPolicy: { limit: 3, backoff: "exponential" },
    timeoutMinutes: 30,
  };

  return { trigger, steps, guardrails, ...overrides };
}
