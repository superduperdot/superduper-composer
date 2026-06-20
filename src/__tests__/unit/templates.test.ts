/**
 * Template test harness: validates that every template can be configured,
 * bridged to engine format, validated, and executed with custodial wallets.
 */
import { describe, it, expect } from "vitest";
import { mockTemplates, type MockStep } from "@/lib/mock-data";
import { bridgeUIStepToEngine, bridgeUIDefinitionToEngine } from "@/lib/workflow/config-bridge";
import { validateWorkflow } from "@/lib/workflow/validate";

const CONN_ID = "conn-test";
const WALLET_SRC = "w-src";
const WALLET_DST = "w-dst";
const BANK_ACCT = "bank-1";

const testWallets = [
  { id: WALLET_SRC, name: "Source Wallet", chain: "base", connectionId: CONN_ID, addressType: "internal" as const, transferTypes: ["base"], valueTypes: ["USDC"] },
  { id: WALLET_DST, name: "Dest Wallet", chain: "base", connectionId: CONN_ID, addressType: "internal" as const, transferTypes: ["base"], valueTypes: ["USDC"] },
];

describe("Template inventory", () => {
  it("has at least 6 templates", () => {
    expect(mockTemplates.length).toBeGreaterThanOrEqual(6);
  });

  it("every template has a unique id", () => {
    const ids = mockTemplates.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every template has required metadata", () => {
    for (const tpl of mockTemplates) {
      expect(tpl.name).toBeTruthy();
      expect(tpl.description).toBeTruthy();
      expect(tpl.category).toBeTruthy();
      expect(tpl.triggerType).toBeTruthy();
      expect(tpl.steps.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("every template starts with a WHEN step", () => {
    for (const tpl of mockTemplates) {
      expect(tpl.steps[0].type).toBe("WHEN");
    }
  });

  it("every WHEN step has a triggerType in its config", () => {
    for (const tpl of mockTemplates) {
      const when = tpl.steps[0];
      expect(when.config.triggerType).toBeTruthy();
    }
  });

  it("every NOTIFY step has a notifyType in its config", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type === "NOTIFY") {
          expect(step.config.notifyType).toBeTruthy();
        }
      }
    }
  });

  it("every IF step has field, operator, and value defaults", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type === "IF") {
          expect(step.config.field).toBeTruthy();
          expect(step.config.operator).toBeTruthy();
          expect(step.config.value).toBeDefined();
        }
      }
    }
  });
});

