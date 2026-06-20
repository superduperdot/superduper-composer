import { describe, it, expect, vi } from "vitest";
import { matchWebhookTriggers, isDuplicateEvent } from "@/lib/workflow/triggers";
import { createTestWallet } from "@/__tests__/helpers/factories";

/**
 * Creates a deeply-thenable chainable mock: every chained method
 * (`.from()`, `.where()`, `.limit()`, `.innerJoin()`) returns
 * a proxy whose `.then` resolves to `terminal`.
 */
function deepChainable(terminal: unknown = []) {
  const make = (): unknown =>
    new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "then") {
            return (resolve: (v: unknown) => void) => resolve(terminal);
          }
          return vi.fn().mockReturnValue(make());
        },
      },
    );
  return make();
}

/**
 * Build a mock DB where sequential select() calls return
 * predetermined results in order. Every chain depth is thenable.
 */
function buildSequentialDb(selectResults: unknown[][]) {
  let callIndex = 0;
  const selectFn = vi.fn(() => {
    const result = selectResults[callIndex] ?? [];
    callIndex++;
    return deepChainable(result);
  });

  return {
    select: selectFn,
    insert: vi.fn(() => deepChainable()),
    update: vi.fn(() => deepChainable()),
    delete: vi.fn(() => deepChainable()),
  } as unknown as import("@/lib/db").Database;
}

describe("matchWebhookTriggers", () => {
  it("wallet.received_funds matches correct wallet", async () => {
    const wallet = createTestWallet({ id: "w-1", braleAddressId: "addr_123" });
    const definition = {
      trigger: { type: "wallet.received_funds", walletId: "w-1" },
      steps: [],
      guardrails: {},
    };

    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [wallet],
    ]);

    const matches = await matchWebhookTriggers(db, "transfer.completed", {
      destination: { address_id: "addr_123" },
    });
    expect(matches).toHaveLength(1);
    expect(matches[0].workflowId).toBe("wf-1");
  });

  it("wallet.received_funds with wrong wallet → no match", async () => {
    const wallet = createTestWallet({ id: "w-1", braleAddressId: "addr_123" });
    const definition = {
      trigger: { type: "wallet.received_funds", walletId: "w-1" },
      steps: [],
      guardrails: {},
    };
    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [wallet],
    ]);

    const matches = await matchWebhookTriggers(db, "transfer.completed", {
      destination: { address_id: "addr_WRONG" },
    });
    expect(matches).toHaveLength(0);
  });

  it("amount filter gte 5.00 with amount 5.00 → matches", async () => {
    const wallet = createTestWallet({ id: "w-1", braleAddressId: "addr_123" });
    const definition = {
      trigger: {
        type: "wallet.received_funds",
        walletId: "w-1",
        filters: { operator: "gte", value: "5.00" },
      },
      steps: [],
      guardrails: {},
    };
    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [wallet],
    ]);

    const matches = await matchWebhookTriggers(db, "transfer.completed", {
      destination: { address_id: "addr_123" },
      amount: { value: "5.00" },
    });
    expect(matches).toHaveLength(1);
  });

  it("amount filter gte 5.00 with amount 4.99 → no match", async () => {
    const wallet = createTestWallet({ id: "w-1", braleAddressId: "addr_123" });
    const definition = {
      trigger: {
        type: "wallet.received_funds",
        walletId: "w-1",
        filters: { operator: "gte", value: "5.00" },
      },
      steps: [],
      guardrails: {},
    };
    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [wallet],
    ]);

    const matches = await matchWebhookTriggers(db, "transfer.completed", {
      destination: { address_id: "addr_123" },
      amount: { value: "4.99" },
    });
    expect(matches).toHaveLength(0);
  });

  it("unknown operator in amount filter → defaults to true (permissive)", async () => {
    const wallet = createTestWallet({ id: "w-1", braleAddressId: "addr_123" });
    const definition = {
      trigger: {
        type: "wallet.received_funds",
        walletId: "w-1",
        filters: { operator: "banana", value: "5.00" },
      },
      steps: [],
      guardrails: {},
    };
    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [wallet],
    ]);

    const matches = await matchWebhookTriggers(db, "transfer.completed", {
      destination: { address_id: "addr_123" },
      amount: { value: "1.00" },
    });
    expect(matches).toHaveLength(1);
  });

  it("deposit.fiat_received matches correct deposit account", async () => {
    const definition = {
      trigger: { type: "deposit.fiat_received", depositAccountId: "dep-1" },
      steps: [],
      guardrails: {},
    };
    const depositAccount = {
      id: "dep-1",
      braleAutomationId: "auto_abc",
    };

    const db = buildSequentialDb([
      [{ id: "wf-1", status: "active", activeVersionId: "v-1" }],
      [{ id: "v-1", definitionJson: JSON.stringify(definition) }],
      [depositAccount],
    ]);

    const matches = await matchWebhookTriggers(db, "payment.completed", {
      automation_id: "auto_abc",
    });
    expect(matches).toHaveLength(1);
  });
});

describe("isDuplicateEvent", () => {
  it("second call with same eventId returns true", async () => {
    let selectCallCount = 0;
    const selectFn = vi.fn(() => {
      const idx = selectCallCount++;
      if (idx === 0) return deepChainable([]);
      return deepChainable([{ id: "idem-1", key: "evt-123" }]);
    });

    const db = {
      select: selectFn,
      insert: vi.fn(() => deepChainable()),
      update: vi.fn(() => deepChainable()),
      delete: vi.fn(() => deepChainable()),
    } as unknown as import("@/lib/db").Database;

    const first = await isDuplicateEvent(db, "evt-123");
    expect(first).toBe(false);

    const second = await isDuplicateEvent(db, "evt-123");
    expect(second).toBe(true);
  });
});
