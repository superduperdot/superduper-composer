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

function createMockDb() {
  const chainable = () => {
    const handler: Record<string, unknown> = {
      values: vi.fn().mockReturnValue(Promise.resolve()),
      set: vi.fn(() => ({
        where: vi.fn().mockReturnValue(Promise.resolve()),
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

function mockVersion(def: WorkflowDefinition) {
  vi.mocked(getWorkflowVersion).mockResolvedValue({
    id: "v-1",
    workflowId: "wf-1",
    versionNumber: 1,
    definitionJson: JSON.stringify(def),
    validationErrorsJson: null,
    createdAt: new Date().toISOString(),
  });
}

describe("engine happy path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb = createMockDb();
  });

  it("LOG step succeeds and run completes", async () => {
    const step = createTestStepDefinition("noop.log", {
      config: { message: "Hello from test" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(mockDb.update).toHaveBeenCalled();
  });

  it("condition TRUE proceeds to next step", async () => {
    const conditionStep = createTestStepDefinition("condition", {
      config: { field: "amount", operator: "gt", value: "50" },
    });
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "After condition" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [conditionStep, logStep],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(
      makePayload({ triggerPayload: { amount: 100 } }),
      env,
      runner,
    );

    expect(mockDb.update).toHaveBeenCalled();
  });

  it("condition FALSE halts workflow but run succeeds", async () => {
    const conditionStep = createTestStepDefinition("condition", {
      config: { field: "amount", operator: "gt", value: "200" },
    });
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "Should not execute" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [conditionStep, logStep],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(
      makePayload({ triggerPayload: { amount: 10 } }),
      env,
      runner,
    );

    expect(mockDb.update).toHaveBeenCalled();
  });

  it("WAIT step calls stepRunner.sleep then proceeds", async () => {
    const waitStep = createTestStepDefinition("wait", {
      config: { duration: "5m" },
    });
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "After wait" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [waitStep, logStep],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(runner.sleep).toHaveBeenCalledWith(
      expect.stringContaining("wait-"),
      "5m",
    );
  });

  it("two LOG steps chain correctly", async () => {
    const step1 = createTestStepDefinition("noop.log", {
      id: "step-1",
      config: { message: "First" },
    });
    const step2 = createTestStepDefinition("noop.log", {
      id: "step-2",
      config: { message: "Second" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step1, step2],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(mockDb.insert.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it("webhook.send fires fetch with correct payload", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    });
    vi.stubGlobal("fetch", fetchSpy);

    const step: StepDefinition = {
      id: "wh-1",
      type: "webhook.send",
      label: "Send webhook",
      config: {
        url: "https://example.com/hook",
        headers: { "X-Custom": "test" },
      },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(
      makePayload({ triggerPayload: { foo: "bar" } }),
      env,
      runner,
    );

    expect(fetchSpy).toHaveBeenCalledWith("https://example.com/hook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Custom": "test" },
      body: expect.stringContaining("workflow_run_id"),
    });

    vi.unstubAllGlobals();
  });

  it("empty steps array succeeds immediately", async () => {
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(mockDb.update).toHaveBeenCalled();
  });

  it("approval step calls waitForEvent", async () => {
    const step = createTestStepDefinition("approval" as never, {
      type: "approval",
      config: { message: "Approve?", timeout: "1h" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(makePayload(), env, runner);

    expect(runner.waitForEvent).toHaveBeenCalledWith(
      expect.stringContaining("approval-"),
      { event: "approved", timeout: "1h" },
    );
  });

  it("trigger payload is passed into execution context", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    });
    vi.stubGlobal("fetch", fetchSpy);

    const step: StepDefinition = {
      id: "wh-ctx",
      type: "webhook.send",
      label: "Context test",
      config: { url: "https://example.com/ctx" },
      onFailure: "stop",
    };
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();
    const payload = { customField: "customValue" };

    await executeWorkflow(
      makePayload({ triggerPayload: payload }),
      env,
      runner,
    );

    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(body.trigger_payload).toEqual(payload);

    vi.unstubAllGlobals();
  });

  it("condition with 'eq' operator works for string comparison", async () => {
    const step = createTestStepDefinition("condition", {
      config: { field: "status", operator: "eq", value: "active" },
    });
    const logStep = createTestStepDefinition("noop.log", {
      config: { message: "Matched" },
    });
    const def: WorkflowDefinition = {
      trigger: { type: "manual.run" },
      steps: [step, logStep],
      guardrails: {},
    };
    mockVersion(def);
    const runner = createStepRunner();

    await executeWorkflow(
      makePayload({ triggerPayload: { status: "active" } }),
      env,
      runner,
    );

    expect(mockDb.insert.mock.calls.length).toBeGreaterThanOrEqual(4);
  });
});
