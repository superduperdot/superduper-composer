import { describe, it, expect } from "vitest";
import { checkGuardrails } from "@/lib/workflow/guardrails";
import { createTestDb } from "@/__tests__/helpers/db";
import { createTestStepDefinition } from "@/__tests__/helpers/factories";
import type { GuardrailConfig, TransferConfig, SplitConfig } from "@/lib/workflow/types";

describe("checkGuardrails", () => {
  it("maxAmountPerRun blocks over-limit → returns violation", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("brale.transfer", {
      config: {
        sourceWalletId: "w-1",
        destinationWalletId: "w-2",
        sourceValueType: "usdc",
        sourceTransferType: "crypto",
        destValueType: "usdc",
        destTransferType: "crypto",
        amount: { value: "5000.00", currency: "USD" },
      } satisfies TransferConfig,
    });
    const guardrails: GuardrailConfig = { maxAmountPerRun: "1000" };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);
    expect(violations).toHaveLength(1);
    expect(violations[0].rule).toBe("maxAmountPerRun");
  });

  it("maxAmountPerRun allows under-limit → returns empty", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("brale.transfer", {
      config: {
        sourceWalletId: "w-1",
        destinationWalletId: "w-2",
        sourceValueType: "usdc",
        sourceTransferType: "crypto",
        destValueType: "usdc",
        destTransferType: "crypto",
        amount: { value: "500.00", currency: "USD" },
      } satisfies TransferConfig,
    });
    const guardrails: GuardrailConfig = { maxAmountPerRun: "1000" };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);
    expect(violations).toHaveLength(0);
  });

  it("allowedValueTypes blocks disallowed → returns violation", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("brale.transfer", {
      config: {
        sourceWalletId: "w-1",
        destinationWalletId: "w-2",
        sourceValueType: "usdc",
        sourceTransferType: "crypto",
        destValueType: "btc",
        destTransferType: "crypto",
        amount: { value: "100.00", currency: "USD" },
      } satisfies TransferConfig,
    });
    const guardrails: GuardrailConfig = { allowedValueTypes: ["usdc"] };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.some((v) => v.rule === "allowedValueTypes")).toBe(true);
  });

  it("allowedTransferTypes blocks disallowed → returns violation", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("brale.transfer", {
      config: {
        sourceWalletId: "w-1",
        destinationWalletId: "w-2",
        sourceValueType: "usdc",
        sourceTransferType: "wire",
        destValueType: "usdc",
        destTransferType: "crypto",
        amount: { value: "100.00", currency: "USD" },
      } satisfies TransferConfig,
    });
    const guardrails: GuardrailConfig = { allowedTransferTypes: ["crypto"] };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.some((v) => v.rule === "allowedTransferTypes")).toBe(true);
  });

  it("empty guardrails config → all checks pass", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("brale.transfer");
    const guardrails: GuardrailConfig = {};

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails);
    expect(violations).toHaveLength(0);
  });

  it("split steps use triggerPayload amount", async () => {
    const db = createTestDb();
    const step = createTestStepDefinition("split" as never, {
      type: "split",
      config: {
        sourceWalletId: "w-1",
        splits: [
          { percentage: 50, destinationWalletId: "w-2", label: "A" },
          { percentage: 50, destinationWalletId: "w-3", label: "B" },
        ],
      } satisfies SplitConfig,
    });
    const guardrails: GuardrailConfig = { maxAmountPerRun: "100" };
    const triggerPayload = { amount: "5000" };

    const violations = await checkGuardrails(db, "wf-1", "run-1", step, guardrails, triggerPayload);
    expect(violations).toHaveLength(1);
    expect(violations[0].rule).toBe("maxAmountPerRun");
  });
});
