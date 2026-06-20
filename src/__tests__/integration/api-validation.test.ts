import { describe, it, expect } from "vitest";
import { workflowDefinitionSchema } from "@/lib/workflow/schema";

describe("workflow definition schema validation", () => {
  it("valid workflow definition passes validation", () => {
    const valid = {
      trigger: { type: "manual.run" },
      steps: [
        {
          id: "step-1",
          type: "noop.log",
          label: "Log something",
          config: { message: "Hello" },
        },
      ],
      guardrails: {
        maxAmountPerRun: "10000",
        retryPolicy: { limit: 3, backoff: "exponential" },
        timeoutMinutes: 30,
      },
    };

    const result = workflowDefinitionSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("missing trigger fails validation", () => {
    const invalid = {
      steps: [
        {
          id: "step-1",
          type: "noop.log",
          label: "Log something",
          config: { message: "Hello" },
        },
      ],
    };

    const result = workflowDefinitionSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path[0]);
      expect(fields).toContain("trigger");
    }
  });

  it("empty steps array fails validation", () => {
    const invalid = {
      trigger: { type: "manual.run" },
      steps: [],
    };

    const result = workflowDefinitionSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      const stepsIssue = result.error.issues.find((i) => i.path[0] === "steps");
      expect(stepsIssue).toBeDefined();
    }
  });

  it("invalid step type fails validation", () => {
    const invalid = {
      trigger: { type: "manual.run" },
      steps: [
        {
          id: "step-1",
          type: "nonexistent.step",
          label: "Bad step",
          config: { message: "nope" },
        },
      ],
    };

    const result = workflowDefinitionSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("extra fields pass through (passthrough mode)", () => {
    const withExtras = {
      trigger: { type: "manual.run" },
      steps: [
        {
          id: "step-1",
          type: "noop.log",
          label: "Log something",
          config: { message: "Hello" },
        },
      ],
      uiSteps: [{ x: 0, y: 0 }],
      customMeta: "extra field",
    };

    const result = workflowDefinitionSchema.safeParse(withExtras);
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.data as Record<string, unknown>).customMeta).toBe("extra field");
    }
  });

  it("validates condition step config correctly", () => {
    const valid = {
      trigger: { type: "manual.run" },
      steps: [
        {
          id: "cond-1",
          type: "condition",
          label: "Check amount",
          config: { field: "amount", operator: "gt", value: "100" },
        },
      ],
    };

    const result = workflowDefinitionSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("validates all trigger types", () => {
    const triggers = [
      { type: "manual.run" },
      { type: "wallet.received_funds", walletId: "w-1" },
      { type: "deposit.fiat_received", depositAccountId: "d-1" },
      { type: "webhook.received", endpointId: "ep-1" },
      { type: "schedule.cron", expression: "0 9 * * 1" },
    ];

    for (const trigger of triggers) {
      const def = {
        trigger,
        steps: [
          {
            id: "s1",
            type: "noop.log",
            label: "Log",
            config: { message: "test" },
          },
        ],
      };
      const result = workflowDefinitionSchema.safeParse(def);
      expect(result.success).toBe(true);
    }
  });
});