describe("Template step bridging", () => {
  it("WHEN steps return null (not engine steps)", () => {
    for (const tpl of mockTemplates) {
      const when = tpl.steps[0];
      const result = bridgeUIStepToEngine({ ...when, config: when.config });
      expect(result).toBeNull();
    }
  });

  it("IF steps bridge to condition type", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "IF") continue;
        const result = bridgeUIStepToEngine(step);
        expect(result).not.toBeNull();
        expect(result!.type).toBe("condition");
        const cfg = result!.config as { field: string; operator: string; value: string };
        expect(cfg.field).toBeTruthy();
        expect(cfg.operator).toBeTruthy();
        expect(cfg.value).toBeDefined();
      }
    }
  });

  it("SEND steps bridge to brale.transfer or brale.bank_payout", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "SEND") continue;
        const enriched = { ...step, config: { ...step.config, connectionId: CONN_ID, sourceWalletId: WALLET_SRC, destinationWalletId: WALLET_DST, bankAccountId: BANK_ACCT, valueType: "USDC", transferType: "base", amount: "1.00" } };
        const result = bridgeUIStepToEngine(enriched);
        expect(result).not.toBeNull();
        if (step.config.destinationType === "bank") {
          expect(result!.type).toBe("brale.bank_payout");
        } else {
          expect(result!.type).toBe("brale.transfer");
        }
      }
    }
  });

  it("SWAP steps bridge to brale.swap", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "SWAP") continue;
        const enriched = { ...step, config: { ...step.config, connectionId: CONN_ID, sourceWalletId: WALLET_SRC, valueType: "SBC", toValueType: "USDC", transferType: "base", amount: "1.00" } };
        const result = bridgeUIStepToEngine(enriched);
        expect(result).not.toBeNull();
        expect(result!.type).toBe("brale.swap");
      }
    }
  });

  it("SPLIT steps bridge to split type", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "SPLIT") continue;
        const enriched = {
          ...step,
          config: {
            ...step.config,
            connectionId: CONN_ID,
            sourceWalletId: WALLET_SRC,
            splits: [
              { percentage: 70, destinationWalletId: WALLET_DST, label: "Primary" },
              { percentage: 30, destinationWalletId: WALLET_SRC, label: "Secondary" },
            ],
          },
        };
        const result = bridgeUIStepToEngine(enriched);
        expect(result).not.toBeNull();
        expect(result!.type).toBe("split");
      }
    }
  });

  it("APPROVE steps bridge to approval type", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "APPROVE") continue;
        const result = bridgeUIStepToEngine(step);
        expect(result).not.toBeNull();
        expect(result!.type).toBe("approval");
      }
    }
  });

  it("NOTIFY steps bridge to webhook.send or email.send", () => {
    for (const tpl of mockTemplates) {
      for (const step of tpl.steps) {
        if (step.type !== "NOTIFY") continue;
        const enriched = { ...step, config: { ...step.config, target: "https://example.com/hook" } };
        const result = bridgeUIStepToEngine(enriched);
        expect(result).not.toBeNull();
        expect(["webhook.send", "email.send"]).toContain(result!.type);
      }
    }
  });
});

describe("Template validation — unconfigured (raw template)", () => {
  it("unconfigured templates produce validation errors (not crashes)", () => {
    for (const tpl of mockTemplates) {
      const steps = tpl.steps as MockStep[];
      const result = validateWorkflow(steps, testWallets);
      expect(result.valid).toBe(false);
      expect(result.stepErrors.length + result.globalErrors.length).toBeGreaterThan(0);
    }
  });
});

describe("Template validation — fully configured for custodial wallets", () => {
  function configureTemplate(tpl: typeof mockTemplates[0]): MockStep[] {
    return tpl.steps.map((step) => {
      const base = { ...step, config: { ...step.config } };
      switch (step.type) {
        case "WHEN":
          if (step.config.triggerType === "wallet_received") {
            base.config = { ...base.config, connectionId: CONN_ID, walletId: WALLET_SRC };
          } else if (step.config.triggerType === "schedule") {
            base.config = { ...base.config, cron: "0 17 * * *" };
          }
          break;
        case "SEND":
          if (step.config.destinationType === "bank") {
            base.config = { ...base.config, connectionId: CONN_ID, sourceWalletId: WALLET_SRC, bankAccountId: BANK_ACCT, transferType: "base", destTransferType: "rtp_credit", amount: "1.00" };
          } else {
            base.config = { ...base.config, connectionId: CONN_ID, sourceWalletId: WALLET_SRC, destinationWalletId: WALLET_DST, transferType: "base", amount: "1.00" };
          }
          break;
        case "SWAP":
          base.config = { ...base.config, connectionId: CONN_ID, sourceWalletId: WALLET_SRC, valueType: "SBC", toValueType: "USDC", transferType: "base", amount: "1.00" };
          break;
        case "SPLIT":
          base.config = {
            ...base.config,
            connectionId: CONN_ID,
            sourceWalletId: WALLET_SRC,
            splits: [
              { percentage: 70, destinationWalletId: WALLET_DST, label: "Primary" },
              { percentage: 30, destinationWalletId: WALLET_SRC, label: "Secondary" },
            ],
          };
          break;
        case "NOTIFY":
          base.config = { ...base.config, target: "https://example.com/webhook" };
          break;
      }
      return base as MockStep;
    });
  }

  for (const tpl of mockTemplates) {
    it(`${tpl.name}: validates successfully when fully configured`, () => {
      const configured = configureTemplate(tpl);
      const result = validateWorkflow(configured, testWallets);
      if (!result.valid) {
        const allErrors = [
          ...result.globalErrors,
          ...result.stepErrors.flatMap((se) => se.errors.map((e) => `[${se.stepLabel}] ${e}`)),
        ];
        expect(allErrors).toEqual([]);
      }
      expect(result.valid).toBe(true);
    });
  }

  for (const tpl of mockTemplates) {
    it(`${tpl.name}: bridges to valid engine definition`, () => {
      const configured = configureTemplate(tpl);
      const { trigger, steps } = bridgeUIDefinitionToEngine(configured, testWallets);
      expect(steps.length).toBeGreaterThan(0);
      for (const step of steps) {
        expect(step.id).toBeTruthy();
        expect(step.type).toBeTruthy();
        expect(step.label).toBeTruthy();
        expect(step.config).toBeTruthy();
      }
    });
  }
});

