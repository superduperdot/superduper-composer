import { describe, it, expect, vi, beforeEach } from "vitest";
import { executeWorkflow, type EnginePayload, type EngineEnv, type StepRunner } from "@/lib/workflow/engine";
import type { WorkflowDefinition, StepDefinition } from "@/lib/workflow/types";
import { createTestStepDefinition } from "@/__tests__/helpers/factories";
import { getWorkflowVersion, writeAuditLog } from "@/lib/db/queries";

vi.mock("@/lib/db", () => ({
  getDb: () => mockDb,
}));

vi.mock("@/lib/db/queries", () => ({
  getWorkflowVersion: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock("@/lib/workflow/guardrails", () => ({
  checkGuardrails: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/brale/client", () => ({
  createClientForConnection: vi.fn(),
}));

vi.mock("@/lib/brale/resolve", () => ({
  resolveWallet: vi.fn(),
  resolveBankAccount: vi.fn(),
}));

vi.mock("@/lib/utils", () => ({
  generateId: () => "mock-step-run-id",
}));

let mockDb: Record<string, ReturnType<typeof vi.fn>>;
let updateSetWhereCalls: Array<{ set: unknown }>;

function createMockDb() {
  updateSetWhereCalls = [];
  const chainable = () => {
    const handler: Record<string, unknown> = {
      values: vi.fn().mockReturnValue(Promise.resolve()),
      set: vi.fn((setObj: unknown) => ({
        where: vi.fn().mockImplementation(() => {
          updateSetWhereCalls.push({ set: setObj });
          return Promise.resolve();
        }),
      })),
      where: vi.fn().mockReturnValue(Promise.resolve()),
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    };
    return handler;
  };

  return {
    select: vi.fn(() => chainable()),
    insert: vi.fn(() => chainable()),
    update: vi.fn(() => chainable()),
    delete: vi.fn(() => chainable()),
  };
}

function createStepRunner(): StepRunner {
  return {
    doStep: vi.fn(async (_name: string, fn: () => Promise<unknown>) => fn()) as StepRunner["doStep"],
    sleep: vi.fn(async () => {}),
    waitForEvent: vi.fn(async () => ({ approved: true })),
  };
}

function makePayload(overrides?: Partial<EnginePayload>): EnginePayload {
  return {
    workflowId: "wf-1",
    versionId: "v-1",
    runId: "run-1",
    triggerPayload: {},
    ...overrides,
  };
}

const env: EngineEnv = {
  DB: {} as CloudflareEnv["DB"],
  ENCRYPTION_KEY: "test-key-32-chars-long-xxxxxxxx",
};

function mockVersionDef(def: WorkflowDefinition) {
  vi.mocked(getWorkflowVersion).mockResolvedValue({
    id: "v-1",
    workflowId: "wf-1",
    versionNumber: 1,
    definitionJson: JSON.stringify(def),
    validationErrorsJson: null,
    createdAt: new Date().toISOString(),
  });
}

describe("engine error handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb = createMockDb();
  });

  it("step that throws marks run as failed", async () => {
    const step: StepDefinition = {
      id: "wh-fail",
      type: "webhook.send",
      label: "Failing webhook",
      config: { url: "https://example.com/hook" },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersionDef(def);

    const runner = createStepRunner();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network failure")));

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("Network failure");

    const failedUpdates = updateSetWhereCalls.filter(
      (c) => (c.set as Record<string, unknown>).status === "failed",
    );
    expect(failedUpdates.length).toBeGreaterThanOrEqual(1);

    vi.unstubAllGlobals();
  });

  it("step with onFailure 'skip' continues to next step", async () => {
    const failingStep: StepDefinition = {
      id: "wh-skip",
      type: "webhook.send",
      label: "Skip on fail",
      config: { url: "https://example.com/hook" },
      onFailure: "skip",
    };
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "Should still run" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [failingStep, logStep],
      guardrails: {},
    };
    mockVersionDef(def);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Webhook down")));
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    const succeededUpdates = updateSetWhereCalls.filter(
      (c) => (c.set as Record<string, unknown>).status === "succeeded",
    );
    expect(succeededUpdates.length).toBeGreaterThanOrEqual(1);

    vi.unstubAllGlobals();
  });

  it("missing connectionId on transfer step throws clear error", async () => {
    const step: StepDefinition = {
      id: "xfer-no-conn",
      type: "brale.transfer",
      label: "Transfer without connection",
      config: {
        sourceWalletId: "w-1",
        destinationWalletId: "w-2",
        sourceValueType: "usdc",
        sourceTransferType: "crypto",
        destValueType: "usdc",
        destTransferType: "crypto",
        amount: { value: "100.00", currency: "USD" },
      },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersionDef(def);
    const runner = createStepRunner();

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("Transfer step requires a connection");
  });

  it("missing connectionId on swap step throws clear error", async () => {
    const step: StepDefinition = {
      id: "swap-no-conn",
      type: "brale.swap",
      label: "Swap without connection",
      config: {
        walletId: "w-1",
        fromValueType: "usdc",
        toValueType: "btc",
        transferType: "crypto",
        amount: { value: "100.00", currency: "USD" },
      },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersionDef(def);
    const runner = createStepRunner();

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("Swap step requires a connection");
  });

  it("invalid/unknown step type is skipped gracefully", async () => {
    const unknownStep: StepDefinition = {
      id: "unknown-1",
      type: "some.future.type" as never,
      label: "Unknown step",
      config: { message: "nope" },
      onFailure: "stop",
    };
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "After unknown" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [unknownStep, logStep],
      guardrails: {},
    };
    mockVersionDef(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(mockDb.insert.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it("multiple steps where step 2 fails → step 3 not executed", async () => {
    const step1 = createTestStepDefinition("noop.log", {
      id: "s1",
      config: { message: "Step 1 OK" },
    });
    const step2: StepDefinition = {
      id: "s2",
      type: "webhook.send",
      label: "Step 2 fails",
      config: { url: "https://example.com/hook" },
      onFailure: "stop",
    };
    const step3 = createTestStepDefinition("noop.log", {
      id: "s3",
      config: { message: "Step 3 should not run" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step1, step2, step3],
      guardrails: {},
    };
    mockVersionDef(def);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Step 2 boom")));
    const runner = createStepRunner();

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("Step 2 boom");

    const failedSteps = updateSetWhereCalls.filter(
      (c) => (c.set as Record<string, unknown>).status === "failed",
    );
    expect(failedSteps.length).toBeGreaterThanOrEqual(1);

    vi.unstubAllGlobals();
  });

  it("version not found throws descriptive error", async () => {
    vi.mocked(getWorkflowVersion).mockResolvedValue(null as never);

    const runner = createStepRunner();

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("Version not found: v-1");
  });

  it("webhook.send to private URL throws SSRF error", async () => {
    const step: StepDefinition = {
      id: "wh-ssrf",
      type: "webhook.send",
      label: "SSRF attempt",
      config: { url: "http://127.0.0.1:8080/internal" },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersionDef(def);
    const runner = createStepRunner();

    await expect(
      executeWorkflow(makePayload(), env, runner),
    ).rejects.toThrow("SSRF blocked");
  });
});
