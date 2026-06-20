import type {
  BraleAccount,
  BraleAddress,
  BraleAutomation,
  BraleBalance,
  BraleTransfer,
  BraleApiError,
  CreateTransferParams,
  CreateAutomationParams,
  ListTransfersOptions,
  ListTransfersResult,
  WebhookSubscription,
  WebhookSubscriptionListItem,
  EventType,
} from "./types";
import { BraleAuthManager } from "./auth";
import { decrypt } from "@/lib/auth/crypto";
import { eq } from "drizzle-orm";
import { connections } from "@/lib/db/schema";
import type { Database } from "@/lib/db";

const BASE_URL = "https://api.brale.xyz";
const MAX_RETRIES = 3;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoff(attempt: number): number {
  return Math.min(1000 * Math.pow(2, attempt), 30000);
}

export class BraleApiClient {
  constructor(private getToken: () => Promise<string>) {}

  private async request<T>(
    path: string,
    opts?: RequestInit & { idempotencyKey?: string },
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const token = await this.getToken();
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...((opts?.headers as Record<string, string>) ?? {}),
        };

        if (opts?.idempotencyKey) {
          headers["Idempotency-Key"] = opts.idempotencyKey;
        }

        const response = await fetch(`${BASE_URL}${path}`, {
          ...opts,
          headers,
          signal: AbortSignal.timeout(30_000),
        });

        if (response.status === 429 || response.status >= 500) {
          if (attempt < MAX_RETRIES) {
            await delay(backoff(attempt));
            continue;
          }
        }

        if (response.status === 401) {
          throw Object.assign(
            new Error(`Brale API unauthorized (401 ${path})`),
            { status: 401, code: "unauthorized" },
          );
        }

        if (!response.ok) {
          const text = await response.text();
          let detail: string | undefined;
          try {
            const json = JSON.parse(text);
            detail = json.message || json.error || text;
          } catch {
            detail = text;
          }
          const detailStr = typeof detail === "object" ? JSON.stringify(detail) : String(detail);
          const err: BraleApiError = {
            code: `http_${response.status}`,
            message: `Brale API error (${response.status} ${path}): ${detailStr.slice(0, 300)}`,
            detail,
            status: response.status,
          };
          throw Object.assign(new Error(err.message), err);
        }