describe("Config bridge — edge cases and defaults", () => {
  it("SEND with no config → safe defaults (no crash)", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "SEND", label: "Test", config: {} });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.transfer");
    const cfg = result!.config as Record<string, unknown>;
    expect((cfg.amount as { value: string }).value).toBe("0");
  });

  it("SWAP with no config → safe defaults (no crash)", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "SWAP", label: "Test", config: {} });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("brale.swap");
  });

  it("SPLIT with no config → safe defaults (no crash)", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "SPLIT", label: "Test", config: {} });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("split");
    const cfg = result!.config as { splits: unknown[] };
    expect(cfg.splits).toEqual([]);
  });

  it("IF with no config → safe defaults", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "IF", label: "Test", config: {} });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("condition");
    const cfg = result!.config as { field: string; operator: string; value: string };
    expect(cfg.field).toBe("amount");
    expect(cfg.operator).toBe("gte");
    expect(cfg.value).toBe("0");
  });

  it("WAIT with duration and unit → proper format", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "WAIT", label: "Test", config: { duration: "5", unit: "minutes" } });
    expect(result).not.toBeNull();
    const cfg = result!.config as { duration: string };
    expect(cfg.duration).toBe("5 minutes");
  });

  it("NOTIFY webhook with URL → webhook.send", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "NOTIFY", label: "Test", config: { notifyType: "webhook", target: "https://hooks.example.com/test" } });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("webhook.send");
    const cfg = result!.config as { url: string };
    expect(cfg.url).toBe("https://hooks.example.com/test");
  });

  it("NOTIFY email → email.send", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "NOTIFY", label: "Test", config: { notifyType: "email", target: "user@example.com", emailSubject: "Alert", emailBody: "Workflow done." } });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("email.send");
    const cfg = result!.config as { to: string; subject: string; body: string };
    expect(cfg.to).toBe("user@example.com");
    expect(cfg.subject).toBe("Alert");
  });

  it("LOG step → noop.log", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "LOG", label: "Test", config: { logMessage: "Hello" } });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("noop.log");
    const cfg = result!.config as { message: string };
    expect(cfg.message).toBe("Hello");
  });

  it("APPROVE with timeout → approval", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "APPROVE", label: "Test", config: { message: "Approve?", timeout: "24", timeoutUnit: "hours" } });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("approval");
    const cfg = result!.config as { message: string; timeout: string };
    expect(cfg.message).toBe("Approve?");
    expect(cfg.timeout).toBe("24 hours");
  });

  it("unknown step type → null", () => {
    const result = bridgeUIStepToEngine({ id: "x", type: "UNKNOWN", label: "Test", config: {} });
    expect(result).toBeNull();
  });
});

