import { describe, it, expect } from "vitest";
import { checkGuardrails } from "@/lib/workflow/guardrails";
import { createTestDb } from "@/__tests__/helpers/db";
import type {
  GuardrailConfig,
  StepDefinition,
  TransferConfig,
} from "@/lib/workflow/types";

function transferStep(overrides: Partial<TransferConfig> = {}): StepDefinition {
  return {
    id: "step-fin-1",
    type: "brale.transfer",
    label: "Financial test transfer",
    onFailure: "stop",
    config: {
      sourceWalletId: "w-src",
      destinationWalletId: "w-dst",
      sourceValueType: "USD",
      sourceTransferType: "ach",
      destValueType: "USD",
      destTransferType: "ach",
      amount: { value: "100.00", currency: "USD" },
      ...overrides,
    } satisfies TransferConfig,
  };
}

describe("guardrail-enforcement: money-safety limits", () => {
  it("maxAmountPerRun: $101 transfer with $100 limit → violation", async () => {
    const db = createTestDb();
    const step = transferStep({ amount: { value: "101.00", currency: "USD" } });
    const guardrails: GuardrailConfig = { maxAmountPerRun: "100" };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);

    expect(violations).toHaveLength(1);
    expect(violations[0].rule).toBe("maxAmountPerRun");
    expect(violations[0].message).toContain("101");
    expect(violations[0].message).toContain("100");
  });

  it("maxAmountPerRun: $99 transfer with $100 limit → allowed (empty)", async () => {
    const db = createTestDb();
    const step = transferStep({ amount: { value: "99.00", currency: "USD" } });
    const guardrails: GuardrailConfig = { maxAmountPerRun: "100" };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);

    expect(violations).toHaveLength(0);
  });

  it('allowedValueTypes: "BTC" when only ["USD", "SBC"] → violation', async () => {
    const db = createTestDb();
    const step = transferStep({
      sourceValueType: "BTC",
      destValueType: "BTC",
    });
    const guardrails: GuardrailConfig = {
      allowedValueTypes: ["USD", "SBC"],
    };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);

    expect(violations.length).toBeGreaterThanOrEqual(1);
    const vtViolations = violations.filter((v) => v.rule === "allowedValueTypes");
    expect(vtViolations.length).toBeGreaterThanOrEqual(1);
    expect(vtViolations.some((v) => v.message.includes("BTC"))).toBe(true);
  });

  it('allowedTransferTypes: "wire" when only ["ach"] → violation', async () => {
    const db = createTestDb();
    const step = transferStep({
      sourceTransferType: "wire",
      destTransferType: "wire",
    });
    const guardrails: GuardrailConfig = {
      allowedTransferTypes: ["ach"],
    };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);

    expect(violations.length).toBeGreaterThanOrEqual(1);
    const ttViolations = violations.filter((v) => v.rule === "allowedTransferTypes");
    expect(ttViolations.length).toBeGreaterThanOrEqual(1);
    expect(ttViolations.some((v) => v.message.includes("wire"))).toBe(true);
  });
});
