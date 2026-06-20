import { describe, it, expect } from "vitest";
import { validateWorkflow } from "@/lib/workflow/validate";
import type { MockStep } from "@/lib/mock-data";

function step(overrides: Partial<MockStep> & { type: MockStep["type"] }): MockStep {
  return {
    id: crypto.randomUUID(),
    label: overrides.label ?? `${overrides.type} step`,
    description: "",
    config: {},
    ...overrides,
  };
}

const wallets = [
  { id: "w-src", name: "Source", chain: "ethereum", transferTypes: ["crypto"] },
  { id: "w-dst", name: "Dest", chain: "ethereum", transferTypes: ["crypto"] },
];

describe("validateWorkflow", () => {
  it("empty workflow → error", () => {
    const result = validateWorkflow([], wallets);
    expect(result.valid).toBe(false);
    expect(result.globalErrors.length).toBeGreaterThan(0);
  });

  it("no WHEN step → error", () => {
    const result = validateWorkflow(
      [step({ type: "SEND", config: { connectionId: "c", sourceWalletId: "w-src", destinationWalletId: "w-dst", transferType: "crypto", amount: "10" } })],
      wallets,
    );
    expect(result.valid).toBe(false);
    expect(result.globalErrors.some((e) => e.includes("WHEN"))).toBe(true);
  });

  it("SEND missing connectionId → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({ type: "SEND", config: { destinationWalletId: "w-dst", amount: "10", transferType: "crypto" } }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const sendErrors = result.stepErrors.find((s) => s.stepLabel.includes("SEND"));
    expect(sendErrors?.errors.some((e) => e.toLowerCase().includes("connection"))).toBe(true);
  });

  it("SEND missing destination → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({
          type: "SEND",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            destinationType: "wallet",
            transferType: "crypto",
            amount: "10",
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const sendErrors = result.stepErrors.find((s) => s.stepLabel.includes("SEND"));
    expect(sendErrors?.errors.some((e) => e.toLowerCase().includes("destination"))).toBe(true);
  });

  it("SEND with amount 0 → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({
          type: "SEND",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            destinationWalletId: "w-dst",
            transferType: "crypto",
            amount: "0",
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const sendErrors = result.stepErrors.find((s) => s.stepLabel.includes("SEND"));
    expect(sendErrors?.errors.some((e) => e.toLowerCase().includes("amount"))).toBe(true);
  });

  it("SPLIT percentages = 90 → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({
          type: "SPLIT",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            splits: [
              { percentage: 50, destinationWalletId: "w-dst", label: "A" },
              { percentage: 40, destinationWalletId: "w-dst", label: "B" },
            ],
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const splitErrors = result.stepErrors.find((s) => s.stepLabel.includes("SPLIT"));
    expect(splitErrors?.errors.some((e) => e.includes("100%"))).toBe(true);
  });

  it("SPLIT no destinations → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({
          type: "SPLIT",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            splits: [],
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const splitErrors = result.stepErrors.find((s) => s.stepLabel.includes("SPLIT"));
    expect(splitErrors?.errors.some((e) => e.toLowerCase().includes("destination"))).toBe(true);
  });

  it("SWAP same source and dest → error", () => {
    const result = validateWorkflow(
      [
        step({ type: "WHEN", config: { triggerType: "manual" } }),
        step({
          type: "SWAP",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            valueType: "usdc",
            toValueType: "usdc",
            transferType: "ethereum",
            amount: "100",
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(false);
    const swapErrors = result.stepErrors.find((s) => s.stepLabel.includes("SWAP"));
    expect(swapErrors?.errors.some((e) => e.toLowerCase().includes("differ"))).toBe(true);
  });

  it("valid complete workflow → no errors", () => {
    const result = validateWorkflow(
      [
        step({
          type: "WHEN",
          config: {
            triggerType: "wallet_received",
            connectionId: "c",
            walletId: "w-src",
          },
        }),
        step({
          type: "SEND",
          config: {
            connectionId: "c",
            sourceWalletId: "w-src",
            destinationType: "wallet",
            destinationWalletId: "w-dst",
            transferType: "crypto",
            amount: "100",
          },
        }),
      ],
      wallets,
    );
    expect(result.valid).toBe(true);
    expect(result.stepErrors).toHaveLength(0);
    expect(result.globalErrors).toHaveLength(0);
  });
});