describe("Validation — per-step coverage", () => {
  const w = testWallets;

  it("WHEN wallet_received without connection → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "wallet_received" } },
    ] as MockStep[], w);
    expect(result.stepErrors[0]?.errors.some((e) => e.includes("connection"))).toBe(true);
  });

  it("WHEN wallet_received without wallet → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "wallet_received", connectionId: CONN_ID } },
    ] as MockStep[], w);
    expect(result.stepErrors[0]?.errors.some((e) => e.includes("wallet"))).toBe(true);
  });

  it("WHEN schedule without cron → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "schedule" } },
    ] as MockStep[], w);
    expect(result.stepErrors[0]?.errors.some((e) => e.includes("cron"))).toBe(true);
  });

  it("SEND bank without bankAccountId → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "SEND", label: "S", description: "", config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, destinationType: "bank", transferType: "base", amount: "1.00" } },
    ] as MockStep[], w);
    const sendErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(sendErr?.errors.some((e) => e.includes("bank"))).toBe(true);
  });

  it("SWAP without toValueType → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "SWAP", label: "S", description: "", config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, transferType: "base", amount: "1.00" } },
    ] as MockStep[], w);
    const swapErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(swapErr?.errors.some((e) => e.includes("target value type"))).toBe(true);
  });

  it("SPLIT with percentages != 100 → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "SPLIT", label: "S", description: "", config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, splits: [{ percentage: 60, destinationWalletId: WALLET_DST, label: "A" }] } },
    ] as MockStep[], w);
    const splitErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(splitErr?.errors.some((e) => e.includes("100%"))).toBe(true);
  });

  it("IF without operator → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "IF", label: "C", description: "", config: { field: "amount" } },
    ] as MockStep[], w);
    const ifErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(ifErr?.errors.some((e) => e.includes("operator"))).toBe(true);
  });

  it("WAIT with 0 duration → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "WAIT", label: "W", description: "", config: { duration: "0" } },
    ] as MockStep[], w);
    const waitErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(waitErr?.errors.some((e) => e.includes("duration"))).toBe(true);
  });

  it("NOTIFY webhook without URL → error", () => {
    const result = validateWorkflow([
      { id: "1", type: "WHEN", label: "T", description: "", config: { triggerType: "manual" } },
      { id: "2", type: "NOTIFY", label: "N", description: "", config: { notifyType: "webhook" } },
    ] as MockStep[], w);
    const notifyErr = result.stepErrors.find((s) => s.stepId === "2");
    expect(notifyErr?.errors.some((e) => e.includes("webhook"))).toBe(true);
  });
});

