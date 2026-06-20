import { describe, it, expect } from "vitest";
import { createTestDb } from "./helpers/db";
import { createTestWorkflow, createTestWallet, createTestConnection } from "./helpers/factories";
import { createMockBraleClient } from "./helpers/brale-mock";
import { createTestSessionHeaders, generateTestToken } from "./helpers/auth";

describe("test infrastructure", () => {
  it("creates a mock database", () => {
    const db = createTestDb();
    expect(db.select).toBeDefined();
    expect(db.insert).toBeDefined();
    expect(db.update).toBeDefined();
    expect(db.delete).toBeDefined();
  });

  it("creates factory objects with unique IDs", () => {
    const w1 = createTestWorkflow();
    const w2 = createTestWorkflow();
    expect(w1.id).not.toBe(w2.id);
    expect(w1.name).toBe("Test Workflow");
  });

  it("creates wallet with realistic data", () => {
    const wallet = createTestWallet({ name: "Custom Wallet" });
    expect(wallet.name).toBe("Custom Wallet");
    expect(wallet.chain).toBe("ethereum");
    expect(wallet.address).toMatch(/^0x/);
  });

  it("creates connection with active status", () => {
    const conn = createTestConnection();
    expect(conn.status).toBe("active");
    expect(conn.environment).toBe("mainnet");
  });

  it("creates mock Brale client with all methods", () => {
    const client = createMockBraleClient();
    expect(client.listAccounts).toBeDefined();
    expect(client.createTransfer).toBeDefined();
    expect(client.listAddresses).toBeDefined();
  });

  it("mock Brale client returns realistic data", async () => {
    const client = createMockBraleClient();
    const accounts = await client.listAccounts();
    expect(accounts).toHaveLength(1);
    expect(accounts[0]!.status).toBe("complete");
  });

  it("creates session headers with cookie", () => {
    const headers = createTestSessionHeaders("abc123");
    expect(headers.get("cookie")).toBe("session=abc123");
  });

  it("generates 64-char hex tokens", () => {
    const token = generateTestToken();
    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[0-9a-f]+$/);
  });
});
