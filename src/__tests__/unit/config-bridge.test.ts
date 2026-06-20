import { describe, it, expect } from "vitest";
import { bridgeUIStepToEngine } from "@/lib/workflow/config-bridge";

function uiStep(type: string, config: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    type,
    label: `Test ${type}`,
    config,
  };
}

describe("bridgeUIStepToEngine", () => {
  it("UI SEND to wallet → engine brale.transfer", () => {
    const result = bridgeUIStepToEngine(
      uiStep("SEND", {
        connectionId: "conn-1",
        sourceWalletId: "w-src",
        destinationType: "wallet",
        destinationWalletId: "w-dst",
        valueType: "usdc",
        transferType: "ethereum",
        amount: "100",
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.transfer");
    expect(result!.connectionId).toBe("conn-1");
    const cfg = result!.config as Record<string, unknown>;
    expect(cfg.sourceWalletId).toBe("w-src");
    expect(cfg.destinationWalletId).toBe("w-dst");
  });

  it("UI SEND to bank → engine brale.bank_payout", () => {
    const result = bridgeUIStepToEngine(
      uiStep("SEND", {
        connectionId: "conn-1",
        sourceWalletId: "w-src",
        destinationType: "bank",
        bankAccountId: "bank-1",
        valueType: "usdc",
        transferType: "wire",
        amount: "500",
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.bank_payout");
  });

  it("UI SWAP same-chain → engine brale.swap", () => {
    const result = bridgeUIStepToEngine(
      uiStep("SWAP", {
        connectionId: "conn-1",
        sourceWalletId: "w-1",
        valueType: "usdc",
        toValueType: "sbc",
        transferType: "base",
        amount: "200",
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.swap");
  });

  it("UI SWAP cross-chain → engine brale.transfer", () => {
    const result = bridgeUIStepToEngine(
      uiStep("SWAP", {
        connectionId: "conn-1",
        sourceWalletId: "w-1",
        valueType: "usdc",
        toValueType: "usdc",
        transferType: "ethereum",
        toTransferType: "base",
        amount: "200",
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.transfer");
  });

  it("UI SPLIT → engine split with sourceWalletId", () => {
    const result = bridgeUIStepToEngine(
      uiStep("SPLIT", {
        connectionId: "conn-1",
        sourceWalletId: "w-src",
        splits: [
          { percentage: 50, destinationWalletId: "w-a", label: "A" },
          { percentage: 50, destinationWalletId: "w-b", label: "B" },
        ],
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("split");
    const cfg = result!.config as { sourceWalletId?: string; splits: unknown[] };
    expect(cfg.sourceWalletId).toBe("w-src");
    expect(cfg.splits).toHaveLength(2);
  });

  it("UI WHEN → returns null (not an engine step)", () => {
    const result = bridgeUIStepToEngine(
      uiStep("WHEN", { triggerType: "wallet_received" }),
    );
    expect(result).toBeNull();
  });

  it("missing config fields → safe defaults", () => {
    const result = bridgeUIStepToEngine(uiStep("SEND", {}));
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.transfer");
    const cfg = result!.config as Record<string, unknown>;
    const amount = cfg.amount as { value: string };
    expect(amount.value).toBe("0");
  });
});
