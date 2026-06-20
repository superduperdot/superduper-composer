import { describe, it, expect } from "vitest";
import { computeInheritedFields } from "@/lib/workflow/inherit";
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

const walletA = {
  id: "wallet-a",
  name: "Wallet A",
  chain: "ethereum",
  connectionId: "conn-1",
  transferTypes: ["crypto"],
};
const walletB = {
  id: "wallet-b",
  name: "Wallet B",
  chain: "base",
  connectionId: "conn-1",
  transferTypes: ["base"],
};

describe("computeInheritedFields", () => {
  it("WHEN → SEND inherits connectionId, walletId, transferType", () => {
    const steps: MockStep[] = [
      step({
        type: "WHEN",
        config: {
          triggerType: "wallet_received",
          connectionId: "conn-1",
          walletId: "wallet-a",
        },
      }),
      step({ type: "SEND", config: {} }),
    ];

    const inherited = computeInheritedFields(steps, 1, [walletA]);
    expect(inherited.connectionId).toBe("conn-1");
    expect(inherited.sourceWalletId).toBe("wallet-a");
    expect(inherited.transferType).toBe("crypto");
  });

  it("WHEN → IF → SEND (IF passes through inheritance)", () => {
    const steps: MockStep[] = [
      step({
        type: "WHEN",
        config: {
          triggerType: "wallet_received",
          connectionId: "conn-1",
          walletId: "wallet-a",
        },
      }),
      step({ type: "IF", config: { field: "amount", operator: "gt", value: "10" } }),
      step({ type: "SEND", config: {} }),
    ];

    const inherited = computeInheritedFields(steps, 2, [walletA]);
    expect(inherited.connectionId).toBe("conn-1");
    expect(inherited.sourceWalletId).toBe("wallet-a");
  });

  it("WHEN → SEND → SEND (second SEND gets first's output)", () => {
    const steps: MockStep[] = [
      step({
        type: "WHEN",
        config: {
          triggerType: "wallet_received",
          connectionId: "conn-1",
          walletId: "wallet-a",
        },
      }),
      step({
        type: "SEND",
        label: "First Send",
        config: {
          connectionId: "conn-1",
          destinationType: "wallet",
          destinationWalletId: "wallet-b",
          destValueType: "usdc",
        },
      }),
      step({ type: "SEND", config: {} }),
    ];

    const inherited = computeInheritedFields(steps, 2, [walletA, walletB]);
    expect(inherited.sourceWalletId).toBe("wallet-b");
    expect(inherited.connectionId).toBe("conn-1");
  });

  it("WHEN → SWAP → SEND (SEND gets swap's output context)", () => {
    const steps: MockStep[] = [
      step({
        type: "WHEN",
        config: {
          triggerType: "wallet_received",
          connectionId: "conn-1",
          walletId: "wallet-a",
        },
      }),
      step({
        type: "SWAP",
        label: "Swap USDC to SBC",
        config: {
          connectionId: "conn-1",
          sourceWalletId: "wallet-a",
          toValueType: "sbc",
          transferType: "base",
        },
      }),
      step({ type: "SEND", config: {} }),
    ];

    const inherited = computeInheritedFields(steps, 2, [walletA]);
    expect(inherited.valueType).toBe("sbc");
    expect(inherited.sourceWalletId).toBe("wallet-a");
  });

  it("no WHEN step → returns empty inheritance", () => {
    const steps: MockStep[] = [step({ type: "SEND", config: {} })];
    const inherited = computeInheritedFields(steps, 0, [walletA]);
    expect(inherited).toEqual({});
  });

  it("wallet with transferTypes array uses first element", () => {
    const multiChainWallet = {
      id: "wallet-multi",
      name: "Multi",
      chain: "ethereum",
      transferTypes: ["base", "ethereum"],
    };
    const steps: MockStep[] = [
      step({
        type: "WHEN",
        config: {
          triggerType: "wallet_received",
          connectionId: "conn-1",
          walletId: "wallet-multi",
        },
      }),
      step({ type: "SEND", config: {} }),
    ];

    const inherited = computeInheritedFields(steps, 1, [multiChainWallet]);
    expect(inherited.transferType).toBe("base");
  });
});
