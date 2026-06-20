import { vi, type Mock } from "vitest";
import type { BraleApiClient } from "@/lib/brale/client";
import type {
  BraleAccount,
  BraleAddress,
  BraleAutomation,
  BraleBalance,
  BraleTransfer,
  ListTransfersResult,
  WebhookSubscription,
  WebhookSubscriptionListItem,
  EventType,
} from "@/lib/brale/types";

function mockAccount(): BraleAccount {
  return {
    id: `acct_${crypto.randomUUID().slice(0, 8)}`,
    name: "Test Account",
    status: "complete",
    created: new Date().toISOString(),
  };
}

function mockAddress(): BraleAddress {
  return {
    id: `addr_${crypto.randomUUID().slice(0, 8)}`,
    type: "internal",
    name: "Primary Wallet",
    status: "active",
    transfer_types: ["crypto"],
    value_types: ["usdc"],
    details: [
      {
        transfer_type: "crypto",
        value_type: "usdc",
        address: "0x742d35Cc6634C0532925a3b844Bc9e7595f2bD28",
      },
    ],
  };
}

function mockTransfer(): BraleTransfer {
  return {
    id: `xfer_${crypto.randomUUID().slice(0, 8)}`,
    status: "complete",
    amount: { value: "100.00", currency: "USD" },
    source: { value_type: "usdc", transfer_type: "crypto", address_id: "addr_source" },
    destination: { value_type: "usdc", transfer_type: "crypto", address_id: "addr_dest" },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function mockBalance(): BraleBalance {
  return { balance: "5000.00", value_type: "usdc", transfer_type: "crypto" };
}

function mockAutomation(): BraleAutomation {
  return {
    id: `auto_${crypto.randomUUID().slice(0, 8)}`,
    status: "active",
    name: "Test Automation",
    description: "Auto-created for testing",
    created_at: new Date().toISOString(),
  };
}

export type MockBraleClient = {
  [K in keyof BraleApiClient]: Mock;
};

/**
 * Creates a mock BraleApiClient with vi.fn() stubs for all methods.
 * Default implementations return realistic mock data.
 * Override individual methods for error/edge-case testing.
 */
export function createMockBraleClient(
  overrides?: Partial<MockBraleClient>,
): MockBraleClient {
  return {
    listAccounts: vi.fn<() => Promise<BraleAccount[]>>().mockResolvedValue([mockAccount()]),
    getAccount: vi.fn<() => Promise<BraleAccount>>().mockResolvedValue(mockAccount()),
    listAddresses: vi.fn<() => Promise<BraleAddress[]>>().mockResolvedValue([mockAddress()]),
    getAddress: vi.fn<() => Promise<BraleAddress>>().mockResolvedValue(mockAddress()),
    getBalance: vi.fn<() => Promise<BraleBalance>>().mockResolvedValue(mockBalance()),
    listBalances: vi.fn<() => Promise<BraleBalance[]>>().mockResolvedValue([mockBalance()]),
    listTransfers: vi.fn<() => Promise<ListTransfersResult>>().mockResolvedValue({
      transfers: [mockTransfer()],
      pagination: {},
    }),
    getTransfer: vi.fn<() => Promise<BraleTransfer>>().mockResolvedValue(mockTransfer()),
    createTransfer: vi.fn<() => Promise<BraleTransfer>>().mockResolvedValue(mockTransfer()),
    listAutomations: vi.fn<() => Promise<BraleAutomation[]>>().mockResolvedValue([mockAutomation()]),
    getAutomation: vi.fn<() => Promise<BraleAutomation>>().mockResolvedValue(mockAutomation()),
    createAutomation: vi.fn<() => Promise<BraleAutomation>>().mockResolvedValue(mockAutomation()),
    createWebhookSubscription: vi.fn<() => Promise<WebhookSubscription>>().mockResolvedValue({
      id: `wh_${crypto.randomUUID().slice(0, 8)}`,
      sharedSecret: "whsec_test_secret_123",
      events: ["transfer.completed"],
      url: "https://example.com/webhook",
      status: "active",
    }),
    listWebhookSubscriptions: vi.fn<() => Promise<WebhookSubscriptionListItem[]>>().mockResolvedValue([]),
    listEventTypes: vi.fn<() => Promise<{ event_types: EventType[] }>>().mockResolvedValue({
      event_types: [
        { event_type: "transfer.completed", summary: "Transfer completed" },
        { event_type: "transfer.failed", summary: "Transfer failed" },
      ],
    }),
    ...overrides,
  };
}