describe("Full pipeline — template → configure → bridge → engine definition", () => {
  it("Auto Payout: custodial wallet-to-wallet variant produces valid engine steps", () => {
    const tpl = mockTemplates.find((t) => t.id === "tpl_auto_payout")!;
    const configured: MockStep[] = [
      { ...tpl.steps[0], config: { triggerType: "wallet_received", connectionId: CONN_ID, walletId: WALLET_SRC } } as MockStep,
      { ...tpl.steps[1], config: { field: "valueType", operator: "eq", value: "USDC" } } as MockStep,
      { ...tpl.steps[2], config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, destinationType: "wallet", destinationWalletId: WALLET_DST, valueType: "USDC", transferType: "base", amount: "1.00" } } as MockStep,
      { ...tpl.steps[3], config: { notifyType: "webhook", target: "https://hooks.example.com" } } as MockStep,
    ];

    const validation = validateWorkflow(configured, testWallets);
    expect(validation.valid).toBe(true);

    const { steps } = bridgeUIDefinitionToEngine(configured, testWallets);
    expect(steps).toHaveLength(3);
    expect(steps[0].type).toBe("condition");
    expect(steps[1].type).toBe("brale.transfer");
    expect(steps[1].connectionId).toBe(CONN_ID);
    expect(steps[2].type).toBe("webhook.send");

    const transferCfg = steps[1].config as { sourceWalletId: string; destinationWalletId: string; amount: { value: string } };
    expect(transferCfg.sourceWalletId).toBe(WALLET_SRC);
    expect(transferCfg.destinationWalletId).toBe(WALLET_DST);
    expect(transferCfg.amount.value).toBe("1.00");
  });

  it("Auto Swap: produces brale.swap with correct value types", () => {
    const tpl = mockTemplates.find((t) => t.id === "tpl_auto_swap")!;
    const configured: MockStep[] = [
      { ...tpl.steps[0], config: { triggerType: "wallet_received", connectionId: CONN_ID, walletId: WALLET_SRC } } as MockStep,
      { ...tpl.steps[1], config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, valueType: "SBC", toValueType: "USDC", transferType: "base", amount: "1.00" } } as MockStep,
      { ...tpl.steps[2], config: { notifyType: "webhook", target: "https://hooks.example.com" } } as MockStep,
    ];

    const validation = validateWorkflow(configured, testWallets);
    expect(validation.valid).toBe(true);

    const { steps } = bridgeUIDefinitionToEngine(configured, testWallets);
    expect(steps).toHaveLength(2);
    expect(steps[0].type).toBe("brale.swap");
    const swapCfg = steps[0].config as { walletId: string; fromValueType: string; toValueType: string };
    expect(swapCfg.fromValueType).toBe("SBC");
    expect(swapCfg.toValueType).toBe("USDC");
  });

  it("Split Settlement: produces split with correct percentages", () => {
    const tpl = mockTemplates.find((t) => t.id === "tpl_split_settlement")!;
    const configured: MockStep[] = [
      { ...tpl.steps[0], config: { triggerType: "wallet_received", connectionId: CONN_ID, walletId: WALLET_SRC } } as MockStep,
      { ...tpl.steps[1], config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, splits: [{ percentage: 70, destinationWalletId: WALLET_DST, label: "Primary" }, { percentage: 30, destinationWalletId: WALLET_SRC, label: "Secondary" }] } } as MockStep,
      { ...tpl.steps[2], config: { notifyType: "webhook", target: "https://hooks.example.com" } } as MockStep,
    ];

    const validation = validateWorkflow(configured, testWallets);
    expect(validation.valid).toBe(true);

    const { steps } = bridgeUIDefinitionToEngine(configured, testWallets);
    expect(steps).toHaveLength(2);
    expect(steps[0].type).toBe("split");
    const splitCfg = steps[0].config as { splits: Array<{ percentage: number; label: string }> };
    expect(splitCfg.splits).toHaveLength(2);
    expect(splitCfg.splits[0].percentage).toBe(70);
    expect(splitCfg.splits[1].percentage).toBe(30);
  });

  it("Approval Payout: produces condition → approval → transfer chain", () => {
    const tpl = mockTemplates.find((t) => t.id === "tpl_approval_payout")!;
    const configured: MockStep[] = [
      { ...tpl.steps[0], config: { triggerType: "wallet_received", connectionId: CONN_ID, walletId: WALLET_SRC } } as MockStep,
      { ...tpl.steps[1], config: { field: "amount", operator: "gt", value: "500" } } as MockStep,
      { ...tpl.steps[2], config: { message: "Large transfer", timeout: "24", timeoutUnit: "hours" } } as MockStep,
      { ...tpl.steps[3], config: { connectionId: CONN_ID, sourceWalletId: WALLET_SRC, destinationType: "wallet", destinationWalletId: WALLET_DST, valueType: "USDC", transferType: "base", amount: "1.00" } } as MockStep,
    ];

    const validation = validateWorkflow(configured, testWallets);
    expect(validation.valid).toBe(true);

    const { steps } = bridgeUIDefinitionToEngine(configured, testWallets);
    expect(steps).toHaveLength(3);
    expect(steps[0].type).toBe("condition");
    expect(steps[1].type).toBe("approval");
    expect(steps[2].type).toBe("brale.transfer");
  });
});