        return (await response.json()) as T;
      } catch (error) {
        lastError = error as Error;
        const status = (error as { status?: number }).status;

        if (status === 401 || (status && status < 500 && status !== 429)) {
          throw error;
        }

        if (attempt < MAX_RETRIES) {
          await delay(backoff(attempt));
          continue;
        }
      }
    }

    throw lastError ?? new Error(`Brale API request failed: ${path}`);
  }

  async listAccounts(): Promise<BraleAccount[]> {
    const res = await this.request<
      | { accounts: (BraleAccount | string)[] }
      | (BraleAccount | string)[]
    >("/accounts");

    const raw = Array.isArray(res) ? res : res.accounts;
    const accounts: BraleAccount[] = [];

    for (const entry of raw) {
      if (typeof entry === "string") {
        const full = await this.request<BraleAccount>(`/accounts/${entry}`);
        accounts.push(full);
      } else {
        accounts.push(entry);
      }
    }

    return accounts;
  }

  async getAccount(accountId: string): Promise<BraleAccount> {
    return this.request<BraleAccount>(`/accounts/${accountId}`);
  }

  async listAddresses(accountId: string): Promise<BraleAddress[]> {
    const res = await this.request<{ addresses: BraleAddress[] }>(
      `/accounts/${accountId}/addresses`,
    );
    return res.addresses ?? [];
  }

  async getAddress(accountId: string, addressId: string): Promise<BraleAddress> {
    return this.request<BraleAddress>(`/accounts/${accountId}/addresses/${addressId}`);
  }

  async getBalance(
    accountId: string,
    addressId: string,
    transferType: string,
    valueType: string,
  ): Promise<BraleBalance> {
    const params = new URLSearchParams({ transfer_type: transferType, value_type: valueType });
    const raw = await this.request<{
      balance: { value: string; currency: string };
      transfer_type: string;
      value_type: string;
    }>(`/accounts/${accountId}/addresses/${addressId}/balance?${params}`);
    return {
      balance: raw.balance?.value ?? "0",
      value_type: raw.value_type ?? valueType,
      transfer_type: raw.transfer_type ?? transferType,
    };
  }

  async listBalances(accountId: string): Promise<BraleBalance[]> {
    const res = await this.request<{ balances: BraleBalance[] }>(
      `/accounts/${accountId}/balances`,
    );
    return res.balances ?? [];
  }

  async listTransfers(accountId: string, opts?: ListTransfersOptions): Promise<ListTransfersResult> {
    const params = new URLSearchParams();
    if (opts?.pageSize) params.set("page[size]", String(opts.pageSize));
    if (opts?.cursor) params.set("page[after]", opts.cursor);
    if (opts?.valueType) params.set("value_type", opts.valueType);
    if (opts?.transferType) params.set("transfer_type", opts.transferType);
    if (opts?.transactionId) params.set("transaction_id", opts.transactionId);
    if (opts?.automationId) params.set("automation_id", opts.automationId);

    const query = params.toString();
    const path = `/accounts/${accountId}/transfers${query ? `?${query}` : ""}`;
    const res = await this.request<ListTransfersResult>(path);
    return { transfers: res.transfers ?? [], pagination: res.pagination ?? {} };
  }

  async getTransfer(accountId: string, transferId: string): Promise<BraleTransfer> {
    return this.request<BraleTransfer>(`/accounts/${accountId}/transfers/${transferId}`);
  }

  async createTransfer(
    accountId: string,
    params: CreateTransferParams,
    idempotencyKey?: string,
  ): Promise<BraleTransfer> {
    return this.request<BraleTransfer>(`/accounts/${accountId}/transfers`, {
      method: "POST",
      idempotencyKey: idempotencyKey ?? crypto.randomUUID(),
      body: JSON.stringify(params),
    });
  }

  async listAutomations(accountId: string): Promise<BraleAutomation[]> {
    const res = await this.request<{ automations: BraleAutomation[] }>(
      `/accounts/${accountId}/automations`,
    );
    return res.automations ?? [];
  }

  async getAutomation(accountId: string, automationId: string): Promise<BraleAutomation> {
    return this.request<BraleAutomation>(`/accounts/${accountId}/automations/${automationId}`);
  }

  async createAutomation(
    accountId: string,
    params: CreateAutomationParams,
  ): Promise<BraleAutomation> {
    return this.request<BraleAutomation>(`/accounts/${accountId}/automations`, {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: JSON.stringify(params),
    });
  }

  async createWebhookSubscription(
    accountId: string,
    url: string,
    events: string[],
  ): Promise<WebhookSubscription> {
    return this.request<WebhookSubscription>(`/accounts/${accountId}/webhooks`, {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: JSON.stringify({ url, events }),
    });
  }

  async listWebhookSubscriptions(accountId: string): Promise<WebhookSubscriptionListItem[]> {
    const res = await this.request<{ subscriptions?: WebhookSubscriptionListItem[] }>(
      `/accounts/${accountId}/webhooks`,
    );
    return res.subscriptions ?? [];
  }

  async listEventTypes(accountId: string): Promise<{ event_types: EventType[] }> {
    return this.request<{ event_types: EventType[] }>(
      `/accounts/${accountId}/webhooks/event_types`,
    );
  }
}

/**
 * Create a BraleApiClient for a specific connection by decrypting its stored credentials.
 */
export async function createClientForConnection(
  db: Database,
  connectionId: string,
  encryptionKey: string,
): Promise<{ client: BraleApiClient; braleAccountId: string }> {
  const [conn] = await db
    .select()
    .from(connections)
    .where(eq(connections.id, connectionId))
    .limit(1);

  if (!conn) throw new Error(`Connection not found: ${connectionId}`);
  if (conn.status !== "active") throw new Error(`Connection is ${conn.status}: ${connectionId}`);

  const clientId = await decrypt(conn.clientIdEnc, encryptionKey);
  const clientSecret = await decrypt(conn.clientSecretEnc, encryptionKey);

  const auth = new BraleAuthManager(clientId, clientSecret);
  const client = new BraleApiClient(() => auth.getToken());

  return { client, braleAccountId: conn.braleAccountId ?? "" };
}
